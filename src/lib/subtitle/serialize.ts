import type { Cue, Format, Msg, SubtitleDoc } from './types';
import { formatTime } from './time';
import { formatSbvTime } from './sbv';
import { toAssText } from './ass';
import { escapeVttText } from './reflow';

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

/**
 * WebVTT cue text has its own tags: <c>, <i>, <b>, <u>, <ruby>, <rt> (each may carry .classes),
 * <v Speaker> and <lang xx> (with an annotation), and </…> closers.
 */
const VTT_TAG = /^<(?:(?:c|i|b|u|ruby|rt)(?:\.[\w-]+)*|v(?:\.[\w-]+)*(?:\s[^<>]*)?|lang(?:\.[\w-]+)*\s[^<>]+|\/(?:c|i|b|u|ruby|rt|v|lang))>$/i;

/** Markup-looking text: a <…> run (no nested brackets) or an ASS override left in the text. */
const MARKUP = /<[^<>]*>|\{\\[^{}]*\}/g;

/**
 * Markup the other formats carry that WebVTT has no equivalent for: SRT's <font>/<span>, ASS overrides,
 * and HTML leftovers. These are not text, so they are removed and counted. A name that is not here is not
 * touched: `a<b and c>d` or `<u1>` is kept as text, because losing words is worse than showing brackets.
 */
const FOREIGN = new Set([
  'font', 'span', 'div', 'p', 'nobr', 'sup', 'sub', 'small', 'big', 'tt', 'em', 'strong', 'strike', 's',
  'mark', 'a', 'img', 'blink', 'marquee', 'center', 'hr', 'ul', 'ol', 'li', 'table', 'tr', 'td', 'th',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  // A VTT tag written in a form WebVTT does not allow (<b class="x">, bare <lang>) is still bold or lang.
  'c', 'i', 'b', 'u', 'ruby', 'rt', 'v', 'lang',
]);

/**
 * Whether a <…> run is markup: a known name followed by the end, a self-closing slash, or attributes that
 * carry a value. `<font color="red">` is a tag; `a<b and c>d` and `5 < 10` are text that happens to have
 * angle brackets in it (prose is bare words inside brackets, real attributes have an =).
 */
function tagName(token: string): string | null {
  const body = token.slice(1, -1);
  const name = /^\/?([a-zA-Z][a-zA-Z0-9-]*)/.exec(body);
  if (!name) return null; // nothing after < or </: "< 10", "<3", "<5%"
  const rest = body.slice(name[0].length);
  if (!/^(?:\s|\/?$)/.test(rest)) return null; // name runs straight into more text
  const attrs = rest.trim();
  if (!(attrs === '' || attrs === '/' || attrs.includes('='))) return null; // bare words: prose
  return name[1].toLowerCase();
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
 * HTML line breaks (<br>, <br/>) in SRT text: WebVTT has no such tag, so they become real line breaks
 * (PR #8). A blank line would end the cue in WebVTT, so empty lines are never left behind.
 */
const BR = /(?:[ \t]*<br\s*\/?>[ \t]*)+/gi;
function brToNewline(text: string): string {
  if (!/<br\s*\/?>/i.test(text)) return text;
  return text.replace(BR, '\n').split('\n').filter((l) => l.trim() !== '').join('\n');
}

/**
 * Turn SRT/SBV/ASS cue text into valid WebVTT cue text: keep the tags VTT defines (lower-cased), drop the
 * markup it has no equivalent for (<font …>, {\an8}…, counted), and escape everything else — `&`, `<` and `>`
 * included — so comparison text such as `a<b and c>d` survives as text instead of vanishing as a "tag".
 */
function vttCueText(text: string): { text: string; removed: number } {
  text = brToNewline(text);
  let out = '';
  let last = 0;
  let removed = 0;
  const open: string[] = [];
  // A closer is kept only when its opener was kept, so <b class="x">bold</b> never leaves an orphan </b>.
  for (const m of text.matchAll(MARKUP)) {
    out += escapeCueText(text.slice(last, m.index));
    last = m.index + m[0].length;
    const token = m[0];
    if (token.startsWith('{')) {
      removed++; // {\an8}, {\i1}… an ASS override that SRT text kept
      continue;
    }
    if (VTT_TAG.test(token)) {
      const name = /^<\/?([a-zA-Z]+)/.exec(token)![1].toLowerCase();
      if (token.startsWith('</')) {
        const at = open.lastIndexOf(name);
        if (at < 0) continue;
        open.length = at;
        out += `</${name}>`;
        continue;
      }
      open.push(name);
      // VTT tag names are lowercase: SRT's <I> becomes <i>.
      out += token.replace(/^<[a-zA-Z]+/, `<${name}`);
      continue;
    }
    const name = tagName(token);
    if (name && FOREIGN.has(name)) {
      if (!token.startsWith('</')) removed++;
      continue;
    }
    // Not markup we know: keep it as text so no word vanishes.
    out += escapeCueText(token);
  }
  out += escapeCueText(text.slice(last));
  // Removing markup can leave a line empty ({\an8}<br>x, <font><br>x</font>); a blank line ends the cue
  // in WebVTT, so the rest of the cue would be read as a new, timing-less block and lost (PR #8).
  return { text: out.split('\n').filter((l) => l.trim() !== '').join('\n'), removed };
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
