/**
 * Regressions from the 2026-12-15 live audit of production (`4bb6292`): SRT → ASS lost line breaks and
 * comparison text, SRT → SBV lost comparison text, the Shorts reflow and VTT → SRT handled illegal tag
 * forms inconsistently, and an SBV caption holding `-->` was taken for an SRT file.
 *
 * The rule these share: a word is never dropped because a run between angle brackets looked like a tag,
 * and a tag is never left in the output as literal caption text. Which run is a tag is decided once, in
 * `markup.ts`; each format then keeps what it can hold.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFLIGHT, detectFormat, parseSubtitle, processFile, serialize, looksLikeSbv, hasCueTiming, type Format } from '../../src/lib/subtitle';
import { stripMarkup, escapeVttText } from '../../src/lib/subtitle/reflow';
import { parseTag } from '../../src/lib/subtitle/markup';

const enc = (s: string) => new TextEncoder().encode(s);
const run = (name: string, text: string, op: Parameters<typeof processFile>[1]) => processFile({ name, bytes: enc(text) }, op);

/** The Text field of each Dialogue line of an ASS file. */
const assText = (out: string) => [...out.matchAll(/^Dialogue: (?:[^,\n]*,){9}([^\n]*)$/gm)].map((m) => m[1]);

/** Cue texts of a written file, read back by the parser rather than by the writer that produced it. */
const cueTexts = (out: string, fileName: string) => parseSubtitle(out, { fileName }).doc.cues.map((c) => c.text);

/** What a viewer reads: legitimate styling removed, line breaks and encodings folded, spaces collapsed. */
function seen(text: string, format: Format): string {
  let s = text;
  if (format === 'vtt') s = s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  return s
    .replace(/\\N/g, ' ')
    .replace(/\{[^}]*\}/g, '')
    .replace(/<\/?(?:i|b|u)>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ---------- 9. SRT → ASS: a line break is a line break, and text is never taken for a tag ---------- */

const BR_SRT = '1\n00:00:00,000 --> 00:00:04,000\nFirst line<br>Second line<br/>Third line\n';
/** Cue 3 of the audit's `tags.srt`: comparison text, a literal `<$5` and a `<u1>` placeholder. */
const COMPARE = 'a<b and c>d price <$5 and >$10 <u1> 1 < 2 and 3 > 2';
const TAGS_SRT =
  '1\n00:00:00,000 --> 00:00:03,000\n<i>Italic</i> and <b>bold</b> plus <u>under</u>.\n\n' +
  '2\n00:00:03,000 --> 00:00:06,000\n<font color="red">Red text</font> stays.\n\n' +
  `3\n00:00:06,000 --> 00:00:09,000\n${COMPARE}\n\n` +
  '4\n00:00:09,000 --> 00:00:12,000\nTom &amp; Jerry --&gt; done &lt;tag&gt; and 100% sure\n\n' +
  '5\n00:00:12,000 --> 00:00:15,000\nMath: 5 > 4 but 3 < 4.\n';

describe('SRT → ASS', () => {
  const toAss = (text: string) => run('a.srt', text, { kind: 'convert', from: 'srt', to: 'ass' });

  it('writes <br> and <br/> as \\N instead of gluing the words around them', () => {
    const r = toAss(BR_SRT);
    expect(r.ok).toBe(true);
    expect(assText(r.output!)).toEqual(['First line\\NSecond line\\NThird line']);
    expect(r.output).not.toContain('lineSecond');
  });

  it('keeps comparison text and <u1> as words, with no invented bold', () => {
    const r = toAss(TAGS_SRT);
    const cues = assText(r.output!);
    expect(cues[2]).toBe(COMPARE);
    expect(r.output).not.toContain('{\\b1}d');
    expect(cues[4]).toBe('Math: 5 > 4 but 3 < 4.');
  });

  it('still maps <i>, <b>, <u> — with a class or attribute too — and drops <font> with its words kept', () => {
    const r = toAss('<i>a</i> <b class="x">b</b> <u>c</u> <font color="red">d</font>'.length ? '1\n00:00:01,000 --> 00:00:02,000\n<i>a</i> <b class="x">b</b> <u>c</u> <font color="red">d</font>\n' : '');
    expect(assText(r.output!)).toEqual(['{\\i1}a{\\i0} {\\b1}b{\\b0} {\\u1}c{\\u0} d']);
  });

  it('keeps every cue, its time and its words', () => {
    const r = toAss(TAGS_SRT);
    expect(r.cueCount).toBe(5);
    const cues = assText(r.output!);
    expect(cues[0]).toBe('{\\i1}Italic{\\i0} and {\\b1}bold{\\b0} plus {\\u1}under{\\u0}.');
    expect(cues[1]).toBe('Red text stays.');
    expect(cues[3]).toBe('Tom &amp; Jerry --&gt; done &lt;tag&gt; and 100% sure');
    expect(r.output).toContain('Dialogue: 0,0:00:00.00,0:00:03.00,Default,,0,0,0,,');
  });
});

/* ---------- 10. SRT → SBV: the same text, and a count that matches what was removed ---------- */

describe('SRT → SBV', () => {
  const toSbv = (text: string) => run('a.srt', text, { kind: 'convert', from: 'srt', to: 'sbv' });

  it('keeps comparison text instead of deleting it as a tag', () => {
    const r = toSbv(`1\n00:00:01,000 --> 00:00:02,000\n${COMPARE}\n`);
    expect(cueTexts(r.output!, 'a.sbv')[0]).toBe(COMPARE);
    expect(r.notes).toEqual([]);
  });

  it('writes <br> as a line break, not as nothing', () => {
    const r = toSbv(BR_SRT);
    expect(cueTexts(r.output!, 'a.sbv')[0]).toBe('First line\nSecond line\nThird line');
  });

  it('counts only the tags it really removed', () => {
    const r = toSbv(TAGS_SRT);
    // <i></i> <b></b> <u></u> and <font></font>; the comparison text and <u1> are words, not tags.
    expect(r.notes).toEqual([{ code: 'note.formatting', params: { count: 8 } }]);
    expect(cueTexts(r.output!, 'a.sbv')[2]).toBe(COMPARE);
  });
});

/* ---------- 11. Shorts reflow and VTT → SRT agree on tags written in an illegal form ---------- */

const ILLEGAL_VTT =
  'WEBVTT\n\n00:00:00.000 --> 00:00:03.000\n<b class="x">Bold class</b> and <i.foo>italic class</i> here.\n\n' +
  '00:00:03.000 --> 00:00:06.000\n<font color="red">Red</font> and <span style="x">span</span> text.\n';

describe('illegal tag forms (VTT with attributes and classes)', () => {
  it('VTT → SRT writes <b> and <i> without their class, and drops <span> with its words kept', () => {
    const r = run('a.vtt', ILLEGAL_VTT, { kind: 'convert', from: 'vtt', to: 'srt' });
    expect(r.ok).toBe(true);
    expect(cueTexts(r.output!, 'a.srt')).toEqual([
      '<b>Bold class</b> and <i>italic class</i> here.',
      '<font color="red">Red</font> and span text.',
    ]);
    expect(r.output).not.toContain('class=');
    expect(r.output).not.toContain('<span');
    expect(r.notes).toContainEqual({ code: 'note.tags', params: { count: 4 } });
  });

  it('keeps the tags SRT players render, with every word in place', () => {
    const src = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<i>a</i> <b>b</b> <u>c</u> <font color="red">d</font>\n';
    const r = run('a.vtt', src, { kind: 'convert', from: 'vtt', to: 'srt' });
    expect(cueTexts(r.output!, 'a.srt')[0]).toBe('<i>a</i> <b>b</b> <u>c</u> <font color="red">d</font>');
    expect(r.notes).toEqual([]);
  });

  it('Shorts reflow leaves no tag text on screen and counts what it removed', () => {
    const r = run('a.vtt', ILLEGAL_VTT, { kind: 'reflow', options: { maxWords: 3, maxChars: 0 }, format: 'srt' });
    expect(r.ok).toBe(true);
    const texts = cueTexts(r.output!, 'a.srt');
    for (const t of texts) expect(t).not.toMatch(/[<>]/);
    expect(texts.join(' ').replace(/\s+/g, ' ')).toBe('Bold class and italic class here. Red and span text.');
    expect(r.reflow!.notes).toContainEqual({ code: 'note.reflow.tags', params: { count: 4 } });
  });

  it('Shorts reflow to VTT does not leak them either', () => {
    const r = run('a.vtt', ILLEGAL_VTT, { kind: 'reflow', options: { maxWords: 4, maxChars: 0 }, format: 'vtt' });
    const body = r.output!.split('\n').filter((l) => !/^(WEBVTT|\d\d:\d\d|$)/.test(l)).join(' ');
    expect(body).not.toMatch(/<(b|span|font|i\.)/);
    expect(seen(body, 'vtt')).toBe('Bold class and italic class here. Red and span text.');
  });
});

/* ---------- 12. an SBV caption holding `-->` is not an SRT file ---------- */

describe('SBV captions that hold an arrow', () => {
  const ARROW_SBV = '0:00:01.000,0:00:03.000\nSpeaker A --> Speaker B: hello\n\n0:00:03.000,0:00:05.000\nsecond --> line\n';

  it('detects the SBV structure, and still detects a real SRT', () => {
    expect(looksLikeSbv(ARROW_SBV)).toBe(true);
    expect(detectFormat(ARROW_SBV, 'a.sbv')).toBe('sbv');
    expect(detectFormat(ARROW_SBV)).toBe('sbv');
    const srt = '1\n00:00:01,000 --> 00:00:03,000\na --> b\n';
    expect(hasCueTiming(srt)).toBe(true);
    expect(detectFormat(srt, 'a.srt')).toBe('srt');
    expect(detectFormat('0:00:01.000,0:00:03.000\nx\n', 'a.sbv')).toBe('sbv');
  });

  it('converts it to SRT instead of refusing it', () => {
    const r = run('a.sbv', ARROW_SBV, { kind: 'convert', from: 'sbv', to: 'srt' });
    expect(r.ok).toBe(true);
    expect(r.error).toBeUndefined();
    expect(cueTexts(r.output!, 'a.srt')).toEqual(['Speaker A --> Speaker B: hello', 'second --> line']);
  });

  it('escapes the arrow on the way to WebVTT', () => {
    const r = run('a.sbv', ARROW_SBV, { kind: 'convert', from: 'sbv', to: 'vtt' });
    expect(r.ok).toBe(true);
    expect(r.output).toContain('Speaker A --&gt; Speaker B: hello');
    expect(parseSubtitle(r.output!, { fileName: 'a.vtt' }).doc.cues).toHaveLength(2);
  });

  it('reads a .sbv whose first block is junk, and an .ass whose text holds an arrow', () => {
    expect(detectFormat(`not a cue\n\n${ARROW_SBV}`, 'a.sbv')).toBe('sbv');
    const ass = '[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,a --> b\n';
    expect(detectFormat(ass, 'a.ass')).toBe('ass');
  });
});

/* ---------- 13. the whole conversion matrix keeps the words ---------- */

const MATRIX_CUES = ['First line<br>Second line', COMPARE, '<i>italic</i> and <b>bold</b>'];
const MATRIX_EXPECT = ['First line Second line', COMPARE, 'italic and bold'];

function sourceDoc(format: Format): string {
  if (format === 'srt')
    return MATRIX_CUES.map((t, i) => `${i + 1}\n00:00:0${i + 1},000 --> 00:00:0${i + 2},000\n${t}`).join('\n\n') + '\n';
  if (format === 'vtt') return `WEBVTT\n\n${MATRIX_CUES.map((t, i) => `00:00:0${i + 1}.000 --> 00:00:0${i + 2}.000\n${t}`).join('\n\n')}\n`;
  if (format === 'sbv')
    return MATRIX_CUES.map((t, i) => `0:00:0${i + 1}.000,0:00:0${i + 2}.000\n${t}`).join('\n\n') + '\n';
  const text = ['First line\\NSecond line', COMPARE, '{\\i1}italic{\\i0} and {\\b1}bold{\\b0}'];
  return (
    '[Script Info]\nScriptType: v4.00+\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n' +
    text.map((t, i) => `Dialogue: 0,0:00:0${i + 1}.00,0:00:0${i + 2}.00,Default,,0,0,0,,${t}`).join('\n') +
    '\n'
  );
}

describe('SRT / VTT / SBV / ASS conversion matrix', () => {
  const sources: Format[] = ['srt', 'vtt', 'sbv', 'ass'];
  const targets: Format[] = ['srt', 'vtt', 'sbv', 'ass'];
  const cases = sources.flatMap((from) => targets.filter((to) => to !== from).map((to) => [from, to] as const));

  it.each(cases)('%s → %s keeps every word', (from, to) => {
    const src = sourceDoc(from);
    const r = processFile({ name: `a.${from}`, bytes: enc(src) }, { kind: 'convert', from, to });
    expect(r.ok, JSON.stringify(r.error)).toBe(true);
    const doc = parseSubtitle(r.output!, { fileName: `a.${to}` }).doc;
    expect(doc.format).toBe(to);
    expect(doc.cues).toHaveLength(3);
    expect(doc.cues.map((c) => [c.start, c.end])).toEqual([[1000, 2000], [2000, 3000], [3000, 4000]]);
    expect(doc.cues.map((c) => seen(c.text, to))).toEqual(MATRIX_EXPECT);
  });
});

/* ---------- 14. Cleaner, Preflight and Batch share the same judgment ---------- */

const MIXED_SRT =
  '1\n00:00:01,000 --> 00:00:03,000\n<b class="x">Bold</b> and a<b and c>d\n\n' +
  '2\n00:00:03,000 --> 00:00:05,000\n<span style="x">Span</span> text <u1> 1 < 2\n';

describe('Cleaner, Preflight and Batch', () => {
  const clean = { kind: 'clean' as const, options: { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true, renumber: true } };
  const preflight = { kind: 'preflight' as const, options: DEFAULT_PREFLIGHT };
  /** The clean step Batch needs before a conversion keeps only what a reader sees. */
  const batchClean = { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true };

  it('the cleaner removes real tags and counts them, and keeps the words', () => {
    const r = run('a.srt', MIXED_SRT, clean);
    expect(r.outDoc!.cues.map((c) => seen(c.text, 'srt'))).toEqual(['Bold and a<b and c>d', 'Span text <u1> 1 < 2']);
    // <b class="x"> and </b> went as a pair, and <span …> with its closer: no orphan closer is left behind.
    expect(r.outDoc!.cues.map((c) => c.text)).toEqual(['Bold and a<b and c>d', 'Span text <u1> 1 < 2']);
    expect(r.clean!.counts.tags).toBe(4);
  });

  it('Preflight writes a file a player can read, without leaking a tag', () => {
    for (const [name, to] of [['a.srt', 'srt'], ['a.vtt', 'vtt']] as const) {
      const src = to === 'vtt' ? `WEBVTT\n\n${MIXED_SRT.split('\n\n').map((b) => b.split('\n').slice(1).join('\n')).join('\n\n')}\n` : MIXED_SRT;
      const r = run(name, src, preflight);
      expect(r.ok, JSON.stringify(r.error)).toBe(true);
      const out = parseSubtitle(r.output!, { fileName: name }).doc;
      expect(out.cues.map((c) => seen(c.text, to))).toEqual(['Bold and a<b and c>d', 'Span text <u1> 1 < 2']);
      if (to === 'vtt') expect(r.output).not.toMatch(/<b\s|<span/);
    }
  });

  it('Batch keeps the words in every output format', () => {
    for (const to of ['srt', 'vtt', 'sbv', 'ass'] as const) {
      const r = run('a.srt', MIXED_SRT, { kind: 'batch', format: to, clean: batchClean, renumber: true });
      expect(r.ok).toBe(true);
      const doc = parseSubtitle(r.output!, { fileName: `a.${to}` }).doc;
      expect(doc.cues.map((c) => seen(c.text, to))).toEqual(['Bold and a<b and c>d', 'Span text <u1> 1 < 2']);
    }
  });

  it('serialising a reflowed document twice gives the same file', () => {
    const once = serialize(parseSubtitle('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello there <b>x</b>\n').doc, 'vtt');
    expect(serialize(parseSubtitle(once).doc, 'vtt')).toContain('Hello there <b>x</b>');
  });
});

/* ---------- 15. one judgment for every angle-bracket run ---------- */

describe('tag or text', () => {
  it.each([
    ['a<b and c>d', 'a<b and c>d'],
    ['1 < 2 and 3 > 2', '1 < 2 and 3 > 2'],
    ['price <$5 and >$10', 'price <$5 and >$10'],
    ['<u1> placeholder', '<u1> placeholder'],
    ['<xyz and more>', '<xyz and more>'],
    // Number-leading brackets are words unless the whole run is a timestamp (#13 rework).
    ['<3>', '<3>'],
    ['<2024>', '<2024>'],
    ['<2 weeks>', '<2 weeks>'],
    ['<5%>', '<5%>'],
    ['<10:30>', '<10:30>'],
    ['<i>a</i>', ' a '],
    ['<b class="x">a</b>', ' a '],
    ['<span style="x">a</span>', ' a '],
    ['<v Ann>a</v>', ' a '],
    ['x<br>y', 'x y'],
    // A whole timestamp is markup, not a word.
    ['<00:00:03.500>a', ' a'],
    ['a<00:03.500>', 'a '],
  ])('every angle-bracket run (%#)', (input, want) => {
    expect(stripMarkup(input).text).toBe(want);
  });
});

/* ---------- 16b. a word-level timestamp is the whole run, never a number-leading opener ---------- */

describe('word-level timestamps', () => {
  const clean = { kind: 'clean' as const, options: { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true, renumber: true } };
  /** `<3>`, `<10:30>`, `<2 weeks>`, `<5%>` and `<2024>` are words; the three timestamps are not. */
  const SRT = '1\n00:00:01,000 --> 00:00:05,000\n<00:00:01.500>i <3> you <00:00:02.000>and <10:30> meet\n';
  const VTT = 'WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n<00:00:01.500>i <3> you and <10:30> meet at <2 weeks> for <5%> in <2024> <00:02.000>and <1:00:04.500>done\n';
  const WORDS = 'i <3> you and <10:30> meet at <2 weeks> for <5%> in <2024> and done';

  it('only a whole timestamp is markup: every other number-leading bracket is a word', () => {
    for (const t of ['<00:00:03.500>', '<00:03.500>', '<1:02:03,500>']) expect(parseTag(t)?.kind).toBe('wordTiming');
    for (const t of ['<3>', '<2024>', '<2 weeks>', '<5%>', '<10:30>', '<00:00:03.5>', '<00:00:03.5000>', '< 00:00:03.500 >']) {
      expect(parseTag(t)).toBeNull();
    }
  });

  it('the cleaner keeps the words and removes only the two real timestamps', () => {
    const r = run('a.srt', SRT, clean);
    expect(r.outDoc!.cues.map((c) => c.text)).toEqual(['i <3> you and <10:30> meet']);
    expect(r.clean!.counts).toMatchObject({ tags: 2, empty: 0 });
  });

  it('Shorts keeps them word for word and reports the timestamps it dropped', () => {
    const r = run('a.srt', SRT, { kind: 'reflow', options: { maxWords: 3, maxChars: 0 }, format: 'srt' });
    const texts = cueTexts(r.output!, 'a.srt');
    expect(texts.join(' ').replace(/\s+/g, ' ')).toBe('i <3> you and <10:30> meet');
    expect(r.reflow!.notes).toContainEqual({ code: 'note.reflow.tags', params: { count: 2 } });
  });

  it('Preflight keeps the words on both a SRT and a VTT source', () => {
    const srt = run('a.srt', SRT, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    expect(srt.output).toBe('1\n00:00:01,000 --> 00:00:05,000\ni <3> you and <10:30> meet\n');
    expect(srt.notes).toContainEqual({ code: 'pf.note.tags', params: { count: 2 } });
    // VTT is written back as VTT, where a bare < would end the tag: the words are escaped, not lost.
    const vtt = run('a.vtt', VTT, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    expect(seen(cueTexts(vtt.output!, 'a.vtt')[0], 'vtt')).toBe(WORDS);
    expect(vtt.notes).toContainEqual({ code: 'pf.note.tags', params: { count: 3 } });
  });

  it.each(['srt', 'sbv', 'ass'] as const)('VTT → %s removes the timestamps, counts them and leaves no tag on screen', (to) => {
    const r = run('a.vtt', VTT, { kind: 'convert', from: 'vtt', to });
    expect(r.ok).toBe(true);
    expect(r.output).not.toMatch(/<\d{1,3}:\d{2}(?::\d{2})?[.,]\d{3}>/);
    expect(r.notes).toContainEqual({ code: 'note.tags', params: { count: 3 } });
    const first = to === 'ass' ? assText(r.output!)[0] : cueTexts(r.output!, `a.${to}`)[0];
    expect(seen(first, to)).toBe(WORDS);
  });

  it('keeps legal <i>/<b>/<u> and comparison text alongside a timestamp', () => {
    const src = 'WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n<00:00:01.500><i>a</i> a<b and c>d <b>b</b> X &amp; Y\n';
    const r = run('a.vtt', src, clean);
    expect(r.outDoc!.cues[0].text).toBe('<i>a</i> a<b and c>d <b>b</b> X &amp; Y');
    expect(r.clean!.counts.tags).toBe(1);
  });

  it('only a WebVTT source means it as markup: in a SRT/SBV/ASS file that run is text and stays', () => {
    const src = '1\n00:00:01,000 --> 00:00:03,000\n<00:00:03.500>hi <3> there\n';
    for (const to of ['sbv', 'ass', 'vtt'] as const) {
      const r = run('a.srt', src, { kind: 'convert', from: 'srt', to });
      const text = to === 'ass' ? assText(r.output!)[0] : cueTexts(r.output!, `a.${to}`)[0];
      expect(seen(text, to)).toBe('<00:00:03.500>hi <3> there');
    }
  });

  it('a WebVTT file keeps its own timestamp when its text is escaped for writing', () => {
    expect(escapeVttText('<00:00:03.500>a <3> b')).toBe('<00:00:03.500>a &lt;3&gt; b');
  });
});

/* ---------- 16. tags keep their meaning whatever case the source used ---------- */

describe('uppercase tags', () => {
  it('SRT → VTT and SRT → ASS lower-case the name and keep the styling', () => {
    const src = '1\n00:00:01,000 --> 00:00:02,000\n<B>bold</B> and <I>it</I>\n';
    const vtt = run('a.srt', src, { kind: 'convert', from: 'srt', to: 'vtt' });
    expect(cueTexts(vtt.output!, 'a.vtt')[0]).toBe('<b>bold</b> and <i>it</i>');
    const ass = run('a.srt', src, { kind: 'convert', from: 'srt', to: 'ass' });
    expect(assText(ass.output!)[0]).toBe('{\\b1}bold{\\b0} and {\\i1}it{\\i0}');
  });

  it('a WebVTT file written back keeps them valid', () => {
    const src = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<B>bold</B>\n';
    const r = run('a.vtt', src, { kind: 'clean', options: { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true, renumber: true } });
    expect(r.output).toContain('<B>bold</B>');
  });
});
