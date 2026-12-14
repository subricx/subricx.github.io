import type { Format, Msg, ParseIssue, SubtitleDoc } from './types';
import { decodeBytes } from './encoding';
import { detectFormat, looksLikeVtt, parseSubtitle } from './parse';
import { convertDoc, outExt, serialize, type SrtStats } from './serialize';
import { applyTiming, type TimingChanges, type TimingOptions } from './timing';
import { cleanSubtitles, detectRolling, type CleanCounts, type CleanOptions } from './clean';
import { convertedName, extOf, suffixedName } from './files';
import { reflowSubtitles, writeVtt, type ReflowOptions, type ReflowStats } from './reflow';

export type Operation =
  | { kind: 'inspect'; /** Merge YouTube rolling-caption repeats first, as the timing fixer will. */ collapseRolling?: boolean }
  | { kind: 'convert'; to: Format; /** Expected input format; other formats are refused with err.mismatch. */ from?: Format }
  | { kind: 'timing'; options: TimingOptions }
  | { kind: 'clean'; options: CleanOptions }
  | { kind: 'reflow'; options: ReflowOptions; /** Output format: Shorts captions are written as SRT or VTT. */ format: 'srt' | 'vtt' }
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
      res.error = { code: 'err.mismatch', params: { detected, expected: from ?? '' } };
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
      // YouTube auto-captions repeat every line once (rolling captions). Converting them as-is doubles every
      // sentence, so collapse that pattern first — only when the file shows it (detectRolling).
      const src = collapseYouTubeRolling(doc, res);
      const r = convertDoc(src, op.to);
      res.output = r.text;
      res.srtStats = r.srtStats;
      res.notes.push(...r.notes);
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
      res.output = op.format === 'vtt' ? writeVtt(base) : serialize(base, 'srt', { renumber: true });
      res.outDoc = { ...base, format: op.format };
      res.outFormat = op.format;
      res.outName = suffixedName(input.name, 'reflow', op.format);
      res.cueCount = r.doc.cues.length;
      res.reflow = { stats: r.stats, notes: r.notes };
      break;
    }
    case 'batch': {
      let cur = doc;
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
      }
      const outFormat: Format = op.format === 'keep' ? doc.format : op.format;
      if (outFormat === doc.format) {
        res.output = serialize(cur, outFormat, { renumber: op.renumber });
      } else {
        const r = convertDoc(cur, outFormat, { renumber: op.renumber });
        res.output = r.text;
        res.srtStats = r.srtStats;
        res.notes.push(...r.notes);
      }
      res.outDoc = cur;
      res.outFormat = outFormat;
      res.outName = convertedName(input.name, outExt(cur, outFormat));
      res.cueCount = cur.cues.length;
      break;
    }
  }
  res.ok = true;
  return res;
}
