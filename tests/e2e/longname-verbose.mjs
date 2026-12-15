// Long output file names on phones: node tests/e2e/longname-check.mjs  (after `npm run build`)
//
// The download label carries the output file name ("Download The.Big.Bang.Theory…srt"), which is one unbreakable
// word. Before the fix that word set the width of the whole page: at 390px a 38-character name widened the document
// to 433px and a 116-character one to ~893px, pushing the primary and sticky download buttons off screen. This run
// loads every tool that shows the name, in both languages, at 320/360/390/540 (and 1440/1920 for regressions) with
// short, realistic, 116-character, no-space, CJK and emoji names, and checks:
//   - the page never widens past the viewport;
//   - the primary and sticky download buttons are fully on screen, tall enough to tap, and really receive taps;
//   - the button keeps the full file name as its accessible name while the visible label truncates with an ellipsis;
//   - the file row and the results table keep their names inside the screen;
//   - a rejected file keeps its long name inside the dropzone error without widening the page;
//   - a format-mismatch error keeps its 86-character name inside the result panel's headline (`.panel-title`);
//   - keyboard focus reaches the download button with a visible ring and Enter downloads.
// It also runs axe on a long-name result and fails on pages that log console errors.
//
// Point it at another build to prove the negative direction — every long-name case fails against the pre-fix dist:
//   node tests/e2e/longname-check.mjs /path/to/old/dist
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from './server.mjs';

const require = createRequire(import.meta.url);
// axe-core is a devDependency; AXE_PATH lets a checkout without node_modules use a shared copy.
const AXE = process.env.AXE_PATH || require.resolve('axe-core/axe.min.js');
const ROOT = process.argv[2] ? new URL(process.argv[2], `file://${process.cwd()}/`).pathname : new URL('../../dist', import.meta.url).pathname;
const FX = new URL('../fixtures/', import.meta.url).pathname;
const SCREENS = process.env.SCREENS || '/tmp/shots';
const PORT = Number(process.env.PORT || 4333);
const BASE = `http://localhost:${PORT}`;
mkdirSync(SCREENS, { recursive: true });

const srt = readFileSync(`${FX}basic.srt`);
const vtt = readFileSync(`${FX}lesson.vtt`);
const sbv = readFileSync(`${FX}youtube.sbv`);
const ass = readFileSync(`${FX}styled.ass`);

// One name of each shape the audit used, plus the short and medium names that must stay untouched.
const NAMES = {
  short: 'meeting-notes-final',
  medium: 'The.Big.Bang.Theory.S01E05.720p.en',
  extreme: 'The.Big.Bang.Theory.S01E05.1080p.WEB-DL.DDP5.1.H.264-NTb.english.subtitles.reviewed',
  nospace: 'thisisaverylongsubtitlefilenamefromaclientreviewthreefinalv2copyeditedpleaseusethisone',
  cjk: '中文字幕 第一集 最终版 导演剪辑 修订版 第二稿 请用这一版',
  cjkTight: '字幕测试无空格的中文长文件名用于测试换行与省略是否正常工作以及是否会撑破页面布局最终版',
  emoji: 'sub-🎬-emoji-🔥-long-📼-name-with-emojis-and-no-breaks-whatsoever-final',
};
const ALL_NAMES = Object.keys(NAMES);
const longOnes = ALL_NAMES.filter((k) => k !== 'short' && k !== 'medium');

const EXT = {
  srt: { body: srt, ext: 'srt' },
  vtt: { body: vtt, ext: 'vtt' },
  sbv: { body: sbv, ext: 'sbv' },
  ass: { body: ass, ext: 'ass' },
};
// The timing fixer only offers a download when it actually changed something.
const FIXTURE = { 'subtitle-timing-fixer': readFileSync(`${FX}overlaps.srt`) };

// Every tool that puts the output name on a button. `run` = the tool waits for its Run/Clean button.
const TOOLS = [
  { tool: 'srt-to-vtt', kind: 'srt' },
  { tool: 'srt-to-sbv', kind: 'srt' },
  { tool: 'srt-to-ass', kind: 'srt' },
  { tool: 'vtt-to-srt', kind: 'vtt' },
  { tool: 'sbv-to-srt', kind: 'sbv' },
  { tool: 'sbv-to-vtt', kind: 'sbv' },
  { tool: 'ass-to-srt', kind: 'ass' },
  { tool: 'ass-to-vtt', kind: 'ass' },
  { tool: 'subtitle-cleaner', kind: 'srt', run: true },
  { tool: 'subtitle-preflight', kind: 'srt', run: true },
  { tool: 'subtitle-timing-fixer', kind: 'srt', run: true },
  { tool: 'shorts-caption-reflow', kind: 'srt', run: true },
];

const nums = (v) => v.split(',').map((x) => Number(x.trim())).filter((n) => n > 0);
const WIDTHS = nums(process.env.LN_WIDTHS || '320,360,390,540');
const LANGS = (process.env.LN_LANGS || 'en,zh').split(',').map((s) => s.trim()).filter(Boolean);
const DESKTOP = nums(process.env.LN_DESKTOP ?? '1440,1920');

let passed = 0;
const failures = [];
const check = (label, ok, detail = '') => {
  if (ok) passed++;
  else {
    failures.push(`${label}${detail ? `: ${detail}` : ''}`);
    console.log('FAIL', label, detail);
  }
};

const fileFor = (kind, stem, tool) => ({ name: `${stem}.${EXT[kind].ext}`, mimeType: 'text/plain', buffer: FIXTURE[tool] ?? EXT[kind].body });

/** Upload the files, then press the tool's own Run button when it has one; false if no result appeared. */
async function showResult(page, files) {
  await page.setInputFiles('[data-input]', files);
  const quick = await page.waitForSelector('[data-result] [data-download-btn], [data-result] [data-copy-report]', { timeout: 1200 }).then(() => true).catch(() => false);
  if (quick) return true;
  const run = page.locator('[data-options] [data-run]:visible, [data-options] .options-actions .btn-primary:visible').first();
  if (await run.count()) await run.click().catch(() => {});
  return page.waitForSelector('[data-result] [data-download-btn], [data-result] [data-copy-report]', { timeout: 8000 }).then(() => true).catch(() => false);
}

const FIND_BUTTON = `[...document.querySelectorAll('[data-result] [data-download-btn], [data-result] [data-copy-report]')].find((b) => b.offsetParent)`;

/** Scroll the result's primary button into view and measure it: geometry, real taps, accessible name, label clipping. */
async function measurePrimary(page, scroll = true) {
  if (scroll) {
    await page.evaluate(`(() => { const b = ${FIND_BUTTON}; if (b) b.scrollIntoView({ block: 'center' }); })()`);
    await page.waitForTimeout(320);
  }
  return page.evaluate(() => {
    const doc = document.documentElement;
    const vw = doc.clientWidth;
    const vh = window.innerHeight;
    const btn = [...document.querySelectorAll('[data-result] [data-download-btn], [data-result] [data-copy-report]')].find((b) => b.offsetParent);
    if (!btn) return { vw, vh, scrollW: doc.scrollWidth, btn: null, widest: [] };
    const r = btn.getBoundingClientRect();
    const label = btn.querySelector('.btn-label');
    const lr = label?.getBoundingClientRect();
    // A pill loses its rounded corners: test inside the curve, not at the bounding-box corners.
    const ix = Math.min(r.height / 2, r.width / 2);
    const points = [
      [r.left + ix, r.top + r.height / 2], [r.left + r.width / 2, r.top + r.height / 2], [r.right - ix, r.top + r.height / 2],
      [r.left + r.width / 2, r.top + 4], [r.left + r.width / 2, r.bottom - 4],
    ];
    const misses = points.map(([x, y]) => {
      const cx = Math.min(Math.max(x, 1), vw - 1);
      const cy = Math.min(Math.max(y, 1), vh - 1);
      const hit = document.elementFromPoint(cx, cy);
      return hit === btn || btn.contains(hit) ? null : `${Math.round(cx)},${Math.round(cy)}→${hit ? `${hit.tagName.toLowerCase()}.${String(hit.className?.baseVal ?? hit.className).split(' ')[0]}` : 'null'}`;
    }).filter(Boolean);
    return {
      vw, vh, scrollW: doc.scrollWidth,
      widest: [...document.querySelectorAll('body *')]
        .map((el) => ({ n: `${el.tagName.toLowerCase()}.${String(el.className).split(' ').filter(Boolean).slice(0, 2).join('.')}`, r: Math.round(el.getBoundingClientRect().right) }))
        .filter((x) => x.r > vw + 1).slice(0, 4),
      btn: {
        rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
        inView: r.left >= -0.5 && r.right <= vw + 0.5 && r.top >= -0.5 && r.bottom <= vh + 0.5,
        tapMisses: misses.length,
        tapDetail: misses.join(' '),
        name: btn.textContent.trim(),
        ariaLabel: btn.getAttribute('aria-label'),
        labelClip: label ? label.scrollWidth - label.clientWidth : 0,
        labelOverflow: label ? getComputedStyle(label).textOverflow : null,
        labelInside: lr ? lr.left >= r.left - 0.5 && lr.right <= r.right + 0.5 : null,
      },
    };
  });
}

/** Find a scroll position where the sticky bar is showing (the in-page button is out of view) and measure it. */
async function measureSticky(page) {
  for (const y of ['0', '600', 'document.documentElement.scrollHeight']) {
    await page.evaluate(`scrollTo(0, ${y})`);
    await page.waitForTimeout(320);
    const showing = await page.evaluate(() => {
      const st = document.querySelector('[data-sticky]');
      return !!st && !st.hidden && getComputedStyle(st).visibility !== 'hidden' && getComputedStyle(st).opacity !== '0';
    });
    if (showing) break;
  }
  return page.evaluate(() => {
    const doc = document.documentElement;
    const vw = doc.clientWidth;
    const vh = window.innerHeight;
    const st = document.querySelector('[data-sticky]');
    const b = st && !st.hidden ? st.querySelector('.btn') : null;
    const cs = st && getComputedStyle(st);
    if (!b || !cs || cs.visibility === 'hidden' || cs.opacity === '0') return { vw, vh, hidden: true };
    const r = b.getBoundingClientRect();
    const ix = Math.min(r.height / 2, r.width / 2);
    const points = [
      [r.left + ix, r.top + r.height / 2], [r.left + r.width / 2, r.top + r.height / 2], [r.right - ix, r.top + r.height / 2],
      [r.left + r.width / 2, r.top + 4], [r.left + r.width / 2, r.bottom - 4],
    ];
    const misses = points.filter(([x, y]) => {
      const hit = document.elementFromPoint(Math.min(Math.max(x, 1), vw - 1), Math.min(Math.max(y, 1), vh - 1));
      return !(hit === b || b.contains(hit));
    });
    return {
      vw, vh, hidden: false,
      rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height },
      inView: r.left >= -0.5 && r.right <= vw + 0.5 && r.top >= -0.5 && r.bottom <= vh + 0.5,
      tapMisses: misses.length,
      name: b.textContent.trim(),
      tabbarTop: document.querySelector('.tabbar')?.getBoundingClientRect().top ?? null,
      docScrollW: doc.scrollWidth,
    };
  });
}

/** Shared phone assertions for one long-name result. */
async function expectMobile(page, label, stem) {
  const d = await measurePrimary(page);
  check(`${label}: page stays inside ${d.vw}px`, d.scrollW <= d.vw, `scrollWidth ${d.scrollW} (widest: ${d.widest.map((w) => `${w.n}@${w.r}`).join(', ')})`);
  check(`${label}: result has a primary action`, !!d.btn, 'no download/copy button');
  if (d.btn) {
    check(`${label}: primary action fully on screen`, d.btn.inView, `left ${Math.round(d.btn.rect.left)} right ${Math.round(d.btn.rect.right)} of ${d.vw}, top ${Math.round(d.btn.rect.top)}`);
    check(`${label}: primary action receives taps`, d.btn.tapMisses === 0, `${d.btn.tapMisses} of 5 probe points missed: ${d.btn.tapDetail}`);
    check(`${label}: primary action is a 44px touch target`, d.btn.rect.height >= 43.5, `${d.btn.rect.height}px`);
    if (stem) check(`${label}: accessible name keeps the full file name`, d.btn.name.includes(stem) || d.btn.ariaLabel?.includes(stem), `"${d.btn.name.slice(0, 70)}"`);
    check(`${label}: visible label truncates with an ellipsis inside the button`, d.btn.labelOverflow === 'ellipsis' && d.btn.labelInside, `text-overflow ${d.btn.labelOverflow}, label inside ${d.btn.labelInside}`);
  }
  const s = await measureSticky(page);
  if (!s.hidden) {
    check(`${label}: sticky action fully on screen`, s.inView, `left ${Math.round(s.rect.left)} right ${Math.round(s.rect.right)} of ${s.vw}, bottom ${Math.round(s.rect.bottom)} of ${s.vh}`);
    check(`${label}: sticky action receives taps`, s.tapMisses === 0, `${s.tapMisses} of 5 probe points hit something else`);
    check(`${label}: sticky action clears the tab bar`, s.tabbarTop === null || s.rect.bottom <= s.tabbarTop + 0.5, `bottom ${Math.round(s.rect.bottom)} vs tab bar ${Math.round(s.tabbarTop)}`);
    check(`${label}: sticky mirrors the primary label`, !d.btn || s.name === d.btn.name, `"${s.name.slice(0, 50)}" vs "${d.btn?.name.slice(0, 50)}"`);
  }
  const row = await page.evaluate(() => {
    const el = document.querySelector('.file-row .file-name');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    return { text: el.textContent, title: el.getAttribute('title'), inView: r.left >= -0.5 && r.right <= vw + 0.5, wrap: getComputedStyle(el).overflowWrap, clamp: getComputedStyle(el).webkitLineClamp };
  });
  if (row) {
    check(`${label}: file row name stays inside the screen`, row.inView, `right edge past ${d.vw}`);
    check(`${label}: file row keeps the full name for hover and screen readers`, row.title === row.text && row.text.length > 0);
  }
  return d;
}

// Used only to make the "second copy of the name" assertion explicit where the label is truncated.

const server = await serve(ROOT, PORT);
const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
const mobileCtx = (w, h) => browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true, locale: 'en-US' });
const desktopCtx = (w, h) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, acceptDownloads: true });

// ---------- 1. Mobile sweep: every name-bearing tool, both languages, four phone widths ----------
for (const w of WIDTHS) {
  const ctx = await mobileCtx(w, w <= 360 ? 740 : w <= 390 ? 844 : 960);
  await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => check(`console ${w}px: no page errors`, false, e.message));
  page.on('console', (m) => m.type() === 'error' && check(`console ${w}px: no console errors`, false, m.text().slice(0, 120)));
  for (const lang of LANGS) {
    for (const [ti, spec] of TOOLS.entries()) {
      // Rotate the name shapes so every width/language pair meets every shape somewhere, one page load each.
      const key = ALL_NAMES[(ti + WIDTHS.indexOf(w) + (lang === 'zh' ? 3 : 0)) % ALL_NAMES.length];
      const name = `${NAMES[key]}.${EXT[spec.kind].ext}`;
      const label = `${w}px ${lang} /${spec.tool}/ ${key} ${[...name].length}ch`;
      await page.goto(`${BASE}${lang === 'zh' ? '/zh' : ''}/${spec.tool}/?noga=1`, { waitUntil: 'load' });
      if (!(await showResult(page, fileFor(spec.kind, NAMES[key], spec.tool)))) { check(`${label}: result appears`, false, 'no download button after Run'); continue; }
      const d = await expectMobile(page, label, NAMES[key]);
      if (w === 390 && lang === 'en' && ['srt-to-sbv', 'subtitle-cleaner', 'subtitle-preflight'].includes(spec.tool)) {
        await page.screenshot({ path: `${SCREENS}/longname-390-en-${spec.tool}-${key}.png` });
      }
    }
  }
  await ctx.close();
}

// ---------- 2. Every name shape on the shared-layout tools, 390px, both languages ----------
for (const lang of LANGS) {
  const ctx = await mobileCtx(390, 844);
  await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  for (const spec of TOOLS.filter((s) => ['srt-to-sbv', 'subtitle-cleaner', 'subtitle-preflight', 'shorts-caption-reflow'].includes(s.tool))) {
    for (const key of ALL_NAMES) {
      const label = `390px ${lang} /${spec.tool}/ ${key}`;
      await page.goto(`${BASE}${lang === 'zh' ? '/zh' : ''}/${spec.tool}/?noga=1`, { waitUntil: 'load' });
      if (!(await showResult(page, fileFor(spec.kind, NAMES[key], spec.tool)))) { check(`${label}: result appears`, false, 'no download button'); continue; }
      await expectMobile(page, label, NAMES[key]);
    }
  }
  await ctx.close();
}

// ---------- 3. Multi-file → ZIP, batch table, rejected long name, line-checker report ----------
{
  const ctx = await mobileCtx(390, 844);
  await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  for (const lang of LANGS) {
    const pre = lang === 'zh' ? '/zh' : '';
    // Two long-named files at once: the button becomes "Download all (.zip)" and the names live in the table.
    {
      const label = `390px ${lang} /srt-to-vtt/ two long names → zip`;
      await page.goto(`${BASE}${pre}/srt-to-vtt/?noga=1`);
      const files = [fileFor('srt', NAMES.extreme), { name: `${NAMES.cjkTight}.srt`, mimeType: 'text/plain', buffer: srt }];
      if (!(await showResult(page, files))) check(`${label}: result appears`, false, 'no download button');
      else {
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(250);
        const d = await page.evaluate(() => {
          const doc = document.documentElement;
          const vw = doc.clientWidth;
          const names = [...document.querySelectorAll('[data-result] .c-file .file-name')];
          const dl = [...document.querySelectorAll('[data-result] [data-download-btn]')].find((b) => b.offsetParent);
          const r = dl?.getBoundingClientRect();
          return {
            vw, scrollW: doc.scrollWidth,
            rowNames: names.map((n) => ({ text: n.textContent, title: n.getAttribute('title'), right: Math.round(n.getBoundingClientRect().right) })),
            btn: r ? { name: dl.textContent.trim(), inView: r.left >= -0.5 && r.right <= vw + 0.5 && r.bottom <= innerHeight + 0.5 } : null,
          };
        });
        check(`${label}: page stays inside ${d.vw}px`, d.scrollW <= d.vw, `scrollWidth ${d.scrollW}`);
        check(`${label}: download-all inside the screen`, d.btn?.inView === true, JSON.stringify(d.btn));
        check(`${label}: every long name completes its own row`, d.rowNames.length === 2 && d.rowNames.every((n) => n.right <= d.vw + 0.5), JSON.stringify(d.rowNames));
        check(`${label}: names keep their title for screen readers`, d.rowNames.every((n) => n.title === n.text));
        if (lang === 'en') await page.screenshot({ path: `${SCREENS}/longname-390-en-multifile-zip.png` });
      }
    }
    // Batch: three long names, one of them unreadable → table rows plus the ZIP button.
    {
      const label = `390px ${lang} /batch-subtitle-processor/ long names`;
      await page.goto(`${BASE}${pre}/batch-subtitle-processor/?noga=1`);
      const files = [
        fileFor('srt', NAMES.extreme),
        { name: `${NAMES.nospace}.vtt`, mimeType: 'text/vtt', buffer: vtt },
        { name: `${NAMES.cjk}.txt`, mimeType: 'text/plain', buffer: srt },
      ];
      if (!(await showResult(page, files))) check(`${label}: result appears`, false, 'no download button');
      else {
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(250);
        const d = await page.evaluate(() => {
          const doc = document.documentElement, vw = doc.clientWidth;
          const cells = [...document.querySelectorAll('.results-table .c-file .file-name')];
          const rowBtns = [...document.querySelectorAll('.results-table .c-dl .icon-btn')];
          const dl = [...document.querySelectorAll('[data-result] [data-download-btn]')].find((b) => b.offsetParent);
          const r = dl?.getBoundingClientRect();
          return {
            vw, scrollW: doc.scrollWidth,
            rows: cells.map((c) => ({ text: c.textContent, right: Math.round(c.getBoundingClientRect().right), title: c.getAttribute('title') })),
            rowBtnNames: rowBtns.map((b) => b.getAttribute('aria-label')),
            rowBtnIn: rowBtns.map((b) => { const q = b.getBoundingClientRect(); return q.left >= -0.5 && q.right <= vw + 0.5; }),
            btnIn: r ? r.left >= -0.5 && r.right <= vw + 0.5 : null,
          };
        });
        check(`${label}: page stays inside ${d.vw}px`, d.scrollW <= d.vw, `scrollWidth ${d.scrollW}`);
        check(`${label}: ZIP button inside the screen`, d.btnIn === true);
        check(`${label}: table rows keep their names inside the screen`, d.rows.length >= 2 && d.rows.every((r) => r.right <= d.vw + 0.5), JSON.stringify(d.rows));
        check(`${label}: row download buttons are named and inside`, d.rowBtnNames.every((n) => n && n.length > 10) && d.rowBtnIn.every(Boolean), JSON.stringify({ names: d.rowBtnNames, in: d.rowBtnIn }));
        if (lang === 'en') await page.screenshot({ path: `${SCREENS}/longname-390-en-batch.png` });
      }
    }
    // A rejected file puts its long name in the dropzone error: the page must not widen.
    {
      const label = `390px ${lang} /srt-to-vtt/ rejected long name`;
      await page.goto(`${BASE}${pre}/srt-to-vtt/?noga=1`);
      await page.setInputFiles('[data-input]', { name: `${NAMES.nospace}.txt`, mimeType: 'text/plain', buffer: Buffer.from('not a subtitle') });
      const shown = await page.waitForSelector('.dz-error:not([hidden])', { timeout: 5000 }).then(() => true).catch(() => false);
      await page.waitForTimeout(200);
      const d = await page.evaluate(() => {
        const doc = document.documentElement, vw = doc.clientWidth;
        const t = document.querySelector('.dz-error');
        const r = t?.getBoundingClientRect();
        return { vw, scrollW: doc.scrollWidth, head: t?.textContent ?? '', right: r ? Math.round(r.right) : null, wrap: t ? getComputedStyle(t.querySelector('.dz-error-line > span') ?? t).overflowWrap : null };
      });
      check(`${label}: dropzone error shown`, shown, 'no dropzone error');
      check(`${label}: page stays inside ${d.vw}px with the name in the error`, d.scrollW <= d.vw, `scrollWidth ${d.scrollW}, error right ${d.right}`);
      check(`${label}: error line wraps the name instead of overflowing`, d.wrap === 'anywhere', String(d.wrap));
      check(`${label}: error keeps the full name`, d.head.includes(NAMES.nospace), d.head.slice(0, 70));
      if (lang === 'en') await page.screenshot({ path: `${SCREENS}/longname-390-en-error.png` });
    }
    // Long result text inside the result (300-character cue, CJK cue without spaces) next to a long name.
    {
      const label = `390px ${lang} /srt-to-vtt/ long result text`;
      await page.goto(`${BASE}${pre}/srt-to-vtt/?noga=1`);
      const text = `1\n00:00:01,000 --> 00:00:03,000\n${'X'.repeat(300)}\n\n2\n00:00:04,000 --> 00:00:06,000\n${'测试'.repeat(60)}\n`;
      await page.setInputFiles('[data-input]', { name: `${NAMES.nospace}.srt`, mimeType: 'text/plain', buffer: Buffer.from(text) });
      const got = await page.waitForSelector('[data-result] [data-download-btn]', { timeout: 8000 }).then(() => true).catch(() => false);
      if (!got) check(`${label}: result appears`, false, 'no download button');
      else {
        for (const tab of ['Output', 'Original']) {
          const tabBtn = page.locator('.tab-btn', { hasText: tab });
          if (await tabBtn.count()) await tabBtn.first().click().catch(() => {});
          await page.waitForTimeout(200);
          const d = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth }));
          check(`${label} (${tab} view): page stays inside ${d.vw}px`, d.scrollW <= d.vw, `scrollWidth ${d.scrollW}`);
        }
        if (lang === 'en') await page.screenshot({ path: `${SCREENS}/longname-390-en-long-text.png` });
      }
    }
    // Line Checker: no download, but the same action bar and file row must stay inside.
    {
      const label = `390px ${lang} /subtitle-line-checker/ long name`;
      await page.goto(`${BASE}${pre}/subtitle-line-checker/?noga=1`);
      if (!(await showResult(page, fileFor('srt', NAMES.extreme)))) check(`${label}: report appears`, false, 'no copy-report button');
      else await expectMobile(page, label, null);
    }
  }
  check('390px: no console or page errors in the state checks', errs.length === 0, errs.join(' | ').slice(0, 200));
  await ctx.close();
}

// ---------- 3b. Error panel: the file name in the result headline (`.panel-title`) ----------
// A VTT body uploaded as .srt is refused ("This file is already VTT…" / 这已经是 VTT), and that panel's headline is
// "Couldn't process {name}" — the only reachable place where a file name lands in `.panel-title` (`.msg` has no
// file-name use in src/). At 320/390 an 86-character name without a break opportunity widened the page to 738px from
// this headline before `.panel-title { overflow-wrap: anywhere }` existed, so this case is what covers that rule.
const ERR_NAME = 'clientexportfinalreviewv2copyeditedpleasethisonejustforthereviewersandkeepitlonger.srt';

async function expectErrorHeadline(page, label, name) {
  await page.setInputFiles('[data-input]', { name, mimeType: 'text/plain', buffer: vtt });
  const shown = await page.waitForSelector('[data-result] .panel-error .panel-title', { timeout: 8000 }).then(() => true).catch(() => false);
  check(`${label}: error panel appears`, shown, 'no error panel after upload');
  if (!shown) return;
  await page.waitForTimeout(150);
  const d = await page.evaluate(() => {
    const doc = document.documentElement;
    const vw = doc.clientWidth;
    const title = document.querySelector('[data-result] .panel-error .panel-title');
    const panel = title.closest('.panel-error');
    const r = title.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    const cs = getComputedStyle(title);
    return {
      vw, scrollW: doc.scrollWidth,
      text: title.textContent.trim(),
      title: { left: r.left, right: r.right, height: r.height, lineHeight: parseFloat(cs.lineHeight) || 24, clip: title.scrollWidth - title.clientWidth },
      panel: { left: pr.left, right: pr.right },
      wrap: cs.overflowWrap,
    };
  });
  check(`${label}: page stays inside ${d.vw}px with the name in the error headline`, d.scrollW <= d.vw, `scrollWidth ${d.scrollW} of ${d.vw}`);
  check(`${label}: error headline text stays inside its own box`, d.title.clip <= 1, `${d.title.clip}px of the name spills out (overflow-wrap: ${d.wrap})`);
  check(`${label}: error headline wraps onto more than one line`, d.title.height > d.title.lineHeight * 1.5, `${Math.round(d.title.height)}px tall in ${d.title.lineHeight}px lines`);
  check(`${label}: error headline sits inside the screen`, d.title.left >= -0.5 && d.title.right <= d.vw + 0.5, `left ${Math.round(d.title.left)} right ${Math.round(d.title.right)} of ${d.vw}`);
  check(`${label}: error panel sits inside the screen`, d.panel.left >= -0.5 && d.panel.right <= d.vw + 0.5, `left ${Math.round(d.panel.left)} right ${Math.round(d.panel.right)} of ${d.vw}`);
  check(`${label}: error headline keeps the full file name`, d.text.includes(name), `"${d.text.slice(0, 70)}"`);
}

for (const w of WIDTHS) {
  const ctx = await mobileCtx(w, w <= 360 ? 740 : w <= 390 ? 844 : 960);
  await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  for (const lang of LANGS) {
    const label = `${w}px ${lang} /srt-to-vtt/ VTT body as .srt, ${[...ERR_NAME].length}ch name in the error headline`;
    await page.goto(`${BASE}${lang === 'zh' ? '/zh' : ''}/srt-to-vtt/?noga=1`, { waitUntil: 'load' });
    await expectErrorHeadline(page, label, ERR_NAME);
    if (w === 390 && lang === 'en') await page.screenshot({ path: `${SCREENS}/longname-390-en-error-headline.png` });
  }
  await ctx.close();
}

// ---------- 4. Keyboard and axe on a long-name result (390, English) ----------
{
  const ctx = await mobileCtx(390, 844);
  await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  await page.goto(`${BASE}/srt-to-sbv/?noga=1`);
  await showResult(page, fileFor('srt', NAMES.extreme));
  await page.waitForTimeout(200);
  // Tab until the download button has focus: it must be reachable in the normal order, with a visible ring.
  let focused = false;
  for (let i = 0; i < 40 && !focused; i++) {
    await page.keyboard.press('Tab');
    focused = await page.evaluate(() => !!document.activeElement?.closest?.('[data-result] [data-download-btn]'));
  }
  check('keyboard: download button reachable with Tab', focused, 'not reached in 40 presses');
  const ring = await page.evaluate(() => {
    const el = document.activeElement;
    const c = el && getComputedStyle(el);
    const r = el?.getBoundingClientRect();
    return { outline: c ? `${c.outlineStyle} ${c.outlineWidth}` : null, inView: r ? r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight : null, name: el?.textContent?.slice(0, 40) };
  });
  check('keyboard: focused download shows a visible ring', !!ring.outline && !ring.outline.startsWith('none') && parseFloat(ring.outline.split(' ')[1]) >= 2, JSON.stringify(ring));
  check('keyboard: focused download is fully on screen', ring.inView === true, JSON.stringify(ring));
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 6000 }).catch(() => null),
    page.keyboard.press('Enter'),
  ]);
  check('keyboard: Enter downloads the file', !!dl && dl.suggestedFilename().includes('The.Big.Bang.Theory'), dl ? dl.suggestedFilename() : 'no download event');
  // axe over the long-name result state.
  await page.addScriptTag({ path: AXE });
  const axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    window.__axeDetail = { violations: r.violations, incomplete: r.incomplete };
    return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`);
  });
  const detail = await page.evaluate(() => {
    const d = window.__axeDetail || { violations: [], incomplete: [] };
    const dump = (v) => ({ id: v.id, impact: v.impact, description: v.description, nodes: v.nodes.map((n) => ({
      target: n.target, html: n.html, failureSummary: n.failureSummary,
      any: n.any.map((a) => ({ id: a.id, message: a.message, data: a.data })),
      all: n.all.map((a) => ({ id: a.id, message: a.message, data: a.data })),
    })) });
    const styles = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && e.textContent.trim()).map((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 40), cls: String(e.className || ''), color: c.color, bg: c.backgroundColor, fs: c.fontSize, fw: c.fontWeight, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], vis: c.visibility, op: c.opacity }; });
    return { violations: d.violations.map(dump), incomplete: d.incomplete.filter((v) => v.id === 'color-contrast').map(dump), styles };
  });
  console.log('AXE_DEBUG_VIOLATIONS ' + JSON.stringify(detail.violations));
  console.log('AXE_DEBUG_INCOMPLETE ' + JSON.stringify(detail.incomplete));
  console.log('AXE_DEBUG_STYLES ' + JSON.stringify(detail.styles));
  console.log('AXE_DEBUG_ENV ' + JSON.stringify({ ua: await page.evaluate(() => navigator.userAgent), dpr: await page.evaluate(() => devicePixelRatio), fonts: await page.evaluate(() => getComputedStyle(document.body).fontFamily), awa: await page.evaluate(() => document.body.getBoundingClientRect().width) }));
  check('axe: long-name result has no serious/critical violations', axe.length === 0, axe.join(', '));
  await page.screenshot({ path: `${SCREENS}/longname-390-en-srt-to-sbv-keyboard.png` });
  await ctx.close();
}

// ---------- 5. Desktop: the same names must not regress 1440/1920 ----------
for (const w of DESKTOP) {
  const ctx = await desktopCtx(w, 900);
  await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  for (const lang of LANGS) {
    for (const spec of TOOLS.filter((s) => ['srt-to-sbv', 'subtitle-preflight', 'subtitle-cleaner'].includes(s.tool))) {
      for (const key of ['medium', ...longOnes.slice(0, 2)]) {
        const label = `${w}px ${lang} /${spec.tool}/ ${key}`;
        await page.goto(`${BASE}${lang === 'zh' ? '/zh' : ''}/${spec.tool}/?noga=1`, { waitUntil: 'load' });
        if (!(await showResult(page, fileFor(spec.kind, NAMES[key], spec.tool)))) { check(`${label}: result appears`, false, 'no download button'); continue; }
        await page.waitForTimeout(150);
        const d = await page.evaluate(() => {
          const doc = document.documentElement, vw = doc.clientWidth;
          const btn = [...document.querySelectorAll('[data-result] [data-download-btn]')].find((b) => b.offsetParent);
          const r = btn?.getBoundingClientRect();
          const label = btn?.querySelector('.btn-label');
          return {
            vw, scrollW: doc.scrollWidth,
            btn: r ? { name: btn.textContent.trim(), inView: r.left >= -0.5 && r.right <= vw + 0.5 && r.bottom <= innerHeight + 0.5, labelClip: label ? label.scrollWidth - label.clientWidth : 0 } : null,
            sticky: (() => { const st = document.querySelector('[data-sticky]'); if (!st) return null; const cs = getComputedStyle(st); return { visibility: cs.visibility, display: cs.display }; })(),
          };
        });
        check(`${label}: page stays inside ${d.vw}px`, d.scrollW <= d.vw, `scrollWidth ${d.scrollW}`);
        check(`${label}: download inside the screen`, d.btn?.inView === true, JSON.stringify(d.btn));
        check(`${label}: accessible name keeps the full file name`, d.btn?.name.includes(NAMES[key]) === true, d.btn?.name?.slice(0, 60));
        check(`${label}: sticky bar stays a phone-only control`, !d.sticky || d.sticky.visibility === 'hidden' || d.sticky.display === 'none', JSON.stringify(d.sticky));
      }
    }
  }
  await ctx.close();
}

await browser.close();
server.close();
console.log(`\n${passed} checks passed, ${failures.length} failed`);
if (failures.length) console.log(failures.map((f) => `- ${f}`).join('\n'));
// Debug branch only: never let a diagnostic run reach the deploy job.
console.log('DEBUG_ONLY_RUN: forcing failure so nothing deploys from this branch');
process.exitCode = 1;
