import { describe, expect, it } from 'vitest';
import { decodeBytes } from '../../src/lib/subtitle/encoding';
import { pasteToFile } from '../../src/scripts/paste';

// Self-made samples, stored as bytes so the legacy encodings survive in git.
const GBK = Uint8Array.from([49, 10, 48, 48, 58, 48, 48, 58, 48, 49, 44, 48, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 51, 44, 48, 48, 48, 10, 180, 243, 188, 210, 186, 195, 163, 172, 187, 182, 211, 173, 187, 216, 181, 189, 206, 210, 181, 196, 198, 181, 181, 192, 10, 10, 50, 10, 48, 48, 58, 48, 48, 58, 48, 51, 44, 53, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 54, 44, 48, 48, 48, 10, 189, 241, 204, 236, 206, 210, 195, 199, 192, 180, 178, 226, 202, 212, 200, 253, 184, 246, 194, 243, 191, 203, 183, 231, 10]);
const BIG5 = Uint8Array.from([49, 10, 48, 48, 58, 48, 48, 58, 48, 49, 44, 48, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 51, 44, 48, 48, 48, 10, 164, 106, 174, 97, 166, 110, 161, 65, 197, 119, 170, 239, 166, 94, 168, 236, 167, 218, 170, 186, 192, 87, 185, 68, 10, 10, 50, 10, 48, 48, 58, 48, 48, 58, 48, 51, 44, 53, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 54, 44, 48, 48, 48, 10, 164, 181, 164, 209, 167, 218, 173, 204, 168, 211, 180, 250, 184, 213, 164, 84, 173, 211, 179, 193, 167, 74, 173, 183, 10]);
const SJIS = Uint8Array.from([49, 10, 48, 48, 58, 48, 48, 58, 48, 49, 44, 48, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 51, 44, 48, 48, 48, 10, 130, 221, 130, 200, 130, 179, 130, 241, 129, 65, 130, 177, 130, 241, 130, 201, 130, 191, 130, 205, 129, 66, 131, 96, 131, 131, 131, 147, 131, 108, 131, 139, 130, 214, 130, 230, 130, 164, 130, 177, 130, 187, 10, 10, 50, 10, 48, 48, 58, 48, 48, 58, 48, 51, 44, 53, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 54, 44, 48, 48, 48, 10, 141, 161, 147, 250, 130, 205, 142, 79, 130, 194, 130, 204, 131, 125, 131, 67, 131, 78, 130, 240, 131, 101, 131, 88, 131, 103, 130, 181, 130, 220, 130, 183, 10]);
const CP1252 = Uint8Array.from([49, 10, 48, 48, 58, 48, 48, 58, 48, 49, 44, 48, 48, 48, 32, 45, 45, 62, 32, 48, 48, 58, 48, 48, 58, 48, 51, 44, 48, 48, 48, 10, 66, 111, 110, 106, 111, 117, 114, 32, 224, 32, 116, 111, 117, 115, 44, 32, 231, 97, 32, 118, 97, 32, 116, 114, 232, 115, 32, 98, 105, 101, 110, 10]);

describe('legacy CJK encodings', () => {
  it('reads GBK Simplified Chinese', () => {
    const r = decodeBytes(GBK);
    expect(r.encoding).toBe('gb18030');
    expect(r.fallback).toBe(false);
    expect(r.text).toContain('大家好，欢迎回到我的频道');
  });
  it('reads Big5 Traditional Chinese', () => {
    const r = decodeBytes(BIG5);
    expect(r.fallback).toBe(false);
    expect(r.text).toContain('大家好，歡迎回到我的頻道');
  });
  it('reads Shift_JIS Japanese', () => {
    const r = decodeBytes(SJIS);
    expect(r.encoding).toBe('shift_jis');
    expect(r.text).toContain('チャンネルへようこそ');
  });
  it('still falls back to Windows-1252 (with a warning flag) for Latin text', () => {
    const r = decodeBytes(CP1252);
    expect(r.encoding).toBe('windows-1252');
    expect(r.fallback).toBe(true);
    expect(r.text).toContain('Bonjour à tous, ça va très bien');
  });
});

describe('pasteToFile', () => {
  it('names pasted text by its format', () => {
    expect(pasteToFile('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhi')!.name).toBe('pasted.vtt');
    expect(pasteToFile('1\n00:00:01,000 --> 00:00:02,000\nhi')!.name).toBe('pasted.srt');
    expect(pasteToFile('0:00:01.000,0:00:02.000\nhi')!.name).toBe('pasted.sbv');
    expect(pasteToFile('[Script Info]\nTitle: x')!.name).toBe('pasted.ass');
  });
  it('returns null for empty text', () => {
    expect(pasteToFile('  \n ')).toBeNull();
  });
});

import { readFileSync } from 'node:fs';
import { processFile } from '../../src/lib/subtitle/pipeline';

describe('converters on YouTube auto-captions', () => {
  const bytes = new Uint8Array(readFileSync(new URL('../fixtures/youtube-rolling.vtt', import.meta.url)));
  it('VTT to SRT does not repeat every sentence', () => {
    const r = processFile({ name: 'yt.vtt', bytes }, { kind: 'convert', to: 'srt' });
    expect(r.ok !== false).toBe(true);
    expect(r.notes.some((n) => n.code === 'note.rolling')).toBe(true);
    const texts = r.outDoc!.cues.map((c) => c.text.trim());
    // The fixture says "it's worth it" twice on purpose (a real repeat by the speaker); every other line once.
    expect(r.cueCount).toBe(12);
    expect(texts.filter((t) => t === "it's worth it")).toHaveLength(2);
    expect(texts.filter((t) => t.startsWith('hi everyone'))).toHaveLength(1);
    expect(r.output).not.toMatch(/<c>|<\d\d:\d\d/);
  });
  it('leaves ordinary files alone', () => {
    const srt = new TextEncoder().encode('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhello\n\n00:00:02.000 --> 00:00:03.000\nhello\n');
    const r = processFile({ name: 'a.vtt', bytes: srt }, { kind: 'convert', to: 'srt' });
    expect(r.notes.some((n) => n.code === 'note.rolling')).toBe(false);
    expect(r.cueCount).toBe(2);
  });
});
