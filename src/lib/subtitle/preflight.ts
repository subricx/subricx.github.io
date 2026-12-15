import type { Cue, Format, Msg, SubtitleDoc, VttBlock } from './types';
import { cleanSubtitles, stripTags } from './clean';
import { applyTiming, DEFAULT_MAX_MS, DEFAULT_MIN_MS } from './timing';
import { checkLines, visibleLength, type LineLimits } from './lines';
import { reflowSubtitles, writeVtt, type ReflowOptions, type ReflowStats } from './reflow';
import { serialize } from './serialize';

/**
 * Subtitle Preflight: one pass over an SRT or VTT file that cleans it, repairs its timing,
 * merges fragments and checks line length and reading speed (CPS), with an optional split into
 * short captions for vertical video.
 *
 * The steps always run in this order, and every step is composed from the library the single-purpose
 * tools already use (clean.ts, timing.ts, lines.ts, reflow.ts, serialize.ts):
 *
 *   1. decode + parse                     (pipeline.ts, before this module is called)
 *   2. safe clean + YouTube rolling merge (clean.ts)
 *   3. timing repair                      (timing.ts: invalid ends, overlaps)
 *   4. fragment merge                     (this module, after timing so the gaps are real)
 *   5. line width + CPS check             (lines.ts + this module)
 *   6. optional Shorts/CJK re-split       (reflow.ts)
 *   7. output + download                  (serialize.ts / writeVtt)
 *
 * The checks (5) describe the cues after repair and merge, before an optional split: the split's
 * times are estimated from text length, so checking them as if they were spoken would be misleading.
 * Nothing is ever dropped silently: every removal, repair, trim and merge has a count here, and the
 * UI shows each count with its reason.
 */

export interface PreflightOptions {
  /** Safe clean: tags, extra spaces, empty cues and YouTube rolling repeats. */
  clean: boolean;
  /** Line limits, or null to choose them from the subtitle's own text (Auto). */
  limits: LineLimits | null;
  /** Characters-per-second ceiling; 0 turns the CPS check off; null chooses it from the subtitle's own text (Auto). */
  cps: number | null;
  /** Repair cues that end before they start and trim overlaps. */
  repairTiming: boolean;
  /** Merge neighbouring cues when one utterance was split into fragments. */
  merge: boolean;
  /** Largest gap between two cues that can still be one utterance. */
  mergeGapMs: number;
  /** Optional Shorts/CJK split of every cue into short captions. */
  reflow: ReflowOptions | null;
}

/** Longest cue a fragment merge may produce: the same 7 s ceiling the timing fixer uses. */
export const MAX_MERGED_MS = DEFAULT_MAX_MS;
/** Shortest cue before the check suggests extending it: 5/6 s, the timing fixer's default. */
export const MIN_CUE_MS = DEFAULT_MIN_MS;

export const DEFAULT_PREFLIGHT: PreflightOptions = {
  clean: true,
  limits: { maxChars: 42, maxLines: 2 },
  cps: 20,
  repairTiming: true,
  merge: true,
  mergeGapMs: 300,
  reflow: null,
};

/**
 * Line-length presets, from the same source as the CPS presets: the ceiling Netflix publishes for its
 * own deliveries in that language (Netflix, not YouTube, and not a rule for every platform).
 * Sources checked 2026-12-15:
 *   English (US)          42 characters per line, https://studiopartner.netflix.net/studio/us-english-timed-text-style-guide
 *   Chinese (Simplified)  16 characters per line, https://studiopartner.netflix.net/studio/chinese-simplified-timed-text-style-guide
 *   Korean                16 characters per line, https://studiopartner.netflix.net/studio/korean-timed-text-style-guide
 *   Japanese              13 full-width characters per line (horizontal), https://studiopartner.netflix.net/studio/japanese-timed-text-style-guide
 * All four guides allow a maximum of two lines. Netflix counts half-width characters in Korean and
 * Japanese text as 0.5; this tool counts every character as 1, so mixed Latin/CJK lines read as longer
 * here than in Netflix's own count.
 */
export interface LinePreset {
  id: 'en42' | 'zh16' | 'ko16' | 'ja13';
  limits: LineLimits;
  source: string;
}

export const LINE_PRESETS: LinePreset[] = [
  { id: 'en42', limits: { maxChars: 42, maxLines: 2 }, source: 'https://studiopartner.netflix.net/studio/us-english-timed-text-style-guide' },
  { id: 'zh16', limits: { maxChars: 16, maxLines: 2 }, source: 'https://studiopartner.netflix.net/studio/chinese-simplified-timed-text-style-guide' },
  { id: 'ko16', limits: { maxChars: 16, maxLines: 2 }, source: 'https://studiopartner.netflix.net/studio/korean-timed-text-style-guide' },
  { id: 'ja13', limits: { maxChars: 13, maxLines: 2 }, source: 'https://studiopartner.netflix.net/studio/japanese-timed-text-style-guide' },
];

export type LinePresetId = LinePreset['id'];
export type CpsPresetId = 'en20' | 'zh9' | 'ko12' | 'ja4';
export type ScriptKind = 'ja' | 'ko' | 'zh' | 'en';

export const lineLimitsOf = (id: LinePresetId): LineLimits => LINE_PRESETS.find((p) => p.id === id)!.limits;
export const cpsLimitOf = (id: CpsPresetId): number => CPS_PRESETS.find((p) => p.id === id)!.limit;

/** The line preset a script is checked with (Japanese, Korean, Chinese and English each have one). */
export const linePresetOf = (script: ScriptKind): LinePresetId =>
  script === 'ja' ? 'ja13' : script === 'ko' ? 'ko16' : script === 'zh' ? 'zh16' : 'en42';
/** The reading-speed preset a script is checked with. */
export const cpsPresetOf = (script: ScriptKind): CpsPresetId =>
  script === 'ja' ? 'ja4' : script === 'ko' ? 'ko12' : script === 'zh' ? 'zh9' : 'en20';

export interface ScriptLetters {
  kana: number;
  hangul: number;
  han: number;
  latin: number;
  /** Letters in any of the four scripts; digits, punctuation, spaces and symbols are not counted. */
  total: number;
}

/** One script's share of a file: the letters and cues written in it, and the numbers it is checked by. */
export interface ScriptShare {
  script: ScriptKind;
  letters: number;
  cues: number;
  limits: LineLimits;
  cpsLimit: number;
}

export interface ScriptDetection {
  /** The script most of the file's letters are in: what the number fields show. */
  script: ScriptKind;
  line: LinePresetId;
  cps: CpsPresetId;
  counts: ScriptLetters;
  /** The scripts the file actually holds, most letters first. */
  present: ScriptShare[];
  /** True when more than one script is present, so no single language describes the file. */
  mixed: boolean;
}

const KANA_RE = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const HANGUL_RE = /[\p{Script=Hangul}]/gu;
const HAN_RE = /[\p{Script=Han}]/gu;
/** Latin letters, so a mixed line can be weighed against its CJK part instead of being assumed English. */
const LATIN_RE = /\p{Script=Latin}/gu;

const countScript = (re: RegExp, text: string) => {
  let n = 0;
  re.lastIndex = 0;
  while (re.exec(text)) n++;
  return n;
};

/** How many letters of each script a text holds. Tags are not read; digits and punctuation do not count. */
export function scriptLetters(text: string): ScriptLetters {
  const plain = stripTags(text).text;
  const kana = countScript(KANA_RE, plain);
  const hangul = countScript(HANGUL_RE, plain);
  const han = countScript(HAN_RE, plain);
  const latin = countScript(LATIN_RE, plain);
  return { kana, hangul, han, latin, total: kana + hangul + han + latin };
}

/**
 * The share of a text's letters a script must hold before the text counts as written in it. One foreign
 * word in a sentence stays below it (a Latin sentence with one CJK word is around 1/5 of its letters), so
 * one word never changes how the sentence or the file is read.
 */
const SCRIPT_SHARE = 0.3;

const scriptOfLetters = (c: ScriptLetters): ScriptKind | null => {
  if (!c.total) return null; // no letters at all (`...`, `♪`): nothing to read
  // Kana only exists in Japanese and Hangul only in Korean, so their presence outweighs Han: Japanese
  // mixes kana with Han characters and Korean writes Hanja inside Hangul text. Han alone reads as Chinese.
  if (c.kana / c.total >= SCRIPT_SHARE) return 'ja';
  if (c.hangul / c.total >= SCRIPT_SHARE) return 'ko';
  if (c.han / c.total >= SCRIPT_SHARE) return 'zh';
  return 'en';
};

/**
 * The script of one cue, read from that cue's own text, or null when it holds no letters at all.
 *
 * The judgement is a share of the cue's letters, not "does one appear": a mostly English line with a
 * Japanese word (`Ramen ラーメン is delicious`) stays English, and an English file with one Japanese line
 * keeps its English cues at 42 characters and 20 CPS. Japanese with kanji and kana is Japanese, and Korean
 * with Hanja is Korean, because kana and Hangul are checked before Han.
 * A cue written only in Han characters cannot be told apart from Chinese by Unicode alone, so it reads as
 * Chinese here; the preset can be switched by hand.
 */
export function scriptOfText(text: string): ScriptKind | null {
  return scriptOfLetters(scriptLetters(text));
}

/**
 * The script a subtitle is written in, read from the subtitle's own text rather than from the language
 * of the page (a Chinese page should not check an English file against 16 characters).
 *
 * The checks themselves follow each cue (scriptOfText), so this is the overview the page shows: the
 * script holding most of the file's letters, every script the file holds (most letters first), and
 * whether it is mixed. It is never used as one ruler for every cue.
 */
export function detectSubtitleScript(cues: { text: string }[]): ScriptDetection {
  const counts: ScriptLetters = { kana: 0, hangul: 0, han: 0, latin: 0, total: 0 };
  const letters: Record<ScriptKind, number> = { ja: 0, ko: 0, zh: 0, en: 0 };
  const cuesIn: Record<ScriptKind, number> = { ja: 0, ko: 0, zh: 0, en: 0 };
  const order: ScriptKind[] = ['ja', 'ko', 'zh', 'en'];
  for (const c of cues) {
    const l = scriptLetters(c.text);
    counts.kana += l.kana;
    counts.hangul += l.hangul;
    counts.han += l.han;
    counts.latin += l.latin;
    counts.total += l.total;
    const s = scriptOfLetters(l);
    if (!s) continue;
    letters[s] += l.total;
    cuesIn[s]++;
  }
  const present: ScriptShare[] = order
    .filter((s) => cuesIn[s] > 0)
    .map((s) => ({
      script: s,
      letters: letters[s],
      cues: cuesIn[s],
      limits: lineLimitsOf(linePresetOf(s)),
      cpsLimit: cpsLimitOf(cpsPresetOf(s)),
    }))
    // Most letters first; on a tie the earlier script in `order` stays first.
    .sort((a, b) => b.letters - a.letters);
  const script: ScriptKind = present[0]?.script ?? 'en';
  return {
    script,
    line: linePresetOf(script),
    cps: cpsPresetOf(script),
    counts,
    present,
    mixed: present.length > 1,
  };
}

/** What Auto chose for a run, so the page can show the subtitle's scripts and the numbers it set. */
export interface PreflightAuto extends ScriptDetection {
  /** The numbers in the fields: those of the script most of the file is written in. */
  limits: LineLimits;
  cpsLimit: number;
}

/**
 * Reading-speed presets. Every number is the ceiling Netflix publishes for its own timed-text
 * deliveries in that language, not a rule for YouTube (YouTube publishes no CPS standard).
 * Sources checked 2026-12-15:
 *   English (US)        20 adult / 17 children  https://studiopartner.netflix.net/studio/us-english-timed-text-style-guide
 *   Chinese (Simplified) 9 adult /  7 children  https://studiopartner.netflix.net/studio/chinese-simplified-timed-text-style-guide
 *   Korean              12 adult /  9 children  https://studiopartner.netflix.net/studio/korean-timed-text-style-guide
 *   Japanese             4 all programs         https://studiopartner.netflix.net/studio/japanese-timed-text-style-guide
 * The guide hub: https://studiopartner.netflix.net/studio/timed-text-style-guides
 */
export interface CpsPreset {
  id: 'off' | 'en20' | 'en17' | 'zh9' | 'ko12' | 'ja4' | 'custom';
  limit: number;
  source?: string;
}

export const CPS_PRESETS: CpsPreset[] = [
  { id: 'off', limit: 0 },
  { id: 'en20', limit: 20, source: 'https://studiopartner.netflix.net/studio/us-english-timed-text-style-guide' },
  { id: 'en17', limit: 17, source: 'https://studiopartner.netflix.net/studio/us-english-timed-text-style-guide' },
  { id: 'zh9', limit: 9, source: 'https://studiopartner.netflix.net/studio/chinese-simplified-timed-text-style-guide' },
  { id: 'ko12', limit: 12, source: 'https://studiopartner.netflix.net/studio/korean-timed-text-style-guide' },
  { id: 'ja4', limit: 4, source: 'https://studiopartner.netflix.net/studio/japanese-timed-text-style-guide' },
  { id: 'custom', limit: 0 },
];

export interface PreflightIssue {
  severity: 'error' | 'suggestion';
  code: string;
  params: Record<string, string | number>;
  /** 0-based index into `checkedCues` (the cues the checks describe). */
  cue: number;
  /** 1-based line of the cue's timing line in the source file. */
  line: number;
}

export interface PreflightCounts {
  tagsRemoved: number;
  /** WebVTT-only tags (<v Ann>, <lang>, <c.x>) found in an SRT source and removed as tags. */
  vttTagsRemoved: number;
  spacesFixed: number;
  emptyRemoved: number;
  rollingMerged: number;
  invalidFixed: number;
  /** Cues that end before they start and had no room for a duration (the next cue starts at the same time). */
  invalidUnfixable: number;
  overlapsFixed: number;
  overlapsUnfixable: number;
  reordered: boolean;
  fragmentsMerged: number;
}

export interface PreflightCueRef {
  start: number;
  end: number;
  text: string;
  /** 1-based source line of the timing line. */
  line: number;
  /** 0-based index of the first source cue this cue came from. */
  src: number;
  /** 0-based index of the last source cue this cue came from (same as src unless merged). */
  srcEnd: number;
}

export interface PreflightCueStat {
  ms: number;
  chars: number;
  /** null when the cue has no positive duration (CPS is undefined). */
  cps: number | null;
  lines: number;
  maxLineChars: number;
}

export interface PreflightResult {
  /** The file that will be downloaded, in the source format. */
  doc: SubtitleDoc;
  output: string;
  format: Format;
  /** Cues the issues describe: after repair and merge, before an optional split. */
  checkedCues: PreflightCueRef[];
  /** Cues in the downloaded file (split into captions when reflow ran). */
  finalCues: PreflightCueRef[];
  /** Source cues removed by the safe clean, with the reason. */
  removed: { src: number; reason: 'empty' | 'rolling' }[];
  issues: PreflightIssue[];
  /** 0-based indices into `checkedCues` whose text a player may read as markup in the written SRT. */
  playerRisks: number[];
  /**
   * 0-based indices into `checkedCues` whose SRT source held WebVTT-only tags (<v Ann>, <lang>, <c.x>).
   * The clean step removed them as tags, so the text inside them is not in the written file.
   */
  srtVttTagCues: number[];
  /** When Auto was on: the script it read from the subtitle and the numbers it chose. */
  auto: PreflightAuto | null;
  counts: PreflightCounts;
  statsByCue: PreflightCueStat[];
  reflow?: { stats: ReflowStats; notes: Msg[] };
  notes: Msg[];
  stats: {
    cuesIn: number;
    cuesOut: number;
    errors: number;
    suggestions: number;
    changes: number;
    cpsMax: number;
    cpsOver: number;
    zeroDuration: number;
  };
}

type Tracked = Cue & { src: number; srcEnd: number; /** End time was repaired from an invalid one. */ repaired?: boolean };

const stripTracking = (c: Tracked): Cue => {
  const { src: _src, srcEnd: _srcEnd, repaired: _repaired, ...cue } = c;
  return cue;
};

/**
 * Characters a viewer reads in a cue: tags are not read, every other character (spaces and
 * punctuation included) is. A line break itself is not counted, so the two lines of a cue do not
 * gain a phantom character.
 */
export function cpsChars(text: string): number {
  return stripTags(text)
    .text.split('\n')
    .reduce((n, line) => n + Array.from(line).length, 0);
}

const hasMarkup = (text: string) => /<[^<>]*>|\{\\[^}]*\}/.test(text);
const CJK_EDGE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]$/u;
const CJK_START = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** A first line that opens with a dialogue hyphen or dash is one speaker's line: `-Hello?` */
const DIALOGUE_DASH = /^\s*[-–—]\s?\S/;
/**
 * A first line that opens with a capitalised speaker label and a colon, as documentary and BBC-style
 * SRT files write them: `ANN: Where are we going?`, `NARRATOR: ...`, `MAN 1: ...`.
 * Only an all-capitals label counts. `Note: this matters` and `In the end: we left` have lower-case
 * letters in the label, so an ordinary colon in a sentence is never taken for a speaker.
 */
const SPEAKER_LABEL = /^\s*([A-Z][A-Z0-9.'’\-]*(?: [A-Z0-9.'’\-]+)*):\s+\S/;
/** WebVTT voice tags and the speaker name each one carries. */
const VOICE_TAG = /<v(?:\.[\w-]+)*\s+([^<>]*)>/gi;
/**
 * Tags only WebVTT renders (voice, language, class). An SRT player does not show them, and the clean step
 * removes them as tags, so the name inside `<v Ann>` is not in the written file. Counted, not ignored.
 */
const VTT_ONLY_TAG = /<\/?(?:v|lang|c)(?=[\s.>/])/gi;

const firstLine = (text: string) => text.split('\n').find((l) => l.trim() !== '') ?? '';

/** Whether a cue opens with a dialogue hyphen, the SRT/Netflix way of marking who speaks. */
export function hasDialogueDash(text: string): boolean {
  return DIALOGUE_DASH.test(firstLine(text));
}

/** The speaker label a cue's first line opens with (`ANN:`), lower-cased, or null. */
export function speakerLabelOf(text: string): string | null {
  const m = SPEAKER_LABEL.exec(firstLine(text));
  return m ? m[1].trim().toLowerCase() : null;
}

/** How many WebVTT-only tags (`<v Ann>`, `</v>`, `<lang en>`, `<c.yellow>`) a text holds. */
export function literalVttTags(text: string): number {
  return countScript(VTT_ONLY_TAG, text);
}

/** The speaker names a cue's `<v Ann>` tags carry, lower-cased. */
export function voicesOf(text: string): string[] {
  return [...text.matchAll(VOICE_TAG)].map((m) => m[1].trim().toLowerCase());
}

/**
 * SRT has no escape mechanism. A player reads `<` + a name as a tag and `-->` as the start of a timing
 * line, so such a run in the text can make a player show less than the file holds. The basic tags SRT
 * players render (<i>, <b>, <u>, <font …>) are not a risk.
 */
const SRT_RENDERED_TAG = /<\/?(?:i|b|u)>|<\/?font(?:\s[^<>]*)?>/gi;
export function srtPlayerRisk(text: string): boolean {
  const rest = text.replace(SRT_RENDERED_TAG, '');
  return /<[A-Za-z!/]/.test(rest) || /-->/.test(rest);
}

/** Join two fragments the way a reader expects: a space between words, none between CJK characters. */
function joinFragments(a: string, b: string): string {
  const left = a.trimEnd();
  const right = b.trimStart();
  if (!left) return right;
  if (!right) return left;
  const needSpace = !(CJK_EDGE.test(left) || CJK_START.test(right));
  return `${left}${needSpace ? ' ' : ''}${right}`;
}

/** Options as the run uses them: Auto stays unresolved (null) and is read per cue, by that cue's text. */
interface ResolvedOptions extends PreflightOptions {
  limits: LineLimits | null;
  cps: number | null;
  /** The script a cue with no letters at all (`...`, `♪`) is read as under Auto. */
  fallback: ScriptKind;
}

/** The line limits a cue's own text is checked by: the hand-fixed ones, or its script's under Auto. */
const limitsForText = (text: string, opts: ResolvedOptions): LineLimits =>
  opts.limits ?? lineLimitsOf(linePresetOf(scriptOfText(text) ?? opts.fallback));

/** The CPS ceiling a cue's own text is checked by: the hand-fixed one, or its script's under Auto. */
const cpsForText = (text: string, opts: ResolvedOptions): number =>
  opts.cps ?? cpsLimitOf(cpsPresetOf(scriptOfText(text) ?? opts.fallback));

/** The limits a fragment merge of these two cues must fit (they are in the same script). */
const mergeLimits = (a: Tracked, b: Tracked, opts: ResolvedOptions): LineLimits =>
  opts.limits ?? lineLimitsOf(linePresetOf(scriptOfText(a.text) ?? scriptOfText(b.text) ?? opts.fallback));

/**
 * Whether two neighbouring cues are fragments of one utterance that can be shown together.
 * Only cues with the same text style (no markup on either side), a gap no larger than `gapMs`,
 * a combined duration within the 7 s ceiling, and a combined text that still fits the line limits.
 */
function canMerge(a: Tracked, b: Tracked, opts: ResolvedOptions): boolean {
  if (b.start < a.end) return false; // an overlap is a timing problem, not a fragment
  // A cue with no display time is not half of a sentence: it cannot be shown at all, so the user has to
  // see it as it is (with its error) instead of finding its words folded into the next cue.
  if (a.end <= a.start || b.end <= b.start) return false;
  if (b.start - a.end > opts.mergeGapMs) return false;
  if (b.end - a.start > MAX_MERGED_MS) return false;
  // A cue whose time had to be invented is not a fragment of its neighbour: joining them would put
  // two unrelated lines in one cue and hide the repair.
  if (a.repaired || b.repaired) return false;
  if (hasMarkup(a.text) || hasMarkup(b.text)) return false;
  // Who is speaking: a dialogue hyphen (`-Hello?` / `-In a minute.`) or a VTT voice tag names the speaker,
  // so those cues are never one utterance. Merging them would put two people's lines in one cue or drop
  // the `<v Ann>` name; two cues of the same speaker are left alone as well, because nothing marks them
  // as one sentence and the merge would still rewrite what the speaker label applies to.
  if (hasDialogueDash(a.text) || hasDialogueDash(b.text)) return false;
  // A capitalised speaker label on the first line (`ANN: ...`) names who speaks for that cue only;
  // it is a label, not part of the sentence, so merging would put two speakers (or the same name twice)
  // in one cue. The label is never removed from the text.
  if (speakerLabelOf(a.text) !== null || speakerLabelOf(b.text) !== null) return false;
  if (voicesOf(a.text).length || voicesOf(b.text).length) return false;
  // Fragments of one sentence are written in one script. Two cues in different scripts are two different
  // texts, whatever their width: an English fragment is never forced into a Japanese cue or the reverse.
  const scriptA = scriptOfText(a.text);
  const scriptB = scriptOfText(b.text);
  if (scriptA && scriptB && scriptA !== scriptB) return false;
  // Under Auto each script has its own characters per line, so the pair is judged by theirs.
  const limits = opts.limits ?? lineLimitsOf(linePresetOf(scriptA ?? scriptB ?? opts.fallback));
  const joined = joinFragments(a.text, b.text);
  if (visibleLength(joined) <= limits.maxChars) return true;
  // Too long for one line: two lines are allowed when each of them fits.
  const lines = [...a.text.split('\n'), ...b.text.split('\n')].map((l) => l.trim()).filter((l) => l !== '');
  return lines.length <= limits.maxLines && lines.every((l) => visibleLength(l) <= limits.maxChars);
}

/** Merge neighbouring fragments in time order, growing a cue until the next one no longer fits. */
function mergeFragments(cues: Tracked[], opts: ResolvedOptions): { cues: Tracked[]; merged: number } {
  const out: Tracked[] = [];
  let merged = 0;
  for (const cue of cues) {
    const prev = out[out.length - 1];
    if (prev && canMerge(prev, cue, opts)) {
      const limits = mergeLimits(prev, cue, opts);
      const oneLine = joinFragments(prev.text, cue.text);
      const lines = [...prev.text.split('\n'), ...cue.text.split('\n')].map((l) => l.trim()).filter((l) => l !== '');
      prev.text = visibleLength(oneLine) <= limits.maxChars ? oneLine : lines.join('\n');
      prev.end = cue.end;
      prev.srcEnd = cue.srcEnd;
      merged++;
    } else {
      out.push({ ...cue });
    }
  }
  return { cues: out, merged };
}

/** Put VTT NOTE/STYLE/REGION blocks back where they were, counted in surviving cues. */
function remapBlocks(blocks: VttBlock[], cues: Tracked[]): VttBlock[] {
  if (!blocks.length) return blocks;
  return blocks.map((b) => ({ ...b, beforeCue: cues.filter((c) => c.srcEnd < b.beforeCue).length }));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function runPreflight(doc: SubtitleDoc, opts: PreflightOptions): PreflightResult {
  const notes: Msg[] = [];
  const counts: PreflightCounts = {
    tagsRemoved: 0,
    vttTagsRemoved: 0,
    spacesFixed: 0,
    emptyRemoved: 0,
    rollingMerged: 0,
    invalidFixed: 0,
    invalidUnfixable: 0,
    overlapsFixed: 0,
    overlapsUnfixable: 0,
    reordered: false,
    fragmentsMerged: 0,
  };
  // Auto: the line limits and the CPS ceiling are read from each cue's own script, so an English cue keeps
  // 42 characters and 20 CPS even when the file also holds a Japanese line. The detection here is the
  // file overview the page shows (dominant script, every script present, mixed) and the fallback for cues
  // without letters; it is never used as one ruler for every cue.
  const detection = opts.limits === null || opts.cps === null ? detectSubtitleScript(doc.cues) : null;
  const eff: ResolvedOptions = { ...opts, fallback: detection?.script ?? 'en' };
  const auto: PreflightAuto | null = detection
    ? {
        ...detection,
        limits: opts.limits ?? lineLimitsOf(detection.line),
        cpsLimit: opts.cps ?? cpsLimitOf(detection.cps),
      }
    : null;
  // A literal `<v Ann>` or `<c.x>` in an SRT source is markup to the clean step and is removed as a tag,
  // so the name inside it does not reach the file. Note which cues, instead of claiming no text is lost.
  const vttTagCounts = new Map<number, number>();
  if (doc.format === 'srt' && eff.clean) {
    doc.cues.forEach((c, i) => {
      const n = literalVttTags(c.text);
      if (n) {
        vttTagCounts.set(i, n);
        counts.vttTagsRemoved += n;
      }
    });
  }
  const removed: { src: number; reason: 'empty' | 'rolling' }[] = [];
  let cues: Tracked[] = doc.cues.map((c, i) => ({ ...c, src: i, srcEnd: i }));

  /* 2. Safe clean + YouTube rolling merge, with the source cue of every surviving cue kept. */
  if (eff.clean) {
    const r = cleanSubtitles(
      { ...doc, cues: cues.map(stripTracking) },
      { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true, renumber: false },
      // A VTT file is written back as VTT, where `<v Ann>` is who is speaking, not markup to remove.
      doc.format === 'vtt',
    );
    for (const ch of r.changes) {
      if (ch.after !== null) continue;
      const reason = ch.reason === 'rolling' ? 'rolling' : 'empty';
      removed.push({ src: ch.index, reason });
    }
    const gone = new Set(removed.map((x) => x.src));
    const srcOf: number[] = [];
    for (let i = 0; i < doc.cues.length; i++) if (!gone.has(i)) srcOf.push(i);
    cues = (r.doc.cues as Tracked[]).map((c, k) => ({
      ...c,
      src: srcOf[k] ?? k,
      srcEnd: srcOf[k] ?? k,
    }));
    counts.tagsRemoved = r.counts.tags;
    counts.spacesFixed = r.counts.spaces;
    counts.emptyRemoved = r.counts.empty;
    counts.rollingMerged = r.counts.rolling;
  }

  /* 3. Timing repair: a cue that ends before it starts, and overlaps, are display errors. */
  if (eff.repairTiming && cues.length) {
    const before = cues;
    const r = applyTiming(
      { ...doc, cues: before.map(stripTracking) },
      { fixInvalid: true, fixOverlaps: true, gapMs: 1 },
    );
    cues = r.doc.cues.map((c, i) => ({
      ...c,
      src: before[r.sourceIndex[i]].src,
      srcEnd: before[r.sourceIndex[i]].srcEnd,
      repaired: before[r.sourceIndex[i]].repaired || !!(r.changed[i]?.start || r.changed[i]?.end),
    }));
    counts.invalidFixed = r.changes.invalidFixed;
    counts.invalidUnfixable = r.changes.invalidUnfixable;
    counts.overlapsFixed = r.changes.overlapsFixed;
    counts.overlapsUnfixable = r.changes.overlapsUnfixable;
    counts.reordered = r.changes.reordered;
  }

  /* 4. Fragment merge: one utterance broken across cues is shown as one cue. */
  if (eff.merge && cues.length) {
    const r = mergeFragments(cues, eff);
    cues = r.cues;
    counts.fragmentsMerged = r.merged;
  }

  /* 5. Line width and CPS on the cues the user will see after repair and merge. */
  const checkedDoc: SubtitleDoc = { ...doc, cues: cues.map(stripTracking), blocks: [] };
  const issues: PreflightIssue[] = [];
  const statsByCue: PreflightCueStat[] = [];
  const playerRisks: number[] = [];
  const srtVttTagCues: number[] = [];
  let cpsMax = 0;
  let cpsOver = 0;
  let zeroDuration = 0;

  const lineReport = checkLines(checkedDoc, (c) => limitsForText(c.text, eff));
  for (const is of lineReport.issues) {
    const cue = cues[is.cue];
    if (!cue) continue;
    issues.push({
      severity: 'suggestion',
      code: is.kind === 'chars' ? 'pf.lineChars' : 'pf.lineLines',
      params: { line: is.lineNo ?? 1, len: is.length, max: is.limit },
      cue: is.cue,
      line: cue.line,
    });
  }

  cues.forEach((c, i) => {
    const ms = c.end - c.start;
    const cpsLimit = cpsForText(c.text, eff);
    const chars = cpsChars(c.text);
    const lines = stripTags(c.text).text.split('\n');
    const stat: PreflightCueStat = {
      ms,
      chars,
      cps: null,
      lines: lines.length,
      maxLineChars: lines.reduce((n, l) => Math.max(n, Array.from(l).length), 0),
    };
    statsByCue.push(stat);
    const next = cues[i + 1];
    if (c.text.trim() === '') {
      issues.push({ severity: 'error', code: 'pf.noText', params: {}, cue: i, line: c.line });
    }
    if (ms <= 0) {
      // Zero or negative display time: CPS is undefined, so it is reported on its own.
      zeroDuration++;
      issues.push({ severity: 'error', code: 'pf.zeroDuration', params: { ms }, cue: i, line: c.line });
      // Repair could only have helped if the cue had room before the next one: with the next cue starting
      // at the same time there is no such moment, so the cue is left as written instead of being stretched
      // over its neighbour.
      if (eff.repairTiming && next && next.start <= c.start) {
        issues.push({ severity: 'suggestion', code: 'pf.zeroSameStart', params: { next: i + 2 }, cue: i, line: c.line });
      }
    } else {
      const value = chars / (ms / 1000);
      stat.cps = value;
      if (value > cpsMax) cpsMax = value;
      if (cpsLimit > 0 && value > cpsLimit + 1e-9) {
        cpsOver++;
        issues.push({
          severity: 'suggestion',
          code: 'pf.cps',
          params: { value: round1(value), limit: cpsLimit, chars, seconds: round1(ms / 1000) },
          cue: i,
          line: c.line,
        });
      }
      if (ms < MIN_CUE_MS) issues.push({ severity: 'suggestion', code: 'pf.short', params: { ms }, cue: i, line: c.line });
      else if (ms > MAX_MERGED_MS) issues.push({ severity: 'suggestion', code: 'pf.long', params: { ms }, cue: i, line: c.line });
    }
    // SRT is written back as SRT, and SRT has no way to escape `<` or `-->`: say what a player may do with it.
    if (doc.format === 'srt' && srtPlayerRisk(c.text)) {
      playerRisks.push(i);
      issues.push({ severity: 'suggestion', code: 'pf.srtTagRisk', params: {}, cue: i, line: c.line });
    }
    // `<v Ann>` / `<lang>` / `<c.x>` in an SRT source: the clean step removed them as tags, so the name
    // inside is missing from the file. Said per cue, with a count, rather than as "no text is removed".
    if (vttTagCounts.size) {
      let n = 0;
      for (let s = c.src; s <= c.srcEnd; s++) n += vttTagCounts.get(s) ?? 0;
      if (n) {
        srtVttTagCues.push(i);
        issues.push({ severity: 'suggestion', code: 'pf.srtVttTag', params: { count: n }, cue: i, line: c.line });
      }
    }
    if (next && next.start < c.end) {
      issues.push({ severity: 'error', code: 'pf.overlap', params: { next: i + 2, ms: c.end - next.start }, cue: i, line: c.line });
    }
  });
  issues.sort((a, b) => (a.severity === b.severity ? a.cue - b.cue : a.severity === 'error' ? -1 : 1));

  /* 6. Optional Shorts/CJK split. Its times are estimated from text length, always. */
  let finalCues: Tracked[] = cues;
  let reflow: PreflightResult['reflow'];
  if (eff.reflow && cues.length) {
    const r = reflowSubtitles(checkedDoc, eff.reflow);
    finalCues = r.doc.cues.map((c, i) => {
      const from = cues[r.chunks[i]?.sourceCue ?? 0] ?? cues[0];
      return { ...c, src: from.src, srcEnd: from.srcEnd };
    });
    reflow = { stats: r.stats, notes: r.notes };
    notes.push(...r.notes);
    notes.push({ code: 'pf.note.split', params: { cues: cues.length, captions: finalCues.length } });
    if (doc.blocks.length) notes.push({ code: 'pf.note.blocks', params: { count: doc.blocks.length } });
    const settings = cues.filter((c) => c.settings).length;
    if (settings) notes.push({ code: 'pf.note.settings', params: { count: settings } });
  }

  /* 7. The file that will be downloaded. */
  const outDoc: SubtitleDoc = {
    ...doc,
    cues: finalCues.map(stripTracking),
    blocks: eff.reflow ? [] : remapBlocks(doc.blocks, cues),
  };
  const output = eff.reflow
    ? doc.format === 'vtt'
      ? writeVtt(outDoc)
      : serialize(outDoc, 'srt', { renumber: true })
    : doc.format === 'vtt'
      ? serialize(outDoc, 'vtt', { renumber: true, escape: true })
      : serialize(outDoc, 'srt', { renumber: true });

  const add = (code: string, n: number) => {
    if (n) notes.push({ code, params: { count: n } });
  };
  add('pf.note.tags', counts.tagsRemoved);
  add('pf.note.spaces', counts.spacesFixed);
  add('pf.note.empty', counts.emptyRemoved);
  add('note.rolling', counts.rollingMerged);
  add('pf.note.invalid', counts.invalidFixed);
  add('pf.note.overlaps', counts.overlapsFixed);
  if (counts.reordered) notes.push({ code: 'pf.note.reordered' });
  add('pf.note.merged', counts.fragmentsMerged);

  const changes =
    counts.tagsRemoved +
    counts.spacesFixed +
    counts.emptyRemoved +
    counts.rollingMerged +
    counts.invalidFixed +
    counts.overlapsFixed +
    counts.fragmentsMerged +
    (eff.reflow ? Math.max(0, finalCues.length - cues.length) : 0);
  const errors = issues.filter((i) => i.severity === 'error').length;

  const ref = (c: Tracked): PreflightCueRef => ({
    start: c.start,
    end: c.end,
    text: c.text,
    line: c.line,
    src: c.src,
    srcEnd: c.srcEnd,
  });

  return {
    doc: outDoc,
    output,
    format: doc.format,
    checkedCues: cues.map(ref),
    finalCues: finalCues.map(ref),
    removed,
    issues,
    playerRisks,
    srtVttTagCues,
    auto,
    counts,
    statsByCue,
    reflow,
    notes,
    stats: {
      cuesIn: doc.cues.length,
      cuesOut: finalCues.length,
      errors,
      suggestions: issues.length - errors,
      changes,
      cpsMax: round1(cpsMax),
      cpsOver,
      zeroDuration,
    },
  };
}
