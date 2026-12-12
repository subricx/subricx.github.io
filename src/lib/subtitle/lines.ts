import type { SubtitleDoc } from './types';
import { stripTags } from './clean';
import { formatTime } from './time';

export interface LineLimits {
  maxChars: number;
  maxLines: number;
}

export const DEFAULT_LIMITS: LineLimits = { maxChars: 42, maxLines: 2 };

export interface LineIssue {
  cue: number; // 0-based
  kind: 'chars' | 'lines';
  /** 1-based line within the cue for 'chars'. */
  lineNo?: number;
  length: number;
  limit: number;
}

export interface CueLineInfo {
  lines: string[];
  lengths: number[];
}

export interface LineReport {
  cuesChecked: number;
  linesOver: number;
  cuesOverLines: number;
  cuesWithIssues: number;
  issues: LineIssue[];
  cues: CueLineInfo[];
}

/** Visible length: tags removed, counted in Unicode code points (a CJK character counts as 1). */
export function visibleLength(line: string): number {
  return Array.from(stripTags(line).text).length;
}

export function checkLines(doc: SubtitleDoc, limits: LineLimits): LineReport {
  const issues: LineIssue[] = [];
  let linesOver = 0;
  let cuesOverLines = 0;
  const bad = new Set<number>();
  const cues = doc.cues.map((c, i) => {
    const lines = stripTags(c.text).text.split('\n');
    const lengths = lines.map((l) => Array.from(l).length);
    lengths.forEach((len, k) => {
      if (len > limits.maxChars) {
        linesOver++;
        bad.add(i);
        issues.push({ cue: i, kind: 'chars', lineNo: k + 1, length: len, limit: limits.maxChars });
      }
    });
    if (lines.length > limits.maxLines) {
      cuesOverLines++;
      bad.add(i);
      issues.push({ cue: i, kind: 'lines', length: lines.length, limit: limits.maxLines });
    }
    return { lines, lengths };
  });
  return { cuesChecked: doc.cues.length, linesOver, cuesOverLines, cuesWithIssues: bad.size, issues, cues };
}

/** Plain-text report for "Copy report". `t` localises the fixed phrases. */
export function formatReport(
  doc: SubtitleDoc,
  report: LineReport,
  limits: LineLimits,
  fileName: string,
  t: (key: string, p?: Record<string, string | number>) => string,
): string {
  const out: string[] = [];
  out.push(t('report.title', { file: fileName }));
  out.push(t('report.limits', { chars: limits.maxChars, lines: limits.maxLines }));
  out.push(t('report.summary', { cues: report.cuesChecked, over: report.cuesWithIssues, lines: report.linesOver, multi: report.cuesOverLines }));
  out.push('');
  for (const is of report.issues) {
    const c = doc.cues[is.cue];
    const where = `#${is.cue + 1} ${formatTime(c.start)}`;
    out.push(
      is.kind === 'chars'
        ? `${where}  ${t('report.chars', { line: is.lineNo ?? 1, len: is.length, max: is.limit })}`
        : `${where}  ${t('report.lines', { len: is.length, max: is.limit })}`,
    );
  }
  if (report.issues.length === 0) out.push(t('report.none'));
  return out.join('\n');
}
