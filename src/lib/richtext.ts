import { TOOLS } from './tools';
import { localPath, type Lang } from '../i18n';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);

const TARGETS = new Set<string>(['tools', ...TOOLS.map((t) => t.id)]);
const TOKEN = /\[\[([a-z0-9-]+)\|([^\]]+)\]\]/g;

/** Path a link token points at: "tools" -> /tools/, a tool id -> /<id>/ (language-prefixed). */
export function tokenHref(target: string, lang: Lang): string {
  if (!TARGETS.has(target)) throw new Error(`Unknown link target "${target}" in copy`);
  return localPath(target === 'tools' ? '/tools/' : `/${target}/`, lang);
}

/**
 * Turns copy text into safe HTML. Everything is escaped (so "<font>" shows literally);
 * [[tool-id|text]] and [[tools|text]] become internal links.
 */
export function richText(text: string, lang: Lang): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    out += escapeHtml(text.slice(last, m.index));
    out += `<a href="${tokenHref(m[1], lang)}">${escapeHtml(m[2])}</a>`;
    last = m.index! + m[0].length;
  }
  return out + escapeHtml(text.slice(last));
}

/** Plain text with link tokens reduced to their visible text (for word counts and JSON-LD). */
export const plainText = (text: string) => text.replace(TOKEN, '$2');
