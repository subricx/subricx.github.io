import type { Cue, SubtitleDoc } from './types';
import { replaceMarkup } from './markup';

export interface CleanOptions {
  removeTags: boolean;
  extraSpaces: boolean;
  removeEmpty: boolean;
  removeDuplicates: boolean;
  /**
   * YouTube auto-captions ("rolling" captions): drop the line repeated from the previous cue and the
   * short (≤50 ms, BRIDGE_MS) bridge cues between them. Only acts when the file shows that pattern (see detectRolling).
   */
  collapseRolling: boolean;
  renumber: boolean;
}

export const DEFAULT_CLEAN: CleanOptions = {
  removeTags: true,
  extraSpaces: true,
  removeEmpty: true,
  removeDuplicates: false,
  collapseRolling: true,
  renumber: true,
};

export interface CleanCounts {
  tags: number;
  spaces: number;
  empty: number;
  duplicates: number;
  /** Repeated rolling lines and bridge cues removed. */
  rolling: number;
  renumbered: number;
}

export interface CueChange {
  /** Index of the source cue. */
  index: number;
  before: string;
  /** null when the cue was removed. */
  after: string | null;
  reason?: 'empty' | 'duplicate' | 'rolling';
}

export interface CleanResult {
  doc: SubtitleDoc;
  counts: CleanCounts;
  changes: CueChange[];
}

/**
 * Remove tags. With keepBasic, plain <i>, <b>, <u> (and closers) stay. With keepVoice, `<v Ann>` and
 * `</v>` stay too. Text with bare angle brackets stays: which run is a tag is decided in markup.ts, so
 * `a<b and c>d`, `1 < 2`, `<u1>`, `<3>` and `<10:30>` are words rather than markup, while a real
 * word-level timestamp (`<00:00:03.500>`) is markup and is removed and counted.
 */
export function stripTags(text: string, keepBasic = false, keepVoice = false): { text: string; count: number } {
  let count = 0;
  const open: Array<{ name: string; kept: boolean }> = [];
  const out = replaceMarkup(text, (tag, token) => {
    if (!tag) {
      if (!token.startsWith('{')) return token; // text, not markup
      count++; // an ASS override
      return '';
    }
    if (tag.kind === 'wordTiming') {
      count++; // a WebVTT word-level timestamp carries no word
      return '';
    }
    if (tag.kind === 'break') {
      if (!tag.close) count++;
      // <br> is a line break, not nothing: joining the words on either side would invent a new word.
      return tag.close ? '' : '\n';
    }
    // Basic styling stays as it was written when asked, and only in its plain form (<i>, <B>, </i>).
    const kept = (keepBasic && tag.kind === 'basic' && !tag.classes && !tag.annotation) ||
      (keepVoice && tag.name === 'v' && tag.kind === 'vtt');
    if (tag.close) {
      // A closer only stays when its own opener stayed: keeping `</b>` after <b class="x"> was removed
      // would leave that text on screen.
      const at = open.map((o) => o.name).lastIndexOf(tag.name);
      const opened = at < 0 ? false : open.splice(at)[0].kept;
      if (opened && kept) return token;
      count++;
      return '';
    }
    open.push({ name: tag.name, kept });
    if (kept) return token;
    count++;
    return '';
  });
  return { text: out, count };
}

export function normalizeSpaces(text: string): { text: string; count: number } {
  let count = 0;
  const lines = text.split('\n').map((line) => {
    let l = line.replace(/[ \t\u00a0]{2,}/g, () => {
      count++;
      return ' ';
    });
    // A space before full-width Chinese/Japanese punctuation (or after an opening bracket) is never
    // intended ("之后 ，"); collapsing runs of spaces alone leaves it in. Written as two plain replacements
    // instead of one with lookbehind: Safari before 16.4 refuses to parse `(?<=…)` and then the whole script
    // fails to load, which takes every tool on the page down with it.
    l = l.replace(/[ \t\u00a0]+([，。！？；：、）」』】〉》])/g, (_m, punct: string) => {
      count++;
      return punct;
    });
    l = l.replace(/([（「『【《〈])[ \t\u00a0]+/g, (_m, bracket: string) => {
      count++;
      return bracket;
    });
    if (/^[ \t\u00a0]/.test(l)) count++;
    if (/[ \t\u00a0]$/.test(l)) count++;
    l = l.trim();
    return l;
  });
  const kept = lines.filter((l) => l !== '');
  // Blank lines inside a cue end the cue in SRT/VTT, so they are always removed.
  count += lines.length - kept.length;
  return { text: kept.join('\n'), count };
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** The speaker names a cue's VTT voice tags carry, so a rolling merge never joins two speakers. */
const voices = (text: string) =>
  [...text.matchAll(/<v(?:\.[\w-]+)*\s+([^<>]*)>/gi)].map((m) => m[1].trim().toLowerCase()).join('|');

/** Visible lines of a cue: tags removed, blank lines dropped, spaces collapsed. */
const visibleLines = (text: string) =>
  stripTags(text).text.split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).filter((l) => l !== '');

/** Cues this short that only repeat what is on screen are YouTube's rolling "bridge" cues. */
export const BRIDGE_MS = 50;

/**
 * True when the file looks like YouTube auto-captions: at least 3 cues, and in at least 30% of
 * them, the first visible line repeats the previous cue's last line. Ordinary subtitles almost never
 * do this, so the rolling clean-up is a no-op for them (and for repeated lyrics in separate cues).
 */
export function detectRolling(cues: Cue[]): boolean {
  if (cues.length < 3) return false;
  let hits = 0;
  let prevLast = '';
  for (const c of cues) {
    const lines = visibleLines(c.text);
    if (prevLast && lines.length && norm(lines[0]) === prevLast) hits++;
    if (lines.length) prevLast = norm(lines[lines.length - 1]);
  }
  return hits >= 3 && hits / cues.length >= 0.3;
}

/**
 * Some rolling caption files hold one line per cue, so the repeat is the whole cue (hello, hello, hello).
 * A line really said twice looks the same in two cues, so the file has to show the automatic-caption
 * signature before any whole cue is merged: the same line shown in three cues in a row or more. A speaker
 * repeating a word twice ("No." "No.", "it's worth it" twice) stays as written.
 */
export function hasSingleLineRuns(cues: Cue[]): boolean {
  let prev = '';
  let run = 0;
  for (const c of cues) {
    const lines = visibleLines(c.text);
    const key = lines.length === 1 ? norm(lines[0]) : '';
    run = key && key === prev ? run + 1 : key ? 1 : 0;
    if (run >= 3) return true;
    prev = key;
  }
  return false;
}

/**
 * Clean a document. `keepVoice` keeps WebVTT voice tags (`<v Ann>`, `</v>`) when tags are removed:
 * Preflight writes VTT back as VTT, where `<v Ann>` says who is speaking rather than being markup a
 * player hides. Off by default, so the Cleaner keeps removing them.
 */
export function cleanSubtitles(doc: SubtitleDoc, opts: CleanOptions, keepVoice = false): CleanResult {
  const counts: CleanCounts = { tags: 0, spaces: 0, empty: 0, duplicates: 0, rolling: 0, renumbered: 0 };
  const changes: CueChange[] = [];
  const out: Cue[] = [];
  const outSrc: number[] = [];
  const rolling = opts.collapseRolling && detectRolling(doc.cues);
  /** Rolling files whose cues hold one line each: only then is a whole repeated cue a repeat, not speech. */
  const singleLine = rolling && hasSingleLineRuns(doc.cues);
  /** Last visible line of the last cue kept (rolling mode). */
  let shown = '';

  doc.cues.forEach((c, i) => {
    let text = c.text;
    if (rolling) {
      const lines = visibleLines(text);
      if (lines.length === 0) {
        // Leave it to removeEmpty.
      } else if (c.end - c.start <= BRIDGE_MS && lines.every((l) => norm(l) === shown)) {
        counts.rolling++;
        changes.push({ index: i, before: c.text, after: null, reason: 'rolling' });
        return;
      } else if (singleLine && lines.length === 1 && norm(lines[0]) === shown && out.length &&
                 voices(out[out.length - 1].text) === voices(text)) {
        // The whole cue repeats the line already on screen (one-line rolling captions): keep what is shown
        // and drop the repeat. Guarded by hasSingleLineRuns, so a line said twice on purpose is never merged.
        const prev = out[out.length - 1];
        if (c.end > prev.end) prev.end = c.end;
        counts.rolling++;
        changes.push({ index: i, before: c.text, after: null, reason: 'rolling' });
        return;
      } else {
        // Drop the leading line that repeats what is already on screen; keep everything after it,
        // even if it happens to read the same (a word said twice is real speech).
        const raw = text.split('\n');
        const first = raw.findIndex((l) => stripTags(l).text.trim() !== '');
        if (lines.length > 1 && norm(lines[0]) === shown &&
            (!out.length || voices(out[out.length - 1].text) === voices(text))) {
          raw.splice(0, first + 1);
          text = raw.join('\n');
          counts.rolling++;
        }
        shown = norm(lines[lines.length - 1]);
      }
    }
    if (opts.removeTags) {
      const r = stripTags(text, true, keepVoice);
      text = r.text;
      counts.tags += r.count;
    }
    if (opts.extraSpaces) {
      const r = normalizeSpaces(text);
      text = r.text;
      counts.spaces += r.count;
    }
    if (opts.removeEmpty && stripTags(text).text.trim() === '') {
      counts.empty++;
      changes.push({ index: i, before: c.text, after: null, reason: 'empty' });
      return;
    }
    const prev = out[out.length - 1];
    // Some exporters write the bridge as the full two-line cue ("A\nB" for a few ms) and then "B" alone.
    // Once the repeated line is dropped the bridge and the next cue read the same: merge them as part of
    // the rolling repeat. Only a bridge of ≤50 ms (BRIDGE_MS) qualifies, so a line really said twice is never merged.
    if (rolling && prev && norm(prev.text) === norm(text) && norm(text) !== '' &&
        voices(prev.text) === voices(text) &&
        (prev.end - prev.start <= BRIDGE_MS || c.end - c.start <= BRIDGE_MS)) {
      counts.rolling++;
      if (c.end > prev.end) prev.end = c.end;
      changes.push({ index: i, before: c.text, after: null, reason: 'rolling' });
      return;
    }
    if (opts.removeDuplicates && prev && norm(prev.text) === norm(text) && norm(text) !== '') {
      counts.duplicates++;
      if (c.end > prev.end) prev.end = c.end;
      changes.push({ index: i, before: c.text, after: null, reason: 'duplicate' });
      return;
    }
    if (text !== c.text) changes.push({ index: i, before: c.text, after: text });
    out.push({ ...c, text });
    outSrc.push(i);
  });

  if (opts.renumber) {
    out.forEach((c, k) => {
      if (c.id !== undefined && /^\d+$/.test(c.id)) {
        if (c.id !== String(k + 1)) counts.renumbered++;
        c.id = String(k + 1);
      } else if (doc.format === 'srt' && c.id === undefined) {
        counts.renumbered++;
        c.id = String(k + 1);
      }
    });
  }
  changes.sort((a, b) => a.index - b.index);
  return { doc: { ...doc, cues: out }, counts, changes };
}
