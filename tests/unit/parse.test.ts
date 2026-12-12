import { describe, expect, it } from 'vitest';
import { decodeBytes, parseSubtitle, detectFormat, detectEol, looksLikeVtt, encodeUtf8 } from '../../src/lib/subtitle';
import { fixtureBytes, fixtureText } from './helpers';

const parseFx = (name: string) => parseSubtitle(decodeBytes(fixtureBytes(name)).text, { fileName: name });

describe('encoding', () => {
  it('decodes plain UTF-8', () => {
    const d = decodeBytes(fixtureBytes('basic.srt'));
    expect(d.encoding).toBe('utf-8');
    expect(d.fallback).toBe(false);
  });
  it('strips a UTF-8 BOM', () => {
    const d = decodeBytes(fixtureBytes('crlf-bom.srt'));
    expect(d.text.charCodeAt(0)).not.toBe(0xfeff);
    expect(d.text.startsWith('1')).toBe(true);
  });
  it('decodes UTF-16LE by BOM', () => {
    const d = decodeBytes(fixtureBytes('utf16le.srt'));
    expect(d.encoding).toBe('utf-16le');
    expect(d.text).toContain('Héllo');
  });
  it('decodes UTF-16BE by BOM', () => {
    const d = decodeBytes(fixtureBytes('utf16be.srt'));
    expect(d.encoding).toBe('utf-16be');
    expect(d.text).toContain('Hello');
  });
  it('falls back to windows-1252 and flags it', () => {
    const d = decodeBytes(fixtureBytes('cp1252.srt'));
    expect(d.encoding).toBe('windows-1252');
    expect(d.fallback).toBe(true);
    expect(d.text).toContain('Café “quoted”');
  });
  it('encodes output as UTF-8 without BOM', () => {
    const b = encodeUtf8('\uFEFFabc');
    expect(Array.from(b)).toEqual([97, 98, 99]);
  });
});

describe('format & line endings', () => {
  it('detects VTT by header', () => expect(detectFormat('WEBVTT\n\n')).toBe('vtt'));
  it('detects VTT by extension when header is missing', () => expect(detectFormat('00:01.000 --> 00:02.000', 'a.vtt')).toBe('vtt'));
  it('defaults to SRT', () => expect(detectFormat('1\n00:00:01,000 --> 00:00:02,000\nx')).toBe('srt'));
  it('does not treat WEBVTTX as VTT', () => expect(looksLikeVtt('WEBVTTX\n')).toBe(false));
  it('detects CRLF', () => expect(detectEol('a\r\nb')).toBe('\r\n'));
  it('detects LF', () => expect(detectEol('a\nb')).toBe('\n'));
});

describe('SRT parsing', () => {
  it('parses a basic file', () => {
    const { doc, fatal } = parseFx('basic.srt');
    expect(fatal).toBeUndefined();
    expect(doc.cues).toHaveLength(3);
    expect(doc.cues[0]).toMatchObject({ id: '1', start: 1000, end: 3000, text: 'Hello, world.' });
    expect(doc.cues[1].text).toBe('This is the second line\nwith two lines.');
  });
  it('handles BOM + CRLF and remembers CRLF', () => {
    const { doc } = parseFx('crlf-bom.srt');
    expect(doc.cues).toHaveLength(3);
    expect(doc.eol).toBe('\r\n');
    expect(doc.cues[0].text).toBe('Hello, world.');
  });
  it('accepts dot decimals and short fractions', () => {
    const { doc } = parseFx('dot-decimal.srt');
    expect(doc.cues[0].end).toBe(2500);
    expect(doc.cues[1].start).toBe(3500);
    expect(doc.cues[1].end).toBe(4750);
  });
  it('recovers cues with missing blank lines', () => {
    const { doc } = parseFx('missing-blank.srt');
    expect(doc.cues.map((c) => c.text)).toEqual(['First', 'Second', 'Third, no number']);
    expect(doc.skipped).toHaveLength(0);
  });
  it('skips malformed blocks and reports line numbers', () => {
    const { doc } = parseFx('malformed.srt');
    expect(doc.cues.map((c) => c.text)).toEqual(['Good one', 'Good two']);
    expect(doc.skipped.map((s) => s.line)).toEqual([5, 8]);
  });
  it('fails with the first bad line when there are no cues', () => {
    const { fatal } = parseFx('no-cues.srt');
    expect(fatal).toMatchObject({ code: 'no_cues', line: 1 });
    expect(fatal?.snippet).toBe('This is not');
  });
  it('handles CR-only line endings', () => {
    const { doc } = parseFx('cr-only.srt');
    expect(doc.cues).toHaveLength(1);
    expect(doc.cues[0].text).toBe('Old Mac');
  });
  it('rejects out-of-range minutes', () => {
    const { doc } = parseSubtitle('1\n00:75:00,000 --> 00:76:00,000\nx\n\n2\n00:00:01,000 --> 00:00:02,000\ny\n');
    expect(doc.cues).toHaveLength(1);
    expect(doc.skipped).toHaveLength(1);
  });
  it('records the source line of each cue', () => {
    const { doc } = parseFx('basic.srt');
    expect(doc.cues.map((c) => c.line)).toEqual([2, 6, 11]);
  });
});

describe('VTT parsing', () => {
  it('parses timestamps without hours', () => {
    const { doc } = parseFx('no-hours.vtt');
    expect(doc.format).toBe('vtt');
    expect(doc.cues[1]).toMatchObject({ start: 62500, end: 64000 });
  });
  it('keeps header, STYLE / REGION / NOTE blocks, ids and settings', () => {
    const { doc } = parseFx('styled.vtt');
    expect(doc.header).toBe('Kind: captions\nLanguage: en');
    expect(doc.blocks.map((b) => b.kind)).toEqual(['STYLE', 'REGION', 'NOTE', 'NOTE']);
    expect(doc.blocks[3].beforeCue).toBe(2);
    expect(doc.cues[0]).toMatchObject({ id: 'intro', settings: 'align:start position:10% line:0' });
    expect(doc.cues).toHaveLength(2);
  });
  it('reads real fixture text identically through the text helper', () => {
    expect(parseSubtitle(fixtureText('lesson.vtt')).doc.cues).toHaveLength(2);
  });
});
