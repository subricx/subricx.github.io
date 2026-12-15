/** YouTube SubViewer (.sbv): "0:00:01.000,0:00:03.000" timing lines, text below, blank line between cues. */
import type { Cue, ParseIssue, SubtitleDoc } from './types';
import { carryState } from './time';

const T = String.raw`(\d{1,3}):(\d{1,2}):(\d{1,2})(?:[.,](1000|\d{1,3}))?`;
export const SBV_TIMING_RE = new RegExp(`^\\s*${T}\\s*,\\s*${T}\\s*$`);

const ms = (h: string, m: string, s: string, f?: string) => ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + (f ? Number(f.padEnd(3, '0')) : 0);

export function matchSbvTiming(line: string): { start: number; end: number; valid: boolean; carried: boolean } | null {
  const m = SBV_TIMING_RE.exec(line);
  if (!m) return null;
  const a = carryState(m[2], m[3], m[4]);
  const b = carryState(m[6], m[7], m[8]);
  const valid = a.valid && b.valid;
  return {
    start: ms(m[1], m[2], m[3], m[4]),
    end: ms(m[5], m[6], m[7], m[8]),
    valid,
    carried: valid && (a.carried || b.carried),
  };
}

/**
 * True when the first non-blank line is an SBV timing line. A `-->` further down is a sign of SRT only
 * when it is on a timing line: `>> Ann: hello --> world` is caption text, and reading it as SRT would
 * refuse a perfectly good SBV file.
 */
export function looksLikeSbv(text: string): boolean {
  const first = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).find((l) => l.trim() !== '');
  return !!first && SBV_TIMING_RE.test(first);
}

/** Format milliseconds as H:MM:SS.mmm (hours not padded, as YouTube writes them). */
export function formatSbvTime(v: number): string {
  const t = Math.max(0, Math.round(v));
  const h = Math.floor(t / 3600000);
  const m = Math.floor((t % 3600000) / 60000);
  const s = Math.floor((t % 60000) / 1000);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(t % 1000).padStart(3, '0')}`;
}

/** Tolerant SBV parser: CRLF/LF/CR, comma or dot decimals, missing blank lines; unreadable blocks are skipped. */
export function parseSbvLines(lines: string[], eol: SubtitleDoc['eol']): { doc: SubtitleDoc; firstBad?: { line: number; text: string } } {
  const cues: Cue[] = [];
  const skipped: ParseIssue[] = [];
  const repaired: ParseIssue[] = [];
  let firstBad: { line: number; text: string } | undefined;
  const n = lines.length;
  let i = 0;
  while (i < n) {
    const line = lines[i];
    if (line.trim() === '') {
      i++;
      continue;
    }
    const t = matchSbvTiming(line);
    if (!t || !t.valid) {
      if (!firstBad) firstBad = { line: i + 1, text: line };
      skipped.push({ line: i + 1, code: t ? 'bad_timing' : 'not_a_cue' });
      i++;
      while (i < n && lines[i].trim() !== '' && !matchSbvTiming(lines[i])) i++;
      continue;
    }
    const text: string[] = [];
    let k = i + 1;
    while (k < n && lines[k].trim() !== '' && !matchSbvTiming(lines[k])) {
      text.push(lines[k]);
      k++;
    }
    if (t.carried) repaired.push({ line: i + 1, code: 'time_carry' });
    cues.push({ start: t.start, end: t.end, text: text.join('\n'), line: i + 1 });
    i = k;
  }
  return { doc: { format: 'sbv', cues, blocks: [], eol, skipped, repaired }, firstBad };
}
