// Static SEO checks on the built site (run after `npm run build`): node tests/e2e/seo-check.mjs
// One H1 and no skipped heading levels, meta/OG/Twitter tags, icons, JSON-LD validity and
// visible FAQ answers, internal links, sitemap coverage and alternates, robots, 404 noindex, IndexNow key.
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const DIST = new URL('../../dist/', import.meta.url).pathname;
const SITE = 'https://subrick.com';
const TOOLS = ['srt-to-vtt', 'vtt-to-srt', 'srt-to-sbv', 'sbv-to-srt', 'sbv-to-vtt', 'srt-to-ass', 'ass-to-srt', 'ass-to-vtt', 'subtitle-timing-fixer', 'subtitle-cleaner', 'shorts-caption-reflow', 'subtitle-line-checker', 'subtitle-preflight', 'youtube-chapters', 'batch-subtitle-processor'];
let passed = 0;
const failures = [];
const check = (label, ok, detail = '') => { if (ok) passed++; else failures.push(`${label}${detail ? `: ${detail}` : ''}`); };
const exists = (p) => stat(join(DIST, p)).then(() => true, () => false);

async function htmlFiles(dir = DIST) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '_astro') out.push(...await htmlFiles(p)); }
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}
const urlOf = (file) => {
  const rel = file.slice(DIST.length);
  return rel === '404.html' ? '/404.html' : `/${rel.replace(/index\.html$/, '')}`;
};
const attr = (html, re) => (html.match(re) || [])[1];
const meta = (html, key) => attr(html, new RegExp(`<meta (?:name|property)="${key.replace(/:/g, ':')}" content="([^"]*)"`));
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const visibleText = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');

const files = await htmlFiles();
const sitemap = await readFile(join(DIST, 'sitemap.xml'), 'utf8');
const smUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const indexable = [];
// Old short addresses: GitHub Pages has no server redirects, so these answer 200 with a page that moves the visitor on.
// They must stay out of the sitemap, name the real page as canonical and stay noindex themselves.
const REDIRECTS = {
  '/timing-fixer/': '/subtitle-timing-fixer/',
  '/line-checker/': '/subtitle-line-checker/',
  '/zh/timing-fixer/': '/zh/subtitle-timing-fixer/',
  '/zh/line-checker/': '/zh/subtitle-line-checker/',
};

for (const f of files) {
  const html = await readFile(f, 'utf8');
  const url = urlOf(f);
  const L = url;
  const to = REDIRECTS[url];
  if (to) {
    check(`${L} redirect html lang`, html.includes(url.startsWith('/zh/') ? '<html lang="zh-Hans"' : '<html lang="en"'));
    check(`${L} redirect is noindex`, /<meta name="robots" content="noindex"/.test(html));
    check(`${L} redirect canonical is the target`, attr(html, /<link rel="canonical" href="([^"]+)"/) === `${SITE}${to}`, attr(html, /<link rel="canonical" href="([^"]+)"/));
    check(`${L} redirect meta refresh`, html.includes(`<meta http-equiv="refresh" content="0; url=${to}"`));
    check(`${L} redirect carries a plain link to the target`, (html.match(/<main[\s\S]*<\/main>/) || [''])[0].includes(`href="${to}"`));
    check(`${L} redirect has exactly one <h1>`, (html.match(/<h1\b/g) || []).length === 1);
    check(`${L} redirect target page exists`, await exists(join(to.slice(1), 'index.html')));
    check(`${L} redirect is not in the sitemap`, !smUrls.includes(`${SITE}${url}`));
    continue;
  }
  const h1s = html.match(/<h1\b/g) || [];
  check(`${L} exactly one <h1>`, h1s.length === 1, `found ${h1s.length}`);
  const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  const skip = levels.findIndex((lv, i) => i > 0 && lv > levels[i - 1] + 1);
  check(`${L} heading levels do not skip`, skip === -1, `h${levels[skip - 1]} → h${levels[skip]}`);
  check(`${L} <title>`, /<title>[^<]{10,}<\/title>/.test(html));
  check(`${L} meta description`, (meta(html, 'description') || '').length >= 50);
  check(`${L} no external scripts except Google tag`, ![...html.matchAll(/<script[^>]+src="(https?:[^"]+)"/g)].some(m => !m[1].startsWith('https://www.googletagmanager.com/')));
  for (const k of ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:image', 'twitter:title']) {
    check(`${L} ${k}`, !!meta(html, k));
  }
  check(`${L} twitter:card summary_large_image`, meta(html, 'twitter:card') === 'summary_large_image');
  const og = meta(html, 'og:image') || '';
  check(`${L} og:image is absolute and exists`, og.startsWith(`${SITE}/og/`) && await exists(og.slice(SITE.length)), og);
  check(`${L} og:image 1200x630`, meta(html, 'og:image:width') === '1200' && meta(html, 'og:image:height') === '630');
  for (const href of ['/favicon.ico', '/favicon.svg', '/icon-48.png', '/icon-192.png', '/apple-touch-icon.png', '/site.webmanifest']) {
    check(`${L} links ${href}`, html.includes(`href="${href}"`));
  }
  // JSON-LD
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const text = visibleText(html);
  for (const b of blocks) {
    let d;
    try { d = JSON.parse(b); } catch (e) { check(`${L} JSON-LD parses`, false, e.message); continue; }
    check(`${L} JSON-LD has @context/@type`, d['@context'] === 'https://schema.org' && !!d['@type']);
    if (d['@type'] === 'FAQPage') {
      for (const q of d.mainEntity) {
        check(`${L} FAQ question visible`, text.includes(q.name), q.name);
        check(`${L} FAQ answer visible`, text.includes(q.acceptedAnswer.text), q.acceptedAnswer.text.slice(0, 40));
      }
    }
    if (d['@type'] === 'BreadcrumbList') for (const it of d.itemListElement) check(`${L} breadcrumb name visible`, text.includes(it.name), it.name);
  }
  const noindex = /<meta name="robots" content="noindex"/.test(html);
  if (url === '/404.html' || url === '/zh/404/') {
    check(`${L} 404 is noindex`, noindex);
    check(`${L} 404 has no canonical`, !/rel="canonical"/.test(html));
    continue;
  }
  check(`${L} indexable (no noindex)`, !noindex);
  indexable.push(`${SITE}${url}`);
  check(`${L} canonical`, attr(html, /<link rel="canonical" href="([^"]+)"/) === `${SITE}${url}`);
  const zh = url.startsWith('/zh/');
  // Search-result length limits: a hard gate so an over-long title or description cannot ship again.
  // Titles: at most 60 characters. Descriptions: 120–155 for English; Chinese is denser per character,
  // so its floor is 50 and the same 155 ceiling applies.
  const titleText = decode((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  const descText = decode(meta(html, 'description') || '');
  check(`${L} <title> is at most 60 characters`, titleText.length <= 60, `${titleText.length} chars: ${titleText}`);
  const minDesc = zh ? 50 : 120;
  check(`${L} meta description is ${minDesc}–155 characters`, descText.length >= minDesc && descText.length <= 155, `${descText.length} chars`);
  const base = zh ? url.slice(3) : url;
  check(`${L} hreflang en`, html.includes(`<link rel="alternate" hreflang="en" href="${SITE}${base}"`));
  check(`${L} hreflang zh-Hans`, html.includes(`<link rel="alternate" hreflang="zh-Hans" href="${SITE}/zh${base}"`));
  check(`${L} hreflang x-default`, html.includes(`<link rel="alternate" hreflang="x-default" href="${SITE}${base}"`));
  check(`${L} html lang`, html.includes(zh ? '<html lang="zh-Hans"' : '<html lang="en"'));
  const p = zh ? '/zh' : '';
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  if (base === '/' || base === '/tools/') {
    for (const t of TOOLS) check(`${L} main content links /${t}/`, main.includes(`href="${p}/${t}/"`));
  }
  const tool = TOOLS.find((t) => base === `/${t}/`);
  if (base.startsWith('/guides/') && base !== '/guides/') {
    // Every guide carries 1–2 figures: local WebP under /images/guides/, real alt text, width/height against CLS, lazy/eager loading.
    const imgs = [...main.matchAll(/<img\b(?:"[^"]*"|[^>"])*>/g)].map((m) => m[0]);
    check(`${L} has 1–2 guide figures`, imgs.length >= 1 && imgs.length <= 2, `found ${imgs.length}`);
    for (const img of imgs) {
      const src = attr(img, /src="([^"]+)"/) || '';
      check(`${L} figure ${src} is local WebP under /images/guides/`, /^\/images\/guides\/[a-z0-9-]+\.webp$/.test(src), src);
      check(`${L} figure ${src} file exists`, await exists(src.replace(/^\//, '')));
      check(`${L} figure ${src} alt is descriptive`, (attr(img, /alt="([^"]*)"/) || '').trim().length >= 20);
      check(`${L} figure ${src} has width and height`, /\bwidth="\d+"/.test(img) && /\bheight="\d+"/.test(img));
      check(`${L} figure ${src} loading and decoding`, /\bloading="(lazy|eager)"/.test(img) && /\bdecoding="async"/.test(img));
      check(`${L} figure ${src} has a figcaption`, /<figcaption>[^<]{10,}<\/figcaption>/.test(main));
    }
  }
  if (tool) {
    check(`${L} links to all tools`, main.includes(`href="${p}/tools/"`));
    const about = main.slice(main.indexOf('id="about-tool-title"'));
    const inText = [...about.matchAll(/<p>[\s\S]*?<\/p>/g)].map((m) => m[0]).join('');
    check(`${L} explanatory text has in-text links to other tools`, (inText.match(/<a href="/g) || []).length >= 2);
    check(`${L} explanatory content sits below the tool`, main.indexOf('ws-container') < main.indexOf('id="about-tool-title"'));
    check(`${L} no generic link text`, !/>(click here|here|read more|点击这里|这里)<\/a>/i.test(main));
  }
}

// Sitemap
check('sitemap has a urlset with xhtml namespace', sitemap.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
check('sitemap covers every indexable page', indexable.every((u) => smUrls.includes(u)), indexable.filter((u) => !smUrls.includes(u)).join(' '));
check('sitemap lists only real indexable pages', smUrls.every((u) => indexable.includes(u)), smUrls.filter((u) => !indexable.includes(u)).join(' '));
check('sitemap excludes 404', !/404/.test(sitemap));
const entries = sitemap.split('<url>').slice(1);
check('every sitemap entry has lastmod', entries.every((e) => /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/.test(e)));
check('every sitemap entry has en/zh-Hans/x-default alternates', entries.every((e) => ['"en"', '"zh-Hans"', '"x-default"'].every((h) => e.includes(`hreflang=${h}`))));
// robots, manifest, icons, IndexNow
const robots = await readFile(join(DIST, 'robots.txt'), 'utf8');
check('robots.txt points to sitemap', robots.includes(`Sitemap: ${SITE}/sitemap.xml`));
check('robots.txt allows crawling', /Allow: \//.test(robots) && !/Disallow: \/\s*$/m.test(robots));
const manifest = JSON.parse(await readFile(join(DIST, 'site.webmanifest'), 'utf8'));
check('manifest has name and icons', !!manifest.name && manifest.icons.length >= 2);
for (const i of manifest.icons) check(`manifest icon ${i.src} exists`, await exists(i.src));
for (const f of ['favicon.ico', 'favicon.svg', 'icon-48.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) check(`${f} exists`, await exists(f));
const keyFiles = (await readdir(DIST)).filter((n) => /^[0-9a-f]{32}\.txt$/.test(n));
check('exactly one IndexNow key file', keyFiles.length === 1, keyFiles.join(','));
if (keyFiles[0]) check('IndexNow key file content equals its name', (await readFile(join(DIST, keyFiles[0]), 'utf8')).trim() === keyFiles[0].slice(0, 32));

console.log(`SEO check: ${passed} passed, ${failures.length} failed (${files.length} HTML files, ${smUrls.length} sitemap URLs)`);
if (failures.length) { console.log(failures.join('\n')); process.exit(1); }
