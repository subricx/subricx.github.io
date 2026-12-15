import { describe, expect, it } from 'vitest';
import {
  decodeBytes, parseSubtitle, diagnoseTiming, applyTiming, shiftCues, cleanSubtitles, DEFAULT_CLEAN,
  stripTags, normalizeSpaces, checkLines, formatReport, visibleLength, processFile, serialize,
  validateFile, uniqueNames, zipName, suffixedName, convertedName,
} from '../../src/lib/subtitle';
import { fixtureBytes } from './helpers';

const doc = (name: string) => parseSubtitle(decodeBytes(fixtureBytes(name)).text, { fileName: name }).doc;

describe('timing diagnosis', () => {
  it('finds overlaps, invalid, short and long cues', () => {
    const d = diagnoseTiming(doc('overlaps.srt'));
    expect(d).toEqual({ overlaps: [0], invalid: [2], tooShort: [3], tooLong: [4] });
  });
  it('reports nothing for a clean file', () => {
    const d = diagnoseTiming(doc('basic.srt'));
    expect(d.overlaps.length + d.invalid.length + d.tooLong.length).toBe(0);
  });
});

describe('timing fixes', () => {
  it('shifts forward', () => {
    const r = applyTiming(doc('basic.srt'), { shiftMs: 1500 });
    expect(r.doc.cues[0]).toMatchObject({ start: 2500, end: 4500 });
    expect(r.changes.shifted).toBe(3);
  });
  it('shifts backward, clamps at zero and drops cues that end before zero', () => {
    const r = shiftCues(doc('basic.srt').cues, -3200);
    expect(r.removed).toBe(1);
    expect(r.cues[0]).toMatchObject({ start: 300, end: 2050 });
    const r2 = applyTiming(doc('basic.srt'), { shiftMs: -2000 });
    expect(r2.doc.cues[0]).toMatchObject({ start: 0, end: 1000 });
    expect(r2.changes.clampedToZero).toBe(1);
    expect(r2.doc.cues[1]).toMatchObject({ start: 1500, end: 3250 });
  });
  it('reports no clamp for a forward shift or a shift that stays at or after zero', () => {
    expect(applyTiming(doc('basic.srt'), { shiftMs: 2000 }).changes.clampedToZero).toBe(0);
    expect(applyTiming(doc('basic.srt'), { shiftMs: -1000 }).changes.clampedToZero).toBe(0);
  });
  it('fixes overlaps with a 1 ms gap', () => {
    const r = applyTiming(doc('overlaps.srt'), { fixOverlaps: true });
    expect(r.doc.cues[0].end).toBe(2999);
    expect(r.changes.overlapsFixed).toBe(1);
    expect(r.changed[0]).toEqual({ start: false, end: true });
  });
  it('respects a custom gap', () => {
    const r = applyTiming(doc('overlaps.srt'), { fixOverlaps: true, gapMs: 100 });
    expect(r.doc.cues[0].end).toBe(2900);
  });
  it('fixes invalid timestamps', () => {
    const r = applyTiming(doc('overlaps.srt'), { fixInvalid: true });
    expect(r.changes.invalidFixed).toBe(1);
    expect(r.doc.cues[2].end).toBe(6999);
  });
  it('leaves an invalid cue as written when the next cue starts at the same time', () => {
    const d = parseSubtitle('1\n00:00:01,000 --> 00:00:01,000\nA\n\n2\n00:00:01,000 --> 00:00:03,000\nB\n').doc;
    const r = applyTiming(d, { fixInvalid: true });
    expect(r.changes.invalidFixed).toBe(0);
    expect(r.changes.invalidUnfixable).toBe(1);
    // Two seconds over the next cue (the old behaviour) is not a repair.
    expect(r.doc.cues[0]).toMatchObject({ start: 1000, end: 1000 });
    expect(r.changed[0]).toEqual({ start: false, end: false });
    expect(r.changes.overlapsUnfixable).toBe(0);
  });
  it('never ends a repaired cue inside the next one, even 1 ms before it', () => {
    const d = parseSubtitle('1\n00:00:01,000 --> 00:00:01,000\nA\n\n2\n00:00:01,001 --> 00:00:03,000\nB\n').doc;
    const r = applyTiming(d, { fixInvalid: true });
    expect(r.doc.cues[0].end).toBe(1001);
    expect(r.changes.invalidFixed).toBe(1);
    expect(r.changes.overlapsUnfixable).toBe(0);
  });
  it('sorts out-of-order cues when fixing invalid timestamps', () => {
    const d = parseSubtitle('1\n00:00:05,000 --> 00:00:06,000\nB\n\n2\n00:00:01,000 --> 00:00:02,000\nA\n').doc;
    const r = applyTiming(d, { fixInvalid: true });
    expect(r.doc.cues.map((c) => c.text)).toEqual(['A', 'B']);
    expect(r.changes.reordered).toBe(true);
  });
  it('extends short and trims long cues', () => {
    const r = applyTiming(doc('overlaps.srt'), { duration: { minMs: 833, maxMs: 7000 } });
    expect(r.doc.cues[3].end).toBe(7833);
    expect(r.doc.cues[4].end).toBe(17000);
    expect(r.changes).toMatchObject({ extended: 1, trimmed: 1 });
  });
  it('does not extend a short cue into the next one', () => {
    const d = parseSubtitle('1\n00:00:01,000 --> 00:00:01,100\nA\n\n2\n00:00:01,300 --> 00:00:03,000\nB\n').doc;
    const r = applyTiming(d, { duration: { minMs: 833, maxMs: 7000 } });
    expect(r.doc.cues[0].end).toBe(1299);
  });
  it('applies everything together and leaves a clean diagnosis', () => {
    const r = applyTiming(doc('overlaps.srt'), { fixInvalid: true, fixOverlaps: true, duration: { minMs: 833, maxMs: 7000 } });
    const d = diagnoseTiming(r.doc);
    expect(d.overlaps.length + d.invalid.length + d.tooLong.length).toBe(0);
  });
  it('pipeline names the timing output .retimed', () => {
    const r = processFile({ name: 'lesson.srt', bytes: fixtureBytes('overlaps.srt') }, { kind: 'timing', options: { fixOverlaps: true } });
    expect(r.outName).toBe('lesson.retimed.srt');
    expect(r.output).toContain('00:00:02,999');
  });
});

describe('cleaner', () => {
  it('strips HTML and ASS tags', () => {
    expect(stripTags('<font color="#f00">Red</font> {\\an8}x').text).toBe('Red x');
    expect(stripTags('<i>a</i>').count).toBe(2);
  });
  it('keeps basic formatting when asked', () => {
    expect(stripTags('<i>a</i> <font color="red">b</font> <B>c</B>', true).text).toBe('<i>a</i> b <B>c</B>');
    expect(stripTags('<i>a</i>', true).count).toBe(0);
  });
  it('does not treat a lone less-than as a tag', () => expect(stripTags('a < b and c > d').text).toBe('a < b and c > d'));
  it('normalizes spaces', () => {
    const r = normalizeSpaces('  a   b \n\n c');
    expect(r.text).toBe('a b\nc');
  });
  it('cleans with defaults and counts each operation', () => {
    const r = cleanSubtitles(doc('dirty.srt'), DEFAULT_CLEAN);
    expect(r.doc.cues.map((c) => c.text)).toEqual(['Red text here', 'Same text', 'Same text', 'Top line']);
    expect(r.counts.tags).toBe(3);
    expect(r.counts.empty).toBe(1);
    expect(r.counts.duplicates).toBe(0);
    expect(r.doc.cues.map((c) => c.id)).toEqual(['1', '2', '3', '4']);
    expect(r.counts.renumbered).toBe(3);
  });
  it('merges consecutive duplicates when enabled', () => {
    const r = cleanSubtitles(doc('dirty.srt'), { ...DEFAULT_CLEAN, removeDuplicates: true });
    expect(r.counts.duplicates).toBe(1);
    expect(r.doc.cues[1]).toMatchObject({ text: 'Same text', start: 3000, end: 5000 });
  });
  it('records changes for the diff view', () => {
    const r = cleanSubtitles(doc('dirty.srt'), DEFAULT_CLEAN);
    expect(r.changes[0]).toMatchObject({ index: 0, after: 'Red text here' });
    expect(r.changes.find((c) => c.index === 1)).toMatchObject({ after: null, reason: 'empty' });
  });
  it('does nothing when every option is off', () => {
    const r = cleanSubtitles(doc('dirty.srt'), { collapseRolling: false, removeTags: false, extraSpaces: false, removeEmpty: false, removeDuplicates: false, renumber: false });
    expect(r.changes).toHaveLength(0);
    expect(serialize(r.doc, 'srt', { renumber: false })).toContain('\n10\n');
  });
});

describe('line checker', () => {
  it('flags long lines and too many lines', () => {
    const r = checkLines(doc('long-lines.srt'), { maxChars: 42, maxLines: 2 });
    expect(r.cuesChecked).toBe(4);
    expect(r.linesOver).toBe(1);
    expect(r.cuesOverLines).toBe(1);
    expect(r.issues[0]).toMatchObject({ cue: 1, kind: 'chars', lineNo: 1, length: 62 });
  });
  it('counts CJK characters as one each and ignores tags', () => {
    expect(visibleLength('这是一行中文字幕测试')).toBe(10);
    expect(visibleLength('<i>abc</i>')).toBe(3);
  });
  it('honours custom limits', () => {
    const r = checkLines(doc('long-lines.srt'), { maxChars: 8, maxLines: 3 });
    expect(r.cuesOverLines).toBe(0);
    expect(r.cuesWithIssues).toBe(3);
  });
  it('builds a copyable report', () => {
    const d = doc('long-lines.srt');
    const limits = { maxChars: 42, maxLines: 2 };
    const text = formatReport(d, checkLines(d, limits), limits, 'x.srt', (k, p) => `${k}${p ? JSON.stringify(p) : ''}`);
    expect(text.split('\n')[0]).toBe('report.title{"file":"x.srt"}');
    expect(text).toContain('#2 00:00:04,000');
  });
});

describe('batch pipeline', () => {
  it('shifts, cleans, renumbers and converts to VTT', () => {
    const r = processFile(
      { name: 'dirty.srt', bytes: fixtureBytes('dirty.srt') },
      { kind: 'batch', format: 'vtt', shiftMs: 1000, clean: { collapseRolling: true, removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false }, renumber: true },
    );
    expect(r.ok).toBe(true);
    expect(r.outName).toBe('dirty.vtt');
    expect(r.output!.startsWith('WEBVTT\n\n00:00:02.000 --> 00:00:03.000\nRed text here')).toBe(true);
  });
  it('keeps the format when asked', () => {
    const r = processFile({ name: 'a.vtt', bytes: fixtureBytes('styled.vtt') }, { kind: 'batch', format: 'keep', renumber: false });
    expect(r.outFormat).toBe('vtt');
    expect(r.output).toContain('STYLE');
  });
});

describe('file helpers', () => {
  it('validates type, size and emptiness', () => {
    expect(validateFile({ name: 'lecture.mp4', size: 10 })?.code).toBe('err.type');
    expect(validateFile({ name: 'a.SRT', size: 0 })?.code).toBe('err.empty');
    expect(validateFile({ name: 'a.vtt', size: 24 * 1024 * 1024 })).toEqual({ code: 'err.size', params: { name: 'a.vtt', size: '24' } });
    expect(validateFile({ name: 'a.vtt', size: 100 })).toBeNull();
  });
  it('builds output names', () => {
    expect(convertedName('lesson.srt', 'vtt')).toBe('lesson.vtt');
    expect(suffixedName('lesson.srt', 'cleaned')).toBe('lesson.cleaned.srt');
    expect(zipName('', new Date(2026, 11, 12))).toBe('subrick-2026-12-12.zip');
    expect(zipName('batch', new Date(2026, 11, 12))).toBe('subrick-batch-2026-12-12.zip');
  });
  it('deduplicates names for ZIP', () => expect(uniqueNames(['a.srt', 'A.srt', 'b.srt'])).toEqual(['a.srt', 'A (2).srt', 'b.srt']));
});
