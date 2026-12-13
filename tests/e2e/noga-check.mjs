// Test-device switch (?noga=1): GA must stay off for the owner's own visits.
// Serves dist/ under https://subrick.com (GA only loads on that host) and counts GA script requests.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const b = await chromium.launch();
let failed = 0;

async function visits(urls, { blockStorage = false, pre } = {}) {
  const ctx = await b.newContext();
  let ga = 0;
  await ctx.route('https://www.googletagmanager.com/**', (r) => { ga++; r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
  await ctx.route('https://pagead2.googlesyndication.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route('https://subrick.com/**', (r) => {
    let p = new URL(r.request().url()).pathname;
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(dist, p);
    return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' });
  });
  if (blockStorage) {
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
    });
  }
  const pg = await ctx.newPage();
  if (pre) { await pg.goto('https://subrick.com/'); await pg.evaluate(pre); }
  const out = [];
  for (const u of urls) {
    const before = ga;
    await pg.goto('https://subrick.com' + u);
    await pg.waitForTimeout(200);
    out.push({ u, ga: ga - before, test: await pg.evaluate(() => window.subrickTestDevice) });
  }
  await ctx.close();
  return out;
}

function expect(label, got, gaWanted) {
  const ok = got.ga === gaWanted && got.test === (gaWanted === 0);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label} ${got.u} ga=${got.ga} testDevice=${got.test}`);
}

const [n1, n2] = await visits(['/', '/zh/']);
expect('normal visitor', n1, 1); expect('normal visitor', n2, 1);
const [a, bb, c, d] = await visits(['/?noga=1', '/subtitle-cleaner/', '/zh/subtitle-cleaner/', '/?noga=0']);
expect('noga=1', a, 0); expect('noga stays on', bb, 0); expect('noga stays on (zh)', c, 0); expect('noga=0 restores', d, 1);
const [e] = await visits(['/subtitle-cleaner/'], { pre: () => localStorage.setItem('subrick_noga', String(Date.now() - 1000)) });
expect('expired flag', e, 1);
const [f, g] = await visits(['/?noga=1', '/zh/?noga=1'], { blockStorage: true });
expect('noga=1, storage blocked', f, 0); expect('noga=1, storage blocked (zh)', g, 0);
const [h] = await visits(['/'], { blockStorage: true });
expect('storage blocked, no flag', h, 1);

await b.close();
console.log(`noga check: ${failed ? failed + ' failed' : 'all passed'}`);
process.exit(failed ? 1 : 0);
