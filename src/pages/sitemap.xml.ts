import type { APIRoute } from 'astro';
import { PAGE_PATHS } from '../lib/tools';
import { GUIDE_PATHS } from '../data/guides';
import { LOCALE_GUIDES } from '../data/localeGuides';
import { localeDef } from '../lib/languages';
import { SITE_URL } from '../config/site';

const BUILD_DATE = new Date().toISOString().slice(0, 10);

export const GET: APIRoute = () => {
  const allPaths = [...PAGE_PATHS, ...GUIDE_PATHS];
  const urls = allPaths.flatMap((p) => {
    const en = `${SITE_URL}${p}`;
    const zh = `${SITE_URL}/zh${p}`;
    const alts = `<xhtml:link rel="alternate" hreflang="en" href="${en}"/><xhtml:link rel="alternate" hreflang="zh-Hans" href="${zh}"/><xhtml:link rel="alternate" hreflang="x-default" href="${en}"/>`;
    return [en, zh].map((loc) => `<url><loc>${loc}</loc><lastmod>${BUILD_DATE}</lastmod>${alts}</url>`);
  });
  // Standalone pilot guides in Japanese, Spanish, French and German: no en/zh twin, so each lists itself.
  const localeUrls = LOCALE_GUIDES.map((g) => {
    const loc = `${SITE_URL}${g.path}`;
    const hreflang = localeDef(g.locale).hreflang;
    return `<url><loc>${loc}</loc><lastmod>${BUILD_DATE}</lastmod><xhtml:link rel="alternate" hreflang="${hreflang}" href="${loc}"/></url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[...urls, ...localeUrls].join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
