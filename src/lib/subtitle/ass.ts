/**
 * Advanced SubStation Alpha (.ass) and SubStation Alpha v4 (.ssa).
 * Reading keeps Dialogue events; override tags become SRT-style markup where there is an equivalent
 * ({\i1} → <i>, {\b1} → <b>, {\u1} → <u>), top alignment ({\an8}, SSA {\a6}, or the style) becomes cue.top,
 * \N and \n become a line break, \h a space, and everything else ({\pos}, {\fad}, {\k}, comments, vector drawings) is removed.
 * The original header and fields are kept so an ASS file can be written back with its styles intact.
 */
import type { AssInfo, Cue, ParseIssue, SubtitleDoc } from './types';
import { breaksToNewlines, replaceMarkup } from './markup';

const ASS_DEFAULT_FIELDS = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
const SSA_DEFAULT_FIELDS = ['marked', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
const DIALOGUE_TIME = /^(?:Dialogue|Comment)\s*:\s*[^,\n]*,\s*\d+:\d{1,2}:\d{1,2}(?:[.:]\d+)?\s*,/im;

export function looksLikeAss(text: string): boolean {
  return /^\s*\[(?:Script Info|Events|V4\+? Styles)\]\s*$/im.test(text) || DIALOGUE_TIME.test(text);
}

const TIME_RE = /^\s*(\d+):(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\s*$/;
export function parseAssTime(s: string): number | null {
  const m = TIME_RE.exec(s);
  if (!m || Number(m[2]) >= 60 || Number(m[3]) >= 60) return null;
  return ((Number(m[1]) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + (m[4] ? Number(m[4].padEnd(3, '0')) : 0);
}

/** H:MM:SS.cc (centiseconds, rounded). */
export function formatAssTime(ms: number): string {
  const cs = Math.max(0, Math.round(ms / 10));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

/** Split "a,b,c,…" into exactly n fields; the last one keeps any further commas (the Text field). */
function splitFields(s: string, n: number): string[] {
  const out: string[] = [];
  let rest = s;
  for (let k = 0; k < n - 1; k++) {
    const i = rest.indexOf(',');
    if (i < 0) return [...out, rest];
    out.push(rest.slice(0, i));
    rest = rest.slice(i + 1);
  }
  out.push(rest);
  return out;
}

const isTopAlign = (n: number, legacy: boolean) => (legacy ? n >= 5 && n <= 7 : n >= 7 && n <= 9);

export interface AssTextResult {
  text: string;
  /** true/false when an inline alignment tag set it, undefined otherwise. */
  top?: boolean;
  removed: number;
  drawing: boolean;
}

/** Turn an ASS Text field into SRT-style text. */
export function assTextToText(raw: string): AssTextResult {
  let out = '';
  let removed = 0;
  let drawing = false;
  let drawMode = false;
  let top: boolean | undefined;
  const open: string[] = [];
  const toggle = (tag: 'i' | 'b' | 'u', on: boolean) => {
    const at = open.indexOf(tag);
    if (on && at < 0) {
      open.push(tag);
      out += `<${tag}>`;
    } else if (!on && at >= 0) {
      // Close in nesting order, then reopen what was inside.
      const inner = open.splice(at);
      for (let k = inner.length - 1; k >= 0; k--) out += `</${inner[k]}>`;
      for (const t of inner.slice(1)) {
        open.push(t);
        out += `<${t}>`;
      }
    }
  };
  const re = /\{([^}]*)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const text = (s: string) => {
    if (drawMode) return;
    out += s.replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ');
  };
  while ((m = re.exec(raw))) {
    text(raw.slice(last, m.index));
    last = m.index + m[0].length;
    const body = m[1];
    if (!body.includes('\\')) {
      if (body.trim()) removed++; // {comment}
      continue;
    }
    // Drop \t(...) and \clip(...)-style bracketed arguments first so their inner tags are not read.
    for (const tag of body.replace(/\\(t|clip|iclip|move|pos|org|fad|fade)\([^)]*\)?/g, (_x, name) => `\\${name}`).split('\\').slice(1)) {
      const t = tag.trim();
      if (!t) continue;
      let mm: RegExpExecArray | null;
      if ((mm = /^([ibu])(\d*)$/.exec(t)) && mm[1] !== 'b') toggle(mm[1] as 'i' | 'u', mm[2] !== '0' && mm[2] !== '');
      else if ((mm = /^b(\d*)$/.exec(t))) toggle('b', mm[1] !== '' && mm[1] !== '0' && (Number(mm[1]) === 1 || Number(mm[1]) >= 600));
      else if ((mm = /^an([1-9])$/.exec(t))) top = isTopAlign(Number(mm[1]), false);
      else if ((mm = /^a(\d{1,2})$/.exec(t))) {
        const v = Number(mm[1]);
        top = isTopAlign(v, true); // SSA: 1–3 bottom, 5–7 top, 9–11 middle
      } else if ((mm = /^p(\d+)$/.exec(t))) {
        drawMode = Number(mm[1]) > 0;
        if (drawMode) drawing = true;
        removed++;
      } else if (/^r/.test(t)) {
        while (open.length) out += `</${open.pop()}>`;
        removed++;
      } else removed++;
    }
  }
  text(raw.slice(last));
  while (open.length) out += `</${open.pop()}>`;
  // Tidy: empty pairs left by toggles, trailing spaces at line ends.
  let prev = '';
  while (prev !== out) {
    prev = out;
    out = out.replace(/<([ibu])>(\s*)<\/\1>/g, '$2');
  }
  out = out
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
  return { text: out, top, removed, drawing };
}

export function parseAssLines(lines: string[], eol: SubtitleDoc['eol']): { doc: SubtitleDoc; firstBad?: { line: number; text: string } } {
  const cues: Cue[] = [];
  const skipped: ParseIssue[] = [];
  let firstBad: { line: number; text: string } | undefined;
  const bad = (i: number, code: string) => {
    if (!firstBad) firstBad = { line: i + 1, text: lines[i] };
    skipped.push({ line: i + 1, code });
  };

  let section = '';
  let eventsAt = -1;
  let tailAt = -1;
  let fields: string[] | null = null;
  let formatLine = '';
  let styleFields: string[] | null = null;
  let ssa = false;
  let styleCount = 0;
  let tagsRemoved = 0;
  let drawings = 0;
  const comments: string[] = [];
  const silent: string[] = [];
  const styleTop = new Map<string, boolean>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sec = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (sec) {
      section = sec[1].trim().toLowerCase();
      if (section === 'events') {
        if (eventsAt < 0) eventsAt = i;
      } else if (eventsAt >= 0 && tailAt < 0) tailAt = i;
      if (section === 'v4 styles') ssa = true;
      continue;
    }
    if (/^\s*ScriptType\s*:\s*v4\.00\s*$/i.test(line)) ssa = true;
    if (section.endsWith('styles')) {
      const f = /^\s*Format\s*:(.*)$/i.exec(line);
      if (f) styleFields = f[1].split(',').map((x) => x.trim().toLowerCase());
      const s = /^\s*Style\s*:(.*)$/i.exec(line);
      if (s) {
        styleCount++;
        const sf = styleFields ?? (ssa ? ['name'] : ['name']);
        const vals = splitFields(s[1], Math.max(sf.length, 1)).map((x) => x.trim());
        const ai = sf.indexOf('alignment');
        if (ai >= 0 && vals[ai] !== undefined) styleTop.set(vals[0].replace(/^\*/, ''), isTopAlign(Number(vals[ai]), section === 'v4 styles'));
      }
      continue;
    }
    if (tailAt >= 0) continue;
    const f = /^\s*Format\s*:(.*)$/i.exec(line);
    if (f && (section === 'events' || eventsAt < 0)) {
      fields = f[1].split(',').map((x) => x.trim().toLowerCase());
      formatLine = line;
      continue;
    }
    if (/^\s*Comment\s*:/i.test(line)) {
      comments.push(line);
      continue;
    }
    const d = /^\s*Dialogue\s*:\s?(.*)$/i.exec(line);
    if (!d) {
      if (section === 'events' && line.trim() && !line.trim().startsWith(';')) bad(i, 'not_a_cue');
      continue;
    }
    const fl = fields ?? (/^\s*Marked\s*=/i.test(d[1]) ? SSA_DEFAULT_FIELDS : ASS_DEFAULT_FIELDS);
    const vals = splitFields(d[1], fl.length);
    const si = fl.indexOf('start');
    const ei = fl.indexOf('end');
    if (vals.length < fl.length || si < 0 || ei < 0) {
      bad(i, 'not_a_cue');
      continue;
    }
    const start = parseAssTime(vals[si]);
    const end = parseAssTime(vals[ei]);
    if (start === null || end === null) {
      bad(i, 'bad_timing');
      continue;
    }
    const r = assTextToText(vals[vals.length - 1]);
    tagsRemoved += r.removed;
    if (r.text.trim() === '') {
      // Vector drawings and empty events have no text to show; keep them verbatim for ASS output.
      if (r.drawing) drawings++;
      silent.push(line);
      continue;
    }
    const styleName = (vals[fl.indexOf('style')] ?? '').trim().replace(/^\*/, '');
    const top = r.top ?? styleTop.get(styleName) ?? false;
    const cue: Cue = { start, end, text: r.text, line: i + 1, ass: { fields: vals, derived: r.text } };
    if (top) cue.top = true;
    cues.push(cue);
  }

  const info: AssInfo = {
    head: eventsAt >= 0 ? lines.slice(0, eventsAt).join('\n').replace(/\s+$/, '') : '',
    fields: fields ?? ASS_DEFAULT_FIELDS,
    formatLine: formatLine || `Format: ${(fields ?? ASS_DEFAULT_FIELDS).map(cap).join(', ')}`,
    comments,
    silent,
    tail: tailAt >= 0 ? lines.slice(tailAt).join('\n').replace(/\s+$/, '') : '',
    ssa,
    styleCount,
    tagsRemoved,
    drawings,
  };
  if (!fields && cues[0]?.ass && /^\s*Marked\s*=/i.test(cues[0].ass.fields[0])) {
    info.fields = SSA_DEFAULT_FIELDS;
    info.formatLine = `Format: ${SSA_DEFAULT_FIELDS.map(cap).join(', ')}`;
  }
  return { doc: { format: 'ass', cues, blocks: [], eol, skipped, ass: info }, firstBad };
}

const CAP: Record<string, string> = { marginl: 'MarginL', marginr: 'MarginR', marginv: 'MarginV' };
const cap = (f: string) => CAP[f] ?? f.charAt(0).toUpperCase() + f.slice(1);

export const DEFAULT_ASS_HEAD = [
  '[Script Info]',
  '; Converted with Subrick (https://subrick.com)',
  'Title: Subtitles',
  'ScriptType: v4.00+',
  'WrapStyle: 0',
  'ScaledBorderAndShadow: yes',
  'YCbCr Matrix: None',
  'PlayResX: 1920',
  'PlayResY: 1080',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
  'Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,96,96,54,1',
].join('\n');

const TAG_MAP: Record<string, string> = { i: '\\i', b: '\\b', u: '\\u' };

/**
 * SRT-style text → ASS Text field: <i>/<b>/<u> (with or without a class or attribute) become override
 * tags, a line break becomes \N, and markup ASS does not need (<font …>, <span …>, VTT-only tags) goes
 * while its words stay. Text between angle brackets is never taken for a tag: `a<b and c>d` keeps
 * “b and c” instead of turning into a stray {\b1}, and `<u1>` stays `<u1>`. A word-level timestamp
 * (`<00:00:03.500>`) stays as written too: SRT, SBV and ASS have no such syntax, so it is text there
 * (a VTT source has it removed and counted by vttTextToSrt() first).
 */
export function textToAss(text: string, top = false): string {
  const out = replaceMarkup(breaksToNewlines(text), (tag, token) => {
    if (!tag) return token; // prose with angle brackets, or an override the text already holds
    if (tag.kind === 'wordTiming') return token;
    if (tag.kind === 'break') return '\\N';
    if (tag.kind === 'basic') return `{${TAG_MAP[tag.name]}${tag.close ? 0 : 1}}`;
    return ''; // WebVTT-only and foreign markup: ASS has no equivalent, its words are kept
  });
  const s = out.replace(/\r?\n/g, '\\N').replace(/\}\{/g, '');
  if (top && !/^\{[^}]*\\an\d/.test(s)) return `{\\an8}${s}`;
  return s;
}

const POS_TOP_RE = /\{[^}]*\\an[789][^}]*\}|\{[^}]*\\a[567](?!\d)[^}]*\}/;

/** Write ASS. A parsed ASS/SSA file keeps its header, styles and per-line fields; anything else gets a clean default style. */
export function toAssText(doc: SubtitleDoc, cueText: (c: Cue) => string): string {
  const keep = doc.format === 'ass' && doc.ass && doc.ass.head.trim() !== '' ? doc.ass : null;
  const fields = keep ? keep.fields : ASS_DEFAULT_FIELDS;
  const out: string[] = [];
  out.push(keep ? keep.head : DEFAULT_ASS_HEAD, '', '[Events]', keep ? keep.formatLine : `Format: ${ASS_DEFAULT_FIELDS.map(cap).join(', ')}`);
  if (keep) out.push(...keep.comments, ...keep.silent);
  const si = fields.indexOf('start');
  const ei = fields.indexOf('end');
  for (const c of doc.cues) {
    let vals: string[];
    if (keep && c.ass && c.ass.fields.length === fields.length) {
      vals = [...c.ass.fields];
      if (c.text !== c.ass.derived) vals[vals.length - 1] = textToAss(c.text, POS_TOP_RE.test(c.ass.fields[vals.length - 1]));
    } else {
      vals = fields.map((f) => (f === 'layer' ? '0' : f === 'marked' ? 'Marked=0' : f === 'style' ? 'Default' : f.startsWith('margin') ? '0' : ''));
      vals[vals.length - 1] = textToAss(cueText(c), !!c.top);
    }
    vals[si] = formatAssTime(c.start);
    vals[ei] = formatAssTime(c.end);
    out.push(`Dialogue: ${vals.join(',')}`);
  }
  if (keep?.tail) out.push('', keep.tail);
  return out.join('\n') + '\n';
}
