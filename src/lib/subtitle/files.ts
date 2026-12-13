import type { Format, Msg } from './types';

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 50;
/** Files larger than this are processed in a Web Worker. */
export const WORKER_THRESHOLD = 1024 * 1024;

/** File extensions every tool accepts. */
export const SUBTITLE_EXTS = ['srt', 'vtt', 'sbv', 'ass', 'ssa'];
/** Extensions per format, for the file picker. */
export const FORMAT_ACCEPT: Record<Format, string> = {
  srt: '.srt,application/x-subrip',
  vtt: '.vtt,text/vtt',
  sbv: '.sbv',
  ass: '.ass,.ssa',
};

export function extOf(name: string): string {
  const m = /\.([^./\\]+)$/.exec(name);
  return m ? m[1].toLowerCase() : '';
}

export function baseName(name: string): string {
  return name.replace(/\.[^./\\]+$/, '');
}

/** lesson.srt -> lesson.vtt */
export function convertedName(name: string, to: Format | 'ssa'): string {
  return `${baseName(name)}.${to}`;
}

/** lesson.srt + "cleaned" -> lesson.cleaned.srt */
export function suffixedName(name: string, suffix: string, format?: Format | 'ssa'): string {
  const ext = format ?? (extOf(name) || 'srt');
  return `${baseName(name)}.${suffix}.${ext}`;
}

/** "subrick-batch-2026-12-13.zip", "subrick-vtt-2026-12-13.zip": the tool in the name keeps two downloads apart. */
export function zipName(kind = '', d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `subrick-${kind ? kind + '-' : ''}${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.zip`;
}

/** Make names unique inside a ZIP: a.srt, a (2).srt, ... */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const key = n.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) return n;
    return `${baseName(n)} (${count + 1}).${extOf(n)}`;
  });
}

/** Checks done before reading a file. Returns an error message or null. */
export function validateFile(file: { name: string; size: number }): Msg | null {
  const ext = extOf(file.name);
  if (!SUBTITLE_EXTS.includes(ext)) return { code: 'err.type', params: { name: file.name } };
  if (file.size === 0) return { code: 'err.empty', params: { name: file.name } };
  if (file.size > MAX_FILE_BYTES) return { code: 'err.size', params: { name: file.name, size: formatMb(file.size) } };
  return null;
}

export function formatMb(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 10 ? String(Math.round(mb)) : mb.toFixed(1).replace(/\.0$/, '');
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${formatMb(bytes)} MB`;
}
