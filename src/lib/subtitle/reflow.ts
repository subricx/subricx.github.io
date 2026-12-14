import type { Cue, Msg, SubtitleDoc } from './types';
import { formatTime } from './time';

/**
 * Shorts caption reflow: split every cue into short captions for vertical video, and share the
 * cue's own time window between the pieces by their length.
 *
 * The times are an estimate: we know when the original cue starts and ends, not when each word is
 * spoken. The text is never reordered and never dropped (formatting tags are removed and reported).
 */
export interface ReflowOptions {
  /** Maximum tokens per caption: a word in space-separated scripts, one character in CJK. */
  maxWords: number;
  /** Maximum characters per caption; 0 means no limit. */
  maxChars: number;
  /** Remove sentence-final punctuation from caption ends. Off by default. */
  stripEndPunctuation?: boolean;
}

export interface ReflowToken {
  text: string;
  /** Characters in the token, used as its share of the cue's duration. */
  chars: number;
  /** Whether whitespace came before this token in the source. */
  spaceBefore: boolean;
  /** Whether the token ends with punctuation, a natural place to break. */
  endsPunct: boolean;
}

export interface ReflowChunk {
  start: number;
  end: number;
  text: string;
  /** 0-based index of the source cue. */
  sourceCue: number;
  /** 1-based line of the source cue's timing line. */
  line: number;
}

export interface ReflowStats {
  cuesIn: number;
  cuesOut: number;
  /** Cues whose pieces were merged because the cue is too short to hold them all. */
  cuesSqueezed: number;
  /** Cues with no text left after removing formatting. */
  cuesEmpty: number;
  /** Formatting tags removed (they are not text). */
  tagsRemoved: number;
  /** Sentence-final punctuation marks removed by the optional setting. */
  punctuationRemoved: number;
  /** Pieces moved later because the source cues overlapped. */
  overlapAdjusted: number;
  /** Cues whose end was not after their start. */
  invalidDuration: number;
}

export interface ReflowResult {
  doc: SubtitleDoc;
  chunks: ReflowChunk[];
  stats: ReflowStats;
  notes: Msg[];
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const PUNCT = /[\p{P}\p{S}]/u;
/** Characters that end a caption naturally. A break after one of these is preferred. */
const END_PUNCT = /[.,!?;:，。！？；：、…·"”’)\]}）】》」』]/u;
const SENTENCE_END = /[.!?…。！？]+$/u;

/**
 * Split text into user-perceived characters. Intl.Segmenter is used when the browser has it;
 * the fallback keeps surrogate pairs, combining marks, ZWJ emoji and flags together, so an
 * emoji is never cut in half when CJK text is split by character.
 */
export function splitGraphemes(text: string): string[] {
  const Seg = (Intl as unknown as { Segmenter?: new (locale?: string, opts?: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
  if (Seg) {
    try {
      return [...new Seg(undefined, { granularity: 'grapheme' }).segment(text)].map((x) => x.segment);
    } catch {
      /* fall through */
    }
  }
  return fallbackGraphemes(text);
}

const MARK = /\p{M}/u;
const VS = /[\uFE00-\uFE0F]|[\u{E0100}-\u{E01EF}]/u;
const SKIN = /[\u{1F3FB}-\u{1F3FF}]/u;
const REGIONAL = /[\u{1F1E6}-\u{1F1FF}]/u;

/** Conservative grapheme split for browsers without Intl.Segmenter. */
export function fallbackGraphemes(text: string): string[] {
  const cps = Array.from(text);
  const out: string[] = [];
  let i = 0;
  while (i < cps.length) {
    let g = cps[i++];
    if (REGIONAL.test(g) && i < cps.length && REGIONAL.test(cps[i])) {
      out.push(g + cps[i++]);
      continue;
    }
    while (i < cps.length) {
      const c = cps[i];
      if (MARK.test(c) || VS.test(c) || SKIN.test(c)) {
        g += c;
        i++;
        continue;
      }
      if (c === '\u200D' && i + 1 < cps.length) {
        g += c + cps[i + 1];
        i += 2;
        continue;
      }
      break;
    }
    out.push(g);
  }
  return out;
}

/**
 * Subtitle markup that carries no words. Only tags a subtitle format actually defines are matched,
 * so a literal `<` in the text (`a<b and c>d`, `price <$5 and >$10`, `1 < 2 and 3 > 2`) is kept.
 * A `<` followed by an unknown name, a space or nothing is text, not a tag.
 */
const SUBTITLE_TAG = new RegExp(
  [
    // <i> <b> <u> <c.class> <ruby> <rt>, and their closers
    String.raw`<\/?(?:i|b|u|c|ruby|rt)(?:\.[\w-]+)*>`,
    // <font color="…" face="…" size="…">; attributes must look like attributes
    String.raw`<\/?font(?:\s+(?:color|face|size)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s<>"']+))*\s*>`,
    // <v Speaker>, <v.loud Speaker> and the closer
    String.raw`<v(?:\.[\w-]+)*(?:\s[^<>]*)?>|<\/v>`,
    // <lang en> and the closer
    String.raw`<lang(?:\.[\w-]+)*\s+[\w-]{2,10}>|<\/lang>`,
    // <br>, <br/>, </br>
    String.raw`<\/?br\s*\/?>`,
    // WebVTT word timing: <00:00:01.000> or <00:01.000>
    String.raw`<\d{1,3}:\d{2}(?::\d{2})?[.,]\d{3}>`,
    // ASS/SSA override code: {\an8}, {\pos(…)}
    String.raw`\{\\[^}]*\}`,
  ].join('|'),
  'gi',
);

/**
 * Remove subtitle markup (<i>, <font …>, {\an8}, VTT word-timing tags) and count it.
 * Opening tags are counted once, so `<i>x</i>` reports one tag, not two. Anything that is not a
 * known subtitle tag stays in the text.
 */
export function stripMarkup(text: string): { text: string; removed: number } {
  let removed = 0;
  const out = text.replace(SUBTITLE_TAG, (m) => {
    if (!m.startsWith('</')) removed++;
    // A space keeps "Hello<b>world</b>" from becoming "Helloworld".
    return ' ';
  });
  return { text: out, removed };
}

/**
 * A tag WebVTT itself understands, kept as it is when the text is escaped. It is as strict as the
 * stripper above, so text such as `<b and c>` stays text instead of becoming a broken tag.
 */
const VTT_KEPT_TAG = new RegExp(
  [
    String.raw`<\/?(?:i|b|u|c|ruby|rt)(?:\.[\w-]+)*>`,
    String.raw`<v(?:\.[\w-]+)*(?:\s[^<>]*)?>|<\/v>`,
    String.raw`<lang(?:\.[\w-]+)*\s+[\w-]{2,10}>|<\/lang>`,
  ].join('|'),
  'gi',
);

const escapeText = (s: string) =>
  s
    // A character reference such as &amp; or &#38; is already text: it is not escaped again.
    .replace(/&(?!(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});)/g, '&amp;')
    // `-->` would end the cue, so its `>` is escaped with every other bare one.
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Cue text made safe for WebVTT: bare `&`, `<` and `>` (including the `>` of `-->`) are escaped,
 * an entity that is already written stays as it is, and a tag WebVTT knows is left alone.
 * The reflow output has no tags left, so in practice every angle bracket here is text.
 */
export function escapeVttText(text: string): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(VTT_KEPT_TAG)) {
    out += escapeText(text.slice(last, m.index));
    out += m[0];
    last = m.index + m[0].length;
  }
  return out + escapeText(text.slice(last));
}

/** Write reflowed cues as WebVTT with escaped text (no shared serialiser needed). */
export function writeVtt(doc: SubtitleDoc): string {
  const cues = doc.cues.map((c) => `${formatTime(c.start, '.')} --> ${formatTime(c.end, '.')}\n${escapeVttText(c.text)}`);
  const text = `WEBVTT\n\n${cues.join('\n\n')}\n`;
  return doc.eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
}

/**
 * Split cue text into tokens without losing anything.
 * Space-separated scripts give one token per word; CJK gives one token per character, with
 * punctuation attached to the token before it so a caption never starts with "，".
 */
export function tokenize(text: string): { tokens: ReflowToken[]; removed: number } {
  const { text: plain, removed } = stripMarkup(text);
  const chars = splitGraphemes(plain);
  const tokens: ReflowToken[] = [];
  let space = false;
  let prefix = '';
  let prefixSpace = false;

  const push = (s: string, spaceBefore: boolean) => {
    const all = splitGraphemes(s);
    if (!all.length) return;
    tokens.push({ text: s, chars: all.length, spaceBefore, endsPunct: END_PUNCT.test(all[all.length - 1]) });
  };

  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      space = true;
      i++;
      continue;
    }
    if (CJK.test(ch)) {
      if (PUNCT.test(ch) && tokens.length) {
        // Punctuation belongs to the character before it.
        const prev = tokens[tokens.length - 1];
        prev.text += ch;
        prev.chars += 1;
        prev.endsPunct = true;
      } else {
        push(prefix + ch, prefix ? prefixSpace : space);
        prefix = '';
      }
      space = false;
      i++;
      continue;
    }
    // A run of Latin letters, digits and the punctuation inside them.
    let j = i;
    while (j < chars.length && !/\s/.test(chars[j]) && !CJK.test(chars[j])) j++;
    const run = chars.slice(i, j).join('');
    const runChars = chars.slice(i, j);
    const allPunct = runChars.every((c) => PUNCT.test(c));
    if (allPunct && tokens.length && END_PUNCT.test(runChars[runChars.length - 1])) {
      const prev = tokens[tokens.length - 1];
      prev.text += run;
      prev.chars += runChars.length;
      prev.endsPunct = true;
    } else if (allPunct) {
      // An opening quote or bracket stays with the word that follows; a mark that stands alone
      // between spaces (such as "&") is a token of its own, so the space after it survives.
      if (j < chars.length && /\s/.test(chars[j])) push(run, space);
      else {
        if (!prefix) prefixSpace = space;
        prefix += run;
      }
    } else {
      push(prefix + run, prefix ? prefixSpace : space);
      prefix = '';
    }
    space = false;
    i = j;
  }
  if (prefix) push(prefix, prefixSpace);
  return { tokens, removed };
}

/** The text of a token list, keeping the source's word spacing. */
export function joinTokens(tokens: ReflowToken[]): string {
  let out = '';
  tokens.forEach((tk, k) => {
    if (k > 0 && tk.spaceBefore) out += ' ';
    out += tk.text;
  });
  return out;
}

const tokenChars = (tokens: ReflowToken[]) => tokens.reduce((n, tk) => n + tk.chars, 0);

/**
 * Group tokens into captions of at most `maxWords` tokens (and `maxChars` characters when set).
 * A break at punctuation is preferred when one falls in the second half of the allowed span,
 * so captions end where a reader would pause without becoming one word each.
 */
export function groupTokens(tokens: ReflowToken[], maxWords: number, maxChars: number): ReflowToken[][] {
  const words = Math.max(1, Math.floor(maxWords) || 1);
  const chars = Math.max(0, Math.floor(maxChars) || 0);
  const out: ReflowToken[][] = [];
  let i = 0;
  while (i < tokens.length) {
    let j = i;
    let used = 0;
    let boundary = -1;
    while (j < tokens.length) {
      const tk = tokens[j];
      const add = tk.chars + (j > i && tk.spaceBefore ? 1 : 0);
      if (j > i && (j - i + 1 > words || (chars > 0 && used + add > chars))) break;
      used += add;
      j++;
      if (tk.endsPunct) boundary = j;
    }
    // Only prefer a punctuation break that is not very early; otherwise take the full span.
    const half = i + Math.ceil((j - i) / 2);
    const end = boundary >= half ? boundary : j;
    out.push(tokens.slice(i, end));
    i = end;
  }
  return out;
}

/** Merge neighbouring groups until there are `target` of them, always merging the shortest pair. */
function mergeToCount(groups: ReflowToken[][], target: number): ReflowToken[][] {
  const out = groups.map((g) => [...g]);
  while (out.length > target) {
    let at = 0;
    let smallest = Infinity;
    for (let k = 0; k < out.length - 1; k++) {
      const size = tokenChars(out[k]) + tokenChars(out[k + 1]);
      if (size < smallest) {
        smallest = size;
        at = k;
      }
    }
    out.splice(at, 2, [...out[at], ...out[at + 1]]);
  }
  return out;
}

/**
 * Share [start, end] between captions: every caption gets 1 ms, the rest is split by weight,
 * and the last caption absorbs the leftover milliseconds, so the pieces end exactly at the cue end.
 * Callers pass no more captions than the cue has milliseconds.
 */
export function allocateTime(start: number, end: number, weights: number[]): { start: number; end: number }[] {
  const n = weights.length;
  if (!n) return [];
  const from = Math.max(0, Math.round(start));
  const to = Math.max(from, Math.round(end));
  const duration = to - from;
  const total = weights.reduce((a, b) => a + Math.max(1, b), 0);
  const extra = Math.max(0, duration - n);
  const exact = weights.map((w) => (extra * Math.max(1, w)) / total);
  const add = exact.map((v) => Math.floor(v));
  let left = extra - add.reduce((a, b) => a + b, 0);
  // Largest fractions first; ties go to the later caption, which is the one that takes the remainder.
  const order = exact.map((v, i) => ({ i, frac: v - Math.floor(v) })).sort((a, b) => b.frac - a.frac || b.i - a.i).map((x) => x.i);
  for (let k = 0; left > 0; k = (k + 1) % n, left--) add[order[k]]++;
  const out: { start: number; end: number }[] = [];
  let cursor = from;
  for (let k = 0; k < n; k++) {
    const piece = cursor + 1 + add[k];
    out.push({ start: cursor, end: piece });
    cursor = piece;
  }
  return out;
}

/** Split a subtitle document into short captions with estimated times. */
export function reflowSubtitles(doc: SubtitleDoc, options: ReflowOptions): ReflowResult {
  const stats: ReflowStats = {
    cuesIn: doc.cues.length,
    cuesOut: 0,
    cuesSqueezed: 0,
    cuesEmpty: 0,
    tagsRemoved: 0,
    punctuationRemoved: 0,
    overlapAdjusted: 0,
    invalidDuration: 0,
  };
  const chunks: ReflowChunk[] = [];
  const strip = options.stripEndPunctuation ?? false;

  doc.cues.forEach((cue: Cue, cueIndex) => {
    const { tokens, removed } = tokenize(cue.text);
    stats.tagsRemoved += removed;
    if (!tokens.length) {
      stats.cuesEmpty++;
      return;
    }
    const start = Math.max(0, Math.round(cue.start));
    const end = Math.round(cue.end);
    if (end <= start) stats.invalidDuration++;
    let groups = groupTokens(tokens, options.maxWords, options.maxChars);
    // Every caption needs at least 1 ms; a cue that is too short gets fewer captions.
    const room = Math.max(1, end - start);
    if (groups.length > room) {
      groups = mergeToCount(groups, room);
      stats.cuesSqueezed++;
    }
    const times = allocateTime(start, Math.max(end, start + 1), groups.map(tokenChars));
    groups.forEach((group, k) => {
      let text = joinTokens(group).trim();
      if (strip) {
        const trimmed = text.replace(SENTENCE_END, '');
        if (trimmed && trimmed !== text) {
          stats.punctuationRemoved += Array.from(text).length - Array.from(trimmed).length;
          text = trimmed;
        }
      }
      chunks.push({ start: times[k].start, end: times[k].end, text, sourceCue: cueIndex, line: cue.line });
    });
  });

  // Source cues that overlapped would make the output overlap too: move those pieces later.
  // A moved piece keeps its own length instead of collapsing to a fragment.
  let prevEnd = 0;
  for (const ch of chunks) {
    const length = Math.max(1, ch.end - ch.start);
    if (ch.start < prevEnd) {
      ch.start = prevEnd;
      stats.overlapAdjusted++;
    }
    if (ch.end <= ch.start) ch.end = ch.start + length;
    prevEnd = ch.end;
  }

  const outDoc: SubtitleDoc = {
    format: 'srt',
    cues: chunks.map((c) => ({ start: c.start, end: c.end, text: c.text, line: c.line })),
    blocks: [],
    eol: '\n',
    skipped: [],
  };
  stats.cuesOut = chunks.length;

  const notes: Msg[] = [];
  const add = (code: string, count: number) => {
    if (count) notes.push({ code, params: { count } });
  };
  add('note.reflow.squeezed', stats.cuesSqueezed);
  add('note.reflow.empty', stats.cuesEmpty);
  add('note.reflow.tags', stats.tagsRemoved);
  add('note.reflow.punct', stats.punctuationRemoved);
  add('note.reflow.overlap', stats.overlapAdjusted);
  add('note.reflow.invalid', stats.invalidDuration);
  return { doc: outDoc, chunks, stats, notes };
}
