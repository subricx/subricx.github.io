import { describe, expect, it } from 'vitest';
import { decodeBytes, parseSubtitle, cleanSubtitles, DEFAULT_CLEAN, processFile, serialize } from '../../src/lib/subtitle';
import { detectRolling } from '../../src/lib/subtitle/clean';
import { formatTime } from '../../src/lib/subtitle/time';
import { fixtureBytes } from './helpers';

const doc = (name: string) => parseSubtitle(decodeBytes(fixtureBytes(name)).text, { fileName: name }).doc;
const clean = (name: string) => processFile({ name, bytes: fixtureBytes(name) }, { kind: 'clean', options: DEFAULT_CLEAN });

/** Expected cues after cleaning tests/fixtures/youtube-rolling.vtt: [start, end, text]. */
const EXPECTED: [string, string, string][] = [
  [
    "00:00:00.400",
    "00:00:03.090",
    "hi everyone, welcome back to the channel"
  ],
  [
    "00:00:03.100",
    "00:00:06.090",
    "today I'm testing three budget mics"
  ],
  [
    "00:00:06.100",
    "00:00:08.490",
    "under fifty dollars each"
  ],
  [
    "00:00:08.500",
    "00:00:11.190",
    "and the first one is <i>really</i> small"
  ],
  [
    "00:00:11.200",
    "00:00:14.190",
    "[Music]"
  ],
  [
    "00:00:14.200",
    "00:00:16.590",
    "so let's plug it in"
  ],
  [
    "00:00:16.600",
    "00:00:19.290",
    "you can hear it's a <b>lot</b> clearer"
  ],
  [
    "00:00:19.300",
    "00:00:22.290",
    "than the built-in\nlaptop mic"
  ],
  [
    "00:00:22.300",
    "00:00:24.690",
    "it's worth it"
  ],
  [
    "00:00:24.700",
    "00:00:27.390",
    "it's worth it"
  ],
  [
    "00:00:27.400",
    "00:00:30.390",
    "link to all three is in the description"
  ],
  [
    "00:00:30.400",
    "00:00:32.790",
    "see you next week"
  ]
];

describe('YouTube auto-captions: parsing', () => {
  it('keeps the first cue (its " " first line is text, not a blank line)', () => {
    const d = doc('youtube-rolling.vtt');
    expect(d.skipped).toEqual([]);
    expect(d.cues).toHaveLength(24);
    expect(d.cues[0]).toMatchObject({ start: 400, end: 3090 });
    expect(d.cues[0].text).toContain('hi<00:00:00.784><c> everyone,</c>');
  });
  it('writes the Kind/Language header back on its own lines (CRLF kept)', () => {
    const out = serialize(doc('youtube-rolling.vtt'), 'vtt');
    expect(out.replace(/\r\n/g, '\n').startsWith('WEBVTT\nKind: captions\nLanguage: en\n\n')).toBe(true);
  });
  it('still keeps a header written on the WEBVTT line', () => {
    expect(serialize(doc('styled.vtt'), 'vtt').startsWith('WEBVTT Kind: captions\nLanguage: en\n\nSTYLE')).toBe(true);
  });
});

describe('YouTube auto-captions: rolling clean-up (input → expected output)', () => {
  // Pain point: every line shows 2-3 times. Risk: deleting real speech. Check: exact expected cues below.
  it('one spoken line per cue, original times and order, <i>/<b> kept, word-timing tags gone', () => {
    const r = clean('youtube-rolling.vtt');
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
    expect(r.outDoc!.cues.map((c) => [formatTime(c.start, '.'), formatTime(c.end, '.'), c.text])).toEqual(EXPECTED);
    // 24 cues = 12 spoken + 12 bridges; 11 spoken cues lost their repeated first line.
    expect(r.clean!.counts.rolling).toBe(12 + 11);
    expect(r.output).not.toMatch(/<c>|<\d\d:\d\d/);
    expect(r.output).toContain('\r\n');
  });
  it('keeps a line said twice in a row (emphasis is not a repeat)', () => {
    const texts = clean('youtube-rolling.vtt').outDoc!.cues.map((c) => c.text);
    expect(texts.filter((t) => t === "it's worth it")).toHaveLength(2);
  });
  it('keeps a hard line break inside a spoken line', () => {
    expect(clean('youtube-rolling.vtt').outDoc!.cues[7].text).toBe('than the built-in\nlaptop mic');
  });
  it('keeps sound tags such as [Music] (not ours to delete)', () => {
    expect(clean('youtube-rolling.vtt').outDoc!.cues[4].text).toBe('[Music]');
    expect(clean('youtube-auto.vtt').outDoc!.cues.map((c) => c.text)).toEqual([
      "so today we're talking about money",
      'and why it disappears so fast',
      '[Music]',
      'first the coffee habit',
    ]);
  });
  it('SRT converted from a YouTube VTT is cleaned the same way', () => {
    const srt = processFile({ name: 'a.vtt', bytes: fixtureBytes('youtube-rolling.vtt') }, { kind: 'convert', to: 'srt' });
    const r = processFile({ name: 'a.srt', bytes: new TextEncoder().encode(srt.output!) }, { kind: 'clean', options: DEFAULT_CLEAN });
    expect(r.cueCount).toBe(12);
    expect(r.output).toContain('00:00:00,400 --> 00:00:03,090');
  });
  it('can be turned off', () => {
    const r = processFile({ name: 'a.vtt', bytes: fixtureBytes('youtube-rolling.vtt') }, { kind: 'clean', options: { ...DEFAULT_CLEAN, collapseRolling: false } });
    expect(r.cueCount).toBe(24);
    expect(r.clean!.counts.rolling).toBe(0);
  });
});

describe('rolling clean-up does not touch ordinary subtitles', () => {
  it('is not detected in normal files', () => {
    for (const f of ['basic.srt', 'dirty.srt', 'lesson.vtt', 'styled.vtt', 'repeated-lines.srt', 'youtube.sbv']) expect(detectRolling(doc(f).cues)).toBe(false);
  });
  it('keeps lines said twice on purpose', () => {
    const r = cleanSubtitles(doc('repeated-lines.srt'), DEFAULT_CLEAN);
    expect(r.doc.cues.map((c) => c.text)).toEqual(['No.', 'No.', 'Na na na\nna na na', 'na na na\nhey hey goodbye']);
    expect(r.counts.rolling).toBe(0);
  });
});

describe('timing fixer on YouTube auto-captions', () => {
  const file = { name: 'youtube-rolling.vtt', bytes: fixtureBytes('youtube-rolling.vtt') };
  it('merges rolling repeats before diagnosing and fixing', () => {
    const ins = processFile(file, { kind: 'inspect', collapseRolling: true });
    expect(ins.doc!.cues).toHaveLength(12);
    expect(ins.notes).toContainEqual({ code: 'note.rolling', params: { count: 23 } });
    const r = processFile(file, { kind: 'timing', options: { shiftMs: 1000 } });
    expect(r.ok).toBe(true);
    expect(r.cueCount).toBe(12);
    expect(r.notes.map((n) => n.code)).toContain('note.rolling');
    expect(r.output).toContain('00:00:01.400 --> 00:00:04.090');
    expect(r.output!.match(/hi everyone, welcome back to the channel/g)).toHaveLength(1);
  });
  it('leaves ordinary files alone', () => {
    const r = processFile({ name: 'basic.srt', bytes: fixtureBytes('basic.srt') }, { kind: 'timing', options: { shiftMs: 0 } });
    expect(r.notes.map((n) => n.code)).not.toContain('note.rolling');
    const ins = processFile({ name: 'basic.srt', bytes: fixtureBytes('basic.srt') }, { kind: 'inspect', collapseRolling: true });
    expect(ins.notes).toEqual([]);
  });
});
