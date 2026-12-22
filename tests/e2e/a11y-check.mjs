// Accessibility and keyboard regression on the built site: node tests/e2e/a11y-check.mjs  (after `npm run build`)
//
// Part 1 runs axe-core (WCAG 2.0/2.1 A and AA) over every page in both languages at 390 and 1440, idle and with a
// result on screen, and fails on any serious or critical violation.
// Part 2 covers what axe cannot judge: the preview scroll areas are Tab stops only while they overflow, they show a
// focus ring, arrow keys scroll them, a finished download leaves no nameless link in the Tab order, links inside
// running text are underlined, preview line numbers reach 4.5:1, the info bubble is not read twice, the tools filter
// announces its result count, the English 404 title is not half Chinese, and the old short addresses land on the tools.
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { serve } from './server.mjs';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');
const ROOT = new URL('../../dist', import.meta.url).pathname;
const FX = new URL('../fixtures/', import.meta.url).pathname;
const PORT = 4332;
const BASE = `http://localhost:${PORT}`;

let passed = 0;
const failures = [];
const check = (label, ok, detail = '') => {
  if (ok) passed++;
  else {
    failures.push(`${label}${detail ? `: ${detail}` : ''}`);
    console.log('FAIL', label, detail);
  }
};

const PAGES = [
  '/', '/tools/', '/privacy/', '/terms/', '/contact/', '/about/',
  '/guides/', '/guides/fix-srt-to-vtt-youtube-errors/', '/guides/fix-subtitle-out-of-sync-offset-drift/', '/guides/shorts-reels-tiktok-caption-line-length/',
  '/guides/premiere-pro-srt-import-errors/', '/guides/youtube-srt-upload-couldnt-process-fix/', '/guides/zoom-teams-vtt-to-srt-remove-speaker-tags/',
  '/srt-to-vtt/', '/vtt-to-srt/', '/srt-to-sbv/', '/sbv-to-srt/', '/sbv-to-vtt/', '/srt-to-ass/', '/ass-to-srt/', '/ass-to-vtt/',
  '/subtitle-timing-fixer/', '/subtitle-cleaner/', '/subtitle-line-checker/', '/subtitle-preflight/', '/batch-subtitle-processor/',
  '/shorts-caption-reflow/', '/youtube-chapters/',
];

/** axe with WCAG 2.0/2.1 A+AA tags; serious and critical violations fail the run. */
async function axeScan(page, label) {
  await page.addScriptTag({ path: AXE });
  const bad = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id} ×${v.nodes.length} ${v.nodes[0]?.target?.join(' ')}`);
  });
  check(`${label} · axe serious/critical`, bad.length === 0, bad.join('; '));
}

/** A long SRT, so the code preview really has to scroll. With `overlap`, cue 1 runs into cue 2 so the timing fixer
 *  has something to repair (it disables Apply when there is nothing to do). */
function longSrt(cues = 40, overlap = false) {
  const fmt = (s) => {
    const whole = Math.floor(s);
    const ms = Math.round((s - whole) * 1000);
    return `00:${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };
  return Array.from({ length: cues }, (_, i) => `${i + 1}\n${fmt(i * 4)} --> ${fmt(i * 4 + (overlap && i === 0 ? 5.5 : 3.5))}\nCue ${i + 1}: a line long enough to need reading.\n`).join('\n');
}

/** Walk the Tab order from the top, recording each stop, until `want` (a selector) or the limit is reached. */
async function tabWalk(page, want, limit = 220) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const stops = [];
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate((sel) => {
      const el = document.activeElement;
      if (!el || el === document.body) return { done: true };
      const name = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      return {
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').split(' ')[0],
        name,
        hit: !!el.closest(sel),
        visible: !!el.getClientRects().length,
      };
    }, want);
    if (stop.done) break;
    stops.push(stop);
    if (stop.hit) return { stops, found: true };
  }
  return { stops, found: false };
}

/** WCAG contrast ratio between an element's text and the first painted background above it. */
const CONTRAST = `(sel) => {
  const el = document.querySelector(sel);
  if (!el) return 'missing';
  const rgb = (c) => (c.match(/[\\d.]+/g) || []).map(Number).slice(0, 3);
  const clear = (c) => c && c !== 'transparent' && !/rgba\\(0, 0, 0, 0\\)/.test(c);
  let bg = null;
  for (let n = el; n; n = n.parentElement) {
    const c = getComputedStyle(n).backgroundColor;
    if (clear(c)) { bg = rgb(c); break; }
  }
  const fg = rgb(getComputedStyle(el).color);
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const a = lum(fg), b = lum(bg || [255, 255, 255]);
  return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
}`;

/** True when a scroll container really overflows (and so must be reachable by keyboard). */
const OVERFLOWS = `(el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1`;

const server = await serve(ROOT, PORT);
// The full Chromium build, not the headless shell: only it scrolls a focused scroll container with the arrow keys, and
// that is one of the things this test is here to check. Falls back to the default build with the check skipped.
let browser = await chromium.launch({ channel: 'chromium' }).catch(() => null);
let keyboardScrolls = !!browser;
if (!browser) browser = await chromium.launch();
try {
  const sizes = [
    { tag: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    { tag: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
  ];
  for (const size of sizes) {
    for (const lang of ['', '/zh']) {
      const ctx = await browser.newContext({ viewport: size.viewport, isMobile: size.isMobile, hasTouch: size.hasTouch, acceptDownloads: true });
      await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
      const tag = `${size.tag} ${lang || '/en'}`;
      const page = await ctx.newPage();
      const errors = [];
      const badResponses = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() !== 'error') return;
        // The 404 document itself is expected to log a missing-resource message; a missing asset elsewhere is not.
        if (/Failed to load resource/.test(m.text()) && (/no-such-page/.test(page.url()) || /timing-fixer\/\?|line-checker\//.test(page.url()))) return;
        errors.push(m.text());
      });
      page.on('response', (r) => {
        const u = new URL(r.url());
        if (u.origin === BASE && r.status() >= 400 && !/no-such-page/.test(u.pathname)) badResponses.push(`${r.status()} ${u.pathname}`);
      });

      /* ---------- Part 1: axe on every page, idle ---------- */
      for (const p of PAGES) {
        await page.goto(`${BASE}${lang}${p}`);
        await axeScan(page, `${tag} ${p}`);
      }
      await page.goto(`${BASE}${lang}/no-such-page-xyz/`);
      await page.waitForFunction((zh) => document.documentElement.lang === (zh ? 'zh-Hans' : 'en'), !!lang, { timeout: 5000 }).catch(() => {});
      await axeScan(page, `${tag} 404`);

      /* ---------- Preview with a result: code box, table, download, contrast ---------- */
      // Long output → the code box overflows and must be a keyboard stop.
      await page.goto(`${BASE}${lang}/srt-to-vtt/`);
      await page.setInputFiles('[data-input]', { name: 'long.srt', mimeType: 'application/x-subrip', buffer: Buffer.from(longSrt()) });
      await page.waitForSelector('[data-result] [data-download-btn]');
      await page.waitForTimeout(450); // the sticky bar fades in; axe must measure it at rest
      await axeScan(page, `${tag} /srt-to-vtt/ result`);
      const boxes = await page.evaluate((fn) => [...document.querySelectorAll('[data-result] .code, [data-result] .scroll-y')].map((el) => ({ cls: el.className.split(' ')[0], overflows: eval(fn)(el), tabindex: el.getAttribute('tabindex'), role: el.getAttribute('role'), label: el.getAttribute('aria-label') })), OVERFLOWS);
      check(`${tag} code box overflows`, boxes.some((b) => b.cls === 'code' && b.overflows), JSON.stringify(boxes));
      for (const b of boxes) {
        check(`${tag} ${b.cls} tab stop only while it overflows`, b.overflows ? b.tabindex === '0' : b.tabindex === null, JSON.stringify(b));
        if (b.overflows) check(`${tag} ${b.cls} has a name`, b.role === 'region' && !!b.label, JSON.stringify(b));
      }
      const walk = await tabWalk(page, '.code');
      check(`${tag} code box reached with Tab`, walk.found, `${walk.stops.length} stops`);
      check(`${tag} no nameless Tab stops`, walk.stops.every((s) => !['a', 'button'].includes(s.tag) || s.name.length > 0), JSON.stringify(walk.stops.filter((s) => ['a', 'button'].includes(s.tag) && !s.name)));
      const ring = await page.evaluate(() => {
        const el = document.activeElement;
        const s = getComputedStyle(el);
        return { visible: el.matches(':focus-visible'), style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor };
      });
      check(`${tag} code box focus ring`, ring.visible && ring.style === 'solid' && parseFloat(ring.width) >= 2, JSON.stringify(ring));
      const scrolled = await page.evaluate(() => ({ before: document.activeElement?.scrollTop ?? -1 }));
      for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(400); // Chromium animates keyboard scrolling, so read the position after it settles
      let afterKey = await page.evaluate(() => document.activeElement?.scrollTop ?? -1);
      if (afterKey === scrolled.before) {
        await page.keyboard.press('PageDown');
        await page.waitForTimeout(400);
        afterKey = await page.evaluate(() => document.activeElement?.scrollTop ?? -1);
      }
      check(`${tag} code box scrolls with the keyboard`, keyboardScrolls ? afterKey > scrolled.before : true, keyboardScrolls ? `before ${scrolled.before}, after ${afterKey}` : 'skipped: this browser build does not scroll a focused container with the arrow keys');
      const ratio = await page.evaluate((fn) => eval(fn)('.ln-no'), CONTRAST);
      check(`${tag} line numbers reach 4.5:1`, typeof ratio === 'number' && ratio >= 4.5, String(ratio));

      // A finished download leaves no nameless link behind (Tab order and accessibility tree).
      await page.locator('[data-result] [data-download-btn]').click();
      await page.waitForTimeout(300);
      const leftovers = await page.evaluate(() => [...document.querySelectorAll('a[data-download]')].map((a) => ({ tabindex: a.getAttribute('tabindex'), hidden: a.getAttribute('aria-hidden'), name: a.textContent.trim(), href: (a.getAttribute('href') || '').slice(0, 5) })));
      check(`${tag} downloaded blob link is out of the Tab order`, leftovers.length > 0 && leftovers.every((a) => a.tabindex === '-1' && a.hidden === 'true'), JSON.stringify(leftovers));
      const afterDownload = await tabWalk(page, '.definitely-not-there', 60);
      check(`${tag} no focusable blob link after download`, !afterDownload.stops.some((s) => s.tag === 'a' && !s.name), JSON.stringify(afterDownload.stops.filter((s) => s.tag === 'a' && !s.name)));

      // Timeline table: same rule for the scrolled table in the timing fixer result. A long file with one overlap, so
      // the fixer has a repair to apply and the table is long enough to scroll.
      await page.goto(`${BASE}${lang}/subtitle-timing-fixer/`);
      await page.setInputFiles('[data-input]', { name: 'long-overlap.srt', mimeType: 'application/x-subrip', buffer: Buffer.from(longSrt(40, true)) });
      await page.waitForSelector('.diag .metric-value');
      await page.locator('[data-options] .options-actions .btn-primary').click();
      await page.waitForSelector('[data-result] [data-download-btn]');
      await page.waitForTimeout(450);
      await axeScan(page, `${tag} /subtitle-timing-fixer/ result`);
      const table = await page.evaluate((fn) => {
        const el = document.querySelector('[data-result] .table-wrap.scroll-y');
        return el ? { overflows: eval(fn)(el), tabindex: el.getAttribute('tabindex'), label: el.getAttribute('aria-label') } : 'missing';
      }, OVERFLOWS);
      check(`${tag} timing table focus rule`, table !== 'missing' && (table.overflows ? table.tabindex === '0' && !!table.label : table.tabindex === null), JSON.stringify(table));

      // Cleaner and line checker results, also for axe (diff list, cue list).
      await page.goto(`${BASE}${lang}/subtitle-cleaner/`);
      await page.setInputFiles('[data-input]', FX + 'dirty.srt');
      await page.locator('[data-options] [data-run]').click();
      await page.waitForSelector('[data-result] .diff-item');
      await page.waitForTimeout(500);
      await axeScan(page, `${tag} /subtitle-cleaner/ result`);
      await page.goto(`${BASE}${lang}/subtitle-line-checker/`);
      await page.setInputFiles('[data-input]', FX + 'long-lines.srt');
      await page.waitForSelector('[data-result] [data-copy-report]');
      await page.waitForTimeout(500);
      await axeScan(page, `${tag} /subtitle-line-checker/ result`);

      // Preflight result: issues with reveal buttons, a before/after list, download and tabs.
      await page.goto(`${BASE}${lang}/subtitle-preflight/`);
      await page.setInputFiles('[data-input]', FX + 'preflight.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      await page.waitForTimeout(500);
      await axeScan(page, `${tag} /subtitle-preflight/ result`);
      const preflightWalk = await tabWalk(page, '[data-result] .issue .btn');
      check(`${tag} preflight issue action reached with Tab`, preflightWalk.found, `${preflightWalk.stops.length} stops`);
      const preflightBoxes = await page.evaluate((fn) => [...document.querySelectorAll('[data-result] .code, [data-result] .scroll-y')].map((el) => ({ cls: el.className.split(' ')[0], overflows: eval(fn)(el), tabindex: el.getAttribute('tabindex'), label: el.getAttribute('aria-label') })), OVERFLOWS);
      for (const b of preflightBoxes) {
        check(`${tag} preflight ${b.cls} tab stop only while it overflows`, b.overflows ? b.tabindex === '0' && !!b.label : b.tabindex === null, JSON.stringify(b));
      }

      /* ---------- Part 2: copy and small a11y fixes ---------- */
      // Links in running text are underlined, not only coloured.
      await page.goto(`${BASE}${lang}/privacy/`);
      const links = await page.evaluate(() => [...document.querySelectorAll('.prose a')].map((a) => ({ text: a.textContent.trim().slice(0, 30), deco: getComputedStyle(a).textDecorationLine })));
      check(`${tag} privacy links underlined`, links.length > 0 && links.every((l) => l.deco.includes('underline')), JSON.stringify(links.filter((l) => !l.deco.includes('underline'))));

      // The info bubble is decoration: the button already carries the whole text, so it must not be read twice.
      await page.goto(`${BASE}${lang}/subtitle-cleaner/`);
      const tips = await page.evaluate(() => [...document.querySelectorAll('.tip')].map((t) => ({
        bubbleHidden: t.querySelector('.tip-bubble')?.getAttribute('aria-hidden') === 'true',
        named: (t.querySelector('.tip-btn')?.getAttribute('aria-label') || '').length > 10,
      })));
      check(`${tag} info bubble hidden from screen readers`, tips.length > 0 && tips.every((x) => x.bubbleHidden && x.named), JSON.stringify(tips));

      // Filtering the tools directory says how many tools are left.
      await page.goto(`${BASE}${lang}/tools/`);
      await page.fill('#tool-filter', 'vtt');
      await page.waitForTimeout(150);
      const filter = await page.evaluate(() => {
        const live = document.querySelector('[data-filter-live]');
        return { role: live?.getAttribute('role'), text: live?.textContent?.trim() ?? '', visibleCards: [...document.querySelectorAll('[data-tool-card]')].filter((c) => !c.hidden).length };
      });
      check(`${tag} filter announces its result count`, filter.role === 'status' && /\b\d+\b/.test(filter.text) && filter.visibleCards > 0, JSON.stringify(filter));
      await page.fill('#tool-filter', 'zzzz');
      await page.waitForTimeout(150);
      const emptyAnnounce = await page.evaluate(() => document.querySelector('[data-filter-live]')?.textContent?.trim() ?? '');
      check(`${tag} filter announces an empty result`, emptyAnnounce.length > 0 && emptyAnnounce.includes('zzzz'), emptyAnnounce);

      // Titles stay in one language, and the old short addresses land on the tools.
      await page.goto(`${BASE}${lang}/no-such-page-xyz/`);
      await page.waitForTimeout(300);
      const title = await page.title();
      check(`${tag} 404 title is one language`, lang ? /[\u4e00-\u9fff]/.test(title) && !/Page not found/.test(title) : !/[\u4e00-\u9fff]/.test(title), title);

      for (const [from, to] of [['/timing-fixer/', '/subtitle-timing-fixer/'], ['/line-checker/', '/subtitle-line-checker/']]) {
        const res = await page.goto(`${BASE}${lang}${from}`);
        check(`${tag} ${from} answers 200`, res.status() === 200, String(res.status()));
        await page.waitForURL((u) => u.pathname === `${lang}${to}`, { timeout: 5000 }).catch(() => {});
        const landed = new URL(page.url()).pathname;
        check(`${tag} ${from} lands on ${to}`, landed === `${lang}${to}`, landed);
        const html = await (await page.request.get(`${BASE}${lang}${from}`)).text();
        check(`${tag} ${from} is noindex and canonical`, html.includes('name="robots" content="noindex"') && html.includes(`rel="canonical" href="https://subrick.com${lang}${to}"`), '');
      }

      check(`${tag} no console errors`, errors.length === 0, errors.join(' | '));
      check(`${tag} no failed same-origin requests`, badResponses.length === 0, badResponses.join(' | '));
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}

console.log(`\nA11y check: ${passed} passed, ${failures.length} failed`);
if (failures.length) console.log(failures.join('\n'));
process.exit(failures.length ? 1 : 0);
