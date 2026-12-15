# Subrick

Free subtitle tools that run entirely in the browser: convert, retime, clean and check SRT and WebVTT files.
No sign-up, no upload, no backend. Live site (once DNS is pointed): https://subrick.com — English at `/`, Simplified Chinese at `/zh/`.

## Stack

- [Astro 5](https://astro.build) static site + TypeScript (strict)
- Vanilla TypeScript client scripts (no UI framework), a Web Worker for large files and batches
- [fflate](https://github.com/101arrowz/fflate) for ZIP downloads (bundled, no CDN)
- Vitest (unit tests), Playwright (smoke + layout checks)
- System font stack only (Roboto / Noto Sans SC if installed); no web fonts. The only external script is Google Analytics 4 (gtag.js, `G-XE5SKXBJ68`, in `BaseLayout.astro`)
- GitHub Pages via GitHub Actions (`.github/workflows/deploy.yml`)

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies |
| `npm run dev` | Dev server at http://localhost:4321 |
| `npm test` | Vitest unit tests (parser + every transform) |
| `npm run build` | `astro check` (types) + static build to `dist/` |
| `npm run preview` | Serve `dist/` |
| `npm run test:e2e` | Playwright smoke test on every tool page, EN + ZH, 390×844 and 1440×900 (needs `npx playwright install chromium` and a build). Screenshots go to `./screens` or `$SCREENS` |
| `node tests/e2e/layout-check.mjs` | Overflow/clipping check on every page at 360–1920 px |
| `npm run test:longname` | Long output file names on phones: every tool that shows the name, EN + ZH, at 320/360/390/540 (plus 1440/1920 for regressions) — page must not widen, primary and sticky download buttons stay on screen and tappable, full name kept as the accessible name. Give it another path (`node tests/e2e/longname-check.mjs /path/to/dist`) to run it against a different build |
| `npm run test:seo` | Static SEO checks on `dist/`: one H1 and no skipped heading levels, meta/OG/Twitter tags, icons, JSON-LD parses and FAQ answers are visible, internal links, sitemap coverage + alternates, robots, 404 noindex, IndexNow key |
| `npm run images` | Regenerate the social share images (`public/og/{en,zh}/*.png`) and icons. Needs Roboto + Noto Sans CJK SC installed; output is committed, so the build and CI never run it |
| `npm run indexnow` | Print the IndexNow payload from `dist/sitemap.xml` (`-- --send` posts it) |

## Structure

```
src/
  config/site.ts          site URL, AdSense flag + client id (ads off)
  i18n/{en,zh}.ts         all copy (page text, SEO, FAQ, UI strings); types.ts, format.ts
  lib/subtitle/           pure, framework-free subtitle library
    encoding.ts           BOM sniffing, strict UTF-8, UTF-16, windows-1252 fallback
    parse.ts              tolerant SRT/VTT parser (BOM, CRLF/LF/CR, , or . decimals, VTT w/o hours,
                          cue settings, STYLE/NOTE/REGION, missing blank lines, skipped blocks w/ line numbers)
    serialize.ts          SRT/VTT writers (UTF-8, no BOM, original line endings)
    timing.ts clean.ts lines.ts   transforms (shift/fix/durations, cleaner, line checker)
    reflow.ts             Shorts/CJK caption split (grapheme-safe, estimated times)
    preflight.ts          one pass over an SRT/VTT: clean, repair, merge, line/CPS check, optional split
    files.ts              limits (10 MB/file, 50 files), names, validation
    pipeline.ts           processFile(input, operation): the one entry point used by UI and worker
    worker.ts             Web Worker wrapper around pipeline
  lib/tools.ts            tool registry (ids, categories, icons, related tools)
  lib/seo.ts              JSON-LD builders (Organization, WebSite, WebApplication, ItemList, BreadcrumbList, FAQPage)
  lib/richtext.ts         escapes copy and turns [[tool-id|text]] / [[tools|text]] into internal links
  lib/icons.ts            outlined SVG icons + logo mark
  layouts/BaseLayout.astro  head/SEO/hreflang, app bar, nav rail/drawer, bottom tab bar, footer
  layouts/ToolLayout.astro  shared tool template: breadcrumb, H1, privacy line, workspace, ads slot,
                            related tools, how it works, FAQ
  components/ToolAbout.astro  "What this tool does" copy below each tool (with in-text links)
  components/             AppBar, NavRail, TabBar, Footer, Workspace (dropzone/empty state), Field,
                          Check, ChipRadio, InfoTip, SettingsModal, AdSlot, ToolCard, Faq, …
  components/tools/*.astro  per-tool options markup + script import
  scripts/                client code: workspace.ts (files/dropzone), runner.ts (main thread vs worker),
                          results.ts, preview.ts (tabs, code view, timing table, diff, line view),
                          modal.ts, ui.ts, shell.ts (menu), tools/*.ts (one per tool)
  pages/                  / , /tools/, /[tool]/, /privacy/, /about/, /404, /sitemap.xml and the same under /zh/
scripts/                  generate-images.mjs (OG images + icons), indexnow.mjs
public/                   favicon.svg/.ico, icon-48/192/512, apple-touch-icon, site.webmanifest, og/, robots.txt,
                          IndexNow key file, CNAME
tests/
  fixtures/               real-world and malformed subtitle files
  unit/                   Vitest suites
  e2e/                    Playwright smoke, layout and a11y checks, seo-check.mjs (static), tiny static server
```

## How to add a tool

1. Add the transform to `src/lib/subtitle/` (pure functions) and a case to `Operation` + `processFile` in `pipeline.ts`. Add unit tests with fixtures.
2. Register it in `src/lib/tools.ts` (id = URL slug, category, icon, chip, related tools).
3. Add its copy to **both** `src/i18n/en.ts` and `src/i18n/zh.ts` under `tools[id]` (title, meta, h1, desc, empty state, `about` (what it does, 2–3 paragraphs with `[[tool-id|descriptive text]]` links to related tools), `howTitle` + 3 how-to steps, 4–6 FAQs) and any UI strings under `ui`. Keep the explanatory block (about + steps + FAQ) at roughly 300–500 English words; the unit tests enforce it. Write the Chinese title/description for Chinese search phrasing (e.g. "SRT 转 VTT 在线转换"), not a literal translation.
4. Create `src/components/tools/YourTool.astro` (Workspace + options markup + `<script>import '../../scripts/tools/your-tool'</script>`) and the client script in `src/scripts/tools/`.
5. Add a branch in `src/components/ToolPage.astro`. Pages, nav rail, footer, sitemap and JSON-LD pick it up automatically.
6. `npm run images` to create its share images, then `npm test && npm run build && npm run test:seo && npm run test:e2e` (add a case to `tests/e2e/smoke.mjs` and the id to `TOOLS` in `tests/e2e/seo-check.mjs`).

## SEO and search engines

- Every page: unique title/description, canonical, hreflang `en` / `zh-Hans` / `x-default`, Open Graph + Twitter `summary_large_image` with a 1200×630 PNG (`/og/<lang>/<tool>.png`; other pages use `/og/<lang>/home.png`), favicon set and `site.webmanifest`. 404 is `noindex` and not in the sitemap.
- JSON-LD: Organization + WebSite + ItemList + FAQPage on home, ItemList + BreadcrumbList on /tools/, WebApplication + BreadcrumbList + FAQPage on tool pages. FAQ answers in JSON-LD are the exact visible text.
- `/sitemap.xml` (generated by `src/pages/sitemap.xml.ts` from `PAGE_PATHS`): every indexable URL in both languages, `lastmod` = build date, `xhtml:link` alternates. `robots.txt` points to it.
- Google Analytics 4 (`G-XE5SKXBJ68`) via gtag.js on every page; privacy page EN/ZH discloses it. No cookie consent banner yet (needed before AdSense / for EEA-UK traffic).

**Google Search Console / Bing Webmaster Tools:** add the domain property `subrick.com` (DNS TXT verification in Cloudflare is simplest), then submit `https://subrick.com/sitemap.xml`. Bing can import the property from Search Console.

**IndexNow (Bing, Yandex, Seznam…):** key `2828990152c49100e3385d9725a49453`, key file `public/2828990152c49100e3385d9725a49453.txt` → live at `https://subrick.com/2828990152c49100e3385d9725a49453.txt`. After each deploy (once that URL returns the key):

```sh
npm run build && npm run indexnow -- --send
# or by hand:
curl -X POST https://api.indexnow.org/indexnow -H 'Content-Type: application/json; charset=utf-8' \
  -d '{"host":"subrick.com","key":"2828990152c49100e3385d9725a49453","keyLocation":"https://subrick.com/2828990152c49100e3385d9725a49453.txt","urlList":["https://subrick.com/","https://subrick.com/zh/"]}'
```

A 200 or 202 response means accepted. Keep the key file in `public/`; changing the key means replacing that file.

## Ads (off)

`src/config/site.ts`: ads render only when `ADS_ENABLED = true` **and** `ADSENSE_CLIENT` is set. Slots exist below the workspace and in the content area only (never between upload and download). Add `public/ads.txt` once a publisher id exists, and update the privacy page (consent requirements) before switching on.

## Deploy (GitHub Pages)

The workflow builds and deploys on push to `main` using `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`. In the repo: Settings → Pages → Source = GitHub Actions (or the API: `POST /repos/{owner}/{repo}/pages` with `build_type: "workflow"`), custom domain `subrick.com` (also in `public/CNAME`).

DNS (Cloudflare, DNS-only / grey cloud):

- `subrick.com` CNAME → `<owner>.github.io` (Cloudflare flattens a CNAME at the apex), **or** A records 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 (+ AAAA 2606:50c0:8000::153 … 8003::153)
- `www` CNAME → `<owner>.github.io`

Turn on "Enforce HTTPS" after the certificate is issued.
