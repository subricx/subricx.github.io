import type { Cue, Format, Msg, SubtitleDoc } from './types';
import { formatTime } from './time';
import { formatSbvTime } from './sbv';
import { toAssText } from './ass';
import { escapeVttText } from './reflow';
import { breaksToNewlines, dropBlankLines, replaceMarkup } from './markup';

export interface SrtStats {
  settingsRemoved: number;
  styleBlocks: number;
  noteBlocks: number;
  regionBlocks: number;
  tagsRemoved: number;
}


/**
 * WebVTT cue text → SRT cue text: keep the styling SRT players render (`<i>`, `<b>`, `<u>` and the
 * `<font color>` tag), drop what SRT has no counterpart for, and keep every word — `a<b and c>d` is
 * text, and a `<span style>` or `<v Ann>` around a word does not take the word with it. A WebVTT
 * word-level timestamp (`<00:00:03.500>`) is markup in a VTT file, so it goes and is counted; `<3>` or
 * `<10:30>` is a word and stays.
 */
export function vttTextToSrt(text: string): { text: string; removed: number } {
  let removed = 0;
  const out = replaceMarkup(breaksToNewlines(text), (tag, token) => {
    if (!tag) {
      // An ASS override is kept: ffmpeg-based SRT players read {\an8} as placement.
      return token;
    }
    if (tag.kind === 'wordTiming') {
      removed++; // a word-level timestamp carries no word: SRT has no place for it
      return '';
    }
    if (tag.kind === 'break') return '\n';
    // A class or attribute cannot be written in SRT: <i.foo> and <b class="x"> become plain <i> and <b>,
    // and the pair stays paired instead of leaving a closer with nothing to close.
    if (tag.kind === 'basic') {
      if (tag.classes || tag.annotation) removed++;
      return `<${tag.close ? '/' : ''}${tag.name}>`;
    }
    // <font color> is the one colour tag SRT players render, so it is left as written.
    if (tag.kind === 'foreign' && tag.name === 'font') return token;
    removed++;
    return '';
  });
  const decoded = out
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/&amp;/g, '&');
  return { text: dropBlankLines(decoded), removed };
}

function srtNumber(cue: Cue, i: number, renumber: boolean): string {
  if (!renumber && cue.id && /^\d+$/.test(cue.id)) return cue.id;
  return String(i + 1);
}

export function toSrt(doc: SubtitleDoc, opts: { renumber?: boolean } = {}): { text: string; stats: SrtStats } {
  const renumber = opts.renumber ?? true;
  const stats: SrtStats = { settingsRemoved: 0, styleBlocks: 0, noteBlocks: 0, regionBlocks: 0, tagsRemoved: 0 };
  for (const b of doc.blocks) {
    if (b.kind === 'STYLE') stats.styleBlocks++;
    else if (b.kind === 'NOTE') stats.noteBlocks++;
    else stats.regionBlocks++;
  }
  const parts = doc.cues.map((c, i) => {
    let text = c.text;
    if (doc.format === 'vtt') {
      if (c.settings) stats.settingsRemoved += c.settings.split(/\s+/).filter(Boolean).length;
      // SRT ends a cue at any blank-looking line, so drop VTT's whitespace-only lines (YouTube's " " line)
      // or the converted file loses text after them.
      const r = vttTextToSrt(text.split('\n').filter((l) => l.trim() !== '').join('\n'));
      text = r.text;
      stats.tagsRemoved += r.removed;
    }
    if (c.top && !/^\{\\an\d\}/.test(text)) text = `{\\an8}${text}`;
    return `${srtNumber(c, i, renumber)}\n${formatTime(c.start, ',')} --> ${formatTime(c.end, ',')}\n${text}`;
  });
  const body = parts.join('\n\n') + '\n';
  return { text: withEol(body, doc.eol), stats };
}

/**
 * Escape the characters WebVTT cue text cannot hold raw. Entities already in the source are left alone, so
 * `Tom &amp; Jerry` does not turn into `&amp;amp;`. Called on text only, never on a tag we are keeping.
 */
function escapeCueText(text: string): string {
  return text
    .replace(/&(?!(?:amp|lt|gt|nbsp|lrm|rlm|#[0-9]+|#[xX][0-9a-fA-F]+);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Turn SRT/SBV/ASS cue text into valid WebVTT cue text: keep the tags VTT defines (lower-cased), drop the
 * markup it has no equivalent for (<font …>, {\an8}…, counted), and escape everything else — `&`, `<` and `>`
 * included — so comparison text such as `a<b and c>d` survives as text instead of vanishing as a "tag".
 */
function vttCueText(text: string): { text: string; removed: number } {
  let removed = 0;
  const open: string[] = [];
  // A closer is kept only when its opener was kept, so <b class="x">bold</b> never leaves an orphan </b>.
  const out = replaceMarkup(
    breaksToNewlines(text),
    (tag, token) => {
      if (!tag) {
        if (!token.startsWith('{')) return escapeCueText(token); // prose with angle brackets stays text
        removed++; // {\an8}, {\i1}… an ASS override SRT text kept: WebVTT has no such tag
        return '';
      }
      // A word-level timestamp is WebVTT's own syntax, but this file came from SRT, SBV or ASS, where
      // the same brackets are literal text: escaped, it stays readable instead of silently timing out.
      if (tag.kind === 'wordTiming') return escapeCueText(token);
      if (tag.kind === 'break') return '\n';
      if (tag.kind === 'foreign') {
        if (!tag.close) removed++;
        return '';
      }
      const name = tag.name;
      if (tag.close) {
        const at = open.lastIndexOf(name);
        if (at < 0) return ''; // nothing was opened, so this closer goes too
        open.length = at;
        return `</${name}>`;
      }
      open.push(name);
      // WebVTT spellings (<i>, <i.class>, <v Ann>) are kept as written, with the name lower-cased. A tag
      // written in HTML form (<b class="x">) cannot be written in WebVTT, so it is dropped and counted
      // like the other tags WebVTT has no form for, and its closer goes with it.
      if (tag.kind === 'basic' && tag.attributes) {
        open.pop();
        removed++;
        return '';
      }
      return token.replace(/^<[a-zA-Z]+/, `<${name}`);
    },
    escapeCueText,
  );
  // Removing markup can leave a line empty ({\an8}<br>x, <font><br>x</font>); a blank line ends the cue
  // in WebVTT, so the rest of the cue would be read as a new, timing-less block and lost (PR #8).
  return { text: dropBlankLines(out), removed };
}

function countNonVttTags(doc: SubtitleDoc): number {
  if (doc.format === 'vtt') return 0;
  // Count each tag once: <font …> and its </font> are one tag.
  return doc.cues.reduce((n, c) => n + vttCueText(c.text).removed, 0);
}

export function toVtt(doc: SubtitleDoc, opts: { renumber?: boolean; /** Escape cue text as WebVTT even when the source is VTT (bare &, <, > including -->). */ escape?: boolean } = {}): string {
  const out: string[] = [];
  out.push(doc.format === 'vtt' && doc.header ? `WEBVTT ${doc.header}`.replace(/^WEBVTT (\n|$)/, 'WEBVTT$1') : 'WEBVTT');
  const blocksAt = (k: number) => (doc.format === 'vtt' ? doc.blocks.filter((b) => b.beforeCue === k) : []);
  doc.cues.forEach((c, i) => {
    for (const b of blocksAt(i)) out.push(b.content);
    const lines: string[] = [];
    if (doc.format === 'vtt') {
      if (c.id && !(opts.renumber && /^\d+$/.test(c.id))) lines.push(c.id);
      else if (c.id && opts.renumber) lines.push(String(i + 1));
    }
    const settings = c.settings ?? (c.top ? 'line:0' : '');
    lines.push(`${formatTime(c.start, '.')} --> ${formatTime(c.end, '.')}${settings ? ' ' + settings : ''}`);
    lines.push(doc.format === 'vtt' ? (opts.escape ? escapeVttText(c.text) : c.text) : vttCueText(c.text).text);
    out.push(lines.join('\n'));
  });
  for (const b of blocksAt(doc.cues.length)) out.push(b.content);
  return withEol(out.join('\n\n') + '\n', doc.eol);
}

/** Remove every markup tag (<i>, <font …>, {\an8} …); SBV is plain text. Text is never removed: `a<b and c>d` stays. */
export function plainCueText(text: string): { text: string; removed: number } {
  let removed = 0;
  const out = replaceMarkup(breaksToNewlines(text), (tag, token) => {
    if (!tag) {
      if (!token.startsWith('{')) return token; // prose with angle brackets is text
      removed++; // an ASS override: SBV has none
      return '';
    }
    // SRT, SBV and ASS cannot express a word-level timestamp, so brackets in that shape there are
    // literal text and are written as they are; a VTT source already had them removed and counted by
    // vttTextToSrt() before it gets here (`removed` would otherwise count them twice).
    if (tag.kind === 'wordTiming') return token;
    if (tag.kind === 'break') return '\n';
    removed++;
    return '';
  });
  return { text: out, removed };
}

/** Cue text with VTT-only markup turned into SRT-style markup (no-op for other sources). */
function portableText(doc: SubtitleDoc, c: Cue): string {
  return doc.format === 'vtt' ? vttTextToSrt(c.text).text : c.text;
}

/** YouTube SubViewer: "H:MM:SS.mmm,H:MM:SS.mmm", plain text, blank line between cues. */
export function toSbv(doc: SubtitleDoc): { text: string; tagsRemoved: number } {
  let tagsRemoved = 0;
  const parts = doc.cues.map((c) => {
    const r = plainCueText(portableText(doc, c));
    tagsRemoved += r.removed;
    // A blank line inside a cue would end it early in SBV.
    const text = r.text.split('\n').filter((l) => l.trim() !== '').join('\n');
    return `${formatSbvTime(c.start)},${formatSbvTime(c.end)}\n${text}`;
  });
  return { text: withEol(parts.join('\n\n') + '\n', doc.eol), tagsRemoved };
}

export function toAss(doc: SubtitleDoc): string {
  return withEol(toAssText(doc, (c) => portableText(doc, c)), doc.eol);
}

export function serialize(doc: SubtitleDoc, format = doc.format, opts: { renumber?: boolean; escape?: boolean } = {}): string {
  if (format === 'srt') return toSrt(doc, opts).text;
  if (format === 'sbv') return toSbv(doc).text;
  if (format === 'ass') return toAss(doc);
  return toVtt(doc, opts);
}

/** File extension for a written document: SSA v4 input written back as ASS keeps its .ssa header, so keep .ssa. */
export function outExt(doc: SubtitleDoc, format: Format): Format | 'ssa' {
  return format === 'ass' && doc.format === 'ass' && doc.ass?.ssa && doc.ass.head.trim() ? 'ssa' : format;
}

export interface ConvertResult {
  text: string;
  /** What the target format could not hold, as localisable notes. */
  notes: Msg[];
  srtStats?: SrtStats;
}

/** Convert a parsed document to any format and list what was lost on the way. */
export function convertDoc(doc: SubtitleDoc, to: Format, opts: { renumber?: boolean } = {}): ConvertResult {
  const notes: Msg[] = [];
  const add = (code: string, count: number) => {
    if (count) notes.push({ code, params: { count } });
  };
  let text: string;
  let srtStats: SrtStats | undefined;
  if (to === 'srt') {
    const r = toSrt(doc, { renumber: opts.renumber ?? true });
    text = r.text;
    srtStats = r.stats;
  } else if (to === 'vtt') {
    text = toVtt(doc, opts);
    add('note.vttTags', countNonVttTags(doc));
  }
  else if (to === 'sbv') {
    const r = toSbv(doc);
    text = r.text;
    add('note.formatting', r.tagsRemoved);
  } else text = toAss(doc);

  if (doc.format === 'vtt' && to !== 'vtt') {
    const s = srtStats ?? toSrt(doc).stats;
    add('note.settings', s.settingsRemoved);
    add('note.style', s.styleBlocks);
    add('note.note', s.noteBlocks);
    add('note.region', s.regionBlocks);
    add('note.tags', s.tagsRemoved);
  }
  if (doc.format === 'ass' && doc.ass && to !== 'ass') {
    add('note.assStyles', doc.ass.styleCount);
    add('note.assTags', doc.ass.tagsRemoved);
    add('note.assComments', doc.ass.comments.length);
  }
  return { text, notes, srtStats };
}

function withEol(text: string, eol: '\n' | '\r\n'): string {
  return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
}
