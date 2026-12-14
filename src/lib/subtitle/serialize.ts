import type { Cue, Format, Msg, SubtitleDoc } from './types';
import { formatTime } from './time';
import { formatSbvTime } from './sbv';
import { toAssText } from './ass';

export interface SrtStats {
  settingsRemoved: number;
  styleBlocks: number;
  noteBlocks: number;
  regionBlocks: number;
  tagsRemoved: number;
}


/** Strip VTT-only markup (voice, class, ruby, lang, timestamp tags); keep <i>, <b>, <u>. */
export function vttTextToSrt(text: string): { text: string; removed: number } {
  let removed = 0;
  const out = text
    .replace(/<\/?(?:v|c|ruby|rt|lang)(?:[.\s][^>]*)?>|<\d{1,3}:\d{2}(?::\d{2})?[.,]\d{3}>|<\/?(?:i|b|u)\.[^>]*>/gi, (m) => {
      // Class-annotated <i.foo> becomes plain <i>.
      const cls = /^<(\/?)(i|b|u)\./i.exec(m);
      removed++;
      return cls ? `<${cls[1]}${cls[2].toLowerCase()}>` : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/&amp;/g, '&');
  return { text: out, removed };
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

/** Escape characters VTT cue text cannot contain raw. */
function srtTextToVtt(text: string): string {
  return text.replace(/-->/g, '--&gt;');
}

/**
 * WebVTT cue text has its own tags: <c>, <i>, <b>, <u>, <ruby>, <rt> (each may carry .classes),
 * <v Speaker> and <lang xx> (with an annotation), and </…> closers. Anything else, such as SRT's
 * <font color/face/size>, is not VTT and players may show it raw, so it is removed (open and close alike).
 */
const VTT_TAG = /^<(?:(?:c|i|b|u|ruby|rt)(?:\.[\w-]+)*|v(?:\.[\w-]+)*(?:\s[^<>]*)?|lang(?:\.[\w-]+)*\s[^<>]+|\/(?:c|i|b|u|ruby|rt|v|lang))>$/i;
const ANY_TAG = /<\/?[a-zA-Z][^<>]*>|\{\\[^{}]*\}/g;
const isNonVtt = (m: string) => m.startsWith('{') || !VTT_TAG.test(m);
/** HTML line breaks (<br>, <br/>) in SRT text: WebVTT has no such tag, so they become real line breaks. */
const BR = /(?:[ \t]*<br\s*\/?>[ \t]*)+/gi;
function brToNewline(text: string): string {
  if (!/<br\s*\/?>/i.test(text)) return text;
  // Never leave an empty line: a blank line would end the cue in WebVTT.
  return text.replace(BR, '\n').split('\n').filter((l) => l.trim() !== '').join('\n');
}
function stripNonVttTags(text: string): string {
  text = brToNewline(text);
  // A closer is kept only when its opener was kept, so <b class="x">bold</b> never leaves an orphan </b>.
  const open: string[] = [];
  const out = text.replace(ANY_TAG, (m) => {
    if (isNonVtt(m)) return '';
    const name = /^<\/?([a-zA-Z]+)/.exec(m)![1].toLowerCase();
    if (m.startsWith('</')) {
      const at = open.lastIndexOf(name);
      if (at < 0) return '';
      open.length = at;
      return `</${name}>`;
    }
    open.push(name);
    // VTT tag names are lowercase: SRT's <I> becomes <i>.
    return m.replace(/^<[a-zA-Z]+/, `<${name}`);
  });
  // Removing a tag can leave its line empty ({\an8}<br>x, <font><br>x</font>), and a blank line ends
  // the cue in WebVTT, so filter after tag stripping, not only around <br>.
  return out.split('\n').filter((l) => l.trim() !== '').join('\n');
}
function countNonVttTags(doc: SubtitleDoc): number {
  if (doc.format === 'vtt') return 0;
  // Count each tag once: <font …> and its </font> are one tag.
  return doc.cues.reduce((n, c) => n + (c.text.match(ANY_TAG)?.filter((m) => isNonVtt(m) && !m.startsWith('</') && !/^<br\b/i.test(m)).length ?? 0), 0);
}

export function toVtt(doc: SubtitleDoc, opts: { renumber?: boolean } = {}): string {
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
    lines.push(doc.format === 'vtt' ? c.text : srtTextToVtt(stripNonVttTags(c.text)));
    out.push(lines.join('\n'));
  });
  for (const b of blocksAt(doc.cues.length)) out.push(b.content);
  return withEol(out.join('\n\n') + '\n', doc.eol);
}

/** Remove every markup tag (<i>, <font …>, {\\an8} …); SBV is plain text. */
export function plainCueText(text: string): { text: string; removed: number } {
  let removed = 0;
  const out = text.replace(/<\/?[a-zA-Z][^<>]*>|\{\\[^}]*\}/g, () => {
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

export function serialize(doc: SubtitleDoc, format = doc.format, opts: { renumber?: boolean } = {}): string {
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
    add('note.assDrawings', doc.ass.drawings);
    add('note.assComments', doc.ass.comments.length);
  }
  return { text, notes, srtStats };
}

function withEol(text: string, eol: '\n' | '\r\n'): string {
  return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
}
