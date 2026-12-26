const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

const pad = (n: string | number) => String(n).padStart(2, '0');

/**
 * Turn an `updated` date as written in the content into an ISO date (YYYY-MM-DD).
 * Accepts ISO ("2026-12-26"), English ("26 December 2026") and Chinese ("2026 年 12 月 26 日").
 * Returns undefined when nothing recognisable is found, so callers can fall back to the build date.
 */
export function displayDateToIso(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];
  const en = text.match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/);
  if (en) {
    const m = MONTHS.indexOf(en[2].toLowerCase());
    if (m >= 0) return `${en[3]}-${pad(m + 1)}-${pad(en[1])}`;
  }
  const zh = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (zh) return `${zh[1]}-${pad(zh[2])}-${pad(zh[3])}`;
  return undefined;
}
