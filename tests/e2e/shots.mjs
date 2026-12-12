import { chromium } from 'playwright';
import { serve } from './server.mjs';
const out = process.argv[2] || '/tmp/shots';
const pages = (process.argv[3] || '/,/srt-to-vtt/').split(',');
const server = await serve(new URL('../../dist', import.meta.url).pathname, 4322);
const browser = await chromium.launch();
for (const [w, h, tag] of [[390, 844, 'mobile'], [1440, 900, 'desktop']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 600, isMobile: w < 600 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  for (const p of pages) {
    await page.goto(`http://localhost:4322${p}`);
    const name = `${out}/${tag}${p.replace(/\//g, '_')}.png`;
    await page.screenshot({ path: name, fullPage: true });
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(name, 'overflowX', ov);
  }
  await ctx.close();
}
await browser.close();
server.close();
