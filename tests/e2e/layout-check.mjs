// Overflow check on every page at several widths (incl. a phone in "desktop site" mode ≈ 980px), plus modal/drawer screenshots.
import { chromium } from 'playwright';
import { readdir } from 'node:fs/promises';
import { serve } from './server.mjs';
const ROOT = new URL('../../dist', import.meta.url).pathname;
const SCREENS = process.env.SCREENS || '/tmp/shots';
const FX = new URL('../fixtures/', import.meta.url).pathname;
const PORT = 4331;
const pages = ['/', '/tools/', '/srt-to-vtt/', '/vtt-to-srt/', '/srt-to-sbv/', '/sbv-to-srt/', '/sbv-to-vtt/', '/srt-to-ass/', '/ass-to-srt/', '/ass-to-vtt/', '/subtitle-timing-fixer/', '/subtitle-cleaner/', '/shorts-caption-reflow/', '/subtitle-line-checker/', '/subtitle-preflight/', '/youtube-chapters/', '/batch-subtitle-processor/', '/privacy/', '/terms/', '/contact/', '/about/', '/guides/', '/guides/fix-srt-to-vtt-youtube-errors/', '/guides/fix-subtitle-out-of-sync-offset-drift/', '/guides/shorts-reels-tiktok-caption-line-length/', '/guides/premiere-pro-srt-import-errors/', '/guides/youtube-srt-upload-couldnt-process-fix/', '/guides/zoom-teams-vtt-to-srt-remove-speaker-tags/'];
// Standalone pilot locale guides (no rail, no en/zh twin).
const localePages = ['/ja/guides/srt-mojibake-shift-jis-utf-8/', '/es/guides/subtitulos-srt-acentos-error-youtube/', '/fr/guides/sous-titres-accents-casses-srt-utf-8/', '/de/guides/srt-umlaute-fehler-utf-8/'];
const all = [...pages, ...pages.map((p) => `/zh${p}`), ...localePages, '/does-not-exist/'];
const server = await serve(ROOT, PORT);
const browser = await chromium.launch();
let bad = 0;
// 1279/1280 is the rail's breakpoint, and 1280×720/800 are the most common 13" laptop heights.
for (const [w, h, mobile] of [[360, 740, true], [390, 844, true], [768, 1024, true], [980, 1700, true], [1024, 768, false], [1279, 900, false], [1280, 600, false], [1280, 720, false], [1280, 800, false], [1440, 900, false], [1920, 1080, false]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile && w < 700, hasTouch: mobile });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  for (const p of all) {
    await page.goto(`http://localhost:${PORT}${p}`);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const clipped = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,.btn,.chip,.rail-item,.tab')].filter((el) => el.offsetParent && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible').map((el) => el.textContent.trim().slice(0, 30)));
    if (ov > 0 || clipped.length) { bad++; console.log('ISSUE', w, p, 'overflow', ov, clipped); }
    const noCur = p === '/does-not-exist/' || /^\/(zh\/)?(terms|contact|guides)(\/|$)/.test(p);
    if (!localePages.includes(p) && !mobile && w >= 1280) {
      // Wide desktop: the rail really is expanded (240px, every item labelled, toggle agrees), every page that has a
      // current page marks it exactly once and it sits in the rail's view without scrolling the page, rows keep 44px
      // (the rail scrolls on short screens), and the footer column lines up with the content column. An empty rail
      // row list, a missing current item or a scrolled page all fail.
      const d = await page.evaluate(() => {
        const railEl = document.querySelector('#rail');
        const box = railEl.getBoundingClientRect();
        const rows = [...railEl.querySelectorAll('.rail-item')].filter((a) => a.offsetParent).map((a) => a.getBoundingClientRect().height);
        const labels = [...railEl.querySelectorAll('.rail-label')].filter((l) => l.offsetParent && getComputedStyle(l).opacity !== '0').length;
        const curs = railEl.querySelectorAll('[aria-current="page"]');
        const cur = curs[0]?.getBoundingClientRect();
        const main = document.querySelector('#main');
        const mr = main.getBoundingClientRect();
        const mc = getComputedStyle(main);
        const f = document.querySelector('.footer-inner')?.getBoundingClientRect();
        const footCur = railEl.querySelector('.rail-foot a[aria-current="page"]');
        return {
          railW: Math.round(box.width),
          open: document.body.classList.contains('rail-open'),
          expanded: document.querySelector('[data-menu-toggle]')?.getAttribute('aria-expanded'),
          rows: rows.length,
          minRow: rows.length ? Math.min(...rows) : 0,
          labels,
          curCount: curs.length,
          curVisible: cur ? cur.top >= box.top - 1 && cur.bottom <= box.bottom + 1 : null,
          footCur: footCur ? getComputedStyle(footCur).backgroundColor : null,
          footCurWeight: footCur ? getComputedStyle(footCur).fontWeight : null,
          scrollY: window.scrollY,
          dl: f ? Math.abs(f.left - (mr.left + parseFloat(mc.paddingLeft))) : 999,
          dr: f ? Math.abs(f.right - (mr.right - parseFloat(mc.paddingRight))) : 999,
        };
      });
      const footUnmarked = d.footCur !== null && (d.footCur === 'rgba(0, 0, 0, 0)' || d.footCurWeight !== '700');
      if (!d.open || d.expanded !== 'true' || d.railW !== 240 || d.rows < 14 || d.labels !== d.rows || d.curCount !== (noCur ? 0 : 1) || (!noCur && d.curVisible !== true) || footUnmarked || d.scrollY !== 0 || d.minRow < 44 || d.dl > 1 || d.dr > 1) { bad++; console.log('DESKNAV', w, p, d); }
    } else if (!localePages.includes(p) && !mobile && w >= 1024) {
      // 1024–1279: icon rail, no labels, no group headings, still one current item, page never scrolled by the shell.
      const d = await page.evaluate(() => {
        const railEl = document.querySelector('#rail');
        const labels = [...railEl.querySelectorAll('.rail-label')].filter((l) => l.offsetParent && getComputedStyle(l).opacity !== '0').length;
        const groups = [...railEl.querySelectorAll('.rail-group')].filter((g) => g.offsetParent).length;
        return {
          railW: Math.round(railEl.getBoundingClientRect().width),
          open: document.body.classList.contains('rail-open'),
          expanded: document.querySelector('[data-menu-toggle]')?.getAttribute('aria-expanded'),
          curCount: railEl.querySelectorAll('[aria-current="page"]').length,
          labels,
          groups,
          scrollY: window.scrollY,
        };
      });
      if (d.open || d.expanded !== 'false' || d.railW !== 72 || d.curCount !== (noCur ? 0 : 1) || d.labels !== 0 || d.groups !== 0 || d.scrollY !== 0) { bad++; console.log('RAIL-ICON', w, p, d); }
    }
    if (p.endsWith('/tools/')) {
      // Tools directory: the jump chips stay on one row and the search box is not squeezed beside them.
      const tl = await page.evaluate(() => {
        const chips = [...document.querySelectorAll('.chip-link')].map((c) => c.getBoundingClientRect().top);
        const s = document.querySelector('#tool-filter').getBoundingClientRect();
        return { rows: new Set(chips.map(Math.round)).size, searchW: s.width, searchH: s.height };
      });
      if (tl.rows !== 1 || tl.searchW < Math.min(300, w - 48) || tl.searchH > 48) { bad++; console.log('TOOLS', w, p, tl); }
      if (mobile) {
        // The chip's 44px touch area must really receive taps (overflow on the scroller must not clip it).
        const miss = await page.evaluate(() => [...document.querySelectorAll('.chip-link')].filter((c) => {
          c.scrollIntoView({ block: 'nearest', inline: 'center' });
          const r = c.getBoundingClientRect(); const cx = r.left + Math.min(r.width / 2, 20); const cy = r.top + r.height / 2;
          return [cy - 21, cy + 21].some((y) => !c.contains(document.elementFromPoint(cx, y)));
        }).map((c) => c.textContent.trim()));
        if (miss.length) { bad++; console.log('TOOLS-TOUCH', w, p, miss); }
      }
      // Jumping to each category leaves its heading fully below the sticky chips bar.
      const ids = await page.$$eval('.chip-link', (a) => a.map((x) => x.getAttribute('href')));
      for (const id of ids) {
        await page.evaluate((h) => { document.documentElement.style.scrollBehavior = 'auto'; location.hash = h; }, id);
        const g = await page.evaluate((h) => {
          const bar = document.querySelector('.chips-bar').getBoundingClientRect().bottom;
          const t = document.querySelector(h + ' .section-title').getBoundingClientRect().top;
          const max = document.documentElement.scrollHeight - innerHeight - scrollY;
          return { bar, t, atEnd: max < 2 };
        }, id);
        if (g.t < g.bar - 1 && !g.atEnd) { bad++; console.log('TOOLS-JUMP', w, p, id, g); }
      }
      await page.evaluate(() => { location.hash = ''; scrollTo(0, 0); });
    }
    if (mobile && w <= 390) {
      // Touch targets ≥ 44×44 (an invisible ::after hit area counts). Links inside running text are exempt, as are
      // visually hidden inputs whose visible label is the target.
      const small = await page.evaluate(() => [...document.querySelectorAll('a, button, summary, [role=tab]')].filter((el) => {
        if (!el.getClientRects().length || el.closest('.rail, p, .faq-a, td, .guide-list') || getComputedStyle(el).visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        const a = getComputedStyle(el, '::after');
        const aw = a.content !== 'none' && a.position === 'absolute' ? parseFloat(a.width) || 0 : 0;
        const ah = a.content !== 'none' && a.position === 'absolute' ? parseFloat(a.height) || 0 : 0;
        return Math.max(r.width, aw) < 43.5 || Math.max(r.height, ah) < 43.5;
      }).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${el.textContent.trim().slice(0, 20)}"`));
      if (small.length) { bad++; console.log('TOUCH', w, p, small.slice(0, 6)); }
    }
  }
  if (errs.length) { bad++; console.log('ERR', w, errs); }
  await ctx.close();
}
// Desktop rail behaviour a single page load cannot show: expanding by hand brings the current item back into view
// (both a remembered "closed" rail at ≥1280 and any expand at 1024–1279), the early reveal does not depend on the
// deferred module script, it is already in place in the first painted frame, and the phone drawer is untouched.
for (const [w, h, remembered] of [[1280, 600, true], [1100, 700, false]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/zh/subtitle-line-checker/`);
  if (remembered) {
    // A rail the user collapsed before: collapse is remembered, so the page opens with the icon rail only.
    await page.evaluate(() => localStorage.setItem('subrick.rail', 'closed'));
    await page.reload();
  }
  const probe = () => page.evaluate(() => {
    const rail = document.querySelector('#rail');
    const box = rail.getBoundingClientRect();
    const cur = rail.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    return {
      railW: Math.round(box.width),
      open: document.body.classList.contains('rail-open'),
      expanded: document.querySelector('[data-menu-toggle]')?.getAttribute('aria-expanded'),
      inView: !!cur && cur.top >= box.top - 1 && cur.bottom <= box.bottom + 1,
      scrollTop: Math.round(rail.scrollTop),
      scrollY: window.scrollY,
    };
  });
  const before = await probe();
  await page.locator('[data-menu-toggle]').first().click();
  const after = await probe();
  if (before.open || before.railW !== 72 || !after.open || after.railW !== 240 || after.expanded !== 'true' || !after.inView || after.scrollTop <= 0 || after.scrollY !== 0) { bad++; console.log('RAIL-EXPAND', w, { before, after }); }
  if (remembered) {
    await page.reload();
    const again = await probe();
    if (!again.open || again.railW !== 240 || !again.inView || again.scrollY !== 0) { bad++; console.log('RAIL-RELOAD', w, again); }
  }
  await ctx.close();
}
{
  // The reveal must come from the inline script next to the rail, not from the module bundle at the end of the body.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 600 } });
  const page = await ctx.newPage();
  await page.route('**/*.js', (r) => r.abort());
  await page.goto(`http://localhost:${PORT}/zh/subtitle-line-checker/`);
  const d = await page.evaluate(() => {
    const rail = document.querySelector('#rail');
    const box = rail.getBoundingClientRect();
    const cur = rail.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    return { open: document.body.classList.contains('rail-open'), inView: !!cur && cur.top >= box.top - 1 && cur.bottom <= box.bottom + 1, scrollTop: Math.round(rail.scrollTop), scrollY: window.scrollY };
  });
  if (!d.open || !d.inView || d.scrollTop <= 0 || d.scrollY !== 0) { bad++; console.log('RAIL-INLINE', d); }
  await ctx.close();
}
{
  // On a slow device the rail must already be scrolled in the first frame that gets painted (no visible jump later).
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 600 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__railFrames = [];
    const tick = () => {
      const rail = document.getElementById('rail');
      window.__railFrames.push(rail ? Math.round(rail.scrollTop) : -1);
      if (window.__railFrames.length < 12) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.goto(`http://localhost:${PORT}/zh/privacy/`);
  const frames = await page.evaluate(() => window.__railFrames);
  const firstPainted = frames.find((v) => v >= 0);
  if (firstPainted === undefined || firstPainted <= 0) { bad++; console.log('RAIL-PAINT', frames); }
  await ctx.close();
}
{
  // Phone drawer: the desktop rail never opens, and opening the drawer does not scroll the page.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/zh/batch-subtitle-processor/`);
  await page.locator('[data-menu-toggle]:visible').first().click();
  await page.waitForTimeout(250);
  const d = await page.evaluate(() => ({ drawer: document.body.classList.contains('drawer-open'), railOpen: document.body.classList.contains('rail-open'), scrollY: window.scrollY }));
  if (!d.drawer || d.railOpen || d.scrollY !== 0) { bad++; console.log('RAIL-DRAWER', d); }
  await ctx.close();
}
// Modal + drawer screenshots
for (const [w, h, tag] of [[390, 844, 'mobile'], [1440, 900, 'desktop']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 600, hasTouch: w < 600 });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/subtitle-timing-fixer/`);
  await page.setInputFiles('[data-input]', FX + 'overlaps.srt');
  await page.waitForSelector('.diag .metric-value');
  await page.screenshot({ path: `${SCREENS}/${tag}-en-timing-diagnosis.png` });
  if (tag === 'mobile') {
    // Phones: Apply fixes must be fully tappable above the tab bar (it rides the sticky bar), never half under it.
    await page.waitForTimeout(400);
    const ap = await page.evaluate(() => {
      const st = document.querySelector('.sticky-bar');
      const btn = st && !st.hidden && !st.classList.contains('is-redundant') ? st.querySelector('.btn') : null;
      if (!btn) return 'no sticky Apply fixes';
      const r = btn.getBoundingClientRect(); const cx = r.left + r.width / 2;
      const ok = [r.top + 3, r.top + r.height / 2, r.bottom - 3].every((y) => btn.contains(document.elementFromPoint(cx, y)));
      return ok && r.bottom <= document.querySelector('.tabbar').getBoundingClientRect().top ? null : { top: r.top, bottom: r.bottom };
    });
    if (ap) { bad++; console.log('TIMING-APPLY', ap); }
  }
  await page.locator('[data-options] .options-actions .btn-secondary').click();
  await page.locator('#tf-shift-on').check({ force: true });
  await page.fill('#tf-amount', 'abc');
  await page.locator('[data-modal-save]').click();
  await page.screenshot({ path: `${SCREENS}/${tag}-en-timing-modal-error.png` });
  await page.fill('#tf-amount', '1.5');
  await page.locator('[data-modal-save]').click();
  const open = await page.evaluate(() => document.querySelector('[data-modal="timing"]').open);
  if (open) { bad++; console.log('modal did not close after valid save'); }
  await page.goto(`http://localhost:${PORT}/zh/batch-subtitle-processor/`);
  await page.setInputFiles('[data-input]', [FX + 'basic.srt', FX + 'lesson.vtt']);
  await page.locator('[data-options] .options-actions .btn-secondary').click();
  await page.screenshot({ path: `${SCREENS}/${tag}-zh-batch-modal.png` });
  // Every settings section tab is fully inside the modal's tab area (none cut off at the edge).
  const cut = await page.evaluate(() => {
    const d = document.querySelector('dialog[open]'); const nav = d.querySelector('.modal-nav').getBoundingClientRect();
    return [...d.querySelectorAll('.modal-sec')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < nav.left - 0.5 || r.right > nav.right + 0.5 || e.scrollWidth > e.clientWidth + 1 || r.height < 43.5; }).map((e) => e.textContent.trim());
  });
  if (cut.length) { bad++; console.log('MODAL-TABS', tag, cut); }
  await page.keyboard.press('Escape');
  await page.goto(`http://localhost:${PORT}/zh/subtitle-line-checker/`);
  await page.setInputFiles('[data-input]', FX + 'long-lines.srt');
  await page.waitForSelector('[data-copy-report]');
  await page.screenshot({ path: `${SCREENS}/${tag}-zh-line-checker-result.png` });
  await page.locator('[data-menu-toggle]:visible').first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SCREENS}/${tag}-zh-menu.png` });
  await ctx.close();
}
await browser.close();
server.close();
console.log(bad ? `layout issues: ${bad}` : 'layout OK');
process.exitCode = bad ? 1 : 0;
