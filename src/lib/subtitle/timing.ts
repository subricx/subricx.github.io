import type { Cue, SubtitleDoc } from './types';

export interface TimingDiagnosis {
  overlaps: number[];
  invalid: number[];
  tooShort: number[];
  tooLong: number[];
}

export interface DurationLimits {
  minMs: number;
  maxMs: number;
}

export const DEFAULT_MIN_MS = 833;
export const DEFAULT_MAX_MS = 7000;
export const DEFAULT_GAP_MS = 1;

const isInvalid = (c: Cue) => c.end <= c.start || c.start < 0;

/** Report cue indices (0-based) with timing problems. */
export function diagnoseTiming(doc: SubtitleDoc, limits: DurationLimits = { minMs: DEFAULT_MIN_MS, maxMs: DEFAULT_MAX_MS }): TimingDiagnosis {
  const d: TimingDiagnosis = { overlaps: [], invalid: [], tooShort: [], tooLong: [] };
  doc.cues.forEach((c, i) => {
    if (isInvalid(c)) {
      d.invalid.push(i);
      return;
    }
    const next = doc.cues[i + 1];
    if (next && next.start < c.end) d.overlaps.push(i);
    const dur = c.end - c.start;
    if (dur < limits.minMs) d.tooShort.push(i);
    else if (dur > limits.maxMs) d.tooLong.push(i);
  });
  return d;
}

export interface TimingOptions {
  shiftMs?: number;
  fixInvalid?: boolean;
  fixOverlaps?: boolean;
  gapMs?: number;
  duration?: DurationLimits | null;
}

export interface TimingChanges {
  shifted: number;
  removedBeforeZero: number;
  /** Cues whose start moved before 0:00 and was clamped to 0:00, so they got shorter. */
  clampedToZero: number;
  invalidFixed: number;
  /**
   * Cues that end before they start and were left as written: the next cue starts at the same time, so a
   * usable end would have to overlap it. Reported instead of inventing an overlap.
   */
  invalidUnfixable: number;
  reordered: boolean;
  overlapsFixed: number;
  overlapsUnfixable: number;
  extended: number;
  trimmed: number;
  /** Cues still under the minimum after the fix, because the next cue starts too soon to extend them. */
  stillShort: number;
}

export interface TimingResult {
  doc: SubtitleDoc;
  changes: TimingChanges;
  /** For each output cue: which fields changed versus the original cue it came from. */
  changed: Array<{ start: boolean; end: boolean }>;
  /** For each output cue: index of the source cue. */
  sourceIndex: number[];
}

/** Shift every cue; cues that end at or before 0 are dropped, starts clamp to 0. */
export function shiftCues(cues: Cue[], ms: number): { cues: Cue[]; removed: number } {
  if (!ms) return { cues: cues.map((c) => ({ ...c })), removed: 0 };
  const out: Cue[] = [];
  let removed = 0;
  for (const c of cues) {
    const end = c.end + ms;
    if (end <= 0) {
      removed++;
      continue;
    }
    out.push({ ...c, start: Math.max(0, c.start + ms), end });
  }
  return { cues: out, removed };
}

export function applyTiming(doc: SubtitleDoc, opts: TimingOptions): TimingResult {
  const gap = Math.max(0, opts.gapMs ?? DEFAULT_GAP_MS);
  const changes: TimingChanges = {
    shifted: 0,
    removedBeforeZero: 0,
    clampedToZero: 0,
    invalidFixed: 0,
    invalidUnfixable: 0,
    reordered: false,
    overlapsFixed: 0,
    overlapsUnfixable: 0,
    extended: 0,
    trimmed: 0,
    stillShort: 0,
  };
  type W = Cue & { src: number };
  let cues: W[] = doc.cues.map((c, i) => ({ ...c, src: i }));

  if (opts.shiftMs) {
    const kept: W[] = [];
    for (const c of cues) {
      const end = c.end + opts.shiftMs;
      if (end <= 0) {
        changes.removedBeforeZero++;
        continue;
      }
      if (c.start + opts.shiftMs < 0) changes.clampedToZero++;
      kept.push({ ...c, start: Math.max(0, c.start + opts.shiftMs), end });
    }
    changes.shifted = kept.length;
    cues = kept;
  }

  if (opts.fixInvalid) {
    const sorted = [...cues].sort((a, b) => a.start - b.start || a.src - b.src);
    changes.reordered = sorted.some((c, i) => c !== cues[i]);
    cues = sorted;
    cues.forEach((c, i) => {
      if (c.end > c.start) return;
      const next = cues[i + 1];
      // The next cue owns the screen from its start on, so the new end has to fall before it. When both
      // cues start at the same time there is no such moment: leaving the cue as written is the safe
      // outcome, because stretching it to 2 s (the old behaviour) put two cues on screen at once.
      if (next) {
        if (next.start <= c.start) {
          changes.invalidUnfixable++;
          return;
        }
        // Prefer the usual 1 ms gap, but never reach past the next cue's start.
        c.end = Math.min(c.start + 2000, Math.max(next.start - gap, c.start + 1));
      } else {
        c.end = c.start + 2000;
      }
      changes.invalidFixed++;
    });
  }

  if (opts.duration) {
    const { minMs, maxMs } = opts.duration;
    cues.forEach((c, i) => {
      const dur = c.end - c.start;
      if (dur <= 0) return;
      if (dur > maxMs) {
        c.end = c.start + maxMs;
        changes.trimmed++;
      } else if (dur < minMs) {
        const next = cues[i + 1];
        const limit = next && next.start >= c.start ? next.start - gap : Infinity;
        const target = Math.min(c.start + minMs, limit);
        if (target > c.end) {
          c.end = target;
          changes.extended++;
        }
      }
    });
  }

  if (opts.fixOverlaps) {
    cues.forEach((c, i) => {
      const next = cues[i + 1];
      if (!next || next.start >= c.end) return;
      const target = next.start - gap;
      if (target > c.start) {
        c.end = target;
        changes.overlapsFixed++;
      } else {
        changes.overlapsUnfixable++;
      }
    });
  }

  // Counted last: fixing an overlap can shorten a cue the duration step had just extended.
  if (opts.duration) changes.stillShort = cues.filter((c) => c.end > c.start && c.end - c.start < opts.duration!.minMs).length;

  const changed = cues.map((c) => {
    const o = doc.cues[c.src];
    return { start: o.start !== c.start, end: o.end !== c.end };
  });
  const sourceIndex = cues.map((c) => c.src);
  const outCues: Cue[] = cues.map(({ src: _src, ...c }) => c);
  return { doc: { ...doc, cues: outCues }, changes, changed, sourceIndex };
}

export function countTimingChanges(c: TimingChanges): number {
  return c.shifted + c.removedBeforeZero + c.invalidFixed + c.overlapsFixed + c.extended + c.trimmed;
}
