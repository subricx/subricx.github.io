import { describe, expect, it } from 'vitest';
import { parseSubtitle } from '../../src/lib/subtitle/parse';
import { toSrt } from '../../src/lib/subtitle/serialize';
import { processFile } from '../../src/lib/subtitle/pipeline';
import {
  allocateTime, escapeVttText, fallbackGraphemes, groupTokens, joinTokens, reflowSubtitles, splitGraphemes, stripMarkup, tokenize,
  type ReflowOptions,
} from '../../src/lib/subtitle/reflow';
import type { Cue, SubtitleDoc } from '../../src/lib/subtitle/types';

const doc = (cues: Cue[]): SubtitleDoc => ({ format: 'srt', cues, blocks: [], eol: '\n', skipped: [] });
const cue = (start: number, end: number, text: string): Cue => ({ start, end, text, line: 1 });
const opts = (o: Partial<ReflowOptions> = {}): ReflowOptions => ({ maxWords: 3, maxChars: 0, ...o });
const textOf = (cues: { text: string }[]) => cues.map((c) => c.text).join(' ');

/** The source text as a reader sees it: markup removed, whitespace collapsed. */
const plain = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

describe('reflow: words and punctuation', () => {
  it('splits English into captions of at most the preset word count without losing text', () => {
    const src = 'The quick brown fox jumps over the lazy dog.';
    const r = reflowSubtitles(doc([cue(0, 4000, src)]), opts());
    expect(r.doc.cues.length).toBe(3);
    for (const c of r.doc.cues) expect(c.text.split(' ').length).toBeLessThanOrEqual(3);
    expect(textOf(r.doc.cues)).toBe(src);
    expect(r.stats.tagsRemoved).toBe(0);
  });

  it('keeps commas and sentence punctuation by default', () => {
    const src = 'Hello, world. How are you?';
    const r = reflowSubtitles(doc([cue(0, 3000, src)]), opts({ maxWords: 4 }));
    expect(textOf(r.doc.cues)).toBe(src);
    expect(r.doc.cues.every((c) => !c.text.includes('  '))).toBe(true);
  });

  it('prefers a punctuation boundary once it falls in the second half of the span', () => {
    const r = reflowSubtitles(doc([cue(0, 3000, 'and then, he left')]), opts({ maxWords: 4 }));
    expect(r.doc.cues[0].text).toBe('and then,');
    expect(r.doc.cues[1].text).toBe('he left');
  });

  it('takes the whole span when the only punctuation is very early', () => {
    const r = reflowSubtitles(doc([cue(0, 3000, 'Hi. How are you')]), opts({ maxWords: 4 }));
    expect(r.doc.cues[0].text).toBe('Hi. How are you');
  });

  it('honours a character limit and never splits a single long word', () => {
    const r = reflowSubtitles(doc([cue(0, 2000, 'abcdefghij klm')]), opts({ maxWords: 10, maxChars: 5 }));
    expect(r.doc.cues.map((c) => c.text)).toEqual(['abcdefghij', 'klm']);
    const url = reflowSubtitles(doc([cue(0, 1000, 'https://subrick.com/x')]), opts({ maxWords: 10, maxChars: 4 }));
    expect(url.doc.cues.map((c) => c.text)).toEqual(['https://subrick.com/x']);
  });

  it('removes sentence-final punctuation only when asked, and keeps other marks', () => {
    const r = reflowSubtitles(doc([cue(0, 3000, 'Hello, world. Next line one more!')]), opts({ maxWords: 4, stripEndPunctuation: true }));
    expect(r.doc.cues.map((c) => c.text)).toEqual(['Hello, world', 'Next line one more']);
    expect(r.stats.punctuationRemoved).toBe(2);
  });

  it('strips formatting tags but keeps their words, and reports the count', () => {
    const r = reflowSubtitles(doc([cue(0, 2000, 'Hello <i>world</i> and <font color="red">you</font>')]), opts({ maxWords: 4 }));
    expect(r.doc.cues.every((c) => !c.text.includes('<'))).toBe(true);
    expect(textOf(r.doc.cues)).toBe('Hello world and you');
    // One per tag, not per opening and closing tag: <i>…</i> and <font>…</font> are two.
    expect(r.stats.tagsRemoved).toBe(2);
  });
});

describe('reflow: a literal < and > in the text', () => {
  const cases = [
    'If a<b and c>d then the price <$5 and >$10 matters.',
    '1 < 2 and 3 > 2',
    'price <$5 and >$10 today',
  ];
  for (const src of cases) {
    it(`keeps every word of “${src}”`, () => {
      const r = reflowSubtitles(doc([cue(0, 4000, src)]), opts({ maxWords: 4 }));
      expect(textOf(r.doc.cues).replace(/\s+/g, ' ').trim()).toBe(src);
      expect(r.stats.tagsRemoved).toBe(0);
    });
  }

  it('removes only the tags a subtitle format defines', () => {
    const src = '<i>a</i> <b>b</b> <u>c</u> <font color="red">d</font> <font face=\'Arial\' size=12>e</font> '
      + '<v Roger>f</v> <c.yellow>g</c> <ruby>h<rt>i</rt></ruby> <lang en>j</lang> <br> k {\\an8} l <00:00:01.000>m';
    const out = stripMarkup(src);
    expect(out.text.replace(/\s+/g, ' ').trim()).toBe('a b c d e f g h i j k l m');
    // <i> <b> <u> <font> <font> <v> <c> <ruby> <rt> <lang> <br> {\\an8} <timestamp>
    expect(out.removed).toBe(13);
  });

  it('does not treat an unknown or unclosed angle bracket run as a tag', () => {
    expect(stripMarkup('a<b>c').text).toBe('a c');
    expect(stripMarkup('a<zzz and b>c').text).toBe('a<zzz and b>c');
    expect(stripMarkup('2 < 3 and 5 > 1').text).toBe('2 < 3 and 5 > 1');
    expect(stripMarkup('<b and c>').text).toBe('<b and c>');
  });
});

describe('reflow: CJK', () => {
  it('splits Chinese by character, not by space', () => {
    const r = reflowSubtitles(doc([cue(0, 3000, '我们今天去看电影吧')]), opts());
    expect(r.doc.cues.map((c) => c.text)).toEqual(['我们今', '天去看', '电影吧']);
    expect(r.doc.cues.every((c) => !c.text.includes(' '))).toBe(true);
    expect(r.doc.cues.map((c) => c.text).join('')).toBe('我们今天去看电影吧');
  });

  it('breaks at Chinese punctuation and never starts a caption with it', () => {
    const r = reflowSubtitles(doc([cue(0, 4000, '你好，世界！今天很好。')]), opts({ maxWords: 4 }));
    expect(r.doc.cues.map((c) => c.text)).toEqual(['你好，世界！', '今天很好。']);
    for (const c of r.doc.cues) expect(c.text.match(/^[，。！？、]/)).toBeNull();
  });

  it('keeps a mixed Chinese and English line in order', () => {
    const src = '我们用 Subrick 处理字幕';
    const r = reflowSubtitles(doc([cue(0, 3000, src)]), opts({ maxWords: 4 }));
    expect(r.doc.cues.map((c) => c.text).join('').replace(/\s+/g, ''))
      .toBe(src.replace(/\s+/g, ''));
  });

  it('counts a character limit in CJK characters', () => {
    const r = reflowSubtitles(doc([cue(0, 2000, '一二三四五六七八')]), opts({ maxWords: 20, maxChars: 4 }));
    expect(r.doc.cues.map((c) => c.text)).toEqual(['一二三四', '五六七八']);
  });
});

describe('reflow: timing', () => {
  it('shares a cue by character weight, ending exactly at the cue end', () => {
    const r = reflowSubtitles(doc([cue(0, 3000, 'aa bb cccc')]), opts({ maxWords: 1 }));
    expect(r.doc.cues.map((c) => [c.start, c.end])).toEqual([[0, 750], [750, 1500], [1500, 3000]]);
  });

  it('keeps every caption at least 1 ms and inside the cue', () => {
    const times = allocateTime(1000, 1003, [1, 1, 1]);
    expect(times).toEqual([{ start: 1000, end: 1001 }, { start: 1001, end: 1002 }, { start: 1002, end: 1003 }]);
    for (let i = 1; i < times.length; i++) expect(times[i].start).toBe(times[i - 1].end);
  });

  it('gives a cue too short for its pieces fewer captions, and says so', () => {
    const r = reflowSubtitles(doc([cue(0, 2, 'one two three four five')]), opts({ maxWords: 1 }));
    expect(r.doc.cues.length).toBeLessThanOrEqual(2);
    for (const c of r.doc.cues) expect(c.end).toBeGreaterThan(c.start);
    expect(textOf(r.doc.cues)).toBe('one two three four five');
    expect(r.stats.cuesSqueezed).toBe(1);
    expect(r.notes.some((n) => n.code === 'note.reflow.squeezed')).toBe(true);
  });

  it('gives a zero-length cue a 1 ms caption instead of dropping it', () => {
    const r = reflowSubtitles(doc([cue(5000, 5000, 'hello there')]), opts({ maxWords: 3 }));
    expect(r.doc.cues).toHaveLength(1);
    expect(r.doc.cues[0]).toMatchObject({ start: 5000, end: 5001, text: 'hello there' });
    expect(r.stats.invalidDuration).toBe(1);
  });

  it('never leaves an empty cue behind', () => {
    const r = reflowSubtitles(doc([cue(0, 1000, '   '), cue(1000, 2000, 'real text')]), opts());
    expect(r.doc.cues.map((c) => c.text)).toEqual(['real text']);
    expect(r.stats.cuesEmpty).toBe(1);
  });

  it('keeps a moved caption’s length instead of squashing it to 1 ms', () => {
    // The reviewer's case: cue 2 sits inside cue 1, cue 3 just after it.
    const r = reflowSubtitles(doc([
      cue(0, 4000, 'alpha beta gamma delta'),
      cue(2000, 2500, 'one two'),
      cue(2600, 3200, 'three four'),
    ]), opts({ maxWords: 2 }));
    const cue2 = r.chunks.filter((c) => c.sourceCue === 1);
    const cue3 = r.chunks.filter((c) => c.sourceCue === 2);
    for (const c of [...cue2, ...cue3]) {
      expect(c.end).toBeGreaterThan(c.start);
      // Each piece keeps its own length (never a 1 ms fragment).
      expect(c.end - c.start).toBeGreaterThanOrEqual(250);
    }
    // cue 2 moves behind the end of cue 1 and keeps its 500 ms.
    expect(cue2.map((c) => [c.start, c.end])).toEqual([[4000, 4500]]);
    expect(cue3[0].start).toBe(4500);
    expect(cue3.map((c) => c.end - c.start)).toEqual([600]);
    // The note says both what moved and that the length was kept.
    expect(r.notes.find((n) => n.code === 'note.reflow.overlap')).toBeTruthy();
  });

  it('keeps the whole output in order without overlaps when the source cues overlapped', () => {
    const r = reflowSubtitles(doc([cue(0, 3000, 'first cue here'), cue(2000, 4000, 'second cue here')]), opts({ maxWords: 2 }));
    const cues = r.doc.cues;
    for (let i = 1; i < cues.length; i++) {
      expect(cues[i].start).toBeGreaterThanOrEqual(cues[i - 1].end);
      expect(cues[i].end).toBeGreaterThan(cues[i].start);
    }
    expect(r.stats.overlapAdjusted).toBeGreaterThan(0);
    expect(cues[cues.length - 1].end).toBeGreaterThanOrEqual(4000);
  });

  it('never puts a caption outside its source cue when the cues do not overlap', () => {
    const cues = [cue(0, 3000, 'one two three four five'), cue(5000, 8000, 'six seven eight nine')];
    const r = reflowSubtitles(doc(cues), opts({ maxWords: 2 }));
    for (const ch of r.chunks) {
      const src = cues[ch.sourceCue];
      expect(ch.start).toBeGreaterThanOrEqual(src.start);
      expect(ch.end).toBeLessThanOrEqual(src.end);
    }
    expect(r.chunks[r.chunks.length - 1].end).toBe(8000);
    expect(r.stats.overlapAdjusted).toBe(0);
  });

  it('gives the leftover milliseconds to the last caption', () => {
    expect(allocateTime(0, 1000, [1, 1, 1])).toEqual([
      { start: 0, end: 333 }, { start: 333, end: 666 }, { start: 666, end: 1000 },
    ]);
    expect(allocateTime(0, 1000, [10, 1, 1])).toEqual([
      { start: 0, end: 832 }, { start: 832, end: 916 }, { start: 916, end: 1000 },
    ]);
    for (const weights of [[1], [2, 3], [1, 1, 1, 1], [5, 2, 9, 1, 1]]) {
      const times = allocateTime(1234, 1234 + 97, weights);
      expect(times[0].start).toBe(1234);
      expect(times[times.length - 1].end).toBe(1234 + 97);
      for (let i = 0; i < times.length; i++) {
        expect(times[i].end).toBeGreaterThan(times[i].start);
        if (i) expect(times[i].start).toBe(times[i - 1].end);
      }
    }
  });

  it('reports zero or negative cue durations instead of hiding them', () => {
    const r = reflowSubtitles(doc([cue(1000, 1000, 'zero'), cue(3000, 2000, 'backwards')]), opts({ maxWords: 2 }));
    expect(r.stats.invalidDuration).toBe(2);
    expect(r.notes.some((n) => n.code === 'note.reflow.invalid')).toBe(true);
    for (const c of r.doc.cues) expect(c.end).toBeGreaterThan(c.start);
  });

  it('escapes the VTT text once and leaves tags and entities alone', () => {
    expect(escapeVttText('Tom & Jerry, x < y, a --> b')).toBe('Tom &amp; Jerry, x &lt; y, a --&gt; b');
    expect(escapeVttText('already &amp; escaped &lt; here')).toBe('already &amp; escaped &lt; here');
    expect(escapeVttText('<i>kept</i> & <c.yellow>tone</c>')).toBe('<i>kept</i> &amp; <c.yellow>tone</c>');
    // A comparison that only looks like a tag is escaped, not written as a broken tag.
    expect(escapeVttText('If a<b and c>d')).toBe('If a&lt;b and c&gt;d');
  });

  it('writes the comparison text of the VTT output as escaped text, not tags', () => {
    const src = 'If a<b and c>d then the price <$5 and >$10 matters.';
    const input = `1\n00:00:00,000 --> 00:00:04,000\n${src}\n\n`;
    const vtt = processFile({ name: 'a.srt', bytes: new TextEncoder().encode(input) }, { kind: 'reflow', options: opts({ maxWords: 4 }), format: 'vtt' });
    expect(vtt.ok).toBe(true);
    expect(vtt.output).toContain('a&lt;b and c&gt;d');
    expect(vtt.output).not.toMatch(/<(?:b|c)[\s>]/);
  });

  it('keeps text intact through the VTT writer, tags and line breaks included', () => {
    const src = 'Hello<br>world <i>and</i> friends & family, a < b.';
    const input = `1\n00:00:00,000 --> 00:00:04,000\n${src}\n\n`;
    const bytes = new TextEncoder().encode(input);
    const srt = processFile({ name: 'a.srt', bytes }, { kind: 'reflow', options: opts({ maxWords: 3 }), format: 'srt' });
    const vtt = processFile({ name: 'a.srt', bytes }, { kind: 'reflow', options: opts({ maxWords: 3 }), format: 'vtt' });
    expect(srt.ok && vtt.ok).toBe(true);
    const srtDoc = parseSubtitle(srt.output!, { fileName: 'a.srt' }).doc;
    const vttDoc = parseSubtitle(vtt.output!, { fileName: 'a.vtt' }).doc;
    const words = (d: typeof srtDoc) => d.cues.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
    // The VTT writer escapes & and <; a player decodes them back to the same text.
    const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    expect(decode(words(vttDoc))).toBe(words(srtDoc));
    expect(decode(words(vttDoc))).toContain('Hello world and friends & family, a < b.');
    expect(words(vttDoc)).toContain('&amp;');
    expect(words(vttDoc)).toContain('&lt;');
    expect(words(vttDoc)).not.toContain('&amp;amp;');
    expect(vttDoc.cues.every((c) => !/<(?:i|b|u|font|\/)/.test(c.text))).toBe(true);
  });

  it('decodes a VTT source’s character references in SRT output, and still escapes VTT output once', () => {
    const input = 'WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nTom &amp; Jerry say a &lt; b and c &gt; d.\n';
    const bytes = new TextEncoder().encode(input);
    const srt = processFile({ name: 'a.vtt', bytes }, { kind: 'reflow', options: opts({ maxWords: 6 }), format: 'srt' });
    expect(srt.ok).toBe(true);
    expect(srt.outFormat).toBe('srt');
    const srtDoc = parseSubtitle(srt.output!, { fileName: 'a.reflow.srt' }).doc;
    const srtWords = srtDoc.cues.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
    // What a reader of the SRT sees: the characters the VTT was showing, not the references.
    expect(srtWords).toBe('Tom & Jerry say a < b and c > d.');
    expect(srt.output).not.toContain('&amp;');
    expect(srt.output).not.toContain('&lt;');
    // The VTT output of the same file keeps one level of escaping, never two.
    const vtt = processFile({ name: 'a.vtt', bytes }, { kind: 'reflow', options: opts({ maxWords: 6 }), format: 'vtt' });
    expect(vtt.output).not.toContain('&amp;amp;');
    expect(vtt.output).not.toContain('&lt;lt;');
    const vttDoc = parseSubtitle(vtt.output!, { fileName: 'a.reflow.vtt' }).doc;
    const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    expect(decode(vttDoc.cues.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim())).toBe('Tom & Jerry say a < b and c > d.');
  });

  it('returns a parseable SRT and VTT through the pipeline', () => {
    const input = '1\n00:00:00,000 --> 00:00:04,000\nThe quick brown fox jumps over the lazy dog.\n\n';
    const bytes = new TextEncoder().encode(input);
    const srt = processFile({ name: 'a.srt', bytes }, { kind: 'reflow', options: opts(), format: 'srt' });
    expect(srt.ok).toBe(true);
    expect(srt.outName).toBe('a.reflow.srt');
    const parsed = parseSubtitle(srt.output!, { fileName: 'a.reflow.srt' });
    expect(parsed.fatal).toBeUndefined();
    expect(parsed.doc.cues.length).toBe(srt.outDoc!.cues.length);
    expect(srt.reflow!.stats.cuesOut).toBe(3);
    expect(toSrt(parsed.doc).text).toBe(srt.output);

    const vtt = processFile({ name: 'a.srt', bytes }, { kind: 'reflow', options: opts(), format: 'vtt' });
    expect(vtt.outName).toBe('a.reflow.vtt');
    expect(vtt.output!.startsWith('WEBVTT\n\n00:00:00.000 --> ')).toBe(true);
  });
});

describe('reflow: graphemes', () => {
  it('keeps emoji, flags and combining marks whole', () => {
    expect(splitGraphemes('👨‍👩‍👧‍👦')).toHaveLength(1);
    expect(splitGraphemes('🇨🇳')).toHaveLength(1);
    expect(splitGraphemes('e\u0301')).toHaveLength(1);
    expect(fallbackGraphemes('👨‍👩‍👧‍👦🇨🇳e\u0301a')).toEqual(['👨‍👩‍👧‍👦', '🇨🇳', 'e\u0301', 'a']);
  });

  it('does not split a CJK caption inside an emoji', () => {
    const r = reflowSubtitles(doc([cue(0, 3000, '我们👨‍👩‍👧‍👦去看电影')]), opts({ maxWords: 2 }));
    expect(r.doc.cues.map((c) => c.text).join('')).toBe('我们👨‍👩‍👧‍👦去看电影');
    expect(r.doc.cues.some((c) => c.text.includes('👨'))).toBe(true);
    for (const c of r.doc.cues) expect(c.text).not.toMatch(/^[\u200D\u{1F3FB}-\u{1F3FF}]/u);
  });

  it('treats a number with punctuation as one word', () => {
    const { tokens } = tokenize('It costs £1,000.50 today');
    expect(tokens.map((t) => t.text)).toEqual(['It', 'costs', '£1,000.50', 'today']);
  });
});

describe('reflow: helpers', () => {
  it('tokenizes words with their punctuation and spacing', () => {
    const { tokens } = tokenize('One, two. Three');
    expect(tokens.map((t) => t.text)).toEqual(['One,', 'two.', 'Three']);
    expect(tokens.map((t) => t.spaceBefore)).toEqual([false, true, true]);
    expect(tokens.map((t) => t.endsPunct)).toEqual([true, true, false]);
    expect(joinTokens(tokens)).toBe('One, two. Three');
  });

  it('groups without dropping or reordering a token', () => {
    const { tokens } = tokenize('alpha beta gamma delta epsilon');
    const groups = groupTokens(tokens, 2, 0);
    expect(groups.flat().map((t) => t.text)).toEqual(tokens.map((t) => t.text));
    expect(groups.every((g) => g.length <= 2)).toBe(true);
  });

  it('produces the same words as the source for every preset', () => {
    const src = '  One  two, three; four!  Five? ';
    for (const maxWords of [1, 2, 3, 4]) {
      const r = reflowSubtitles(doc([cue(0, 5000, src)]), opts({ maxWords }));
      expect(textOf(r.doc.cues)).toBe(plain(src));
    }
  });
});
