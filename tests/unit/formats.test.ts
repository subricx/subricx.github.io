import { describe, expect, it } from 'vitest';
import {
  decodeBytes, parseSubtitle, detectFormat, serialize, toSrt, convertDoc, outExt, processFile, validateFile,
  parseAssTime, formatAssTime, assTextToText, textToAss, formatSbvTime, cleanSubtitles, DEFAULT_CLEAN, checkLines,
} from '../../src/lib/subtitle';
import { fixtureBytes, fixtureText } from './helpers';

const doc = (name: string) => parseSubtitle(decodeBytes(fixtureBytes(name)).text, { fileName: name }).doc;
const run = (name: string, op: Parameters<typeof processFile>[1], file = name) => processFile({ name: file, bytes: fixtureBytes(name) }, op);
const plain = (d: ReturnType<typeof doc>) => d.cues.map((c) => [c.start, c.end, c.text]);

describe('format detection', () => {
  it('detects SBV, ASS and SSA from the content', () => {
    expect(detectFormat(fixtureText('youtube.sbv'))).toBe('sbv');
    expect(detectFormat(fixtureText('styled.ass'))).toBe('ass');
    expect(detectFormat(fixtureText('legacy.ssa'))).toBe('ass');
    expect(detectFormat('Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Hi')).toBe('ass');
  });
  it('content wins over the extension; SRT and VTT are unaffected', () => {
    expect(detectFormat(fixtureText('basic.srt'), 'x.sbv')).toBe('srt');
    expect(detectFormat(fixtureText('youtube.sbv'), 'x.srt')).toBe('sbv');
    expect(detectFormat(fixtureText('lesson.vtt'), 'x.ass')).toBe('vtt');
    expect(detectFormat(fixtureText('basic.srt'))).toBe('srt');
  });
  it('accepts .sbv, .ass and .ssa files in every tool', () => {
    for (const name of ['a.sbv', 'a.ass', 'a.SSA', 'a.srt', 'a.vtt']) expect(validateFile({ name, size: 10 })).toBeNull();
    expect(validateFile({ name: 'a.txt', size: 10 })?.code).toBe('err.type');
  });
});

describe('SBV', () => {
  it('parses YouTube Studio timing lines and multi-line cues', () => {
    const d = doc('youtube.sbv');
    expect(d.format).toBe('sbv');
    expect(plain(d)).toEqual([
      [1000, 3000, 'Hello there'],
      [3500, 6250, 'Second line\nwith two rows'],
      [62005, 64900, '>> Speaker change'],
    ]);
  });
  it('tolerates CRLF, comma decimals, short fractions and a missing blank line; skips junk', () => {
    const r = parseSubtitle('0:00:01,5,0:00:02.000\r\nA\r\n0:00:03.000,0:00:04.000\r\nB\r\n\r\nnot a cue\r\n\r\n0:00:05.000,0:00:06.000\r\nC\r\n', { fileName: 'x.sbv' });
    expect(plain(r.doc)).toEqual([[1500, 2000, 'A'], [3000, 4000, 'B'], [5000, 6000, 'C']]);
    expect(r.doc.skipped).toEqual([{ line: 6, code: 'not_a_cue' }]);
    expect(r.doc.eol).toBe('\r\n');
  });
  it('formats H:MM:SS.mmm with unpadded hours', () => {
    expect(formatSbvTime(0)).toBe('0:00:00.000');
    expect(formatSbvTime(3723004)).toBe('1:02:03.004');
  });
  it('round-trips byte for byte', () => {
    expect(serialize(doc('youtube.sbv'))).toBe(fixtureText('youtube.sbv'));
  });
  it('SRT → SBV → SRT keeps every time and line; SBV drops markup', () => {
    const srt = doc('basic.srt');
    const sbv = convertDoc(srt, 'sbv').text;
    const back = parseSubtitle(sbv, { fileName: 'x.sbv' }).doc;
    expect(back.format).toBe('sbv');
    expect(plain(back)).toEqual(srt.cues.map((c) => [c.start, c.end, c.text.replace(/<[^>]+>/g, '')]));
    const tagged = parseSubtitle('1\n00:00:01,000 --> 00:00:02,000\n<i>Hi</i> {\\an8}there\n');
    const r = convertDoc(tagged.doc, 'sbv');
    expect(r.text).toBe('0:00:01.000,0:00:02.000\nHi there\n');
    expect(r.notes).toEqual([{ code: 'note.formatting', params: { count: 3 } }]);
  });
  it('a blank line inside a cue cannot end it early', () => {
    const d = parseSubtitle('WEBVTT\n\n00:01.000 --> 00:02.000\nA\n');
    d.doc.cues[0].text = 'A\n\nB';
    expect(serialize(d.doc, 'sbv')).toBe('0:00:01.000,0:00:02.000\nA\nB\n');
  });
});

describe('ASS / SSA reading', () => {
  it('reads Dialogue lines, skips Comment lines and drops text-less drawings', () => {
    const d = doc('styled.ass');
    expect(d.format).toBe('ass');
    expect(plain(d)).toEqual([
      [1000, 3000, 'Hello there'],
      [3500, 6250, '<i>Italic</i> and <b>bold</b>\nsecond line'],
      [7000, 9000, 'Top of the screen, with, commas'],
      [9500, 11000, 'Station sign'],
      [11500, 13000, 'Karaoke hard\nsoft'],
    ]);
    expect(d.cues.map((c) => !!c.top)).toEqual([false, false, true, true, false]);
    expect(d.ass).toMatchObject({ styleCount: 2, tagsRemoved: 8, drawings: 1, ssa: false });
    expect(d.ass!.comments).toHaveLength(1);
  });
  it('follows the Format line field order', () => {
    const text = '[Events]\nFormat: Start, End, Text, Layer\nDialogue: 0:00:01.00,0:00:02.50,Hi, there,0\n';
    // Text is the last field by definition, so a Format line with Text in the middle still reads.
    const d = parseSubtitle('[Events]\nFormat: Start, Layer, End, Style, Text\nDialogue: 0:00:01.00,0,0:00:02.50,Default,Hi, there\n').doc;
    expect(plain(d)).toEqual([[1000, 2500, 'Hi, there']]);
    expect(parseSubtitle(text).doc.format).toBe('ass');
  });
  it('handles overrides: \\an8, \\i1, \\b1, \\N, \\n, \\h, and drops the rest', () => {
    expect(assTextToText('{\\an8}Top')).toMatchObject({ text: 'Top', top: true });
    expect(assTextToText('{\\an2}Bottom').top).toBe(false);
    expect(assTextToText('{\\i1}a{\\i0}\\Nb{\\b1}c').text).toBe('<i>a</i>\nb<b>c</b>');
    expect(assTextToText('a\\nb\\hc').text).toBe('a\nb c');
    expect(assTextToText('{\\fs20\\c&HFF&\\pos(1,2)\\t(0,100,\\i1)}x{note}').text).toBe('x');
    expect(assTextToText('{\\b700}heavy{\\b0}').text).toBe('<b>heavy</b>');
  });
  it('reads SSA v4: Marked field, legacy {\\a6} and top-aligned styles', () => {
    const d = doc('legacy.ssa');
    expect(d.ass!.ssa).toBe(true);
    expect(plain(d)).toEqual([
      [1000, 3000, 'First SSA line'],
      [4000, 6000, 'Shown at the top\nby its style'],
      [7000, 8500, 'Inline top<i> italic</i>'],
    ]);
    expect(d.cues.map((c) => !!c.top)).toEqual([false, true, true]);
  });
  it('parses and formats ASS times (centiseconds)', () => {
    expect(parseAssTime('1:02:03.45')).toBe(3723450);
    expect(parseAssTime('0:00:61.00')).toBeNull();
    expect(formatAssTime(3723456)).toBe('1:02:03.46');
    expect(formatAssTime(0)).toBe('0:00:00.00');
  });
  it('a file with sections but no Dialogue is a fatal no_cues', () => {
    const r = parseSubtitle('[Script Info]\nTitle: x\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n');
    expect(r.fatal?.code).toBe('no_cues');
  });
});

describe('ASS / SSA writing', () => {
  it('writes an unchanged ASS file back with its header, styles and comments intact', () => {
    const out = serialize(doc('styled.ass'));
    const src = fixtureText('styled.ass');
    for (const line of src.split('\n').filter(Boolean)) expect(out).toContain(line);
  });
  it('SRT → ASS uses a default Arial 48 style at 1920×1080', () => {
    const out = convertDoc(doc('basic.srt'), 'ass').text;
    expect(out).toMatch(/^\[Script Info\]\n/);
    expect(out).toContain('PlayResX: 1920\nPlayResY: 1080');
    expect(out).toContain('[V4+ Styles]');
    expect(out).toContain('Style: Default,Arial,48,');
    expect(out).toContain('Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text');
    expect(out).toContain('Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,');
  });
  it('converts markup to override tags', () => {
    expect(textToAss('<i>a</i>\n<b>b</b> <font color="red">c</font>')).toBe('{\\i1}a{\\i0}\\N{\\b1}b{\\b0} c');
    expect(textToAss('x', true)).toBe('{\\an8}x');
  });
  it('SRT → ASS → SRT round-trips times, line breaks, italics and top placement', () => {
    const src = '1\n00:00:01,000 --> 00:00:02,500\n<i>Hello</i>\nworld\n\n2\n00:00:03,000 --> 00:00:04,000\n{\\an8}Up top\n';
    const ass = convertDoc(parseSubtitle(src).doc, 'ass').text;
    const back = parseSubtitle(ass).doc;
    expect(back.cues[1].top).toBe(true);
    expect(toSrt(back).text).toBe(src);
  });
  it('ASS → SRT / VTT keeps top placement and lists what was lost', () => {
    const d = doc('styled.ass');
    const srt = convertDoc(d, 'srt');
    expect(srt.text).toContain('3\n00:00:07,000 --> 00:00:09,000\n{\\an8}Top of the screen, with, commas');
    expect(srt.notes.map((n) => n.code)).toEqual(['note.assStyles', 'note.assTags', 'note.assComments']);
    expect(srt.notes.find((n) => n.code === 'note.assDrawings')).toBeUndefined();
    const vtt = convertDoc(d, 'vtt').text;
    expect(vtt).toContain('00:00:07.000 --> 00:00:09.000 line:0\nTop of the screen');
    expect(vtt).toContain('<i>Italic</i> and <b>bold</b>\nsecond line');
  });
  it('an edited cue is rewritten, untouched cues keep their raw override tags', () => {
    const d = doc('styled.ass');
    const r = cleanSubtitles(d, { ...DEFAULT_CLEAN, removeTags: true });
    const out = serialize(r.doc);
    expect(out).toContain('{\\pos(960,100)\\c&H00FFFF&\\fad(200,200)}Station sign');
    expect(out).toContain('Dialogue: 0,0:00:01.00,0:00:03.00,Default,Mika,0,0,0,,Hello there');
  });
  it('SSA v4 written back stays SSA (.ssa)', () => {
    const d = doc('legacy.ssa');
    const out = serialize(d);
    expect(out).toContain('[V4 Styles]');
    expect(out).toContain('Dialogue: Marked=0,0:00:04.00,0:00:06.00,Top,,0000,0000,0000,,Shown at the top\\Nby its style');
    expect(outExt(d, 'ass')).toBe('ssa');
    expect(outExt(doc('styled.ass'), 'ass')).toBe('ass');
  });
});

describe('pipeline with the new formats', () => {
  it('converts SBV → SRT and refuses other inputs with a mismatch', () => {
    const r = run('youtube.sbv', { kind: 'convert', from: 'sbv', to: 'srt' });
    expect(r.ok).toBe(true);
    expect(r.outName).toBe('youtube.srt');
    expect(r.output!.startsWith('1\n00:00:01,000 --> 00:00:03,000\nHello there')).toBe(true);
    const bad = run('basic.srt', { kind: 'convert', from: 'sbv', to: 'srt' });
    // An SRT file on SBV → SRT is already the wanted format: said plainly, not as a mismatch.
    expect(bad.error).toMatchObject({ code: 'err.already', params: { format: 'SRT' } });
    const wrong = run('lesson.vtt', { kind: 'convert', from: 'sbv', to: 'srt' });
    expect(wrong.error).toMatchObject({ code: 'err.mismatch', params: { detected: 'vtt', expected: 'sbv' } });
  });
  it('SRT→VTT and VTT→SRT pages now also catch SBV and ASS files', () => {
    expect(run('youtube.sbv', { kind: 'convert', to: 'vtt' }).error?.params?.detected).toBe('sbv');
    expect(run('styled.ass', { kind: 'convert', to: 'srt' }).error?.params?.detected).toBe('ass');
  });
  it('converts SRT → SBV and SRT → ASS with the right names', () => {
    expect(run('basic.srt', { kind: 'convert', from: 'srt', to: 'sbv' }).outName).toBe('basic.sbv');
    const a = run('basic.srt', { kind: 'convert', from: 'srt', to: 'ass' });
    expect(a.outName).toBe('basic.ass');
    expect(a.output).toContain('[V4+ Styles]');
  });
  it('ASS → VTT reports lost styling as notes; SSA input is accepted too', () => {
    const r = run('styled.ass', { kind: 'convert', from: 'ass', to: 'vtt' });
    expect(r.ok).toBe(true);
    expect(r.notes.length).toBe(3);
    // The drawing caption is a warning with counts, so 6 → 5 is never silent.
    expect(r.warnings).toContainEqual({ code: 'warn.assDrawings', params: { count: 1, kept: 5, all: 6 } });
    const s = run('legacy.ssa', { kind: 'convert', from: 'ass', to: 'srt' });
    expect(s.outName).toBe('legacy.srt');
    expect(s.cueCount).toBe(3);
  });
  it('timing fixer shifts an ASS file and keeps its styles', () => {
    const r = run('styled.ass', { kind: 'timing', options: { shiftMs: 1000 } });
    expect(r.outName).toBe('styled.retimed.ass');
    expect(r.output).toContain('Dialogue: 0,0:00:02.00,0:00:04.00,Default,Mika,0,0,0,,Hello there');
    expect(r.output).toContain('Style: Sign,Georgia,48');
    const s = run('legacy.ssa', { kind: 'timing', options: { shiftMs: 500 } });
    expect(s.outName).toBe('legacy.retimed.ssa');
  });
  it('cleaner and line checker read SBV', () => {
    const r = run('youtube.sbv', { kind: 'clean', options: DEFAULT_CLEAN });
    expect(r.outName).toBe('youtube.cleaned.sbv');
    expect(r.output).toBe(fixtureText('youtube.sbv'));
    expect(checkLines(doc('youtube.sbv'), { maxChars: 10, maxLines: 1 }).issues.length).toBeGreaterThan(0);
  });
  it('batch writes SBV and ASS', () => {
    const sbv = run('basic.srt', { kind: 'batch', format: 'sbv', renumber: true });
    expect(sbv.outName).toBe('basic.sbv');
    expect(sbv.output!.startsWith('0:00:01.000,0:00:03.000\n')).toBe(true);
    const ass = run('youtube.sbv', { kind: 'batch', format: 'ass', renumber: true, shiftMs: 1000 });
    expect(ass.outName).toBe('youtube.ass');
    expect(ass.output).toContain('Dialogue: 0,0:00:02.00,0:00:04.00,Default,,0,0,0,,Hello there');
    const keep = run('legacy.ssa', { kind: 'batch', format: 'keep', renumber: true });
    expect(keep.outName).toBe('legacy.ssa');
  });
});
