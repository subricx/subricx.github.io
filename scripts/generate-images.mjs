// Generates the static social-share images and app icons committed under public/.
// Run after changing page titles or the logo:  node --experimental-strip-types scripts/generate-images.mjs
// Uses sharp (already installed as part of Astro's dependency tree) and system fonts
// (Roboto, Noto Sans CJK SC). Output is committed, so the site build and CI never run this.
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import en from '../src/i18n/en.ts';
import zh from '../src/i18n/zh.ts';
import { TOOLS } from '../src/lib/tools.ts';

const PUB = new URL('../public/', import.meta.url).pathname;
const BRICK = '#C2502E';
const W = 1200, H = 630, PAD = 80;

const mark = (size, bg = null) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 28 28">` +
  (bg ? `<rect width="28" height="28" fill="${bg}"/>` : '') +
  `<rect x="1" y="3" width="26" height="22" rx="6" fill="${BRICK}"/><rect x="6" y="14" width="16" height="3" rx="1.5" fill="#fff"/><rect x="9" y="19" width="10" height="3" rx="1.5" fill="#fff" opacity=".85"/><path d="M8 7.5h5M15 7.5h5" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/></svg>`);

/** Mark scaled inside a square canvas with padding (for maskable / touch icons). */
async function paddedMark(size, inner, bg) {
  const m = await sharp(mark(inner)).png().toBuffer();
  const off = Math.round((size - inner) / 2);
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: m, left: off, top: off }]).png().toBuffer();
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function text(markup, font, width, opts = {}) {
  const img = sharp({ text: { text: markup, font, width, rgba: true, dpi: 72, wrap: 'word-char', align: 'left', ...opts } });
  const buf = await img.png().toBuffer();
  const meta = await sharp(buf).metadata();
  return { buf, w: meta.width, h: meta.height };
}

async function og({ lang, title, sub, chip, tagline, out }) {
  const latin = 'Roboto';
  const face = lang === 'zh' ? 'Noto Sans CJK SC' : latin;
  const layers = [];
  // Brand row
  const logo = await sharp(mark(64)).png().toBuffer();
  layers.push({ input: logo, left: PAD, top: PAD - 8 });
  const word = await text(`<span foreground="#0F0F0F">Subrick</span>`, `${latin} Bold 40`, 400);
  layers.push({ input: word.buf, left: PAD + 80, top: PAD - 8 + Math.round((64 - word.h) / 2) });
  let y = PAD + 104;
  // Chip
  if (chip) {
    const c = await text(`<span foreground="#0F0F0F">${esc(chip)}</span>`, `${latin} Medium 26`, 600);
    const cw = c.w + 40, ch = 48;
    const pill = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}"><rect width="${cw}" height="${ch}" rx="24" fill="#F2F2F2"/></svg>`);
    layers.push({ input: pill, left: PAD, top: y });
    layers.push({ input: c.buf, left: PAD + 20, top: y + Math.round((ch - c.h) / 2) });
    y += ch + 28;
  }
  // Title
  const tsize = title.length > 28 && lang === 'en' ? 68 : 80;
  const tt = await text(`<span foreground="#0F0F0F">${esc(title)}</span>`, `${face} Bold ${tsize}`, W - PAD * 2, { spacing: 0 });
  layers.push({ input: tt.buf, left: PAD, top: y });
  y += tt.h + 24;
  // Subtitle (description)
  const st = await text(`<span foreground="#606060">${esc(sub)}</span>`, `${face} 30`, W - PAD * 2 - 80, { spacing: 10 });
  layers.push({ input: st.buf, left: PAD, top: y });
  const subBottom = y + st.h;
  // Footer row
  const fy = H - PAD + 8;
  const ft = await text(`<span foreground="#0F0F0F" weight="bold">subrick.com</span><span foreground="#606060">   ${esc(tagline)}</span>`, `${face} 26`, W - PAD * 2);
  layers.push({ input: ft.buf, left: PAD, top: fy - ft.h });
  // Brick accent bar along the bottom edge
  layers.push({ input: { create: { width: W, height: 10, channels: 4, background: BRICK } }, left: 0, top: H - 10 });
  if (subBottom > fy - ft.h - 16) throw new Error(`${out}: text overflows into footer (${subBottom} > ${fy - ft.h - 16})`);
  await sharp({ create: { width: W, height: H, channels: 4, background: '#ffffff' } })
    .composite(layers).flatten({ background: '#ffffff' }).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(out);
}

for (const [lang, t] of [['en', en], ['zh', zh]]) {
  await mkdir(`${PUB}og/${lang}`, { recursive: true });
  await og({ lang, title: t.home.h1, sub: t.home.sub, chip: 'SRT · VTT', tagline: t.common.ogTagline, out: `${PUB}og/${lang}/home.png` });
  for (const tool of TOOLS) {
    const c = t.tools[tool.id];
    const chip = lang === 'zh' ? tool.chipZh ?? tool.chip : tool.chip;
    await og({ lang, title: c.h1, sub: c.desc, chip, tagline: t.common.ogTagline, out: `${PUB}og/${lang}/${tool.id}.png` });
  }
}

// Icons: transparent mark for favicons, white-backed for Apple and maskable.
for (const s of [48, 192, 512]) await sharp(mark(s)).png().toFile(`${PUB}icon-${s}.png`);
await writeFile(`${PUB}apple-touch-icon.png`, await paddedMark(180, 148, '#ffffff'));
await writeFile(`${PUB}icon-maskable-512.png`, await paddedMark(512, 360, '#ffffff'));
await sharp(mark(32)).png().toFile('/tmp/subrick-fav-32.png');
await sharp(mark(16)).png().toFile('/tmp/subrick-fav-16.png');
// favicon.ico with 16 and 32 px images (ImageMagick).
execFileSync('convert', ['/tmp/subrick-fav-16.png', '/tmp/subrick-fav-32.png', `${PUB}favicon.ico`]);
console.log('images written');
