import { describe, expect, it } from 'vitest';
import {
  chaptersResult, formatChapterTime, formatChapters, formatSeconds, parseChapterTime, parseChapters, validateChapters,
} from '../../src/lib/chapters';

const lines = (...s: string[]) => s.join('\n');
const codes = (text: string, durationMs?: number | null) =>
  chaptersResult(text, { durationMs }).issues.map((i) => i.code);

describe('chapters: parsing', () => {
  it('reads mm:ss and hh:mm:ss', () => {
    expect(parseChapterTime('00:00')).toBe(0);
    expect(parseChapterTime('01:30')).toBe(90000);
    expect(parseChapterTime('1:02:03')).toBe(3723000);
    expect(parseChapterTime('00:00:05')).toBe(5000);
    expect(parseChapterTime('1:5')).toBeNull();
    expect(parseChapterTime('01:60')).toBeNull();
    expect(parseChapterTime('00:00:00')).toBe(0);
  });

  it('formats with two-digit minutes and adds hours only past one hour', () => {
    expect(formatChapterTime(0)).toBe('00:00');
    expect(formatChapterTime(65000)).toBe('01:05');
    expect(formatChapterTime(3723000)).toBe('1:02:03');
  });

  it('accepts dashes, colons, brackets, bullets and extra spaces', () => {
    const r = parseChapters(lines(
      '0:00 Intro',
      '00:10 - Part one',
      '[00:20] Part two',
      '00:00:30 — Part three',
      '• 00:40: Part four',
    ));
    expect(r.badLines).toHaveLength(0);
    expect(r.chapters.map((c) => [c.timeMs, c.title])).toEqual([
      [0, 'Intro'], [10000, 'Part one'], [20000, 'Part two'], [30000, 'Part three'], [40000, 'Part four'],
    ]);
    expect(r.chapters.map((c) => c.line)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps a title that contains a colon', () => {
    const r = parseChapters('00:00 Intro: why this matters');
    expect(r.chapters[0].title).toBe('Intro: why this matters');
  });

  it('reports every line that is not a timestamp, with its line number', () => {
    const r = parseChapters(lines('My video', '', '00:00 Intro', '0:99 Nope', '00:10 Part'));
    expect(r.chapters.map((c) => c.line)).toEqual([3, 5]);
    expect(r.badLines).toEqual([
      { line: 1, raw: 'My video', reason: 'text' },
      { line: 4, raw: '0:99 Nope', reason: 'time' },
    ]);
  });
});

describe('chapters: formatting', () => {
  it('writes normalised "time title" lines and ends with a newline', () => {
    const { output, chapters } = chaptersResult(lines('0:00 Intro', '0:10  Part one ', '1:02:03 End'));
    expect(chapters).toHaveLength(3);
    expect(output).toBe('00:00 Intro\n00:10 Part one\n1:02:03 End\n');
    expect(formatChapters([])).toBe('');
  });
});

describe('chapters: YouTube rules', () => {
  const good = ['00:00 Intro', '00:10 Part one', '00:20 Part two'];

  it('passes a valid list; the last chapter is unchecked without a duration', () => {
    const r = chaptersResult(lines(...good));
    expect(r.ok).toBe(true);
    expect(r.issues.map((i) => i.code)).toEqual(['chapters.lastUnchecked']);
    expect(r.issues[0].level).toBe('info');
  });

  it('requires the first timestamp to be 00:00, located on its line', () => {
    const r = chaptersResult(lines('00:05 Intro', '00:20 Part one', '00:30 Part two'));
    const i = r.issues.find((x) => x.code === 'chapters.firstNotZero')!;
    expect(i.level).toBe('error');
    expect(i.line).toBe(1);
    expect(i.params?.time).toBe('00:05');
    expect(r.ok).toBe(false);
  });

  it('requires at least three timestamps', () => {
    const r = chaptersResult(lines('00:00 Intro', '00:10 Part one'));
    expect(r.issues.find((i) => i.code === 'chapters.tooFew')).toMatchObject({ line: 1, level: 'error', params: { count: 2 } });
  });

  it('rejects a repeated timestamp', () => {
    const r = chaptersResult(lines('00:00 Intro', '00:10 Part one', '00:10 Same time', '00:20 Part two'));
    const i = r.issues.find((x) => x.code === 'chapters.order')!;
    expect(i.line).toBe(3);
    expect(i.params).toMatchObject({ time: '00:10', prev: '00:10' });
    expect(r.ok).toBe(false);
  });

  it('refuses mm:ss minutes of 60 or more instead of reading them as long chapters', () => {
    expect(parseChapterTime('75:00')).toBeNull();
    const r = chaptersResult(lines('00:00 Intro', '00:10 Part', '75:00 Late'));
    const bad = r.badLines.find((b) => b.line === 3)!;
    expect(bad.reason).toBe('minutes');
    const i = r.issues.find((x) => x.code === 'chapters.minutes60')!;
    expect(i).toMatchObject({ line: 3, level: 'error' });
    expect(i.params).toMatchObject({ minutes: 75, hours: '1:15:00' });
    // The line is not silently written as a 75-minute chapter.
    expect(r.output).not.toContain('75:00');
  });

  it('requires ascending times and points at the line that goes back', () => {
    const r = chaptersResult(lines('00:00 Intro', '00:30 Part', '00:20 Back'));
    const i = r.issues.find((x) => x.code === 'chapters.order')!;
    expect(i.line).toBe(3);
    expect(i.params).toMatchObject({ time: '00:20', prev: '00:30' });
    // The 20-second and 30-second chapters are not also reported as a short chapter.
    expect(r.issues.some((x) => x.code === 'chapters.gap' && x.line === 2)).toBe(false);
  });

  it('requires every chapter to last at least 10 seconds, pointing at the chapter that is too short', () => {
    const r = chaptersResult(lines('00:00 Intro', '00:10 Part one', '00:15 Too soon', '00:40 Part three'));
    const i = r.issues.find((x) => x.code === 'chapters.gap')!;
    expect(i.line).toBe(2);
    expect(i.params?.seconds).toBe('5');
    expect(r.ok).toBe(false);
  });

  it('accepts exactly 10 seconds between chapters', () => {
    expect(codes(lines('00:00 A', '00:10 B', '00:20 C'))).not.toContain('chapters.gap');
  });

  it('suggests a title on every chapter without calling it a YouTube rule', () => {
    const r = chaptersResult(lines('00:00 Intro', '00:10', '00:20 Part two'));
    const i = r.issues.find((x) => x.code === 'chapters.title')!;
    expect(i).toMatchObject({ line: 2, level: 'warning' });
    // The three published rules are met, so the list is usable.
    expect(r.ok).toBe(true);
  });

  it('checks the last chapter only when the video duration is given', () => {
    const short = chaptersResult(lines(...good), { durationMs: 25000 });
    expect(short.issues.find((i) => i.code === 'chapters.lastShort')).toMatchObject({ line: 3, level: 'error', params: { seconds: '5' } });
    expect(short.ok).toBe(false);
    const fine = chaptersResult(lines(...good), { durationMs: 60000 });
    expect(fine.ok).toBe(true);
    expect(fine.issues.find((i) => i.code === 'chapters.lastOk')).toMatchObject({ level: 'info', params: { seconds: '40' } });
  });

  it('rejects a timestamp at or past the video duration', () => {
    const r = chaptersResult(lines(...good), { durationMs: 20000 });
    expect(r.issues.find((i) => i.code === 'chapters.beyondDuration')).toMatchObject({ line: 3, level: 'error' });
  });

  it('reports lines that are not timestamps as suggestions, with their line number', () => {
    const r = chaptersResult(lines('00:00 Intro', 'Watch my other video', '00:10 Part one', '00:20 Part two'));
    const i = r.issues.find((x) => x.code === 'chapters.notTimestamp')!;
    expect(i).toMatchObject({ line: 2, level: 'warning' });
    expect(i.params?.text).toBe('Watch my other video');
    expect(r.ok).toBe(true);
    expect(r.issues.filter((x) => x.level === 'error')).toHaveLength(0);
  });

  it('treats a line that only starts with a number as text YouTube already ignores, not as a broken timestamp', () => {
    const r = chaptersResult(lines('00:00 Intro', '1000 subscribers, thank you!', '2 links in the description', '00:10 Part one', '00:20 Part two'));
    const notes = r.issues.filter((i) => i.code === 'chapters.notTimestamp');
    expect(notes.map((i) => i.line)).toEqual([2, 3]);
    expect(notes.every((i) => i.level === 'warning')).toBe(true);
    expect(r.issues.some((i) => i.code === 'chapters.badTime')).toBe(false);
    expect(r.issues.filter((i) => i.level === 'error')).toHaveLength(0);
    expect(r.ok).toBe(true);
    // A line that does start like a clock but is not one is still an error, with its own line.
    const bad = chaptersResult(lines('00:00 Intro', '0:75 Nope', '00:10 Part one', '00:20 Part two'));
    expect(bad.issues.find((i) => i.code === 'chapters.badTime')).toMatchObject({ line: 2, level: 'error' });
    expect(bad.ok).toBe(false);
    // A year followed by a colon is not mistaken for a clock either.
    expect(parseChapters('2024: the year in review').badLines).toEqual([{ line: 1, raw: '2024: the year in review', reason: 'text' }]);
  });

  it('says so when there is nothing to check', () => {
    const r = chaptersResult('just some text');
    expect(r.chapters).toHaveLength(0);
    expect(r.issues.map((i) => [i.code, i.level])).toEqual([['chapters.notTimestamp', 'warning'], ['chapters.none', 'error']]);
    expect(r.ok).toBe(false);
    expect(validateChapters([], []).map((i) => i.code)).toEqual(['chapters.none']);
  });

  it('holds the 10-second line exactly, at 9 and at 10 seconds', () => {
    // 9 s is too short and 10 s is fine; a threshold moved to 9 s would pass the 9-second list.
    for (const [gap, bad] of [[9000, true], [10000, false]] as const) {
      const r = chaptersResult(lines('00:00 Intro', formatChapterTime(gap) + ' Part one', formatChapterTime(gap + 10000) + ' Part two', formatChapterTime(gap + 20000) + ' Part three'));
      const issue = r.issues.find((x) => x.code === 'chapters.gap');
      expect(Boolean(issue)).toBe(bad);
      if (issue) expect(issue.level).toBe('error');
    }
  });

  it('holds the same 10-second line for the last chapter', () => {
    const list = lines('00:00 Intro', '00:10 Part one', '00:20 Part two');
    for (const [rest, bad] of [[9000, true], [9999, true], [10000, false]] as const) {
      const r = chaptersResult(list, { durationMs: 20000 + rest });
      const issue = r.issues.find((i) => i.code === 'chapters.lastShort');
      expect(Boolean(issue)).toBe(bad);
    }
  });

  it('never says “10 seconds” about a chapter that is under 10 seconds', () => {
    // 9.95 s used to round to 10 in the same message that said it was too short.
    const r = chaptersResult(lines('00:00 Intro', '00:10 Part one', '00:20 Part two'), { durationMs: 29950 });
    const i = r.issues.find((x) => x.code === 'chapters.lastShort')!;
    expect(i.params?.seconds).toBe('9.9');
    expect(formatSeconds(9999)).toBe('9.9');
    expect(formatSeconds(9950)).toBe('9.9');
    // A chapter that is long enough keeps its normal rounding.
    expect(formatSeconds(10000)).toBe('10');
    expect(formatSeconds(7000)).toBe('7');
    expect(formatSeconds(40250)).toBe('40.3');
  });

  it('reads CRLF and a byte order mark', () => {
    const r = parseChapters('\uFEFF00:00 Intro\r\n00:10 Part\r\n');
    expect(r.chapters).toHaveLength(2);
    expect(r.badLines).toHaveLength(0);
  });
});
