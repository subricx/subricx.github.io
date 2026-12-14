/**
 * Data-correctness regressions found by the 2026-12-14 full-site audit: what a converted, cleaned or
 * batched file says must match what the source said, and every loss must be reported.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  DEFAULT_CLEAN,
  cleanSubtitles,
  decodeBytes,
  detectRolling,
  hasSingleLineRuns,
  parseSubtitle,
  processFile,
  toVtt,
  type FileResult,
} from '../../src/lib/subtitle';
import { recommendConverter } from '../../src/lib/tools';
import { fixtureBytes, fixtureText } from './helpers';

const enc = (s: string) => new TextEncoder().encode(s);
const run = (name: string, bytes: Uint8Array, op: Parameters<typeof processFile>[1]) => processFile({ name, bytes }, op);
/** Cue texts of a VTT file written by the converter (header and blank lines dropped). */
function vttCues(out: string): string[] {
  return out
    .replace(/^\uFEFF?WEBVTT[^\n]*\n(?:[^\n]+\n)*\n/, '')
    .split(/\n{2,}/)
    .map((b) => b.split('\n').slice(1).join('\n').trim())
    .filter((s) => s !== '');
}

/** Every '<' left in VTT cue text must open a tag WebVTT defines; a bare one would swallow the rest of the line. */
const VTT_TAG_OK = /^<(?:(?:c|i|b|u|ruby|rt)(?:\.[\w-]+)*|v(?:\.[\w-]+)*(?:\s[^<>]*)?|lang(?:\.[\w-]+)*\s[^<>]+|\/(?:c|i|b|u|ruby|rt|v|lang))>$/;
function assertValidVttCueText(text: string) {
  for (const m of text.matchAll(/<[^<>]*>/g)) {
    expect(VTT_TAG_OK.test(m[0]), `raw < in output: ${m[0]}`).toBe(true);
  }
  expect(text).not.toMatch(/&(?!(?:amp|lt|gt|nbsp|lrm|rlm|#[0-9]+|#[xX][0-9a-fA-F]+);)/);
}

/* ---------- 1. every →VTT escapes & and <, keeps real VTT tags, loses no text ---------- */

describe('→VTT cue text', () => {
  it('escapes & and < in SRT text', () => {
    const r = run('a.srt', fixtureBytes('special-chars.srt'), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(vttCues(r.output!)).toEqual([
      'R&amp;D budget &lt; 5% &amp; more',
      'a&lt;b and c&gt;d',
      'Use --&gt; to split',
    ]);
    for (const cue of vttCues(r.output!)) assertValidVttCueText(cue);
  });

  it('keeps comparison text instead of deleting it as a tag, and does not call it a tag', () => {
    const r = run('a.srt', enc('1\n00:00:01,000 --> 00:00:02,000\na<b and c>d\n'), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(r.output).toContain('a&lt;b and c&gt;d');
    expect(r.output).not.toContain('\nad\n');
    expect(r.notes.find((n) => n.code === 'note.vttTags')).toBeUndefined();
  });

  it.each([
    ['5 < 10', '5 &lt; 10'],
    ['1 < 2 and 3 > 2', '1 &lt; 2 and 3 &gt; 2'],
    ['AT&T', 'AT&amp;T'],
    ['x<y>z? no <xyz here', 'x&lt;y&gt;z? no &lt;xyz here'],
  ])('keeps plain text %s', (input, want) => {
    const r = run('a.srt', enc(`1\n00:00:01,000 --> 00:00:02,000\n${input}\n`), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(vttCues(r.output!)[0]).toBe(want);
    assertValidVttCueText(vttCues(r.output!)[0]);
  });

  it('does not escape what is already an entity', () => {
    const r = run('a.srt', enc('1\n00:00:01,000 --> 00:00:02,000\nTom &amp; Jerry & more\n'), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(vttCues(r.output!)[0]).toBe('Tom &amp; Jerry &amp; more');
  });

  it('keeps the tags WebVTT defines, with their classes and annotation', () => {
    const text = '<v Alice>Hi</v> <c.loud>there</c> <i.italic>world</i> <ruby>漢<rt>kan</rt></ruby> <lang en-US>ok</lang>';
    const r = run('a.srt', enc(`1\n00:00:01,000 --> 00:00:02,000\n${text}\n`), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(vttCues(r.output!)[0]).toBe(text);
    assertValidVttCueText(vttCues(r.output!)[0]);
  });

  it('removes <font> and friends, keeps the words, and counts them', () => {
    const r = run('a.srt', enc('1\n00:00:01,000 --> 00:00:02,000\n<font color="#fff">Hi <span class="x">there</span></font>\n'), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(vttCues(r.output!)[0]).toBe('Hi there');
    expect(r.notes).toContainEqual({ code: 'note.vttTags', params: { count: 2 } });
  });

  it('applies to SBV → VTT and ASS → VTT as well', () => {
    const sbv = run('a.sbv', enc('0:00:01.000,0:00:02.000\nR&D < 5% & a<b c>d\n'), { kind: 'convert', to: 'vtt', from: 'sbv' });
    expect(vttCues(sbv.output!)[0]).toBe('R&amp;D &lt; 5% &amp; a&lt;b c&gt;d');
    const ass = run(
      'a.ass',
      enc('[Script Info]\nScriptType: v4.00+\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,R&D < 5% & a<b c>d\n'),
      { kind: 'convert', to: 'vtt', from: 'ass' },
    );
    expect(vttCues(ass.output!)[0]).toBe('R&amp;D &lt; 5% &amp; a&lt;b c&gt;d');
  });

  it('applies in Batch when the output format is VTT', () => {
    const r = run('special-chars.srt', fixtureBytes('special-chars.srt'), { kind: 'batch', format: 'vtt', clean: null, renumber: true });
    expect(vttCues(r.output!)[1]).toBe('a&lt;b and c&gt;d');
  });

  it('leaves a file that is already VTT untouched', () => {
    const src = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<i>a</i> & b\n';
    const out = toVtt(parseSubtitle(src).doc);
    expect(out).toContain('<i>a</i> & b');
  });
});

/* ---------- 2. Batch merges YouTube rolling repeats even with the cleaner off ---------- */

describe('Batch and YouTube rolling captions', () => {
  const cleanOn = { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true };

  it('merges the repeats with the cleaner off, as the converters do, and says so', () => {
    const r = run('youtube-rolling.vtt', fixtureBytes('youtube-rolling.vtt'), { kind: 'batch', format: 'vtt', clean: null, renumber: true });
    expect(r.cueCount).toBe(12);
    expect(r.notes).toContainEqual({ code: 'note.rolling', params: { count: 23 } });
    expect(r.output).not.toMatch(/<c>|<\d\d:\d\d/);
  });

  it('merges them with the cleaner on and still says so', () => {
    const r = run('youtube-rolling.vtt', fixtureBytes('youtube-rolling.vtt'), { kind: 'batch', format: 'vtt', clean: cleanOn, renumber: true });
    expect(r.cueCount).toBe(12);
    expect(r.notes.some((n) => n.code === 'note.rolling')).toBe(true);
  });

  it('keeps a line the speaker really said twice', () => {
    for (const clean of [null, cleanOn]) {
      const r = run('youtube-rolling.vtt', fixtureBytes('youtube-rolling.vtt'), { kind: 'batch', format: 'vtt', clean, renumber: true });
      expect(r.outDoc!.cues.map((c) => c.text).filter((x) => x === "it's worth it")).toHaveLength(2);
    }
  });

  it('leaves an ordinary file alone', () => {
    const r = run('basic.srt', fixtureBytes('basic.srt'), { kind: 'batch', format: 'vtt', clean: null, renumber: true });
    expect(r.cueCount).toBe(3);
    expect(r.notes).toEqual([]);
  });
});

/* ---------- 3. UTF-16 without a BOM is read, and nothing else is mistaken for it ---------- */

function utf16(text: string, bigEndian = false): Uint8Array {
  const bytes = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    bytes[i * 2] = bigEndian ? c >> 8 : c & 0xff;
    bytes[i * 2 + 1] = bigEndian ? c & 0xff : c >> 8;
  }
  return bytes;
}
const SRT_EN = '1\n00:00:01,000 --> 00:00:03,000\nHello, world.\n\n2\n00:00:03,000 --> 00:00:05,000\nSecond line.\n';
const SRT_ZH = '1\n00:00:01,000 --> 00:00:03,000\n你好，这是中文字幕。\n\n2\n00:00:03,000 --> 00:00:05,000\n第二句。\n';

describe('UTF-16 without a BOM', () => {
  it.each([
    ['LE', false],
    ['BE', true],
  ])('reads English %s', (_, be) => {
    const dec = decodeBytes(utf16(SRT_EN, be));
    expect(dec.encoding).toBe(be ? 'utf-16be' : 'utf-16le');
    expect(dec.text).toBe(SRT_EN);
    const r = run('a.srt', utf16(SRT_EN, be), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(r.ok).toBe(true);
    expect(r.cueCount).toBe(2);
    expect(vttCues(r.output!)[0]).toBe('Hello, world.');
  });

  it.each([
    ['LE', false],
    ['BE', true],
  ])('reads Chinese %s', (_, be) => {
    const dec = decodeBytes(utf16(SRT_ZH, be));
    expect(dec.encoding).toBe(be ? 'utf-16be' : 'utf-16le');
    const r = run('a.srt', utf16(SRT_ZH, be), { kind: 'convert', to: 'vtt', from: 'srt' });
    expect(r.ok).toBe(true);
    expect(vttCues(r.output!)[0]).toBe('你好，这是中文字幕。');
  });

  it('still reads UTF-16 with a BOM', () => {
    expect(decodeBytes(fixtureBytes('utf16le.srt')).encoding).toBe('utf-16le');
    expect(decodeBytes(fixtureBytes('utf16be.srt')).encoding).toBe('utf-16be');
  });

  it('does not mistake UTF-8, ASCII or GBK text for UTF-16', () => {
    const ascii = fixtureBytes('basic.srt');
    expect(decodeBytes(ascii).encoding).toBe('utf-8');
    const utf8zh = enc(SRT_ZH);
    expect(decodeBytes(utf8zh).encoding).toBe('utf-8');
    expect(decodeBytes(utf8zh).text).toBe(SRT_ZH);
    // GBK bytes of the same sentences: no NUL bytes anywhere, so the UTF-16 check must stay out of the way.
    const gbk = Uint8Array.from([49, 10, 48, 48, 58, 48, 48, 58, 48, 49, 44, 48, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 51, 44, 48, 48, 48, 10, 180, 243, 188, 210, 186, 195, 163, 172, 187, 182, 211, 173, 187, 216, 181, 189, 206, 210, 181, 196, 198, 181, 181, 192, 10]);
    const dec = decodeBytes(gbk);
    expect(dec.encoding).toBe('gb18030');
    expect(dec.text).toContain('大家好，欢迎回到我的频道');
  });

  it('does not turn a binary file into text by guessing UTF-16', () => {
    const junk = Uint8Array.from([0, 1, 2, 3, 0, 5, 0, 7, 0, 9, 0, 11, 0, 13, 0, 15]);
    const dec = decodeBytes(junk);
    expect(dec.encoding).not.toBe('utf-16le');
    expect(dec.encoding).not.toBe('utf-16be');
  });
});

/* ---------- 4. a cue that ends before it starts is never written out silently ---------- */

const INVERTED = '1\n00:00:01,000 --> 00:00:02,000\nok\n\n2\n00:00:05,000 --> 00:00:04,000\nbad\n';

describe('end before start', () => {
  it.each([
    ['convert', { kind: 'convert', to: 'vtt', from: 'srt' } as const],
    ['clean', { kind: 'clean', options: DEFAULT_CLEAN } as const],
    ['batch', { kind: 'batch', format: 'vtt', clean: null, renumber: true } as const],
  ])('%s warns with a count and the line', (_, op) => {
    const r = run('a.srt', enc(INVERTED), op);
    expect(r.ok).toBe(true);
    expect(r.warnings).toContainEqual({ code: 'warn.endBeforeStart', params: { count: 1, lines: '6' } });
  });

  it('does not warn about a normal file', () => {
    expect(run('a.srt', fixtureBytes('basic.srt'), { kind: 'convert', to: 'vtt', from: 'srt' }).warnings).toEqual([]);
  });

  it('leaves the timing fixer able to take the file and repair it', () => {
    const diagnosed = run('a.srt', enc(INVERTED), { kind: 'timing', options: { fixInvalid: true } });
    expect(diagnosed.ok).toBe(true);
    expect(diagnosed.outDoc!.cues.every((c) => c.end > c.start)).toBe(true);
    // Repaired rather than merely reported: no end-before-start warning on the fixer's own output.
    expect(diagnosed.warnings.some((w) => w.code === 'warn.endBeforeStart')).toBe(false);
  });
});

/* ---------- 5. one-line rolling captions merge; lines said twice do not ---------- */

describe('one-line YouTube rolling captions', () => {
  it('merges the repeats of a file that shows the pattern', () => {
    const r = run('rolling-single-line.vtt', fixtureBytes('rolling-single-line.vtt'), { kind: 'clean', options: DEFAULT_CLEAN });
    expect(r.outDoc!.cues.map((c) => [c.start, c.end, c.text])).toEqual([
      [1000, 4000, 'hello'],
      [4000, 6000, 'world'],
    ]);
    expect(r.clean!.counts.rolling).toBe(3);
  });

  it('does not merge a line said twice on purpose', () => {
    const doc = parseSubtitle(fixtureText('repeated-single-line.srt')).doc;
    // The file repeats every line, so it is detected as rolling, but no line runs three cues.
    expect(detectRolling(doc.cues)).toBe(true);
    expect(hasSingleLineRuns(doc.cues)).toBe(false);
    const r = cleanSubtitles(doc, DEFAULT_CLEAN);
    expect(r.doc.cues.map((c) => c.text)).toEqual(['No.', 'No.', 'Go, go!', 'Go, go!', 'Waited for you.', 'Waited for you.', "That's all.", "That's all."]);
    expect(r.counts.rolling).toBe(0);
  });

  it('keeps a real repeat inside a real rolling file (the two-line case)', () => {
    const r = run('youtube-rolling.vtt', fixtureBytes('youtube-rolling.vtt'), { kind: 'clean', options: DEFAULT_CLEAN });
    expect(r.outDoc!.cues.map((c) => c.text).filter((x) => x === "it's worth it")).toHaveLength(2);
    expect(hasSingleLineRuns(parseSubtitle(fixtureText('youtube-rolling.vtt')).doc.cues)).toBe(false);
  });
});

/* ---------- 6. a drawing caption that cannot be converted is counted, not dropped quietly ---------- */

describe('ASS drawing captions', () => {
  it('warns with the cue count for ASS → SRT and ASS → VTT', () => {
    for (const to of ['srt', 'vtt'] as const) {
      const r = run('styled.ass', fixtureBytes('styled.ass'), { kind: 'convert', to, from: 'ass' });
      expect(r.ok).toBe(true);
      expect(r.cueCount).toBe(5);
      expect(r.warnings).toContainEqual({ code: 'warn.assDrawings', params: { count: 1, kept: 5, all: 6 } });
    }
  });

  it('warns in Batch when the output leaves ASS', () => {
    const r = run('styled.ass', fixtureBytes('styled.ass'), { kind: 'batch', format: 'srt', clean: null, renumber: true });
    expect(r.warnings.some((w) => w.code === 'warn.assDrawings')).toBe(true);
  });

  it('does not warn when the drawing stays in the ASS file', () => {
    const r = run('styled.ass', fixtureBytes('styled.ass'), { kind: 'timing', options: { shiftMs: 1000 } });
    expect(r.warnings.some((w) => w.code === 'warn.assDrawings')).toBe(false);
    expect(r.output).toContain('{\\p1}m 0 0 l 100 0 100 100 0 100{\\p0}');
  });
});

/* ---------- 7. a file in the wrong format gets a converter that keeps the target ---------- */

describe('recommended converter after a wrong file', () => {
  it('never sends an ASS → SRT user who picked an SRT file to SRT → VTT', () => {
    const r: FileResult = run('a.srt', fixtureBytes('basic.srt'), { kind: 'convert', from: 'ass', to: 'srt' });
    expect(r.error).toEqual({ code: 'err.already', params: { format: 'SRT' } });
    expect(recommendConverter('srt', 'srt', 'ass-to-srt')).toBeNull();
  });

  it('offers the page that takes this file into the wanted target', () => {
    expect(recommendConverter('sbv', 'vtt')).toBe('sbv-to-vtt');
    expect(recommendConverter('srt', 'vtt', 'sbv-to-vtt')).toBe('srt-to-vtt');
    expect(recommendConverter('ass', 'srt')).toBe('ass-to-srt');
  });

  it('falls back to a page that at least takes this file, never to another target first', () => {
    expect(recommendConverter('ass', 'sbv')).toBe('ass-to-srt');
    expect(recommendConverter('srt', 'vtt', 'srt-to-vtt')).toBe('srt-to-sbv');
  });
});

/* ---------- 8. no lookbehind: Safari before 16.4 fails to parse the whole script ---------- */

describe('script syntax older Safari can parse', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name);
      return statSync(p).isDirectory() ? walk(p) : /\.(ts|astro|mjs|js)$/.test(name) ? [p] : [];
    });

  it('has no lookbehind assertion in the shipped sources', () => {
    const root = fileURLToPath(new URL('../../src', import.meta.url));
    const offenders = walk(root).filter((f) => /\(\?<[=!]/.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')));
    expect(offenders.map((f) => f.slice(root.length))).toEqual([]);
  });

  it('still removes spaces around full-width punctuation', () => {
    const src = '1\n00:00:01,000 --> 00:00:04,000\n他说 ，这样（ 开头 ） 好\n';
    const r = cleanSubtitles(parseSubtitle(src).doc, { ...DEFAULT_CLEAN, collapseRolling: false });
    expect(r.doc.cues[0].text).toBe('他说，这样（开头） 好');
    expect(r.counts.spaces).toBeGreaterThan(0);
  });
});
