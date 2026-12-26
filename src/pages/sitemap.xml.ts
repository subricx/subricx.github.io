import type { APIRoute } from 'astro';
import { PAGE_PATHS } from '../lib/tools';
import { GUIDES, GUIDE_PATHS } from '../data/guides';
import { SITE_URL } from '../config/site';
import { dicts, type Lang } from '../i18n';
import { displayDateToIso } from '../lib/dates';

const BUILD_DATE = new Date().toISOString().slice(0, 10);

/** Content pages whose dictionary carries an `updated` date. */
const PROSE_PAGES: Record<string, 'privacy' | 'terms' | 'contact'> = {
  '/privacy/': 'privacy',
  '/terms/': 'terms',
  '/contact/': 'contact',
};

/**
 * Last modification date of a page, taken from the content's own `updated` date
 * (guide copy or prose page copy), or BUILD_DATE when the page carries no date.
 */
function lastmodFor(path: string, lang: Lang): string {
  const guide = GUIDES.find((g) => `/guides/${g.slug}/` === path);
  if (guide) return displayDateToIso(guide[lang].updated) ?? BUILD_DATE;
  const prose = PROSE_PAGES[path];
  if (prose) return displayDateToIso(dicts[lang][prose].updated) ?? BUILD_DATE;
  return BUILD_DATE;
}

export const GET: APIRoute = () => {
  const allPaths = [...PAGE_PATHS, ...GUIDE_PATHS];
  const urls = allPaths.flatMap((p) => {
    const en = `${SITE_URL}${p}`;
    const zh = `${SITE_URL}/zh${p}`;
    const alts = `<xhtml:link rel="alternate" hreflang="en" href="${en}"/><xhtml:link rel="alternate" hreflang="zh-Hans" href="${zh}"/><xhtml:link rel="alternate" hreflang="x-default" href="${en}"/>`;
    return [
      `<url><loc>${en}</loc><lastmod>${lastmodFor(p, 'en')}</lastmod>${alts}</url>`,
      `<url><loc>${zh}</loc><lastmod>${lastmodFor(p, 'zh')}</lastmod>${alts}</url>`,
    ];
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
