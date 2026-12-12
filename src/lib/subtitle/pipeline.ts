import type { Format, Msg, ParseIssue, SubtitleDoc } from './types';
import { decodeBytes } from './encoding';
import { looksLikeVtt, parseSubtitle } from './parse';
import { serialize, toSrt, type SrtStats } from './serialize';
import { applyTiming, type TimingChanges, type TimingOptions } from './timing';
import { cleanSubtitles, type CleanCounts, type CleanOptions } from './clean';
import { convertedName, extOf, suffixedName } from './files';

export type Operation =
  | { kind: 'inspect' }
  | { kind: 'convert'; to: Format }
  | { kind: 'timing'; options: TimingOptions }
  | { kind: 'clean'; options: CleanOptions }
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
}

export function skippedWarning(skipped: ParseIssue[]): Msg | null {
  if (!skipped.length) return null;
  const shown = skipped.slice(0, 5).map((s) => s.line).join(', ');
  return { code: 'warn.skipped', params: { count: skipped.length, lines: skipped.length > 5 ? `${shown}…` : shown } };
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
    res.error = { code: 'err.nocues', params: { line: 1 }, line: 1, snippet: '' };
    return res;
  }
  res.original = dec.text;
  const isVtt = looksLikeVtt(dec.text);
  const ext = extOf(input.name);

  if (op.kind === 'convert') {
    if (op.to === 'vtt' && isVtt) {
      res.error = { code: 'err.mismatch', params: { detected: 'vtt' } };
      res.inFormat = 'vtt';
      return res;
    }
    if (op.to === 'srt' && !isVtt && ext !== 'vtt') {
      res.error = { code: 'err.mismatch', params: { detected: 'srt' } };
      res.inFormat = 'srt';
      return res;
    }
  }
  if (!isVtt && ext === 'vtt') res.warnings.push({ code: 'warn.noheader' });

  const parsed = parseSubtitle(dec.text, { fileName: input.name });
  if (parsed.fatal) {
    res.error = { code: 'err.nocues', params: { line: parsed.fatal.line }, line: parsed.fatal.line, snippet: parsed.fatal.snippet };
    res.inFormat = parsed.doc.format;
    return res;
  }
  const doc = parsed.doc;
  res.doc = doc;
  res.inFormat = doc.format;
  const sw = skippedWarning(doc.skipped);
  if (sw) res.warnings.push(sw);

  switch (op.kind) {
    case 'inspect':
      res.cueCount = doc.cues.length;
      break;
    case 'convert': {
      res.outFormat = op.to;
      if (op.to === 'srt') {
        const r = toSrt(doc, { renumber: true });
        res.output = r.text;
        res.srtStats = r.stats;
        const s = r.stats;
        if (s.settingsRemoved) res.notes.push({ code: 'note.settings', params: { count: s.settingsRemoved } });
        if (s.styleBlocks) res.notes.push({ code: 'note.style', params: { count: s.styleBlocks } });
        if (s.noteBlocks) res.notes.push({ code: 'note.note', params: { count: s.noteBlocks } });
        if (s.regionBlocks) res.notes.push({ code: 'note.region', params: { count: s.regionBlocks } });
        if (s.tagsRemoved) res.notes.push({ code: 'note.tags', params: { count: s.tagsRemoved } });
      } else {
        res.output = serialize(doc, 'vtt');
      }
      res.outDoc = doc;
      res.outName = convertedName(input.name, op.to);
      res.cueCount = doc.cues.length;
      break;
    }
    case 'timing': {
      const r = applyTiming(doc, op.options);
      res.outDoc = r.doc;
      res.outFormat = doc.format;
      res.output = serialize(r.doc, doc.format, { renumber: true });
      res.outName = suffixedName(input.name, 'retimed', doc.format);
      res.cueCount = r.doc.cues.length;
      res.timing = { changes: r.changes, changed: r.changed, sourceIndex: r.sourceIndex };
      break;
    }
    case 'clean': {
      const r = cleanSubtitles(doc, op.options);
      res.outDoc = r.doc;
      res.outFormat = doc.format;
      res.output = serialize(r.doc, doc.format, { renumber: op.options.renumber });
      res.outName = suffixedName(input.name, 'cleaned', doc.format);
      res.cueCount = r.doc.cues.length;
      res.clean = { counts: r.counts, changes: r.changes };
      break;
    }
    case 'batch': {
      let cur = doc;
      if (op.shiftMs) {
        const r = applyTiming(cur, { shiftMs: op.shiftMs });
        cur = r.doc;
        if (r.changes.removedBeforeZero) res.notes.push({ code: 'note.removedNeg', params: { count: r.changes.removedBeforeZero } });
      }
      if (op.clean) {
        const r = cleanSubtitles(cur, { ...op.clean, renumber: false });
        cur = r.doc;
        res.clean = { counts: r.counts, changes: [] };
      }
      const outFormat: Format = op.format === 'keep' ? doc.format : op.format;
      if (outFormat === 'srt' && doc.format === 'vtt') {
        const r = toSrt(cur, { renumber: true });
        res.output = r.text;
        res.srtStats = r.stats;
      } else {
        res.output = serialize(cur, outFormat, { renumber: op.renumber });
      }
      res.outDoc = cur;
      res.outFormat = outFormat;
      res.outName = convertedName(input.name, outFormat);
      res.cueCount = cur.cues.length;
      break;
    }
  }
  res.ok = true;
  return res;
}
