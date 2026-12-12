export type Format = 'srt' | 'vtt';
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
}

export interface DecodeResult {
  text: string;
  encoding: 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';
  /** True when the bytes were not valid UTF-8/UTF-16 and a fallback was used. */
  fallback: boolean;
}
