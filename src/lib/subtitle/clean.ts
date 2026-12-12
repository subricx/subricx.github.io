import type { Cue, SubtitleDoc } from './types';

export interface CleanOptions {
  removeTags: boolean;
  extraSpaces: boolean;
  removeEmpty: boolean;
  removeDuplicates: boolean;
  renumber: boolean;
}

export const DEFAULT_CLEAN: CleanOptions = {
  removeTags: true,
  extraSpaces: true,
  removeEmpty: true,
  removeDuplicates: false,
  renumber: true,
};

export interface CleanCounts {
  tags: number;
  spaces: number;
  empty: number;
  duplicates: number;
  renumbered: number;
}

export interface CueChange {
  /** Index of the source cue. */
  index: number;
  before: string;
  /** null when the cue was removed. */
  after: string | null;
  reason?: 'empty' | 'duplicate';
}

export interface CleanResult {
  doc: SubtitleDoc;
  counts: CleanCounts;
  changes: CueChange[];
}

const TAG_RE = /<\/?[a-zA-Z][^<>]*>|<\d{1,3}:\d{2}(?::\d{2})?[.,]\d{3}>|\{\\[^{}]*\}/g;

/** Basic formatting that SRT and VTT players both render; kept by the cleaner. */
const BASIC_RE = /^<\/?[ibu]>$/i;

/** Remove tags. With keepBasic, plain <i>, <b>, <u> (and closers) stay. */
export function stripTags(text: string, keepBasic = false): { text: string; count: number } {
  let count = 0;
  const out = text.replace(TAG_RE, (m) => {
    if (keepBasic && BASIC_RE.test(m)) return m;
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

export function cleanSubtitles(doc: SubtitleDoc, opts: CleanOptions): CleanResult {
  const counts: CleanCounts = { tags: 0, spaces: 0, empty: 0, duplicates: 0, renumbered: 0 };
  const changes: CueChange[] = [];
  const out: Cue[] = [];
  const outSrc: number[] = [];

  doc.cues.forEach((c, i) => {
    let text = c.text;
    if (opts.removeTags) {
      const r = stripTags(text, true);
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
