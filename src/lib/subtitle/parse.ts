import type { Cue, Eol, Format, ParseIssue, SubtitleDoc, VttBlock } from './types';
import { matchTiming } from './time';
import { looksLikeSbv, parseSbvLines } from './sbv';
import { looksLikeAss, parseAssLines } from './ass';

export interface ParseOptions {
  /** Force a format; otherwise detected from the content (and the file name as a hint). */
  format?: Format;
  fileName?: string;
}

export interface ParseResult {
  doc: SubtitleDoc;
  /** Set when no cue could be read at all. */
  fatal?: ParseIssue & { snippet?: string };
}

/** Detect line endings: CRLF if any CRLF is present, otherwise LF. */
export function detectEol(text: string): Eol {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

export function looksLikeVtt(text: string): boolean {
  return /^\uFEFF?WEBVTT(?:[ \t].*)?(?:\r?\n|\r|$)/.test(text);
}

/** Whether the text holds a real cue timing line (`00:00:01,000 --> 00:00:03,000`), not merely an arrow. */
export function hasCueTiming(text: string): boolean {
  return text.split(/\r\n?|\n/).some((l) => l.includes('-->') && matchTiming(l) !== null);
}

/** Detect the format from the content; the file extension is only a hint for content that could be either. */
export function detectFormat(text: string, fileName?: string): Format {
  if (looksLikeVtt(text)) return 'vtt';
  if (looksLikeAss(text)) return 'ass';
  if (looksLikeSbv(text)) return 'sbv';
  const ext = fileName ? /\.([^.]+)$/.exec(fileName)?.[1]?.toLowerCase() : undefined;
  if (ext === 'vtt') return 'vtt';
  // A file in the format its extension names is read as that format; only a real timing line says SRT.
  if (ext === 'sbv' && !hasCueTiming(text)) return 'sbv';
  if ((ext === 'ass' || ext === 'ssa') && !hasCueTiming(text)) return 'ass';
  return 'srt';
}

const BLOCK_RE = /^(STYLE|NOTE|REGION)(?:[ \t]|$)/;

/**
 * Tolerant subtitle parser (SRT and WebVTT here; SBV and ASS/SSA in sbv.ts / ass.ts).
 * - Strips a BOM, accepts CRLF / LF / CR, comma or dot decimals, VTT without hours.
 * - Recovers cues separated by a missing blank line (next timing line or "number + timing").
 * - Keeps VTT STYLE / NOTE / REGION blocks and cue settings.
 * - Skips unreadable blocks and reports their first line number.
 */
export function parseSubtitle(input: string, opts: ParseOptions = {}): ParseResult {
  const eol = detectEol(input);
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const format = opts.format ?? detectFormat(text, opts.fileName);
  const lines = text.split('\n');
  if (format === 'sbv' || format === 'ass') {
    const r = format === 'sbv' ? parseSbvLines(lines, eol) : parseAssLines(lines, eol);
    if (r.doc.cues.length === 0) {
      const bad = r.firstBad ?? { line: 1, text: lines.find((l) => l.trim()) ?? '' };
      return { doc: r.doc, fatal: { code: 'no_cues', line: bad.line, snippet: bad.text.slice(0, 120) } };
    }
    return { doc: r.doc };
  }
  const cues: Cue[] = [];
  const blocks: VttBlock[] = [];
  const skipped: ParseIssue[] = [];
  const repaired: ParseIssue[] = [];
  let header: string | undefined;
  let firstBad: { line: number; text: string } | undefined;

  let i = 0;
  const n = lines.length;
  const isBlank = (k: number) => k >= n || lines[k].trim() === '';
  const isTimingAt = (k: number) => k < n && lines[k].includes('-->') && matchTiming(lines[k]) !== null;
  /**
   * WebVTT ends a cue only at an empty line; a line of spaces is cue text. YouTube auto-captions
   * start each cue with a " " line, so treating it as blank lost the first sentence of every file.
   * Keep such a line when real text follows that is not the start of the next cue.
   */
  const keepsSpaceLine = (k: number) =>
    format === 'vtt' && k + 1 < n && lines[k] !== '' && lines[k].trim() === '' &&
    lines[k + 1].trim() !== '' && !isTimingAt(k + 1) && !isTimingAt(k + 2);

  // WEBVTT header (and any header lines up to the first blank line)
  if (n > 0 && /^WEBVTT(?:[ \t]|$)/.test(lines[0])) {
    const h: string[] = [lines[0].slice(6).trim()];
    i = 1;
    while (i < n && !isBlank(i) && !isTimingAt(i) && !isTimingAt(i + 1)) {
      h.push(lines[i]);
      i++;
    }
    // Keep an empty first entry so "WEBVTT\nKind: captions" is written back on two lines, not as "WEBVTT Kind: captions".
    header = h.length === 1 ? h[0] : h.join('\n');
  }

  const skipBlock = (start: number, reason: string) => {
    if (!firstBad) firstBad = { line: start + 1, text: lines[start] };
    skipped.push({ line: start + 1, code: reason });
    let k = start;
    while (k < n && !isBlank(k)) {
      // Stop early if a recoverable cue starts inside the junk.
      if (k > start && (isTimingAt(k) || (isTimingAt(k + 1) && lines[k].trim() !== ''))) break;
      k++;
    }
    return k;
  };

  while (i < n) {
    if (isBlank(i)) {
      i++;
      continue;
    }
    const line = lines[i];

    // VTT blocks
    if (format === 'vtt' && BLOCK_RE.test(line) && !line.includes('-->')) {
      const kind = BLOCK_RE.exec(line)![1] as VttBlock['kind'];
      const content: string[] = [line];
      i++;
      while (i < n && !isBlank(i)) {
        content.push(lines[i]);
        i++;
      }
      blocks.push({ kind, content: content.join('\n'), beforeCue: cues.length });
      continue;
    }

    let id: string | undefined;
    let tLine = i;
    if (!isTimingAt(i)) {
      if (isTimingAt(i + 1)) {
        id = line.trim();
        tLine = i + 1;
      } else {
        // "61" followed by a broken "00:01:21,1000 -->" line is a cue with bad timing, not stray text.
        const reason = line.includes('-->') || (i + 1 < n && lines[i + 1].includes('-->')) ? 'bad_timing' : 'not_a_cue';
        i = skipBlock(i, reason);
        continue;
      }
    }

    const t = matchTiming(lines[tLine])!;
    if (!t.valid) {
      i = skipBlock(tLine, 'bad_timing');
      continue;
    }
    if (t.carried) repaired.push({ line: tLine + 1, code: 'time_carry' });
    const textLines: string[] = [];
    let k = tLine + 1;
    while (k < n && (!isBlank(k) || keepsSpaceLine(k))) {
      // Missing blank line: the next cue starts here.
      if (isTimingAt(k)) break;
      if (isTimingAt(k + 1) && /^\d+$/.test(lines[k].trim()) && textLines.length > 0) break;
      textLines.push(lines[k]);
      k++;
    }
    const cue: Cue = { start: t.start, end: t.end, text: textLines.join('\n'), line: tLine + 1 };
    if (id !== undefined) cue.id = id;
    if (t.settings) cue.settings = t.settings;
    cues.push(cue);
    i = k;
  }

  const doc: SubtitleDoc = { format, cues, blocks, eol, skipped, repaired };
  if (header !== undefined) doc.header = header;
  if (cues.length === 0) {
    const bad = firstBad ?? { line: 1, text: lines[0] ?? '' };
    return { doc, fatal: { code: 'no_cues', line: bad.line, snippet: bad.text.slice(0, 120) } };
  }
  return { doc };
}
