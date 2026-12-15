import type { Format, Msg, ParseIssue, SubtitleDoc } from './types';
import { decodeBytes } from './encoding';
import { detectFormat, looksLikeVtt, parseSubtitle } from './parse';
import { convertDoc, outExt, serialize, type SrtStats } from './serialize';
import { applyTiming, type TimingChanges, type TimingOptions } from './timing';
import { cleanSubtitles, detectRolling, type CleanCounts, type CleanOptions } from './clean';
import { convertedName, extOf, suffixedName } from './files';
import { reflowSubtitles, writeVtt, type ReflowOptions, type ReflowStats } from './reflow';
import { runPreflight, type PreflightOptions, type PreflightResult } from './preflight';

export type Operation =
  | { kind: 'inspect'; /** Merge YouTube rolling-caption repeats first, as the timing fixer will. */ collapseRolling?: boolean }
  | { kind: 'convert'; to: Format; /** Expected input format; other formats are refused with err.mismatch. */ from?: Format }
  | { kind: 'timing'; options: TimingOptions }
  | { kind: 'clean'; options: CleanOptions }
  | { kind: 'reflow'; options: ReflowOptions; /** Output format: Shorts captions are written as SRT or VTT. */ format: 'srt' | 'vtt' }
  | { kind: 'preflight'; options: PreflightOptions }
  | {
      kind: 'batch';
      format: 'keep' | Format;
      shiftMs?: number;
      clean?: Omit<CleanOptions, 'renumber'> | null;
      renumber: boolean;
    };

export interface FileInput {
  name: string;
  bytes: Uint8Array;
}

export interface FileResult {
  name: string;
  ok: boolean;
  error?: Msg & { line?: number; snippet?: string };
  warnings: Msg[];
  /** Neutral notes (e.g. what VTT to SRT removed). */
  notes: Msg[];
  inFormat?: Format;
  original?: string;
  doc?: SubtitleDoc;
  outDoc?: SubtitleDoc;
  output?: string;
  outName?: string;
  outFormat?: Format;
  cueCount: number;
  srtStats?: SrtStats;
  timing?: { changes: TimingChanges; changed: Array<{ start: boolean; end: boolean }>; sourceIndex: number[] };
  clean?: { counts: CleanCounts; changes: Array<{ index: number; before: string; after: string | null; reason?: string }> };
  reflow?: { stats: ReflowStats; notes: Msg[] };
  preflight?: PreflightResult;
}

/** A valid timing line in the file's own format, shown in the "no subtitles found" message. */
export const TIMESTAMP_EXAMPLE: Record<Format, string> = {
  srt: '00:00:01,000 --> 00:00:03,000',
  vtt: '00:00:01.000 --> 00:00:03.000',
  sbv: '0:00:01.000,0:00:03.000',
  ass: 'Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,…',
};

function formatFromExt(ext: string): Format {
  return ext === 'vtt' ? 'vtt' : ext === 'sbv' ? 'sbv' : ext === 'ass' || ext === 'ssa' ? 'ass' : 'srt';
}

/** YouTube auto-captions repeat every line once (rolling captions); merge them when the file shows that pattern. */
function collapseYouTubeRolling(doc: SubtitleDoc, res: FileResult): SubtitleDoc {
  if (!detectRolling(doc.cues)) return doc;
  const c = cleanSubtitles(doc, { collapseRolling: true, removeTags: false, extraSpaces: false, removeEmpty: true, removeDuplicates: false, renumber: true });
  res.notes.push({ code: 'note.rolling', params: { count: c.counts.rolling } });
  // Word-timing tags (<00:00:01.168><c> word</c>) belong to the repeats just merged and would go stale
  // after a shift; the " " line YouTube puts before each cue is padding. Drop both, keep the words.
  const cues = c.doc.cues.map((q) => ({
    ...q,
    text: q.text
      .replace(/<\d{1,2}:\d{2}(?::\d{2})?\.\d{3}>/g, '')
      .replace(/<\/?c(?:\.[\w.-]+)?>/g, '')
      .split('\n')
      .filter((l) => l.trim() !== '')
      .join('\n'),
  }));
  return { ...c.doc, cues };
}

const lineList = (issues: ParseIssue[]) => {
  const shown = issues.slice(0, 5).map((s) => s.line).join(', ');
  return issues.length > 5 ? `${shown}…` : shown;
};

/** Skipped blocks, with the reason when they all share one. Skipped text is not in the output, so say so. */
export function skippedWarning(skipped: ParseIssue[]): Msg | null {
  if (!skipped.length) return null;
  const codes = new Set(skipped.map((s) => s.code));
  const only = codes.size === 1 ? [...codes][0] : '';
  const code = only === 'bad_timing' ? 'warn.skipped.timing' : only === 'not_a_cue' ? 'warn.skipped.text' : 'warn.skipped';
  return { code, params: { count: skipped.length, lines: lineList(skipped) } };
}

export function repairedWarning(repaired: ParseIssue[] | undefined): Msg | null {
  if (!repaired?.length) return null;
  return { code: 'warn.carry', params: { count: repaired.length, lines: lineList(repaired) } };
}

/** Cues whose times were carried and now end no later than they start: players skip them. (PR #8) */
export function carryZeroWarning(doc: SubtitleDoc): Msg | null {
  if (!doc.repaired?.length) return null;
  const carried = new Set(doc.repaired.map((r) => r.line));
  const bad: ParseIssue[] = doc.cues.filter((c) => carried.has(c.line) && c.end <= c.start).map((c) => ({ line: c.line, code: 'carry_zero' }));
  return bad.length ? { code: 'warn.carryZero', params: { count: bad.length, lines: lineList(bad) } } : null;
}

/** Cues that end before they start are skipped by players: never write them out without a word. (PR #11) */
export function endBeforeStartWarning(doc: SubtitleDoc | undefined): Msg | null {
  if (!doc) return null;
  const bad = doc.cues.filter((c) => c.end < c.start);
  if (!bad.length) return null;
  return { code: 'warn.endBeforeStart', params: { count: bad.length, lines: lineList(bad.map((c) => ({ line: c.line, code: 'end_before_start' }))) } };
}

/** ASS captions that are only a vector drawing have no text to carry over: say how many, and the cue count that follows. (PR #11) */
export function drawingCuesWarning(doc: SubtitleDoc, to: Format): Msg | null {
  const drawings = doc.format === 'ass' ? doc.ass?.drawings ?? 0 : 0;
  if (!drawings || to === 'ass') return null;
  return { code: 'warn.assDrawings', params: { count: drawings, kept: doc.cues.length, all: doc.cues.length + drawings } };
}

export function processFile(input: FileInput, op: Operation): FileResult {
  const res: FileResult = { name: input.name, ok: false, warnings: [], notes: [], cueCount: 0 };
  if (input.bytes.length === 0) {
    res.error = { code: 'err.empty', params: { name: input.name } };
    return res;
  }
  const dec = decodeBytes(input.bytes);
  if (dec.fallback) res.warnings.push({ code: 'warn.encoding' });
  if (dec.text.trim() === '' ) {
    res.error = { code: 'err.empty', params: { name: input.name } };
    return res;
  }
  if (/\u0000/.test(dec.text)) {
    res.error = { code: 'err.nocues', params: { line: 1, example: TIMESTAMP_EXAMPLE[formatFromExt(extOf(input.name))] }, line: 1, snippet: '' };
    return res;
  }
  res.original = dec.text;
  const isVtt = looksLikeVtt(dec.text);
  const ext = extOf(input.name);

  if (op.kind === 'convert') {
    const detected = detectFormat(dec.text, input.name);
    // Without an explicit source, SRT↔VTT pages expect the other of the pair.
    const from = op.from ?? (op.to === 'vtt' ? 'srt' : op.to === 'srt' ? 'vtt' : undefined);
    if ((from && detected !== from) || detected === op.to) {
      // A file already in the format this page writes is not an error in the file: say so plainly.
      res.error = detected === op.to
        ? { code: 'err.already', params: { format: detected.toUpperCase() } }
        : { code: 'err.mismatch', params: { detected, expected: from ?? '' } };
      res.inFormat = detected;
      return res;
    }
  }

  const parsed = parseSubtitle(dec.text, { fileName: input.name });
  if (parsed.fatal) {
    res.error = { code: 'err.nocues', params: { line: parsed.fatal.line, example: TIMESTAMP_EXAMPLE[parsed.doc.format] }, line: parsed.fatal.line, snippet: parsed.fatal.snippet };
    res.inFormat = parsed.doc.format;
    return res;
  }
  const doc = parsed.doc;
  res.doc = doc;
  res.inFormat = doc.format;
  if (!isVtt && ext === 'vtt' && doc.format === 'vtt') res.warnings.push({ code: 'warn.noheader' });
  const sw = skippedWarning(doc.skipped);
  if (sw) res.warnings.push(sw);
  const rw = repairedWarning(doc.repaired);
  if (rw) res.warnings.push(rw);

  switch (op.kind) {
    case 'inspect':
      if (op.collapseRolling) res.doc = collapseYouTubeRolling(doc, res);
      res.cueCount = res.doc!.cues.length;
      break;
    case 'convert': {
      res.outFormat = op.to;
      const zw = carryZeroWarning(doc);
      if (zw) res.warnings.push(zw);
      // YouTube auto-captions repeat every line once (rolling captions). Converting them as-is doubles every
      // sentence, so collapse that pattern first — only when the file shows it (detectRolling).
      const src = collapseYouTubeRolling(doc, res);
      const r = convertDoc(src, op.to);
      res.output = r.text;
      res.srtStats = r.srtStats;
      res.notes.push(...r.notes);
      const dw = drawingCuesWarning(doc, op.to);
      if (dw) res.warnings.push(dw);
      res.outDoc = src;
      res.outName = convertedName(input.name, outExt(doc, op.to));
      res.cueCount = src.cues.length;
      break;
    }
    case 'timing': {
      // Rolling captions overlap by design and carry 10 ms bridge cues; fixing their timing as-is would
      // stretch every repeat. Merge them first, as the converters do.
      const r = applyTiming(collapseYouTubeRolling(doc, res), op.options);
      res.outDoc = r.doc;
      res.outFormat = doc.format;
      res.output = serialize(r.doc, doc.format, { renumber: true });
      res.outName = suffixedName(input.name, 'retimed', outExt(doc, doc.format));
      res.cueCount = r.doc.cues.length;
      res.timing = { changes: r.changes, changed: r.changed, sourceIndex: r.sourceIndex };
      if (r.changes.stillShort) res.warnings.push({ code: 'warn.stillShort', params: { count: r.changes.stillShort } });
      break;
    }
    case 'clean': {
      const r = cleanSubtitles(doc, op.options);
      res.outDoc = r.doc;
      res.outFormat = doc.format;
      res.output = serialize(r.doc, doc.format, { renumber: op.options.renumber });
      res.outName = suffixedName(input.name, 'cleaned', outExt(doc, doc.format));
      res.cueCount = r.doc.cues.length;
      res.clean = { counts: r.counts, changes: r.changes };
      break;
    }
    case 'reflow': {
      // This tool reads SRT and VTT; other formats are converted first by the tool it names.
      if (doc.format !== 'srt' && doc.format !== 'vtt') {
        res.error = { code: 'err.reflowFormat', params: { format: doc.format.toUpperCase() } };
        return res;
      }
      // YouTube auto-captions repeat every line; splitting the repeats would double every sentence.
      const src = collapseYouTubeRolling(doc, res);
      const r = reflowSubtitles(src, op.options);
      const base = { ...r.doc, eol: doc.eol };
      // WebVTT text is escaped here, in the tool's own writer, so it does not depend on the
      // shared serialiser's escaping (and its output is valid whatever the source held).
      // A VTT source keeps its character references (&amp;, &lt;, &gt;) in the cue text, and the
      // serialiser only decodes them for a VTT document, so SRT output is written as one.
      const srtSource = doc.format === 'vtt' ? { ...base, format: 'vtt' as const } : base;
      res.output = op.format === 'vtt' ? writeVtt(base) : serialize(srtSource, 'srt', { renumber: true });
      res.outDoc = { ...base, format: op.format };
      res.outFormat = op.format;
      res.outName = suffixedName(input.name, 'reflow', op.format);
      res.cueCount = r.doc.cues.length;
      res.reflow = { stats: r.stats, notes: r.notes };
      break;
    }
    case 'preflight': {
      // One pass for creators: only the two web formats this workflow delivers. A file in another
      // format is refused with a plain message rather than converted behind the user's back.
      if (doc.format !== 'srt' && doc.format !== 'vtt') {
        res.error = { code: 'err.preflightFormat', params: { format: doc.format.toUpperCase() } };
        return res;
      }
      const pf = runPreflight(doc, op.options);
      // Everything was empty: never hand back a file that looks like a successful preflight of nothing.
      if (pf.finalCues.length === 0) {
        res.error = { code: 'pf.noCues' };
        return res;
      }
      res.outDoc = pf.doc;
      res.outFormat = doc.format;
      res.output = pf.output;
      res.outName = suffixedName(input.name, 'preflight', outExt(doc, doc.format));
      res.cueCount = pf.finalCues.length;
      res.preflight = pf;
      res.notes.push(...pf.notes);
      break;
    }
    case 'batch': {
      // A YouTube auto-caption file repeats every line, so it is merged here as the converters do — with the
      // cleaner step on or off. Turning the cleaner off means "only change the format", not "keep every repeat".
      let cur = doc;
      const rolling = detectRolling(doc.cues) && (op.clean ? op.clean.collapseRolling : true);
      if (!op.clean) cur = collapseYouTubeRolling(cur, res);
      if (op.shiftMs) {
        const r = applyTiming(cur, { shiftMs: op.shiftMs });
        cur = r.doc;
        if (r.changes.removedBeforeZero) res.notes.push({ code: 'note.removedNeg', params: { count: r.changes.removedBeforeZero } });
        if (r.changes.clampedToZero) res.notes.push({ code: 'note.clampedZero', params: { count: r.changes.clampedToZero } });
      }
      if (op.clean) {
        const r = cleanSubtitles(cur, { ...op.clean, renumber: false });
        cur = r.doc;
        res.clean = { counts: r.counts, changes: [] };
        // The cleaner merged the repeats, but the batch table is the only place to say so.
        if (rolling && r.counts.rolling) res.notes.push({ code: 'note.rolling', params: { count: r.counts.rolling } });
      }
      const outFormat: Format = op.format === 'keep' ? doc.format : op.format;
      if (outFormat === doc.format) {
        res.output = serialize(cur, outFormat, { renumber: op.renumber });
      } else {
        const r = convertDoc(cur, outFormat, { renumber: op.renumber });
        res.output = r.text;
        res.srtStats = r.srtStats;
        res.notes.push(...r.notes);
        const dw = drawingCuesWarning(doc, outFormat);
        if (dw) res.warnings.push(dw);
      }
      res.outDoc = cur;
      res.outFormat = outFormat;
      res.outName = convertedName(input.name, outExt(cur, outFormat));
      res.cueCount = cur.cues.length;
      break;
    }
  }
  res.ok = true;
  // Converters and the cleaner write cues straight out: a cue that ends before it starts would silently
  // vanish in most players. The timing fixer repairs those, so its own output is left to it.
  if (op.kind === 'convert' || op.kind === 'clean' || op.kind === 'batch') {
    const eb = endBeforeStartWarning(res.outDoc);
    if (eb) res.warnings.push(eb);
  }
  return res;
}
