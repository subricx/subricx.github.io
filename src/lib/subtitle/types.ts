export type Format = 'srt' | 'vtt' | 'sbv' | 'ass';
export const FORMATS: Format[] = ['srt', 'vtt', 'sbv', 'ass'];
export type Eol = '\n' | '\r\n';

/** A localisable message: a code plus parameters. The UI turns it into text. */
export interface Msg {
  code: string;
  params?: Record<string, string | number>;
}

export interface Cue {
  /** Identifier line as written in the file (SRT number or VTT cue id), if any. */
  id?: string;
  /** Start and end in milliseconds. */
  start: number;
  end: number;
  /** VTT cue settings (e.g. "align:start position:10%"), if any. */
  settings?: string;
  /** Cue text; lines joined with "\n". */
  text: string;
  /** 1-based line number of the timing line in the source file. */
  line: number;
  /** Shown at the top of the screen (from ASS {\an7-9} / SSA {\a5-7} or the style's alignment). */
  top?: boolean;
  /** ASS/SSA only: the original Dialogue fields, so an ASS file can be written back with its styles intact. */
  ass?: AssCueSource;
}

export interface AssCueSource {
  /** All fields of the Dialogue line in Format order, the Text field included (raw, with override tags). */
  fields: string[];
  /** cue.text as derived at parse time; if cue.text still equals it, the raw Text field is written back. */
  derived: string;
}

export interface AssInfo {
  /** Everything before the [Events] section (Script Info, styles, fonts…), verbatim. */
  head: string;
  /** Field names of the [Events] Format line, lower-cased. */
  fields: string[];
  /** The Format line as written. */
  formatLine: string;
  /** Comment: lines of the Events section, verbatim. */
  comments: string[];
  /** Dialogue lines with no visible text (vector drawings, empty events), verbatim; written back to ASS untouched. */
  silent: string[];
  /** Sections after [Events], verbatim. */
  tail: string;
  /** True for SSA v4 (ScriptType: v4.00), written back with the .ssa extension. */
  ssa: boolean;
  styleCount: number;
  /** Number of override tags removed or converted while reading the text. */
  tagsRemoved: number;
  /** Number of vector drawings ({\p1}…) dropped. */
  drawings: number;
}

export interface VttBlock {
  kind: 'STYLE' | 'NOTE' | 'REGION';
  content: string;
  /** Number of cues that came before this block in the source. */
  beforeCue: number;
}

export interface ParseIssue extends Msg {
  line: number;
}

export interface SubtitleDoc {
  format: Format;
  cues: Cue[];
  /** Text after "WEBVTT" on the header line plus any header lines (VTT only). */
  header?: string;
  blocks: VttBlock[];
  eol: Eol;
  /** Blocks that could not be read and were skipped. */
  skipped: ParseIssue[];
  /** Timing lines read after carrying a malformed time (",1000" ms, 60 s/min). */
  repaired?: ParseIssue[];
  /** ASS/SSA only. */
  ass?: AssInfo;
}

export interface DecodeResult {
  text: string;
  encoding: 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252' | 'gb18030' | 'big5' | 'shift_jis';
  /** True when the bytes were not valid UTF-8/UTF-16 and a fallback was used. */
  fallback: boolean;
}
