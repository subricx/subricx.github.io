const TS = String.raw`(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[,.:](\d{1,3}))?`;
export const TIMESTAMP_RE = new RegExp(`^${TS}$`);
/** Timing line: start --> end [settings]. Tolerates "->" typos? No: only "-->" with optional spaces. */
export const TIMING_RE = new RegExp(`^\\s*${TS}\\s*-->\\s*${TS}(?:\\s+(.*?))?\\s*$`);

function partsToMs(h: string | undefined, m: string, s: string, frac: string | undefined): number {
  const ms = frac ? Number(frac.padEnd(3, '0')) : 0;
  return ((Number(h ?? 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + ms;
}

export interface TimingMatch {
  start: number;
  end: number;
  settings?: string;
  valid: boolean;
}

export function matchTiming(line: string): TimingMatch | null {
  const m = TIMING_RE.exec(line);
  if (!m) return null;
  const valid = Number(m[3]) < 60 && Number(m[2]) < 60 && Number(m[7]) < 60 && Number(m[6]) < 60;
  return {
    start: partsToMs(m[1], m[2], m[3], m[4]),
    end: partsToMs(m[5], m[6], m[7], m[8]),
    settings: m[9] ? m[9].trim() : undefined,
    valid,
  };
}

export function parseTimestamp(s: string): number | null {
  const m = TIMESTAMP_RE.exec(s.trim());
  if (!m) return null;
  return partsToMs(m[1], m[2], m[3], m[4]);
}

/** Format milliseconds as HH:MM:SS,mmm (SRT) or HH:MM:SS.mmm (VTT). Negative values clamp to 0. */
export function formatTime(ms: number, sep: ',' | '.' = ','): string {
  const v = Math.max(0, Math.round(ms));
  const h = Math.floor(v / 3600000);
  const m = Math.floor((v % 3600000) / 60000);
  const s = Math.floor((v % 60000) / 1000);
  const f = v % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(f).padStart(3, '0')}`;
}

/**
 * Parse a user offset: "1.5" / "1.5s" (seconds), "1500ms", "00:00:01,500", "01:30" (mm:ss),
 * each with an optional leading sign. Returns milliseconds or null.
 */
export function parseOffset(input: string): number | null {
  const s = input.trim().replace(/\s+/g, '');
  if (!s) return null;
  let sign = 1;
  let rest = s;
  if (rest[0] === '+' || rest[0] === '-' || rest[0] === '−') {
    sign = rest[0] === '+' ? 1 : -1;
    rest = rest.slice(1);
  }
  let m = /^(\d+(?:[.,]\d+)?)ms$/i.exec(rest);
  if (m) return sign * Math.round(Number(m[1].replace(',', '.')));
  m = /^(\d+(?:[.,]\d+)?)s?$/i.exec(rest);
  if (m) return sign * Math.round(Number(m[1].replace(',', '.')) * 1000);
  m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?$/.exec(rest);
  if (m && Number(m[2]) < 60 && Number(m[3]) < 60) return sign * partsToMs(m[1], m[2], m[3], m[4]);
  return null;
}

/** Human-readable duration in seconds, e.g. 1500 -> "1.5 s". */
export function formatSeconds(ms: number): string {
  const v = Math.round(ms) / 1000;
  return `${Number.isInteger(v) ? v : v.toFixed(3).replace(/0+$/, '')} s`;
}

/** Timestamp in the notation of the file it came from: comma for SRT, dot for everything else. */
export function formatTimeFor(ms: number, format: string): string {
  return formatTime(ms, format === 'srt' ? ',' : '.');
}
