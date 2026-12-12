# Subrick

Free subtitle tools that run entirely in the browser: convert, retime, clean and check SRT and WebVTT files.
No sign-up, no upload, no backend. Live site (once DNS is pointed): https://subrick.com — English at `/`, Simplified Chinese at `/zh/`.

## Stack

- [Astro 5](https://astro.build) static site + TypeScript (strict)
- Vanilla TypeScript client scripts (no UI framework), a Web Worker for large files and batches
- [fflate](https://github.com/101arrowz/fflate) for ZIP downloads (bundled, no CDN)
- Vitest (unit tests), Playwright (smoke + layout checks)
- System font stack only (Roboto / Noto Sans SC if installed); no web fonts, no analytics, no external runtime requests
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
    files.ts              limits (10 MB/file, 50 files), names, validation
    pipeline.ts           processFile(input, operation): the one entry point used by UI and worker
    worker.ts             Web Worker wrapper around pipeline
  lib/tools.ts            tool registry (ids, categories, icons, related tools)
  lib/seo.ts              JSON-LD builders (WebSite, WebApplication, BreadcrumbList, FAQPage)
  lib/icons.ts            outlined SVG icons + logo mark
  layouts/BaseLayout.astro  head/SEO/hreflang, app bar, nav rail/drawer, bottom tab bar, footer
  layouts/ToolLayout.astro  shared tool template: breadcrumb, H1, privacy line, workspace, ads slot,
                            related tools, how it works, FAQ
  components/             AppBar, NavRail, TabBar, Footer, Workspace (dropzone/empty state), Field,
                          Check, ChipRadio, InfoTip, SettingsModal, AdSlot, ToolCard, Faq, …
  components/tools/*.astro  per-tool options markup + script import
  scripts/                client code: workspace.ts (files/dropzone), runner.ts (main thread vs worker),
                          results.ts, preview.ts (tabs, code view, timing table, diff, line view),
                          modal.ts, ui.ts, shell.ts (menu), tools/*.ts (one per tool)
  pages/                  / , /tools/, /[tool]/, /privacy/, /about/, /404, /sitemap.xml and the same under /zh/
tests/
  fixtures/               real-world and malformed subtitle files
  unit/                   Vitest suites
  e2e/                    Playwright smoke + layout checks, tiny static server
```

## How to add a tool

1. Add the transform to `src/lib/subtitle/` (pure functions) and a case to `Operation` + `processFile` in `pipeline.ts`. Add unit tests with fixtures.
2. Register it in `src/lib/tools.ts` (id = URL slug, category, icon, chip, related tools).
3. Add its copy to **both** `src/i18n/en.ts` and `src/i18n/zh.ts` under `tools[id]` (title, meta, h1, desc, empty state, 3 how-it-works steps, 4–6 FAQs) and any UI strings under `ui`.
4. Create `src/components/tools/YourTool.astro` (Workspace + options markup + `<script>import '../../scripts/tools/your-tool'</script>`) and the client script in `src/scripts/tools/`.
5. Add a branch in `src/components/ToolPage.astro`. Pages, nav rail, footer, sitemap and JSON-LD pick it up automatically.
6. `npm test && npm run build && npm run test:e2e` (add a case to `tests/e2e/smoke.mjs`).

## Ads (off)

`src/config/site.ts`: ads render only when `ADS_ENABLED = true` **and** `ADSENSE_CLIENT` is set. Slots exist below the workspace and in the content area only (never between upload and download). Add `public/ads.txt` once a publisher id exists, and update the privacy page (consent requirements) before switching on.

## Deploy (GitHub Pages)

The workflow builds and deploys on push to `main` using `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`. In the repo: Settings → Pages → Source = GitHub Actions (or the API: `POST /repos/{owner}/{repo}/pages` with `build_type: "workflow"`), custom domain `subrick.com` (also in `public/CNAME`).

DNS (Cloudflare, DNS-only / grey cloud):

- `subrick.com` CNAME → `<owner>.github.io` (Cloudflare flattens a CNAME at the apex), **or** A records 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 (+ AAAA 2606:50c0:8000::153 … 8003::153)
- `www` CNAME → `<owner>.github.io`

Turn on "Enforce HTTPS" after the certificate is issued.
