/**
 * YouTube video chapters: format a pasted timestamp outline and check it against YouTube's rules
 * (first timestamp 00:00, at least three timestamps in ascending order, every chapter at least
 * 10 seconds long). https://support.google.com/youtube/answer/9884579
 *
 * The length of the last chapter depends on the video's duration, which a description does not
 * carry: it is only checked when the caller supplies the duration.
 */
export interface Chapter {
  /** Start time in milliseconds. */
  timeMs: number;
  title: string;
  /** 1-based line in the pasted text. */
  line: number;
}

export interface BadLine {
  line: number;
  raw: string;
  /** "time" for malformed timestamps, "minutes" for mm:ss with 60+ minutes, "text" for anything else. */
  reason: 'time' | 'minutes' | 'text';
}

export interface ChapterIssue {
  code: string;
  line: number;
  level: 'error' | 'warning' | 'info';
  params?: Record<string, string | number>;
}

export interface ParseResult {
  chapters: Chapter[];
  badLines: BadLine[];
}

export interface ValidateOptions {
  /** Video length in milliseconds, when the user supplied it. */
  durationMs?: number | null;
}

export interface ChaptersResult {
  chapters: Chapter[];
  badLines: BadLine[];
  output: string;
  issues: ChapterIssue[];
  /** True when there is no error (a note about the unchecked last chapter is not an error). */
  ok: boolean;
}

/** "00:00" and "1:02:03" (mm:ss or hh:mm:ss) → milliseconds; null when invalid. */
export function parseChapterTime(text: string): number | null {
  const m = /^(\d{1,3}):([0-5]\d)(?::([0-5]\d))?$/.exec(text.trim());
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = m[3] === undefined ? null : Number(m[3]);
  // mm:ss with 60 minutes or more is not a length YouTube writes; ask for hh:mm:ss instead of
  // silently reading 75:00 as 75 minutes.
  if (c === null) return a > 59 ? null : (a * 60 + b) * 1000;
  return ((a * 60 + b) * 60 + c) * 1000;
}

/** Milliseconds → "mm:ss", or "h:mm:ss" from one hour on. */
export function formatChapterTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Title after the timestamp: leading separators removed, inner whitespace collapsed. */
function cleanTitle(raw: string): string {
  return raw.replace(/^[\s\-–—:|•·]+/, '').replace(/\s+/g, ' ').trim();
}

const LINE_RE = /^\s*(?:[-–—•·*>]\s*)?\[?(\d{1,3}:[0-5]\d(?::[0-5]\d)?)\]?\s*(?:[-–—:|•·]\s*)?(.*)$/;

/** Read timestamp lines; every other non-empty line is kept as a bad line with its line number. */
export function parseChapters(input: string): ParseResult {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const chapters: Chapter[] = [];
  const badLines: BadLine[] = [];
  text.split('\n').forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) return;
    const m = LINE_RE.exec(raw);
    const time = m ? parseChapterTime(m[1]) : null;
    if (!m || time === null) {
      const twoPart = /^\s*[-–—•·*>]?\s*\[?(\d{1,3}):([0-5]\d)\]?\s*(?:[-–—:|•·]\s*)?/.exec(raw);
      // Only a line that reads like a timestamp attempt (a clock at the start) is a time error. A
      // line that merely starts with a number ("1000 subscribers…", "2 links…") is text YouTube
      // ignores, so it is a suggestion like any other non-timestamp line.
      const timeLike = /^\s*[-–—•·*>]?\s*\[?\d{1,3}:\d/.test(raw);
      const reason = twoPart && Number(twoPart[1]) > 59 ? 'minutes' : timeLike ? 'time' : 'text';
      badLines.push({ line, raw: raw.trim(), reason });
      return;
    }
    chapters.push({ timeMs: time, title: cleanTitle(m[2] ?? ''), line });
  });
  return { chapters, badLines };
}

export function formatChapters(chapters: Chapter[]): string {
  if (!chapters.length) return '';
  return chapters.map((c) => `${formatChapterTime(c.timeMs)} ${c.title}`.trimEnd()).join('\n') + '\n';
}

/**
 * Check the list against YouTube's published chapter rules (00:00 first, at least three timestamps
 * in ascending order, every chapter 10 seconds or longer). Anything beyond those three rules — a
 * line that is not a timestamp, a chapter with no title — is reported as a suggestion, not as a
 * requirement YouTube makes. `info` is a limitation of what a description can tell us.
 */
export function validateChapters(chapters: Chapter[], badLines: BadLine[], opts: ValidateOptions = {}): ChapterIssue[] {
  const issues: ChapterIssue[] = [];
  const error = (code: string, line: number, params?: Record<string, string | number>) =>
    issues.push({ code, line, level: 'error', params });
  const warn = (code: string, line: number, params?: Record<string, string | number>) =>
    issues.push({ code, line, level: 'warning', params });

  for (const bad of badLines) {
    if (bad.reason === 'minutes') {
      const minutes = Number(/^\s*[-–—•·*>]?\s*\[?(\d{1,3}):/.exec(bad.raw)?.[1] ?? 0);
      error('chapters.minutes60', bad.line, { text: bad.raw, minutes, hours: formatChapterTime(minutes * 60000) });
    } else if (bad.reason === 'time') error('chapters.badTime', bad.line, { text: bad.raw });
    // A line that is not a timestamp is not a chapter: YouTube already ignores it.
    else warn('chapters.notTimestamp', bad.line, { text: bad.raw });
  }

  if (chapters.length === 0) {
    error('chapters.none', 1);
    return issues;
  }
  if (chapters.length < 3) error('chapters.tooFew', chapters[0].line, { count: chapters.length });
  if (chapters[0].timeMs !== 0) error('chapters.firstNotZero', chapters[0].line, { time: formatChapterTime(chapters[0].timeMs) });

  for (let i = 0; i < chapters.length; i++) {
    const c = chapters[i];
    // YouTube's help does not require a title, so an empty one is a suggestion.
    if (!c.title) warn('chapters.title', c.line);
    if (i === 0) continue;
    const prev = chapters[i - 1];
    if (c.timeMs <= prev.timeMs) {
      error('chapters.order', c.line, { time: formatChapterTime(c.timeMs), prev: formatChapterTime(prev.timeMs) });
      continue;
    }
    const gap = c.timeMs - prev.timeMs;
    if (gap < 10000) error('chapters.gap', prev.line, { seconds: formatSeconds(gap), time: formatChapterTime(prev.timeMs) });
  }

  const duration = opts.durationMs ?? null;
  if (duration === null) {
    issues.push({ code: 'chapters.lastUnchecked', line: chapters[chapters.length - 1].line, level: 'info' });
  } else {
    const last = chapters[chapters.length - 1];
    if (last.timeMs >= duration) error('chapters.beyondDuration', last.line, { time: formatChapterTime(last.timeMs) });
    else {
      const rest = duration - last.timeMs;
      if (rest < 10000) error('chapters.lastShort', last.line, { seconds: formatSeconds(rest) });
      else issues.push({ code: 'chapters.lastOk', line: last.line, level: 'info', params: { seconds: formatSeconds(rest) } });
    }
  }
  return issues;
}

/**
 * Seconds to a short localisable number string. Under ten seconds it rounds down, so a chapter of
 * 9.95 s reads "9.9" in the same message that says it is shorter than 10 seconds.
 */
export function formatSeconds(ms: number): string {
  const s = ms < 10000 ? Math.floor(ms / 100) / 10 : Math.round(ms / 100) / 10;
  return String(s);
}

export function chaptersResult(input: string, opts: ValidateOptions = {}): ChaptersResult {
  const { chapters, badLines } = parseChapters(input);
  const issues = validateChapters(chapters, badLines, opts);
  return {
    chapters,
    badLines,
    output: formatChapters(chapters),
    issues,
    ok: chapters.length > 0 && !issues.some((i) => i.level === 'error'),
  };
}
