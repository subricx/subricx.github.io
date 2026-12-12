// IndexNow ping for Bing (and other IndexNow engines) after a deploy.
//   node scripts/indexnow.mjs          -> prints the JSON payload built from dist/sitemap.xml
//   node scripts/indexnow.mjs --send   -> POSTs it to https://api.indexnow.org/indexnow
// The key file public/<key>.txt must already be live at https://subrick.com/<key>.txt.
import { readFile, readdir } from 'node:fs/promises';

const ROOT = new URL('../', import.meta.url).pathname;
const key = (await readdir(`${ROOT}public`)).find((n) => /^[0-9a-f]{32}\.txt$/.test(n))?.slice(0, 32);
if (!key) throw new Error('No IndexNow key file (32 hex chars + .txt) in public/');
const sitemap = await readFile(`${ROOT}dist/sitemap.xml`, 'utf8').catch(() => { throw new Error('Run npm run build first'); });
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const body = { host: 'subrick.com', key, keyLocation: `https://subrick.com/${key}.txt`, urlList };
if (!process.argv.includes('--send')) {
  console.log(JSON.stringify(body, null, 2));
} else {
  const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
  console.log(`IndexNow: HTTP ${res.status} ${res.statusText} for ${urlList.length} URLs (200/202 = accepted)`);
}
