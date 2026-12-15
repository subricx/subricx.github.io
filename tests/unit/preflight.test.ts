import { describe, expect, it } from 'vitest';
import { parseSubtitle } from '../../src/lib/subtitle/parse';
import { processFile } from '../../src/lib/subtitle/pipeline';
import { stripTags } from '../../src/lib/subtitle/clean';
import {
  CPS_PRESETS,
  DEFAULT_PREFLIGHT,
  LINE_PRESETS,
  cpsChars,
  cpsLimitOf,
  detectSubtitleScript,
  hasDialogueDash,
  lineLimitsOf,
  runPreflight,
  scriptOfText,
  speakerLabelOf,
  srtPlayerRisk,
  voicesOf,
  type PreflightOptions,
} from '../../src/lib/subtitle/preflight';
import type { Cue, SubtitleDoc } from '../../src/lib/subtitle/types';
import { fixtureBytes } from './helpers';

const doc = (cues: Cue[], format: SubtitleDoc['format'] = 'srt'): SubtitleDoc => ({ format, cues, blocks: [], eol: '\n', skipped: [] });
const cue = (start: number, end: number, text: string, line = 1): Cue => ({ start, end, text, line });
const opts = (o: Partial<PreflightOptions> = {}): PreflightOptions => ({
  ...DEFAULT_PREFLIGHT,
  cps: 0,
  merge: false,
  repairTiming: false,
  clean: false,
  ...o,
});
const visible = (s: string) => stripTags(s).text.replace(/\s+/g, ' ').trim();
const words = (d: { cues: Cue[] }) => visible(d.cues.map((c) => c.text).join(' '));

/** The output must always be readable by the same parser the site uses. */
function expectParseable(output: string, format: 'srt' | 'vtt' = 'srt') {
  const r = parseSubtitle(output, { format });
  expect(r.fatal).toBeUndefined();
  return r.doc;
}

describe('preflight: fixed order and safe cleaning', () => {
  it('cleans tags, spaces and empty cues, and reports each count', () => {
    const r = processFile({ name: 'dirty.srt', bytes: fixtureBytes('dirty.srt') }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    expect(r.ok).toBe(true);
    const pf = r.preflight!;
    expect(pf.counts.tagsRemoved).toBeGreaterThanOrEqual(2); // <font>…</font>, {\an8}, <i></i>
    expect(pf.counts.spacesFixed).toBeGreaterThan(0);
    expect(pf.counts.emptyRemoved).toBeGreaterThanOrEqual(1); // the <i></i> cue
    for (const w of ['Red', 'text', 'here', 'Same text', 'Top line']) expect(words(r.outDoc!)).toContain(w);
    // Every removed cue is named, not silently gone.
    expect(pf.removed.some((x) => x.reason === 'empty')).toBe(true);
    expectParseable(pf.output);
  });

  it('merges YouTube rolling repeats before timing work and keeps each sentence once', () => {
    const r = processFile({ name: 'youtube-rolling.vtt', bytes: fixtureBytes('youtube-rolling.vtt') }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    expect(r.ok).toBe(true);
    const pf = r.preflight!;
    expect(pf.counts.rollingMerged).toBeGreaterThan(0);
    expect(pf.stats.cuesIn).toBeGreaterThan(pf.stats.cuesOut);
    const vtt = expectParseable(pf.output, 'vtt');
    const text = words({ cues: vtt.cues });
    expect(text).toContain('hi everyone, welcome back to the channel');
    expect(text).toContain('under fifty dollars each');
    expect(text).not.toMatch(/<\d\d:\d\d/); // word-timing tags are not text
    expect(vtt.cues.every((c) => c.end > c.start)).toBe(true);
  });

  it('repairs a cue that ends before it starts and trims overlaps, counting both', () => {
    const r = processFile({ name: 'overlaps.srt', bytes: fixtureBytes('overlaps.srt') }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    expect(r.ok).toBe(true);
    const pf = r.preflight!;
    expect(pf.counts.invalidFixed).toBeGreaterThanOrEqual(1);
    expect(pf.counts.overlapsFixed).toBeGreaterThanOrEqual(1);
    for (const c of pf.finalCues) expect(c.end).toBeGreaterThan(c.start);
    expect(pf.stats.errors).toBe(0);
    // Nothing the user wrote disappears while fixing times.
    for (const w of ['Overlaps the next', 'Second', 'End before start', 'Too short', 'Too long']) expect(words(pf.doc)).toContain(w);
  });

  it('leaves an overlap in place when repair is switched off and reports it as an error', () => {
    const pf = runPreflight(doc([cue(0, 3000, 'One'), cue(2000, 4000, 'Two')]), opts({ repairTiming: false }));
    expect(pf.issues.some((i) => i.code === 'pf.overlap' && i.severity === 'error')).toBe(true);
    expect(pf.counts.overlapsFixed).toBe(0);
  });
});

describe('preflight: reading speed', () => {
  it('counts visible characters, spaces and punctuation included, without the line break', () => {
    expect(cpsChars('<i>ab cd</i>')).toBe(5);
    expect(cpsChars('ab\ncd')).toBe(4);
    expect(cpsChars('你好')).toBe(2);
  });

  it('computes CPS from the actual display time and flags only over the limit', () => {
    // 40 characters over 2 s = 20 CPS exactly: on the limit passes, 19 flags it.
    const d = doc([cue(0, 2000, '1234567890123456789012345678901234567890')]);
    const at20 = runPreflight(d, opts({ cps: 20 }));
    expect(at20.statsByCue[0].cps).toBe(20);
    expect(at20.issues.some((i) => i.code === 'pf.cps')).toBe(false);
    const at19 = runPreflight(d, opts({ cps: 19 }));
    const issue = at19.issues.find((i) => i.code === 'pf.cps');
    expect(issue).toBeTruthy();
    expect(issue!.params.value).toBe(20);
    expect(issue!.params.limit).toBe(19);
    expect(at19.stats.cpsOver).toBe(1);
  });

  it('reports zero and negative durations separately, with no CPS value', () => {
    const pf = runPreflight(doc([cue(1000, 1000, 'Same time'), cue(3000, 2000, 'Backwards')]), opts({ cps: 20 }));
    expect(pf.stats.zeroDuration).toBe(2);
    expect(pf.statsByCue.map((s) => s.cps)).toEqual([null, null]);
    expect(pf.issues.filter((i) => i.code === 'pf.zeroDuration' && i.severity === 'error')).toHaveLength(2);
    expect(pf.issues.some((i) => i.code === 'pf.cps')).toBe(false);
  });

  it('ships only presets with a stated language scope and a source', () => {
    for (const p of CPS_PRESETS.filter((x) => x.limit > 0)) {
      expect(p.source, p.id).toMatch(/^https:\/\/studiopartner\.netflix\.net\/studio\//);
    }
    expect(CPS_PRESETS.map((p) => p.limit)).toEqual([0, 20, 17, 9, 12, 4, 0]);
  });
});

describe('preflight: fragment merge', () => {
  it('joins two fragments separated by a short gap and keeps the words', () => {
    const pf = runPreflight(doc([cue(0, 1000, 'Hello'), cue(1200, 2000, 'world.')]), opts({ merge: true, mergeGapMs: 300 }));
    expect(pf.counts.fragmentsMerged).toBe(1);
    expect(pf.checkedCues).toHaveLength(1);
    expect(pf.checkedCues[0].text).toBe('Hello world.');
    expect(pf.checkedCues[0].start).toBe(0);
    expect(pf.checkedCues[0].end).toBe(2000);
    expect(pf.checkedCues[0].src).toBe(0);
    expect(pf.checkedCues[0].srcEnd).toBe(1);
  });

  it('respects the gap, overlap, duration and line limits', () => {
    const far = runPreflight(doc([cue(0, 1000, 'Hello'), cue(1500, 2500, 'world')]), opts({ merge: true, mergeGapMs: 300 }));
    expect(far.counts.fragmentsMerged).toBe(0);
    const overlap = runPreflight(doc([cue(0, 2000, 'Hello'), cue(1900, 2500, 'world')]), opts({ merge: true, mergeGapMs: 300 }));
    expect(overlap.counts.fragmentsMerged).toBe(0);
    // 6 s + 2 s cannot become one 8 s cue.
    const long = runPreflight(doc([cue(0, 6000, 'Hello'), cue(6100, 8100, 'world')]), opts({ merge: true, mergeGapMs: 300 }));
    expect(long.counts.fragmentsMerged).toBe(0);
    // Two 45-character fragments do not fit one 42-character line and are not merged.
    const wide = runPreflight(
      doc([cue(0, 1000, 'x'.repeat(45)), cue(1100, 2000, 'y'.repeat(45))]),
      opts({ merge: true, mergeGapMs: 300, limits: { maxChars: 42, maxLines: 2 } }),
    );
    expect(wide.counts.fragmentsMerged).toBe(0);
  });

  it('joins CJK fragments without inserting a space', () => {
    const pf = runPreflight(doc([cue(0, 900, '我们'), cue(1000, 1800, '走吧。')]), opts({ merge: true, mergeGapMs: 300 }));
    expect(pf.checkedCues[0].text).toBe('我们走吧。');
  });

  it('never merges across markup, so tags are not nested or broken', () => {
    const pf = runPreflight(doc([cue(0, 1000, '<i>Hello</i>'), cue(1100, 2000, 'world')]), opts({ merge: true, mergeGapMs: 300 }));
    expect(pf.counts.fragmentsMerged).toBe(0);
  });
});

describe('preflight: line width presets', () => {
  it('offers a preset per language, from the same Netflix guides as the CPS presets', () => {
    expect(LINE_PRESETS.map((p) => [p.id, p.limits.maxChars, p.limits.maxLines])).toEqual([
      ['en42', 42, 2],
      ['zh16', 16, 2],
      ['ko16', 16, 2],
      ['ja13', 13, 2],
    ]);
    for (const p of LINE_PRESETS) expect(p.source, p.id).toMatch(/^https:\/\/studiopartner\.netflix\.net\/studio\//);
    expect(lineLimitsOf('zh16')).toEqual({ maxChars: 16, maxLines: 2 });
    expect(cpsLimitOf('zh9')).toBe(9);
  });

  it('checks Chinese lines against 16 characters instead of the English 42', () => {
    const zh = LINE_PRESETS.find((p) => p.id === 'zh16')!.limits;
    const ok = runPreflight(doc([cue(0, 2000, '我们今天去看电影然后一起吃饭再回家吧')]), opts({ limits: zh }));
    expect(ok.issues.some((i) => i.code === 'pf.lineChars')).toBe(true);
    // Two 13-character fragments merge into two lines that each fit, not one 26-character line.
    const merged = runPreflight(
      doc([cue(0, 1000, '我们今天去看电影吧'), cue(1100, 2000, '然后一起吃饭好吗')]),
      opts({ merge: true, mergeGapMs: 300, limits: zh }),
    );
    expect(merged.counts.fragmentsMerged).toBe(1);
    expect(merged.checkedCues[0].text).toBe('我们今天去看电影吧\n然后一起吃饭好吗');
    expect(merged.issues.some((i) => i.code === 'pf.lineChars')).toBe(false);
    // The English 42-character limit would have put both on one line.
    const wide = runPreflight(
      doc([cue(0, 1000, '我们今天去看电影吧'), cue(1100, 2000, '然后一起吃饭好吗')]),
      opts({ merge: true, mergeGapMs: 300, limits: { maxChars: 42, maxLines: 2 } }),
    );
    expect(wide.checkedCues[0].text).toBe('我们今天去看电影吧然后一起吃饭好吗');
  });
});

describe('preflight: speakers are never merged away', () => {
  const speakersSrt = '1\n00:00:01,000 --> 00:00:02,000\n-Hello?\n\n2\n00:00:02,100 --> 00:00:03,000\n-In a minute.\n';
  const speakersVtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<v Ann>Where are we going?\n\n00:00:02.100 --> 00:00:03.000\n<v Bob>To the station.\n';
  const run = (name: string, text: string) =>
    processFile({ name, bytes: new TextEncoder().encode(text) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT }).preflight!;

  it('reads the speaker markers', () => {
    expect(hasDialogueDash('-Hello?')).toBe(true);
    expect(hasDialogueDash('–Hello?')).toBe(true);
    expect(hasDialogueDash('Hello?')).toBe(false);
    expect(voicesOf('<v Ann>Hi')).toEqual(['ann']);
    expect(voicesOf('<v.loud Bob>Hi</v>')).toEqual(['bob']);
  });

  it('keeps two SRT dialogue lines apart', () => {
    const pf = run('dialogue.srt', speakersSrt);
    expect(pf.counts.fragmentsMerged).toBe(0);
    expect(pf.checkedCues.map((c) => c.text)).toEqual(['-Hello?', '-In a minute.']);
    expect(pf.output).toContain('-Hello?');
    expect(pf.output).toContain('-In a minute.');
  });

  it('still merges the same two lines when neither marks a speaker', () => {
    const pf = run('plain.srt', '1\n00:00:01,000 --> 00:00:02,000\nHello?\n\n2\n00:00:02,100 --> 00:00:03,000\nIn a minute.\n');
    expect(pf.counts.fragmentsMerged).toBe(1);
    expect(pf.checkedCues.map((c) => c.text)).toEqual(['Hello? In a minute.']);
  });

  it('keeps two VTT speakers apart and keeps both names', () => {
    const pf = run('speakers.vtt', speakersVtt);
    expect(pf.counts.fragmentsMerged).toBe(0);
    expect(pf.checkedCues).toHaveLength(2);
    expect(pf.output).toContain('<v Ann>Where are we going?');
    expect(pf.output).toContain('<v Bob>To the station.');
    const parsed = expectParseable(pf.output, 'vtt');
    expect(parsed.cues.map((c) => c.text)).toEqual(['<v Ann>Where are we going?', '<v Bob>To the station.']);
  });

  it('leaves two cues of the same speaker alone too, and keeps the name on both', () => {
    const pf = run('same.vtt', 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n<v Ann>Where are we\n\n00:00:02.100 --> 00:00:03.000\n<v Ann>going?\n');
    expect(pf.counts.fragmentsMerged).toBe(0);
    expect(pf.output.match(/<v Ann>/g)).toHaveLength(2);
    expect(pf.output).toContain('<v Ann>Where are we');
    expect(pf.output).toContain('<v Ann>going?');
  });
});

describe('preflight: what a player may do to written SRT', () => {
  const run = (name: string, text: string) =>
    processFile({ name, bytes: new TextEncoder().encode(text) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT }).preflight!;

  it('detects only what a player may read as markup', () => {
    expect(srtPlayerRisk('a<b and c>d')).toBe(true);
    expect(srtPlayerRisk('an arrow --> here')).toBe(true);
    expect(srtPlayerRisk('<i>italic</i> and <font color="red">red</font>')).toBe(false);
    expect(srtPlayerRisk('1 < 2 and 3 > 2')).toBe(false);
  });

  it('flags the cue, keeps its text and never claims the SRT shows it as text', () => {
    const pf = run('risk.srt', '1\n00:00:01,000 --> 00:00:03,000\na<b and c>d proves it\n\n2\n00:00:04,000 --> 00:00:05,000\nplain line\n');
    expect(pf.playerRisks).toEqual([0]);
    const issue = pf.issues.find((i) => i.code === 'pf.srtTagRisk');
    expect(issue?.cue).toBe(0);
    expect(issue?.severity).toBe('suggestion');
    // The words are in the file, untouched: the warning is about the player, not about our output.
    expect(pf.output).toContain('a<b and c>d proves it');
    expect(pf.stats.errors).toBe(0);
  });

  it('has nothing to warn about for a VTT file, which escapes instead', () => {
    const pf = run('risk.vtt', 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\na<b and c>d proves it\n');
    expect(pf.playerRisks).toEqual([]);
    expect(pf.output).toContain('a&lt;b and c&gt;d');
  });
});

describe('preflight: a zero-length cue that shares its start', () => {
  const srt = '1\n00:00:01,000 --> 00:00:01,000\nZero A\n\n2\n00:00:01,000 --> 00:00:03,000\nB\n';

  it('is left as written instead of being stretched over its neighbour', () => {
    const pf = processFile({ name: 'zero.srt', bytes: new TextEncoder().encode(srt) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT }).preflight!;
    expect(pf.counts.invalidFixed).toBe(0);
    expect(pf.counts.invalidUnfixable).toBe(1);
    expect(pf.finalCues[0]).toMatchObject({ start: 1000, end: 1000 });
    expect(pf.finalCues[1]).toMatchObject({ start: 1000, end: 3000 });
    // No invented overlap, and no claim that the cue was repaired.
    expect(pf.issues.some((i) => i.code === 'pf.overlap')).toBe(false);
    expect(pf.issues.some((i) => i.code === 'pf.zeroDuration' && i.severity === 'error')).toBe(true);
    expect(pf.issues.some((i) => i.code === 'pf.zeroSameStart' && i.severity === 'suggestion')).toBe(true);
    expect(pf.stats.changes).toBe(0);
    // The zero-length cue is not folded into its neighbour either: both lines stay.
    expect(pf.counts.fragmentsMerged).toBe(0);
    expect(words(pf.doc)).toContain('Zero A');
    expect(words(pf.doc)).toContain('B');
    const out = expectParseable(pf.output);
    expect(out.cues[0].end).toBe(out.cues[0].start);
  });

  it('is repaired when the next cue starts later', () => {
    const pf = processFile({ name: 'zero2.srt', bytes: new TextEncoder().encode(srt.replace('00:00:01,000 --> 00:00:03,000\nB', '00:00:05,000 --> 00:00:07,000\nB')) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT }).preflight!;
    expect(pf.counts.invalidFixed).toBe(1);
    expect(pf.counts.invalidUnfixable).toBe(0);
    expect(pf.finalCues[0].end).toBe(3000);
  });
});

describe('preflight: line and CPS findings point at the right cue', () => {
  it('reports long lines and too many lines as suggestions with the cue and source line', () => {
    const r = processFile({ name: 'long-lines.srt', bytes: fixtureBytes('long-lines.srt') }, { kind: 'preflight', options: { ...DEFAULT_PREFLIGHT, cps: 17, merge: false } });
    const pf = r.preflight!;
    const chars = pf.issues.filter((i) => i.code === 'pf.lineChars');
    const lines = pf.issues.filter((i) => i.code === 'pf.lineLines');
    expect(chars.length).toBeGreaterThanOrEqual(1);
    expect(lines.length).toBeGreaterThanOrEqual(1);
    for (const i of [...chars, ...lines]) {
      expect(pf.checkedCues[i.cue]).toBeTruthy();
      expect(i.line).toBeGreaterThan(0);
      expect(i.severity).toBe('suggestion');
    }
    // The 3-line cue is cue 3 of the fixture; the long line is cue 2.
    expect(lines.some((i) => i.cue === 2)).toBe(true);
    expect(chars.some((i) => i.cue === 1)).toBe(true);
  });
});

describe('preflight: optional Shorts/CJK split', () => {
  it('splits into short captions, keeps every word and reports the split', () => {
    const pf = runPreflight(
      doc([cue(0, 3000, 'The quick brown fox jumps over the lazy dog.')]),
      opts({ reflow: { maxWords: 3, maxChars: 0 } }),
    );
    expect(pf.stats.cuesOut).toBeGreaterThan(1);
    expect(pf.reflow?.stats.cuesIn).toBe(1);
    expect(pf.notes.some((n) => n.code === 'pf.note.split')).toBe(true);
    expect(pf.stats.changes).toBeGreaterThan(0);
    expect(words(pf.doc)).toBe('The quick brown fox jumps over the lazy dog.');
    expectParseable(pf.output);
  });

  it('keeps a grapheme intact when splitting CJK text (emoji is never cut in half)', () => {
    const source = '今天👨\u200d👩\u200d👧\u200d👦一起去公园，好吗？';
    const pf = runPreflight(doc([cue(0, 4000, source)]), opts({ reflow: { maxWords: 2, maxChars: 0 } }));
    const out = pf.finalCues.map((c) => c.text).join('');
    expect(out.replace(/\s+/g, '')).toContain('👨\u200d👩\u200d👧\u200d👦');
    for (const c of pf.finalCues) expect(c.end).toBeGreaterThan(c.start);
  });

  it('splits a VTT source and writes valid WebVTT with escaped text', () => {
    const d = doc([cue(0, 4000, 'Tom & Jerry say a < b and c > d.')], 'vtt');
    const pf = runPreflight(d, opts({ reflow: { maxWords: 3, maxChars: 0 } }));
    expect(pf.output.startsWith('WEBVTT')).toBe(true);
    expect(pf.output).toContain('&amp;');
    expect(pf.output).not.toMatch(/&(?:amp|lt|gt);amp;/);
    expectParseable(pf.output, 'vtt');
  });
});

describe('preflight: output is always parseable, nothing vanishes', () => {
  it('keeps the visible text of every cue after cleaning and repair', () => {
    for (const [name, format] of [['dirty.srt', 'srt'], ['overlaps.srt', 'srt'], ['youtube-rolling.vtt', 'vtt'], ['special-chars.srt', 'srt']] as const) {
      const r = processFile({ name, bytes: fixtureBytes(name) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
      expect(r.ok, name).toBe(true);
      const pf = r.preflight!;
      const parsed = expectParseable(pf.output, format);
      expect(parsed.cues.length, name).toBe(pf.finalCues.length);
      const before = words({ cues: parseSubtitle(new TextDecoder().decode(fixtureBytes(name)), { format }).doc.cues });
      const after = words(parsed);
      const beforeWords = new Set(before.split(/\s+/));
      for (const w of beforeWords) {
        if (!w) continue;
        // Rolling captions legitimately remove only repeats; every distinct word must survive.
        expect(after.split(/\s+/)).toContain(w);
      }
    }
  });

  it('refuses a file whose cues are all empty instead of writing an empty file', () => {
    const empty = '1\n00:00:01,000 --> 00:00:02,000\n<i></i>\n\n2\n00:00:03,000 --> 00:00:04,000\n<font color="red"> </font>\n';
    const r = processFile({ name: 'empty-cues.srt', bytes: new TextEncoder().encode(empty) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    expect(r.ok).toBe(false);
    expect(r.error?.code).toBe('pf.noCues');
    expect(r.output).toBeUndefined();
  });

  it('refuses a format it does not handle instead of producing a file that looks fine', () => {
    const r = processFile({ name: 'youtube.sbv', bytes: fixtureBytes('youtube.sbv') }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    expect(r.ok).toBe(false);
    expect(r.error?.code).toBe('err.preflightFormat');
    expect(r.output).toBeUndefined();
  });

  it('parses special characters, <br> and comparison text without losing them', () => {
    const srt = '1\n00:00:01,000 --> 00:00:03,000\nR&amp;D <b>bold</b> a<b and c>d<br>next line\n';
    const r = processFile({ name: 'x.srt', bytes: new TextEncoder().encode(srt) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    const pf = r.preflight!;
    const parsed = expectParseable(pf.output, 'srt');
    const text = parsed.cues.map((c) => c.text).join('\n');
    expect(text).toContain('a<b and c>d');
    expect(text).toContain('next line');
  });

  it('writes a VTT source as valid VTT with its header and escapes', () => {
    const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nR&D budget < 5% & more\n';
    const r = processFile({ name: 'x.vtt', bytes: new TextEncoder().encode(vtt) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT });
    const pf = r.preflight!;
    expect(pf.output.startsWith('WEBVTT')).toBe(true);
    const parsed = expectParseable(pf.output, 'vtt');
    expect(parsed.cues).toHaveLength(1);
    // The file holds character references; a player shows the characters they stand for.
    expect(pf.output).toContain('R&amp;D budget &lt; 5% &amp; more');
  });
});

describe('preflight: Auto reads the subtitle text, not the interface language', () => {
  const en20 = Array.from({ length: 20 }, (_, i) =>
    cue(i * 3000, i * 3000 + 2800, Array.from({ length: 7 + (i % 2) }, () => 'word').join(' ')),
  ); // each line is 34 or 39 characters: over the Chinese 16, under the English 42
  const zhLine = '我们今天去看电影然后一起吃饭再回家吧明天见还可以再聊一会儿';
  const jaLine = 'これは日本語の字幕でとても長い一行です'; // 24 chars, kana + Han
  const koLine = '오늘은 우리 함께 영화를 보고 저녁을 먹으러 갑니다';

  it('reads the script of the subtitle, and kana outranks Han', () => {
    const en = detectSubtitleScript([cue(0, 1000, 'Hello there, how are you?')]);
    expect([en.script, en.line, en.cps]).toEqual(['en', 'en42', 'en20']);
    expect(en.mixed).toBe(false);
    const zh = detectSubtitleScript([cue(0, 1000, zhLine)]);
    expect([zh.script, zh.line, zh.cps]).toEqual(['zh', 'zh16', 'zh9']);
    // Japanese mixes kana with Han characters: Han must not take it away from Japanese.
    const ja = detectSubtitleScript([cue(0, 1000, jaLine)]);
    expect([ja.script, ja.line, ja.cps]).toEqual(['ja', 'ja13', 'ja4']);
    expect(ja.counts.han).toBeGreaterThan(0);
    // Korean may carry Hanja; Hangul decides.
    const ko = detectSubtitleScript([cue(0, 1000, '오늘은 漢字도 함께 씁니다')]);
    expect([ko.script, ko.line, ko.cps]).toEqual(['ko', 'ko16', 'ko12']);
    // A Japanese title line in an English file: the file reads as English overall and says it is mixed;
    // the Japanese line itself is still read as Japanese (run below).
    const mixed = detectSubtitleScript([cue(0, 1000, 'Welcome back'), cue(2000, 3000, 'こんにちは、みなさん')]);
    expect(mixed.script).toBe('en');
    expect(mixed.mixed).toBe(true);
    expect(mixed.present.map((p) => p.script)).toEqual(['en', 'ja']);
  });

  it('reads one cue at a time, so one Japanese line keeps Japanese limits and English keeps 42', () => {
    const r = runPreflight(
      doc([cue(0, 3000, 'Welcome back'), cue(3100, 6100, 'こんにちは、みなさん')]),
      opts({ limits: null, cps: null }),
    );
    expect(r.auto?.mixed).toBe(true);
    expect(r.auto?.limits.maxChars).toBe(42);
    expect(r.issues.some((i) => i.code === 'pf.lineChars')).toBe(false);
  });

  it('does not report 32–40 character English lines against the Chinese 16', () => {
    expect(en20.every((c) => c.text.length >= 32 && c.text.length <= 40)).toBe(true);
    const auto = runPreflight(doc(en20), opts({ limits: null, cps: null }));
    expect(auto.auto).toMatchObject({ script: 'en', line: 'en42', cps: 'en20', limits: { maxChars: 42, maxLines: 2 }, cpsLimit: 20 });
    expect(auto.issues.filter((i) => i.code === 'pf.lineChars')).toHaveLength(0);
    expect(auto.issues.filter((i) => i.code === 'pf.cps')).toHaveLength(0);
  });

  it('checks Chinese and Japanese text at 16 and 13 with their own CPS', () => {
    const zh = runPreflight(doc([cue(0, 3000, zhLine)]), opts({ limits: null, cps: null }));
    expect(zh.auto).toMatchObject({ script: 'zh', limits: { maxChars: 16 }, cpsLimit: 9 });
    expect(zh.issues.some((i) => i.code === 'pf.lineChars')).toBe(true);
    // 34 characters in 3 s is over 9 CPS for Chinese; the same text under 20 CPS would not be.
    expect(zh.issues.some((i) => i.code === 'pf.cps' && i.params.limit === 9)).toBe(true);

    const ja = runPreflight(doc([cue(0, 6000, jaLine)]), opts({ limits: null, cps: null }));
    expect(ja.auto).toMatchObject({ script: 'ja', limits: { maxChars: 13 }, cpsLimit: 4 });
    expect(ja.issues.some((i) => i.code === 'pf.lineChars' && i.params.max === 13)).toBe(true);

    const ko = runPreflight(doc([cue(0, 4000, koLine)]), opts({ limits: null, cps: null }));
    expect(ko.auto).toMatchObject({ script: 'ko', limits: { maxChars: 16 }, cpsLimit: 12 });
    expect(ko.issues.some((i) => i.code === 'pf.lineChars' && i.params.max === 16)).toBe(true);
  });

  it('merges English fragments by the 42 rule under Auto', () => {
    const pf = runPreflight(
      doc([cue(0, 1000, 'This is the first half'), cue(1100, 2000, 'of one sentence.')]),
      opts({ limits: null, cps: null, merge: true, mergeGapMs: 300 }),
    );
    expect(pf.auto?.script).toBe('en');
    expect(pf.counts.fragmentsMerged).toBe(1);
    expect(pf.checkedCues[0].text).toBe('This is the first half of one sentence.');
    expect(pf.statsByCue[0].maxLineChars).toBeLessThanOrEqual(42);
    // Under the Chinese 16 the same two fragments cannot share one line.
    const narrow = runPreflight(
      doc([cue(0, 1000, 'This is the first half'), cue(1100, 2000, 'of one sentence.')]),
      opts({ limits: lineLimitsOf('zh16'), cps: 9, merge: true, mergeGapMs: 300 }),
    );
    expect(narrow.counts.fragmentsMerged).toBe(0);
  });

  it('merges Chinese fragments into two lines that each fit 16 under Auto', () => {
    const pf = runPreflight(
      doc([cue(0, 1000, '我们今天去看电影吧'), cue(1100, 2000, '然后一起吃饭好吗')]),
      opts({ limits: null, cps: null, merge: true, mergeGapMs: 300 }),
    );
    expect(pf.auto?.script).toBe('zh');
    expect(pf.counts.fragmentsMerged).toBe(1);
    expect(pf.checkedCues[0].text).toBe('我们今天去看电影吧\n然后一起吃饭好吗');
    expect(pf.issues.some((i) => i.code === 'pf.lineChars')).toBe(false);
  });

  it('leaves Auto alone when the user fixed the numbers by hand', () => {
    // A hand-fixed English preset on Chinese text is obeyed: Auto does not jump back in.
    const manual = runPreflight(doc([cue(0, 3000, zhLine)]), opts({ limits: { maxChars: 42, maxLines: 2 }, cps: 20 }));
    expect(manual.auto).toBeNull();
    expect(manual.issues.some((i) => i.code === 'pf.lineChars')).toBe(false);
    expect(manual.statsByCue[0].maxLineChars).toBeGreaterThan(16);
    // Auto for the line limits only, with the CPS check switched off by hand.
    const lineOnly = runPreflight(doc([cue(0, 3000, zhLine)]), opts({ limits: null, cps: 0 }));
    expect(lineOnly.auto).toMatchObject({ script: 'zh', cpsLimit: 0 });
    expect(lineOnly.issues.some((i) => i.code === 'pf.cps')).toBe(false);
    expect(lineOnly.issues.some((i) => i.code === 'pf.lineChars')).toBe(true);
  });
});

describe('preflight: Auto never turns one foreign word into the file’s ruler', () => {
  // 34 or 39 characters: over the Chinese 16 and the Japanese 13, under the English 42. In 2.8 s that is
  // 12–14 CPS: under the English 20, over the Japanese 4.
  const enLine = (i: number) => Array.from({ length: 7 + (i % 2) }, () => 'word').join(' ');
  const english = (n: number) => Array.from({ length: n }, (_, i) => cue(i * 3000, i * 3000 + 2800, enLine(i)));
  const englishLine = 'This English line has thirty two chr'; // 33 characters in 2 s = 16.5 CPS

  it('keeps 60 English cues at 42/20 when one other cue says ラーメン', () => {
    const withWord = runPreflight(doc([...english(60), cue(180000, 183000, 'ラーメン')]), opts({ limits: null, cps: null }));
    const plain = runPreflight(doc(english(60)), opts({ limits: null, cps: null }));
    expect(plain.stats.suggestions).toBe(0);
    // The old whole-file rule made this 120 suggestions (60 long lines + 60 over 4 CPS). There are none now.
    expect(withWord.issues.filter((i) => i.code === 'pf.lineChars' || i.code === 'pf.cps')).toHaveLength(0);
    expect(withWord.stats.suggestions).toBe(0);
    // The English cues are judged exactly as they are without the Japanese word in the file.
    expect(withWord.checkedCues.slice(0, 60).map((c) => c.text)).toEqual(plain.checkedCues.map((c) => c.text));
    expect(withWord.statsByCue.slice(0, 60).map((s) => s.maxLineChars)).toEqual(plain.statsByCue.map((s) => s.maxLineChars));
    expect(withWord.auto).toMatchObject({ script: 'en', mixed: true, limits: { maxChars: 42, maxLines: 2 }, cpsLimit: 20 });
  });

  it('keeps 7 English cues at 20 CPS while the one Japanese cue is read at 4', () => {
    // 9 kana in 1 s = 9 CPS: over the Japanese 4, well under the English 20.
    const r = runPreflight(doc([...english(7), cue(21000, 22000, 'ラーメンはおいしい')]), opts({ limits: null, cps: null }));
    const cps = r.issues.filter((i) => i.code === 'pf.cps');
    expect(cps).toHaveLength(1);
    expect(cps[0].cue).toBe(7);
    expect(cps[0].params.limit).toBe(4);
    expect(r.issues.filter((i) => i.code === 'pf.lineChars')).toHaveLength(0);
    expect(r.statsByCue.slice(0, 7).every((s) => (s.cps ?? 0) < 20)).toBe(true);
  });

  it('keeps a sentence in English when one of its words is Japanese', () => {
    expect(scriptOfText('Ramen ラーメン is delicious')).toBe('en');
    expect(scriptOfText('We shot this in 東京 last year')).toBe('en');
    expect(scriptOfText('字幕组 出品')).toBe('zh');
    expect(scriptOfText('ラーメン')).toBe('ja');
    expect(scriptOfText('오늘은 漢字도 함께 씁니다')).toBe('ko');
    expect(scriptOfText('...')).toBe(null);
    expect(scriptOfText('♪')).toBe(null);
  });

  it('judges each cue of a Chinese/English file by its own script', () => {
    const zhLine19 = '我们今天去看电影然后一起吃饭再回家吧'; // 19 characters: over the Chinese 16, under the English 42
    const r = runPreflight(doc([cue(0, 2000, englishLine), cue(2100, 5100, zhLine19)]), opts({ limits: null, cps: null }));
    expect(r.auto?.mixed).toBe(true);
    const lines = r.issues.filter((i) => i.code === 'pf.lineChars');
    expect(lines).toHaveLength(1);
    expect(lines[0].cue).toBe(1);
    expect(lines[0].params).toMatchObject({ len: cpsChars(zhLine19), max: 16 });
    // 33 English characters are not a long line at 42, and 19 Chinese characters in 3 s are under 9 CPS.
    expect(r.issues.filter((i) => i.code === 'pf.cps')).toHaveLength(0);
  });

  it('gives a fast Chinese cue its 9 CPS while an English cue keeps 20', () => {
    const zhFast = '我们今天去看电影然后一起吃饭'; // 1 s: well over the Chinese 9, under the English 20
    const r = runPreflight(doc([cue(0, 2000, englishLine), cue(2100, 3100, zhFast)]), opts({ limits: null, cps: null }));
    const cps = r.issues.filter((i) => i.code === 'pf.cps');
    expect(cps).toHaveLength(1);
    expect(cps[0].cue).toBe(1);
    expect(cps[0].params).toMatchObject({ limit: 9, chars: cpsChars(zhFast) });
  });

  it('merges English fragments the same way whether or not the file holds a Japanese word', () => {
    const frags = [cue(0, 1000, 'This is the first half'), cue(1100, 2000, 'of one sentence.')];
    const plain = runPreflight(doc(frags), opts({ limits: null, cps: null, merge: true }));
    const stray = runPreflight(doc([...frags, cue(3000, 4000, 'ラーメン')]), opts({ limits: null, cps: null, merge: true }));
    expect(plain.counts.fragmentsMerged).toBe(1);
    expect(stray.counts.fragmentsMerged).toBe(1);
    expect(stray.checkedCues[0].text).toBe(plain.checkedCues[0].text);
    expect(stray.checkedCues[0].text).toBe('This is the first half of one sentence.');
  });

  it('never merges two cues written in different scripts', () => {
    const two = [cue(0, 1000, 'This is the first half'), cue(1100, 2000, 'これは続きです')];
    expect(runPreflight(doc(two), opts({ limits: null, cps: null, merge: true })).counts.fragmentsMerged).toBe(0);
    // A hand-picked width does not make two languages one sentence either.
    const manual = runPreflight(doc(two), opts({ limits: { maxChars: 42, maxLines: 2 }, cps: 20, merge: true }));
    expect(manual.counts.fragmentsMerged).toBe(0);
  });

  it('judges a merge of two Chinese fragments by the Chinese 16, not the English 42', () => {
    // Each line is 31 characters: over the Chinese 16, under the English 42. The merge decision must use
    // the same width the line check uses, or the merge would hide the finding.
    const a = '我们今天去看电影然后一起吃饭再回家说明天上午也要早点起床去车站';
    const b = '今晚先把行李收拾好再定闹钟记得带充电器和护照还有伞别忘了';
    expect(cpsChars(a)).toBe(31);
    expect(cpsChars(b)).toBe(28);
    expect(cpsChars(a)).toBeGreaterThan(16);
    expect(cpsChars(b)).toBeLessThan(42);
    const r = runPreflight(doc([cue(0, 1000, a), cue(1100, 2000, b)]), opts({ limits: null, cps: null, merge: true }));
    expect(r.auto?.limits.maxChars).toBe(16);
    expect(r.counts.fragmentsMerged).toBe(0);
  });

  it('still lets a hand-fixed 42/20 cover every cue of a mixed file', () => {
    const zhLine19 = '我们今天去看电影然后一起吃饭再回家吧';
    const r = runPreflight(
      doc([cue(0, 2000, englishLine), cue(2100, 5100, zhLine19)]),
      opts({ limits: { maxChars: 42, maxLines: 2 }, cps: 20 }),
    );
    expect(r.auto).toBeNull();
    expect(r.issues.filter((i) => i.code === 'pf.lineChars')).toHaveLength(0);
    expect(r.issues.filter((i) => i.code === 'pf.cps')).toHaveLength(0);
  });
});

describe('preflight: ANN:/BOB: speaker labels', () => {
  const run = (name: string, text: string) =>
    processFile({ name, bytes: new TextEncoder().encode(text) }, { kind: 'preflight', options: DEFAULT_PREFLIGHT }).preflight!;
  const srt = '1\n00:00:01,000 --> 00:00:02,000\nANN: Where are we going?\n\n2\n00:00:02,100 --> 00:00:03,000\nBOB: To the station.\n';

  it('reads an all-capitals label and ignores an ordinary sentence colon', () => {
    expect(speakerLabelOf('ANN: Where are we going?')).toBe('ann');
    expect(speakerLabelOf('NARRATOR: Somewhere far away')).toBe('narrator');
    expect(speakerLabelOf('MAN 1: I was there')).toBe('man 1');
    expect(speakerLabelOf('Note: this matters')).toBeNull();
    expect(speakerLabelOf('In the end: we left')).toBeNull();
    expect(speakerLabelOf('ANN:Where are we going?')).toBeNull(); // no space after the colon
  });

  it('keeps two labelled speakers in separate cues, with their names', () => {
    const pf = run('names.srt', srt);
    expect(pf.counts.fragmentsMerged).toBe(0);
    expect(pf.checkedCues.map((c) => c.text)).toEqual(['ANN: Where are we going?', 'BOB: To the station.']);
    expect(pf.output).toContain('ANN: Where are we going?');
    expect(pf.output).toContain('BOB: To the station.');
    expect(expectParseable(pf.output).cues).toHaveLength(2);
  });

  it('does not fold two cues of the same labelled speaker together either', () => {
    const pf = run('same.srt', '1\n00:00:01,000 --> 00:00:02,000\nANN: Where are we\n\n2\n00:00:02,100 --> 00:00:03,000\nANN: going?\n');
    expect(pf.counts.fragmentsMerged).toBe(0);
    expect(pf.output.match(/ANN:/g)).toHaveLength(2);
  });

  it('still merges a plain sentence that happens to hold a colon', () => {
    const pf = run('colon.srt', '1\n00:00:01,000 --> 00:00:02,000\nNote: this matters.\n\n2\n00:00:02,100 --> 00:00:03,000\nIt really does.\n');
    expect(pf.counts.fragmentsMerged).toBe(1);
    expect(pf.checkedCues[0].text).toBe('Note: this matters. It really does.');
  });
});

describe('preflight: WebVTT tags written inside an SRT file', () => {
  const run = (text: string, clean = true) =>
    processFile({ name: 'vtt-tags.srt', bytes: new TextEncoder().encode(text) }, { kind: 'preflight', options: { ...DEFAULT_PREFLIGHT, clean } }).preflight!;
  const srt = '1\n00:00:01,000 --> 00:00:02,000\nUse <v Ann> for speakers\n\n2\n00:00:03,000 --> 00:00:04,000\nplain line\n';

  it('counts a literal <v Ann> and says it was removed, instead of claiming no text is lost', () => {
    const pf = run(srt);
    expect(pf.counts.vttTagsRemoved).toBe(1);
    expect(pf.srtVttTagCues).toEqual([0]);
    const issue = pf.issues.find((i) => i.code === 'pf.srtVttTag');
    expect(issue).toMatchObject({ cue: 0, severity: 'suggestion', params: { count: 1 } });
    // The behaviour is what the report says: the tag, and the name inside it, are not in the file.
    expect(pf.output).not.toContain('<v Ann>');
    expect(pf.output).toContain('Use for speakers');
    // It is no longer reported as a player risk (the text with the tag is gone).
    expect(pf.playerRisks).toEqual([]);
  });

  it('leaves the literal tags in place when cleaning is switched off, and flags the player risk', () => {
    const pf = run(srt, false);
    expect(pf.counts.vttTagsRemoved).toBe(0);
    expect(pf.srtVttTagCues).toEqual([]);
    expect(pf.output).toContain('<v Ann>');
    expect(pf.playerRisks).toEqual([0]);
  });

  it('counts <lang> and <c.x> too, and nothing for ordinary comparison text', () => {
    const pf = run('1\n00:00:01,000 --> 00:00:02,000\n<c.yellow>Hello</c> a<b and c>d\n');
    expect(pf.counts.vttTagsRemoved).toBe(2);
    expect(pf.srtVttTagCues).toEqual([0]);
    expect(pf.output).toContain('a<b and c>d');
    expect(pf.playerRisks).toEqual([0]);
    const plain = run('1\n00:00:01,000 --> 00:00:02,000\n1 < 2 and 3 > 2\n');
    expect(plain.counts.vttTagsRemoved).toBe(0);
    expect(plain.srtVttTagCues).toEqual([]);
  });
});
