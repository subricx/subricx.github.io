/**
 * Where a tag ends and the words begin, decided in one place for every writer.
 *
 * SRT, WebVTT, SBV and ASS all carry some markup, and every writer has to tell a tag from text that
 * merely sits between angle brackets. Getting that wrong deletes words: `a<b and c>d` is a comparison,
 * not a bold run, `<$5` and `1 < 2` open nothing, and `<u1>` is a placeholder rather than an underline.
 * A word-level timestamp is the same judgment the other way: only a whole `<00:00:03.500>` is markup,
 * so `<3>` and `<10:30>` stay words (PR #13 rework).
 * So the rule lives here once (PR #13); a writer only decides what to do with a tag it is handed.
 */

/** A tag's job in a cue. */
export type TagKind =
  /** `<i>`, `<b>`, `<u>` — italic, bold and underline, the only styling every target can carry. */
  | 'basic'
  /**
   * `<00:00:03.500>`, `<00:03.500>` — a WebVTT word-level timestamp: markup that carries no word. Only a
   * run that is a whole timestamp is one; `<3>`, `<2024>`, `<2 weeks>`, `<5%>` and `<10:30>` are words.
   */
  | 'wordTiming'
  /** A WebVTT tag: `<c>`, `<ruby>`, `<rt>`, `<v Ann>`, `<lang en>` (each may carry `.classes`). */
  | 'vtt'
  /** Markup no subtitle format needs: `<font>`, `<span>`, `<div>` … */
  | 'foreign'
  /** `<br>` / `<br/>` — a line break, never nothing: joining the words around it invents a new word. */
  | 'break';

export interface Tag {
  /** Element name, lower-cased. Empty for a word-level timestamp, which has no name. */
  name: string;
  /** A closing tag (`</i>`). */
  close: boolean;
  kind: TagKind;
  /** `.classes` written after the name, as WebVTT allows them (`<c.loud>`). */
  classes: string;
  /** What follows the name and classes: `<v Ann>`'s name, `<lang en>`'s language, or HTML attributes. */
  annotation: string;
  /** The annotation is HTML attributes (`class="x"`, `style="x"`), which WebVTT does not allow on a tag. */
  attributes: boolean;
}

/** Anything that may be markup: an angle-bracket run or an ASS override (`{\an8}`). */
const MARKUP_RUN = /<[^<>]*>|\{\\[^{}]*\}/g;

const BASIC = new Set(['i', 'b', 'u']);
const VTT_ONLY = new Set(['c', 'ruby', 'rt', 'v', 'lang']);
/**
 * HTML and subtitle leftovers that carry no words. A name that is not in one of these sets is not
 * touched, so `<u1>` or `<xyz>` stays as text rather than vanishing.
 */
const FOREIGN = new Set([
  'font', 'span', 'div', 'p', 'nobr', 'sup', 'sub', 'small', 'big', 'tt', 'em', 'strong', 'strike', 's',
  'mark', 'a', 'img', 'blink', 'marquee', 'center', 'hr', 'ul', 'ol', 'li', 'table', 'tr', 'td', 'th',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
]);

const NAME = /^([a-zA-Z][a-zA-Z0-9-]*)([\s\S]*)$/;
/**
 * A WebVTT word-level timestamp, matched whole: `<00:00:03.500>`, `<00:03.500>`, `<1:02:03,500>`.
 * Anything shorter or longer between the brackets is text — `<3>`, `<2024>`, `<2 weeks>`, `<5%>`,
 * `<10:30>` — which is why an opener check like `/^<\d/` deleted those words (PR #13 rework).
 */
const WORD_TIMING = /^<\d{1,3}:\d{2}(?::\d{2})?[.,]\d{3}>$/;
const CLASSES = /^(?:\.[\w-]+)*/;

/**
 * Read one `<…>` run. Returns null when the run is prose that happens to contain angle brackets,
 * which is the only answer that never loses a word.
 *
 * A tag is a known name followed by the end of the run, a self-closing slash, `.classes`, or an
 * annotation. An annotation of bare words is prose (`<b and c>`, `<span and more>`), while attributes
 * that carry a value are a tag (`<font color="red">`, `<b class="x">`).
 */
export function parseTag(token: string): Tag | null {
  if (token.length < 3 || token[0] !== '<' || token[token.length - 1] !== '>') return null;
  if (WORD_TIMING.test(token)) {
    return { name: '', close: false, kind: 'wordTiming', classes: '', annotation: '', attributes: false };
  }
  let body = token.slice(1, -1);
  const close = body.startsWith('/');
  if (close) body = body.slice(1);
  const m = NAME.exec(body);
  if (!m) return null; // "< 10", "<$5", "<3", "<-": no element name after the bracket
  const name = m[1].toLowerCase();
  let rest = m[2];
  if (rest.endsWith('/')) rest = rest.slice(0, -1); // <br/> closes itself
  const classes = CLASSES.exec(rest)![0];
  rest = rest.slice(classes.length);
  if (rest !== '' && !/^\s/.test(rest)) return null; // the name runs straight into text: `<u1>` reads as u1
  const annotation = rest.trim();
  const attributes = annotation.includes('=');
  const tag = (kind: TagKind): Tag => ({ name, close, kind, classes, annotation, attributes });
  if (name === 'br') return tag('break');
  if (BASIC.has(name)) {
    if (annotation && !attributes) return null; // `<b and c>`: prose, not bold
    return tag('basic');
  }
  if (VTT_ONLY.has(name)) {
    if (close) return tag('vtt');
    if (attributes) return tag('foreign'); // `<c class="x">`: the HTML form, which WebVTT does not define
    if (name === 'lang') return annotation ? tag('vtt') : tag('foreign'); // `<lang>` alone is not a VTT tag
    if (name === 'v') return tag('vtt'); // `<v Ann>`, `<v.loud Ann>`
    return annotation ? tag('foreign') : tag('vtt'); // `<c>`, `<c.loud>`, `<ruby>`, `<rt>`
  }
  if (FOREIGN.has(name)) {
    if (annotation && !attributes) return null;
    return tag('foreign');
  }
  return null;
}

/**
 * Walk the markup runs of a text and let `map` replace each one. Everything between runs is ordinary
 * text: it is copied through unchanged, or through `escape` when a target needs it escaped. A run the
 * caller's `map` does not recognise is the caller's to keep, so no word can be lost here.
 */
export function replaceMarkup(
  text: string,
  map: (tag: Tag | null, token: string) => string,
  escape?: (text: string) => string,
): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(MARKUP_RUN)) {
    out += escape ? escape(text.slice(last, m.index)) : text.slice(last, m.index);
    out += map(parseTag(m[0]), m[0]);
    last = m.index + m[0].length;
  }
  const tail = text.slice(last);
  return out + (escape ? escape(tail) : tail);
}

/** `<br>` and the spaces around it become a real line break, so the words on either side never join. */
export function breaksToNewlines(text: string): string {
  return text.replace(/[ \t]*<br\s*\/?>[ \t]*/gi, '\n');
}

/** A blank line inside a cue ends the cue early in SRT, WebVTT and SBV, so none may be left behind. */
export function dropBlankLines(text: string): string {
  return text.split('\n').filter((l) => l.trim() !== '').join('\n');
}
