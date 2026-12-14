import { describe, expect, it } from 'vitest';
import { decodeBytes, parseSubtitle, toSrt, toVtt, serialize, formatTime, formatTimeFor, parseTimestamp, parseOffset, processFile, vttTextToSrt } from '../../src/lib/subtitle';
import { fixtureBytes } from './helpers';

const doc = (name: string) => parseSubtitle(decodeBytes(fixtureBytes(name)).text, { fileName: name }).doc;

describe('time helpers', () => {
  it('formats SRT and VTT times with padded hours', () => {
    expect(formatTime(3723004)).toBe('01:02:03,004');
    expect(formatTime(5, '.')).toBe('00:00:00.005');
  });
  it('clamps negative times to zero', () => expect(formatTime(-50)).toBe('00:00:00,000'));
  it('writes times in the source file\'s notation', () => {
    expect(formatTimeFor(400, 'srt')).toBe('00:00:00,400');
    expect(formatTimeFor(400, 'vtt')).toBe('00:00:00.400');
    expect(formatTimeFor(400, 'sbv')).toBe('00:00:00.400');
  });
  it('parses timestamps', () => {
    expect(parseTimestamp('00:01:02,500')).toBe(62500);
    expect(parseTimestamp('01:02.5')).toBe(62500);
    expect(parseTimestamp('nope')).toBeNull();
  });
  it.each([
    ['1.5', 1500],
    ['-1.5', -1500],
    ['1,5s', 1500],
    ['1500ms', 1500],
    ['+00:00:01,500', 1500],
    ['01:30', 90000],
    ['−2', -2000],
  ])('parses offset %s', (input, ms) => expect(parseOffset(input)).toBe(ms));
  it('rejects bad offsets', () => {
    expect(parseOffset('')).toBeNull();
    expect(parseOffset('abc')).toBeNull();
    expect(parseOffset('1.5 minutes')).toBeNull();
  });
});

describe('SRT → VTT', () => {
  it('writes a WEBVTT header and dot decimals, drops SRT numbers', () => {
    const out = toVtt(doc('basic.srt'));
    expect(out.startsWith('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello, world.')).toBe(true);
    expect(out).not.toMatch(/^1$/m);
  });
  it('keeps CRLF line endings', () => {
    const out = toVtt(doc('crlf-bom.srt'));
    expect(out).toContain('\r\n');
    expect(out.replace(/\r\n/g, '')).not.toContain('\n');
  });
  it('escapes --> inside text', () => {
    const d = parseSubtitle('1\n00:00:01,000 --> 00:00:02,000\na --> b\n').doc;
    expect(toVtt(d)).toContain('a --&gt; b');
  });
});

describe('VTT → SRT', () => {
  it('numbers cues, pads hours, uses commas', () => {
    const out = toSrt(doc('no-hours.vtt')).text;
    expect(out).toBe('1\n00:00:01,000 --> 00:00:02,000\nNo hours\n\n2\n00:01:02,500 --> 00:01:04,000\nStill no hours\n');
  });
  it('removes settings, blocks and VTT-only tags and counts them', () => {
    const r = toSrt(doc('styled.vtt'));
    expect(r.stats).toEqual({ settingsRemoved: 3, styleBlocks: 1, noteBlocks: 2, regionBlocks: 1, tagsRemoved: 5 });
    expect(r.text).toContain('Hello there');
    expect(r.text).toContain('<i>Styled</i> and <b>bold</b> & more');
    expect(r.text).not.toContain('STYLE');
  });
  it('keeps basic tags', () => expect(vttTextToSrt('<i>a</i> <b>b</b> <u>c</u>').text).toBe('<i>a</i> <b>b</b> <u>c</u>'));
  it('round-trips SRT → VTT → SRT', () => {
    const original = decodeBytes(fixtureBytes('basic.srt')).text;
    const vtt = toVtt(parseSubtitle(original).doc);
    expect(toSrt(parseSubtitle(vtt).doc).text).toBe(original);
  });
  it('VTT → VTT keeps header and blocks', () => {
    const out = serialize(doc('styled.vtt'), 'vtt');
    expect(out.startsWith('WEBVTT Kind: captions\nLanguage: en\n\nSTYLE')).toBe(true);
    expect(out.trimEnd().endsWith('NOTE trailing note')).toBe(true);
  });
});

describe('pipeline: convert', () => {
  it('converts a file and names the output', () => {
    const r = processFile({ name: 'lesson.srt', bytes: fixtureBytes('basic.srt') }, { kind: 'convert', to: 'vtt' });
    expect(r.ok).toBe(true);
    expect(r.outName).toBe('lesson.vtt');
    expect(r.cueCount).toBe(3);
  });
  it('flags a format mismatch', () => {
    const r = processFile({ name: 'lesson.srt', bytes: fixtureBytes('styled.ass') }, { kind: 'convert', to: 'vtt' });
    expect(r.ok).toBe(false);
    expect(r.error?.code).toBe('err.mismatch');
  });
  it('says a file is already in the target format instead of pointing at another one', () => {
    const r = processFile({ name: 'lesson.srt', bytes: fixtureBytes('lesson.vtt') }, { kind: 'convert', to: 'vtt' });
    expect(r.ok).toBe(false);
    expect(r.error).toEqual({ code: 'err.already', params: { format: 'VTT' } });
  });
  it('reports VTT features removed for SRT', () => {
    const r = processFile({ name: 'styled.vtt', bytes: fixtureBytes('styled.vtt') }, { kind: 'convert', to: 'srt' });
    expect(r.notes.map((n) => n.code)).toEqual(['note.settings', 'note.style', 'note.note', 'note.region', 'note.tags']);
  });
  it('warns about encoding fallback but still converts', () => {
    const r = processFile({ name: 'cp.srt', bytes: fixtureBytes('cp1252.srt') }, { kind: 'convert', to: 'vtt' });
    expect(r.ok).toBe(true);
    expect(r.warnings[0].code).toBe('warn.encoding');
    expect(r.output).toContain('Café');
  });
  it('warns about skipped blocks with line numbers', () => {
    const r = processFile({ name: 'm.srt', bytes: fixtureBytes('malformed.srt') }, { kind: 'convert', to: 'vtt' });
    expect(r.warnings).toContainEqual({ code: 'warn.skipped', params: { count: 2, lines: '5, 8' } });
  });
  it('fails empty and blank files', () => {
    expect(processFile({ name: 'e.srt', bytes: fixtureBytes('empty.srt') }, { kind: 'inspect' }).error?.code).toBe('err.empty');
    expect(processFile({ name: 'b.srt', bytes: fixtureBytes('blank.srt') }, { kind: 'inspect' }).error?.code).toBe('err.empty');
  });
  it('fails files without cues and points at the line', () => {
    const r = processFile({ name: 'n.srt', bytes: fixtureBytes('no-cues.srt') }, { kind: 'convert', to: 'vtt' });
    expect(r.error).toMatchObject({ code: 'err.nocues', line: 1, params: { example: '00:00:01,000 --> 00:00:03,000' } });
  });
  it('shows a timing example in the file\'s own format when no cues are found', () => {
    const bytes = (s: string) => new TextEncoder().encode(s);
    const ex = (name: string, text: string) => processFile({ name, bytes: bytes(text) }, { kind: 'inspect' }).error?.params?.example;
    expect(ex('a.vtt', 'WEBVTT\n\nhello\n')).toBe('00:00:01.000 --> 00:00:03.000');
    expect(ex('a.sbv', 'hello\nworld\n')).toBe('0:00:01.000,0:00:03.000');
    expect(ex('a.ass', '[Script Info]\nTitle: x\n')).toMatch(/^Dialogue: 0,0:00:01\.00,0:00:03\.00/);
    expect(ex('a.srt', 'hello\n')).toBe('00:00:01,000 --> 00:00:03,000');
  });
  it('outputs no BOM even when the input had one', () => {
    const r = processFile({ name: 'a.srt', bytes: fixtureBytes('crlf-bom.srt') }, { kind: 'convert', to: 'vtt' });
    expect(r.output!.charCodeAt(0)).not.toBe(0xfeff);
  });
});
