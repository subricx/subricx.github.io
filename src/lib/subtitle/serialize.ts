import type { Cue, SubtitleDoc } from './types';
import { formatTime } from './time';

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
      const r = vttTextToSrt(text);
      text = r.text;
      stats.tagsRemoved += r.removed;
    }
    return `${srtNumber(c, i, renumber)}\n${formatTime(c.start, ',')} --> ${formatTime(c.end, ',')}\n${text}`;
  });
  const body = parts.join('\n\n') + '\n';
  return { text: withEol(body, doc.eol), stats };
}

/** Escape characters VTT cue text cannot contain raw. */
function srtTextToVtt(text: string): string {
  return text.replace(/-->/g, '--&gt;');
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
    lines.push(`${formatTime(c.start, '.')} --> ${formatTime(c.end, '.')}${c.settings ? ' ' + c.settings : ''}`);
    lines.push(doc.format === 'srt' ? srtTextToVtt(c.text) : c.text);
    out.push(lines.join('\n'));
  });
  for (const b of blocksAt(doc.cues.length)) out.push(b.content);
  return withEol(out.join('\n\n') + '\n', doc.eol);
}

export function serialize(doc: SubtitleDoc, format = doc.format, opts: { renumber?: boolean } = {}): string {
  return format === 'srt' ? toSrt(doc, opts).text : toVtt(doc, opts);
}

function withEol(text: string, eol: '\n' | '\r\n'): string {
  return eol === '\r\n' ? text.replace(/\n/g, '\r\n') : text;
}
