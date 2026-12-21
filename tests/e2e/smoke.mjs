// Playwright smoke test: every tool page, both languages, mobile (390×844) and desktop (1440×900).
// Uploads a fixture, waits for the result and checks that a download (or the copied report) is produced.
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import { serve } from './server.mjs';

const ROOT = new URL('../../dist', import.meta.url).pathname;
const FX = new URL('../fixtures/', import.meta.url).pathname;
const SCREENS = process.env.SCREENS || new URL('../../screens', import.meta.url).pathname;
const PORT = 4330;
const BASE = `http://localhost:${PORT}`;
await mkdir(SCREENS, { recursive: true });

const sizes = [
  { tag: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { tag: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false },
];
const langs = ['', '/zh'];
let passed = 0;
let failed = 0;
const failures = [];

async function clickPrimary(page, selector) {
  // On mobile the sticky bar mirrors the primary action; it steps aside while the in-page button is on screen.
  await page.waitForTimeout(400); // let the bar's visibility settle (IntersectionObserver + transition)
  const sticky = page.locator('[data-sticky]:not([hidden]):not(.is-redundant) button');
  if (await sticky.count() && await sticky.first().isVisible()) return sticky.first().click();
  return page.locator(selector).first().click();
}

async function expectDownload(page, selector, check) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), clickPrimary(page, selector)]);
  const path = await dl.path();
  const buf = await readFile(path);
  check(dl.suggestedFilename(), buf);
}

// Rendered-page SEO/layout basics: one H1, share/meta tags, and the upload control above the fold.
async function checkSeo(page, size) {
  const r = await page.evaluate(() => {
    const m = (k) => document.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.getAttribute('content') ?? '';
    const cta = document.querySelector('[data-dropzone] .dz-cta, [data-main-cta]');
    return {
      h1: document.querySelectorAll('h1').length,
      ogImage: m('og:image'), card: m('twitter:card'), desc: m('description'),
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '',
      ctaBottom: cta ? cta.getBoundingClientRect().bottom : Infinity,
    };
  });
  if (r.h1 !== 1) throw new Error(`${r.h1} <h1> elements`);
  if (!/^https:\/\/subrick\.com\/og\/(en|zh)\/[a-z-]+\.png$/.test(r.ogImage)) throw new Error(`og:image ${r.ogImage}`);
  if (r.card !== 'summary_large_image') throw new Error(`twitter:card ${r.card}`);
  if (!r.desc || !r.canonical.startsWith('https://subrick.com/')) throw new Error('missing description/canonical');
  if (r.ctaBottom > size.viewport.height) throw new Error(`main action below the fold (${Math.round(r.ctaBottom)}px)`);
}

const tests = {
  'srt-to-vtt': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'basic.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'basic.vtt') throw new Error(`name ${name}`);
      if (!buf.toString('utf8').startsWith('WEBVTT\n\n00:00:01.000 --> 00:00:03.000')) throw new Error('bad vtt');
      if (buf[0] === 0xef) throw new Error('BOM in output');
    });
    // & and < are escaped (the file stays valid VTT) and comparison text is not deleted as a tag.
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'special-chars.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      const s = buf.toString('utf8');
      if (name !== 'special-chars.vtt') throw new Error(`name ${name}`);
      if (!s.includes('R&amp;D budget &lt; 5% &amp; more')) throw new Error('& / < not escaped');
      if (!s.includes('a&lt;b and c&gt;d')) throw new Error('comparison text lost');
      if (!s.includes('Use --&gt; to split')) throw new Error('--> not escaped');
    });
  },
  'vtt-to-srt': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'styled.vtt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    if (!(await page.locator('.panel-info').count())) throw new Error('missing "Not supported in SRT" panel');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'styled.srt') throw new Error(`name ${name}`);
      if (!buf.toString('utf8').startsWith('1\n00:00:01,000 --> 00:00:03,000\nHello there')) throw new Error('bad srt');
    });
    // A tag written in HTML form is normalised or dropped, never written into SRT as literal text (audit 2026-12-15).
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'illegal-tags.vtt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'illegal-tags.srt') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (!s.includes('<b>Bold class</b>') || !s.includes('<i>italic class</i>')) throw new Error(`class tags not normalised: ${s.slice(0, 160)}`);
      if (s.includes('class=') || s.includes('<span')) throw new Error('illegal tag left as text');
      if (!s.includes('<font color="red">Red</font>')) throw new Error('supported colour tag dropped');
    });
  },
  'srt-to-sbv': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'basic.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'basic.sbv') throw new Error(`name ${name}`);
      if (!buf.toString('utf8').startsWith('0:00:01.000,0:00:03.000\nHello')) throw new Error('bad sbv');
    });
    // A comparison in the text is not a tag: SBV is plain text, but no word may disappear (audit 2026-12-15).
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'markup-tags.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    const tagCount = (await page.locator('[data-result] .panel-info').textContent().catch(() => '')) ?? '';
    if (!/8 (?:个格式标签|formatting tags)/.test(tagCount)) throw new Error(`removed-tag count: ${tagCount.slice(0, 120)}`);
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'markup-tags.sbv') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (!s.includes('a<b and c>d price <$5 and >$10 <u1> 1 < 2 and 3 > 2')) throw new Error('comparison text lost in SBV');
      if (s.includes('\nad\n')) throw new Error('comparison read as a tag');
    });
  },
  'sbv-to-srt': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'youtube.sbv');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'youtube.srt') throw new Error(`name ${name}`);
      if (!buf.toString('utf8').startsWith('1\n00:00:01,000 --> 00:00:03,000\nHello there\n\n2\n')) throw new Error('bad srt');
    });
    // A caption line holding `-->` is text, not a sign that the file is SRT (audit 2026-12-15).
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'arrow.sbv');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'arrow.srt') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (!s.includes('Speaker A --> Speaker B: hello')) throw new Error('arrow text lost');
      if ((s.match(/-->/g) || []).length !== 4) throw new Error(`cue count ${(s.match(/-->/g) || []).length}`);
    });
  },
  'sbv-to-vtt': async (page) => {
    // A file in the wrong format gets an error with a link to the right converter.
    await page.setInputFiles('[data-input]', FX + 'basic.srt');
    await page.waitForSelector('[data-result] .panel-error');
    const href = await page.locator('[data-result] .panel-error a').getAttribute('href');
    if (!/\/srt-to-vtt\/$/.test(href ?? '')) throw new Error(`mismatch link ${href}`);
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'youtube.sbv');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'youtube.vtt') throw new Error(`name ${name}`);
      if (!buf.toString('utf8').startsWith('WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello there')) throw new Error('bad vtt');
    });
  },
  'srt-to-ass': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'basic.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'basic.ass') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (!s.startsWith('[Script Info]') || !s.includes('Style: Default,Arial,48,') || !s.includes('Dialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,')) throw new Error('bad ass');
    });
    // <br> is ASS's \N, and a comparison is not a tag: no word may be dropped or glued (audit 2026-12-15).
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'br.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'br.ass') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (!s.includes('First line\\NSecond line\\NThird line')) throw new Error('line break lost in ASS');
      if (s.includes('lineSecond')) throw new Error('words glued together');
    });
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'markup-tags.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'markup-tags.ass') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (!s.includes('a<b and c>d price <$5 and >$10 <u1> 1 < 2 and 3 > 2')) throw new Error('comparison text lost in ASS');
      if (s.includes('{\\b1}d')) throw new Error('comparison text read as a bold tag');
      if (!s.includes('{\\i1}Italic{\\i0}') || !s.includes('{\\u1}under{\\u0}')) throw new Error('italic or underline not mapped');
    });
  },
  'ass-to-srt': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'styled.ass');
    await page.waitForSelector('[data-result] [data-download-btn]');
    if (!(await page.locator('.panel-info').count())) throw new Error('missing "Not supported in SRT" panel');
    // The drawing caption cannot be converted: 6 captions in, 5 out, said in a warning with counts.
    const warn = (await page.locator('[data-result] .msgs').textContent()) || '';
    if (!/[6] of 5|5 of 6|6 条中/.test(warn)) throw new Error(`drawing warning missing: ${warn}`);
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'styled.srt') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (!s.startsWith('1\n00:00:01,000 --> 00:00:03,000\nHello there') || !s.includes('{\\an8}Top of the screen')) throw new Error('bad srt');
    });
    // An SRT file picked here is already the wanted format: no detour into SRT → VTT.
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'basic.srt');
    await page.waitForSelector('[data-result] .panel-error');
    if (await page.locator('[data-result] .panel-error a').count()) throw new Error('wrong-file suggestion shown for a file already in SRT');
    const err = (await page.locator('[data-result] .panel-error').textContent()) || '';
    if (!/already|已经/.test(err)) throw new Error(`already-format message missing: ${err}`);
  },
  'ass-to-vtt': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'legacy.ssa');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'legacy.vtt') throw new Error(`name ${name}`);
      if (!buf.toString('utf8').includes('00:00:04.000 --> 00:00:06.000 line:0\nShown at the top')) throw new Error('bad vtt');
    });
  },
  'subtitle-timing-fixer': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'overlaps.srt');
    await page.waitForSelector('.diag .metric-value');
    await page.locator('[data-options] .options-actions .btn-primary').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    if (!(await page.locator('.timing-table td.is-changed').count())) throw new Error('no highlighted cells');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'overlaps.retimed.srt') throw new Error(`name ${name}`);
      if (!buf.toString('utf8').includes('00:00:02,999')) throw new Error('overlap not fixed');
    });
    // A cue that ends before it starts is diagnosed as invalid here and repaired (the converters only warn).
    const toMs = (s) => {
      const m = /(\d+):(\d+):(\d+)[,.]?(\d+)?/.exec(s.trim());
      return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000 + +(m[4] ?? 0) : NaN;
    };
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'inverted.srt');
    await page.waitForSelector('.diag .metric-value');
    const invalid = (await page.locator('.diag .metric-value').nth(1).textContent())?.trim();
    if (invalid !== '1') throw new Error(`invalid cues diagnosed: ${invalid}`);
    await page.locator('[data-options] .options-actions .btn-primary').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'inverted.retimed.srt') throw new Error(`name ${name}`);
      for (const line of buf.toString('utf8').split(/\r?\n/).filter((l) => l.includes('-->'))) {
        const [a, b] = line.split('-->').map(toMs);
        if (!(b > a)) throw new Error(`cue still invalid: ${line}`);
      }
    });
  },
  'subtitle-cleaner': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'dirty.srt');
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    if (!(await page.locator('.diff-item.is-changed').count())) throw new Error('no diff shown');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'dirty.cleaned.srt') throw new Error(`name ${name}`);
      if (buf.toString('utf8').includes('<font')) throw new Error('tags not removed');
    });
    // One-line rolling captions: repeated lines merged, real repeats untouched.
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'rolling-single-line.vtt');
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      const s = buf.toString('utf8').replace(/\r\n/g, '\n');
      if (name !== 'rolling-single-line.cleaned.vtt') throw new Error(`name ${name}`);
      if ((s.match(/-->/g) || []).length !== 2) throw new Error(`cue count ${(s.match(/-->/g) || []).length}`);
      if (!s.includes('00:00:01.000 --> 00:00:04.000\nhello')) throw new Error('merged hello missing');
      if (!s.includes('00:00:04.000 --> 00:00:06.000\nworld')) throw new Error('merged world missing');
    });
    // A tag in an HTML form goes with its closer, and a comparison stays words (audit 2026-12-15).
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'mixed-markup.srt');
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'mixed-markup.cleaned.srt') throw new Error(`name ${name}`);
      const s = buf.toString('utf8');
      if (s.includes("<span") || s.includes("class=") || s.includes("Bold</b>")) throw new Error(`tag or orphan closer left: ${s.slice(0, 160)}`);
      if (!s.includes('Bold and a<b and c>d')) throw new Error(`comparison text lost: ${s.slice(0, 160)}`);
      if (!s.includes('Span text <u1> 1 < 2')) throw new Error(`words lost: ${s.slice(0, 160)}`);
    });
  },
  'subtitle-line-checker': async (page) => {
    await page.setInputFiles('[data-input]', FX + 'long-lines.srt');
    await page.waitForSelector('[data-result] [data-copy-report]');
    if (!(await page.locator('mark.overflow').count())) throw new Error('no overflow highlight');
    await clickPrimary(page, '[data-result] [data-copy-report]');
    await page.waitForFunction(() => typeof window.__lastReport === 'string');
    const report = await page.evaluate(() => window.__lastReport);
    if (!report.includes('#2 00:00:04,000')) throw new Error('report content');
    // live re-check with custom limit
    await page.fill('#lc-chars', '80');
    await page.waitForFunction(() => document.querySelector('#lc-preset').value === 'custom');
  },
  'shorts-caption-reflow': async (page) => {
    // A comparison in the text is not a tag: no word may disappear from the output.
    await page.locator('[data-paste] summary').click();
    await page.fill('#rf-paste', '1\n00:00:00,000 --> 00:00:04,000\nIf a<b and c>d then the price <$5 and >$10 matters.\n');
    await page.locator('[data-paste-use]').click();
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'pasted.reflow.srt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8').replace(/\r\n/g, '\n').trim();
      const words = out.split(/\n\n+/).map((b) => b.split('\n').slice(2).join(' ')).join(' ').replace(/\s+/g, ' ').trim();
      if (words !== 'If a<b and c>d then the price <$5 and >$10 matters.') throw new Error(`comparison words: ${words}`);
    });
    const tagNotes = (await page.locator('[data-result] .msgs').textContent().catch(() => '')) ?? '';
    if (/formatting tag|格式标签/.test(tagNotes)) throw new Error(`a tag was reported for plain text: ${tagNotes.slice(0, 80)}`);
    // A pasted line with &, < and --> is escaped once in the VTT output.
    await page.reload();
    await page.check('input[name="rf-format"][value="vtt"]', { force: true });
    await page.locator('[data-paste] summary').click();
    await page.fill('#rf-paste', '1\n00:00:00,000 --> 00:00:03,000\nTom & Jerry: x < y and a --> b, already &amp; escaped.\n');
    await page.locator('[data-paste-use]').click();
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'pasted.reflow.vtt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      if (!out.includes('Tom &amp; Jerry')) throw new Error('bare & not escaped');
      if (!out.includes('x &lt; y')) throw new Error('bare < not escaped');
      if (!out.includes('a --&gt; b')) throw new Error('--> not escaped');
      if (!out.includes('already &amp; escaped')) throw new Error('entity not kept');
      if (out.includes('&amp;amp;')) throw new Error('entity escaped twice');
      if (/<(?!\/?[a-zA-Z])/.test(out.replace(/^WEBVTT[^\n]*\n/, ''))) throw new Error('bare < left in VTT');
    });
    // The fixture, as SRT.
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'shorts.srt');
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    const captions = await page.locator('[data-result] .timing-table tbody tr').count();
    if (captions < 5) throw new Error(`only ${captions} captions shown`);
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'shorts.reflow.srt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8').trim();
      const blocks = out.split(/\n\n+/);
      let prevEnd = -1;
      const texts = [];
      const time = (t) => {
        const m = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/.exec(t);
        if (!m) throw new Error(`bad time ${t}`);
        return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
      };
      for (const b of blocks) {
        const lines = b.split('\n');
        const m = /^(\S+) --> (\S+)$/.exec(lines[1] ?? '');
        if (!m) throw new Error(`bad cue block: ${b.slice(0, 60)}`);
        const start = time(m[1]);
        const end = time(m[2]);
        if (end <= start) throw new Error(`non-positive caption ${m[1]} --> ${m[2]}`);
        if (start < prevEnd) throw new Error(`overlapping captions at ${m[1]}`);
        prevEnd = end;
        texts.push(lines.slice(2).join(' '));
      }
      const words = texts.join(' ');
      for (const w of ['quick', 'brown', 'fox', 'lazy', 'dog', '电影', '吃饭']) {
        if (!words.includes(w)) throw new Error(`lost “${w}”`);
      }
      if (/[<>]/.test(words)) throw new Error('markup left in output');
      if (blocks.length < 5) throw new Error(`only ${blocks.length} captions in the file`);
    });
    // The same cue text written as WebVTT.
    await page.check('input[name="rf-format"][value="vtt"]', { force: true });
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'shorts.reflow.vtt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      if (!/^WEBVTT\n\n00:00:00\.000 --> /.test(out)) throw new Error('no WEBVTT header');
      for (const w of ['quick', 'dog', '电影', '吃饭']) if (!out.includes(w)) throw new Error(`VTT lost “${w}”`);
      if (/<(?:i|b|u|font)\/?>/.test(out)) throw new Error('tags left in VTT');
    });
    // A VTT file's character references reach the SRT output as the characters they stand for.
    await page.reload();
    await page.check('input[name="rf-format"][value="srt"]', { force: true });
    await page.locator('[data-paste] summary').click();
    await page.fill('#rf-paste', 'WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nTom &amp; Jerry say a &lt; b and c &gt; d.\n');
    await page.locator('[data-paste-use]').click();
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'pasted.reflow.srt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      if (/&(?:amp|lt|gt);/.test(out)) throw new Error('character reference left in SRT');
      const words = out.trim().split(/\n\n+/).map((b) => b.split('\n').slice(2).join(' ')).join(' ').replace(/\s+/g, ' ').trim();
      if (!words.includes('Tom & Jerry say a < b and c > d.')) throw new Error(`SRT text ${words}`);
    });
    // A tag in an illegal form is removed and counted, never shown as caption text (audit 2026-12-15).
    await page.reload();
    await page.check('input[name="rf-format"][value="srt"]', { force: true });
    await page.setInputFiles('[data-input]', FX + 'illegal-tags.vtt');
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    const reflowNotes = (await page.locator('[data-result] .msgs').textContent().catch(() => '')) ?? '';
    if (!/4 (?:个格式标签|formatting tags)/.test(reflowNotes)) throw new Error(`removed-tag count: ${reflowNotes.slice(0, 120)}`);
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'illegal-tags.reflow.srt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      const words = out.trim().split(/\n\n+/).map((b) => b.split('\n').slice(2).join(' ')).join(' ').replace(/\s+/g, ' ').trim();
      if (/[<>]/.test(words)) throw new Error(`tag left on screen: ${words}`);
      if (words !== 'Bold class and italic class here. Red and span text.') throw new Error(`caption text ${words}`);
    });
  },
  'subtitle-preflight': async (page) => {
    // One file with a tag, extra spaces, fragments, a zero-duration cue, CJK + an emoji, and <br>/comparison text.
    await page.setInputFiles('[data-input]', FX + 'preflight.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await page.waitForSelector('[data-result] .metric');
    const metrics = await page.locator('[data-result] .metric-value').count();
    if (metrics !== 4) throw new Error(`${metrics} metrics`);
    const summary = (await page.locator('[data-result] .summary-title').textContent()) ?? '';
    if (!/suggestion|建议/i.test(summary)) throw new Error(`headline ${summary}`);
    const issues = await page.locator('[data-result] .issues .issue').count();
    if (issues < 1) throw new Error('no issues listed');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'preflight.preflight.srt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      if (/<font|<br\s*\/?>/i.test(out)) throw new Error('markup left in output');
      if (/ {2,}/.test(out)) throw new Error('extra spaces left');
      if (!out.includes('a<b and c>d')) throw new Error('comparison text lost');
      if (!out.includes('a line break') || !out.includes('is not lost')) throw new Error('<br> text lost');
      if (!out.includes('我们今天') || !out.includes('👨‍👩‍👧‍👦')) throw new Error('CJK or emoji lost');
      if (!out.includes('and this fragment') || !out.includes('continues right after it')) throw new Error('fragment lost');
      const blocks = out.trim().split(/\n{2,}/);
      const time = (v) => {
        const m = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/.exec(v);
        if (!m) throw new Error(`bad time ${v}`);
        return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
      };
      let prevEnd = -1;
      for (const b of blocks) {
        const lines = b.split('\n');
        const m = /^(\S+) --> (\S+)$/.exec(lines[1] ?? '');
        if (!m) throw new Error(`bad cue ${b.slice(0, 40)}`);
        const start = time(m[1]);
        const end = time(m[2]);
        if (end <= start) throw new Error(`non-positive cue ${m[1]} --> ${m[2]}`);
        if (start < prevEnd) throw new Error(`overlap left at ${m[1]}`);
        prevEnd = end;
      }
      if (blocks.some((b) => b.includes('00:00:05,000 --> 00:00:05,000'))) throw new Error('zero duration not repaired');
    });
    // With timing repair off, the zero-duration cue is an error on screen, not a quiet success.
    await page.locator('#pf-repair').evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
    await page.uncheck('#pf-repair', { force: true });
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] .summary-error');
    const errorText = (await page.locator('[data-result] .issues').allTextContents()).join(' ');
    if (!/5000|5,000|显示时长|Display time/.test(errorText)) throw new Error(`zero duration not reported: ${errorText.slice(0, 80)}`);
    if (!(await page.locator('[data-result] [data-download-btn]').count())) throw new Error('no download after repair off');

    // Pasted WebVTT: bare &, <, > and --> are escaped so the download stays a valid VTT.
    await page.reload();
    await page.locator('[data-paste] summary').click();
    await page.fill('#pf-paste', 'WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nTom & Jerry say a < b and c > d, then use --> carefully.\n');
    await page.locator('[data-paste-use]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'pasted.preflight.vtt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      if (!out.startsWith('WEBVTT\n')) throw new Error('no WEBVTT header');
      if (!out.includes('Tom &amp; Jerry')) throw new Error('bare & not escaped');
      if (!out.includes('a &lt; b') || !out.includes('c &gt; d')) throw new Error('comparison text not escaped');
      if (!out.includes('--&gt;')) throw new Error('--> not escaped');
      if (out.includes('&amp;amp;')) throw new Error('escaped twice');
      if ((out.match(/-->/g) || []).length !== 1) throw new Error('cue broken by text -->');
    });

    // UTF-16 without a BOM is read, not reported as an empty file.
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'utf16le-nobom.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'utf16le-nobom.preflight.srt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      if (!out.includes('UTF-16 无 BOM')) throw new Error(`text ${out.slice(0, 80)}`);
      if (buf[0] === 0xff || buf[0] === 0xfe) throw new Error('UTF-16 BOM in output');
    });

    // Optional Shorts/CJK split: short captions, every word kept, times marked as an estimate.
    await page.reload();
    await page.setInputFiles('[data-input]', FX + 'shorts.srt');
    await page.waitForSelector('[data-result] [data-download-btn]');
    // The hidden 1×1 checkbox can land under the fixed app bar or bottom bar when the page auto-scrolls to the
    // result; center it first so the forced click hits the checkbox rather than fixed chrome.
    await page.locator('#pf-reflow').evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
    await page.check('#pf-reflow', { force: true });
    await page.locator('[data-options] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    const estimate = (await page.locator('[data-result] [role="tablist"]').textContent()) ?? '';
    if (!(await page.locator('[data-result]').textContent()).match(/估算|estimated/i)) throw new Error('no estimate label');
    if (!estimate.includes('Captions') && !estimate.includes('短字幕')) throw new Error('no captions tab');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'shorts.preflight.srt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8').trim();
      const blocks = out.split(/\n{2,}/);
      const words = blocks.map((b) => b.split('\n').slice(2).join(' ')).join(' ');
      for (const w of ['quick', 'brown', 'fox', 'lazy', 'dog', '电影', '吃饭']) if (!words.includes(w)) throw new Error(`lost ${w}`);
      if (blocks.length < 5) throw new Error(`only ${blocks.length} captions`);
      if (/<[a-z/]|\{\\/i.test(words)) throw new Error('markup left');
    });
  },
  'youtube-chapters': async (page) => {
    await page.fill('#ch-input', '00:00 Intro\n00:10 Part one\n00:20 Part two');
    await page.locator('[data-chapters] [data-run]').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    const preview = await page.locator('[data-result] .code').textContent();
    if (!preview.includes('00:00 Intro') || !preview.includes('00:20 Part two')) throw new Error('preview missing chapters');
    const notes = (await page.locator('[data-result] .msgs').textContent()) ?? '';
    if (!/not checked|未校验/i.test(notes)) throw new Error('last chapter note missing');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (name !== 'subrick-chapters.txt') throw new Error(`name ${name}`);
      const out = buf.toString('utf8');
      if (out !== '00:00 Intro\n00:10 Part one\n00:20 Part two\n') throw new Error(`content ${JSON.stringify(out)}`);
    });
    // A list that breaks a rule is refused, and the offending line is named.
    await page.fill('#ch-input', '00:05 Intro\n00:20 Part one\n00:30 Part two');
    await page.locator('[data-chapters] [data-run]').click();
    await page.waitForFunction(() => /00:05|Line 1|第 1 行/.test(document.querySelector('[data-result]')?.textContent ?? ''));
    const errs = (await page.locator('[data-result] .msgs').textContent()) ?? '';
    if (!/Line 1|第 1 行/.test(errs)) throw new Error(`missing first-line error: ${errs.slice(0, 80)}`);
    // A line that only starts with a number is text YouTube ignores: a suggestion, not an error.
    await page.fill('#ch-input', '1000 subscribers, thank you!\n2 links in the description\n00:00 Intro\n00:10 Part one\n00:20 Part two');
    await page.locator('[data-chapters] [data-run]').click();
    await page.waitForSelector('[data-result] .msgs');
    const numbered = await page.evaluate(() => {
      const el = document.querySelector('[data-result]');
      return {
        head: el?.querySelector('[data-result-heading]')?.textContent ?? '',
        errors: el?.querySelectorAll('.msg-error').length ?? -1,
        msgs: el?.querySelector('.msgs')?.textContent ?? '',
        downloads: el?.querySelectorAll('[data-download-btn]').length ?? 0,
      };
    });
    if (numbered.errors !== 0) throw new Error(`number-leading lines became errors: ${numbered.msgs.slice(0, 120)}`);
    if (!/suggestion|建议/.test(numbered.head + numbered.msgs)) throw new Error(`no suggestion shown: ${numbered.msgs.slice(0, 120)}`);
    if (numbered.downloads !== 1) throw new Error('no download for a usable list');
    // A last chapter at the end of the video reads as past the end, never as "0 s".
    await page.fill('#ch-input', '00:00 Intro\n00:10 Part one\n00:20 Part two');
    await page.fill('#ch-duration', '00:20');
    await page.locator('[data-chapters] [data-run]').click();
    await page.waitForSelector('[data-result] .metric');
    const lastMetric = await page.evaluate(() => [...document.querySelectorAll('[data-result] .metric')]
      .map((m) => ({ label: m.querySelector('.metric-label')?.textContent ?? '', value: m.querySelector('.metric-value')?.textContent ?? '' }))
      .find((m) => /Last chapter|最后一章/.test(m.label)));
    if (!lastMetric) throw new Error('no last-chapter metric');
    if (/^0\s*(s|秒)$/.test(lastMetric.value.trim())) throw new Error(`last chapter reads "${lastMetric.value}"`);
    if (!/^—$/.test(lastMetric.value)) throw new Error(`last chapter metric "${lastMetric.value}"`);
  },
  'batch-subtitle-processor': async (page) => {
    await page.setInputFiles('[data-input]', [FX + 'basic.srt', FX + 'lesson.vtt', FX + 'no-cues.srt']);
    await page.locator('[data-options] .options-actions .btn-primary').click();
    await page.waitForSelector('[data-result] [data-download-btn]');
    if (!(await page.locator('.results-table tr.row-failed').count())) throw new Error('failed row not shown');
    await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
      if (!/^subrick-batch-\d{4}-\d{2}-\d{2}\.zip$/.test(name)) throw new Error(`name ${name}`);
      if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new Error('not a zip');
    });
  },
};

const server = await serve(ROOT, PORT);
const browser = await chromium.launch();
for (const size of sizes) {
  for (const lang of langs) {
    const ctx = await browser.newContext({ viewport: size.viewport, isMobile: size.isMobile, hasTouch: size.hasTouch, acceptDownloads: true });
    // Third-party Google tag is stubbed in tests so runs are offline and deterministic.
    await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    for (const [tool, run] of Object.entries(tests)) {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      const label = `${size.tag} ${lang || '/en'} /${tool}/`;
      try {
        await page.goto(`${BASE}${lang}/${tool}/`);
        await checkSeo(page, size);
        await run(page);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (overflow > 0) throw new Error(`horizontal overflow ${overflow}px`);
        if (errors.length) throw new Error(`console errors: ${errors.join(' | ')}`);
        if (tool === 'srt-to-vtt' || tool === 'subtitle-timing-fixer') {
          await page.screenshot({ path: `${SCREENS}/${size.tag}-${lang ? 'zh' : 'en'}-${tool}-result.png`, fullPage: false });
        }
        passed++;
        console.log('PASS', label);
      } catch (e) {
        failed++;
        failures.push(`${label}: ${e.message}`);
        console.log('FAIL', label, e.message);
        await page.screenshot({ path: `${SCREENS}/fail-${size.tag}-${lang ? 'zh' : 'en'}-${tool}.png`, fullPage: true }).catch(() => {});
      }
      await page.close();
    }
    // multi-file convert (desktop + mobile) → ZIP
    {
      const page = await ctx.newPage();
      const label = `${size.tag} ${lang || '/en'} /srt-to-vtt/ (2 files → zip)`;
      try {
        await page.goto(`${BASE}${lang}/srt-to-vtt/`);
        await page.setInputFiles('[data-input]', [FX + 'basic.srt', FX + 'dot-decimal.srt']);
        await page.locator('[data-options] [data-run]').click();
        await page.waitForSelector('[data-result] [data-download-btn]');
        await expectDownload(page, '[data-result] [data-download-btn]', (name) => {
          if (!name.endsWith('.zip')) throw new Error(`name ${name}`);
        });
        passed++;
        console.log('PASS', label);
      } catch (e) {
        failed++;
        failures.push(`${label}: ${e.message}`);
        console.log('FAIL', label, e.message);
      }
      await page.close();
    }
    // YouTube auto-captions through the Cleaner with default options → one line per cue, first sentence kept
    {
      const page = await ctx.newPage();
      const label = `${size.tag} ${lang || '/en'} /subtitle-cleaner/ (YouTube auto-captions)`;
      try {
        await page.goto(`${BASE}${lang}/subtitle-cleaner/`);
        await page.setInputFiles('[data-input]', FX + 'youtube-rolling.vtt');
        await page.locator('[data-options] [data-run]').click();
        await page.waitForSelector('[data-result] [data-download-btn]');
        await page.screenshot({ path: `${SCREENS}/${size.tag}-${lang ? 'zh' : 'en'}-cleaner-youtube-result.png`, fullPage: false });
        const diffHead = await page.locator('[data-result] .diff-head span:nth-child(2)').first().textContent({ timeout: 3000 }).catch(() => null);
        if (diffHead === null) throw new Error('no change list'); if (diffHead.trim() !== '00:00:00.400 → 00:00:03.090') throw new Error(`VTT change list time ${diffHead}`);
        await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
          const out = buf.toString('utf8').replace(/\r\n/g, '\n');
          if (name !== 'youtube-rolling.cleaned.vtt') throw new Error(`name ${name}`);
          if (!out.startsWith('WEBVTT\nKind: captions\n')) throw new Error('header');
          if (!out.includes('00:00:00.400 --> 00:00:03.090 align:start position:0%\nhi everyone, welcome back to the channel\n')) throw new Error('first sentence missing');
          if (/<c>|<\d\d:\d\d/.test(out)) throw new Error('timing tags left');
          if ((out.match(/-->/g) || []).length !== 12) throw new Error(`cue count ${(out.match(/-->/g) || []).length}`);
        });
        passed++;
        console.log('PASS', label);
      } catch (e) {
        failed++;
        failures.push(`${label}: ${e.message}`);
        console.log('FAIL', label, e.message);
      }
      await page.close();
    }
    // YouTube auto-captions in the timing fixer → repeats merged first (12 cues), info panel shown, shift downloads clean VTT
    {
      const page = await ctx.newPage();
      const label = `${size.tag} ${lang || '/en'} /subtitle-timing-fixer/ (YouTube auto-captions)`;
      try {
        await page.goto(`${BASE}${lang}/subtitle-timing-fixer/`);
        await page.setInputFiles('[data-input]', FX + 'youtube-rolling.vtt');
        await page.waitForSelector('.diag .metric-value');
        const info = (await page.locator('[data-options] .panel-info strong').first().textContent()) || '';
        if (!(lang ? /YouTube/.test(info) && /重复/.test(info) : /YouTube auto-caption repeats/.test(info))) throw new Error(`info panel "${info}"`);
        const overlaps = await page.locator('.diag .metric-value').first().textContent();
        if (overlaps?.trim() !== '0') throw new Error(`overlaps after merge ${overlaps}`);
        passed++; console.log('PASS', label);
      } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
      await page.close();
    }
    // Desktop: after the run, the result's main action (download / copy report) is on screen without scrolling.
    if (size.tag === 'desktop') {
      for (const [tool, file, run] of [['srt-to-vtt', 'basic.srt'], ['vtt-to-srt', 'lesson.vtt'], ['subtitle-timing-fixer', 'overlaps.srt', '[data-options] .options-actions .btn-primary'], ['subtitle-cleaner', 'dirty.srt', '[data-options] [data-run]'], ['shorts-caption-reflow', 'shorts.srt', '[data-options] [data-run]'], ['subtitle-line-checker', 'long-lines.srt']]) {
        const label = `${size.tag} ${lang || '/en'} /${tool}/ result action above the fold`;
        const page = await ctx.newPage();
        try {
          await page.goto(`${BASE}${lang}/${tool}/`);
          await page.setInputFiles('[data-input]', FX + file);
          if (run) { await page.waitForTimeout(400); await page.locator(run).first().click(); }
          await page.waitForSelector('[data-result] .result-actions .btn-primary');
          await page.waitForTimeout(300);
          const b = await page.evaluate(() => { const r = document.querySelector('[data-result] .result-actions .btn-primary').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
          if (b.top < 0 || b.bottom > b.vh) throw new Error(`action at ${Math.round(b.top)}–${Math.round(b.bottom)} of ${b.vh}`);
          passed++; console.log('PASS', label);
        } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
        await page.close();
      }
    }
    if (size.tag === 'mobile') {
      // Chapters on a phone: copy and download are both on screen after a run, without scrolling back.
      const label = `${size.tag} ${lang || '/en'} /youtube-chapters/ copy and download on screen`;
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}${lang}/youtube-chapters/`);
        await page.fill('#ch-input', '00:00 Intro\n00:10 One\n00:20 Two');
        await page.locator('[data-chapters] [data-run]').click();
        await page.waitForSelector('[data-result] .result-actions button');
        await page.waitForTimeout(500);
        const r = await page.evaluate(() => {
          const buttons = [...document.querySelectorAll('[data-result] .result-actions button')].map((el) => {
            const b = el.getBoundingClientRect();
            return { label: (el.textContent ?? '').trim(), top: b.top, bottom: b.bottom };
          });
          const bar = document.querySelector('[data-sticky]');
          return { buttons, vh: innerHeight, bar: !!bar && !bar.hidden };
        });
        if (r.buttons.length < 2) throw new Error(`only ${r.buttons.length} actions`);
        for (const b of r.buttons) {
          if (b.top < 0 || b.bottom > r.vh) throw new Error(`${b.label} at ${Math.round(b.top)}–${Math.round(b.bottom)} of ${r.vh}`);
        }
        if (!r.bar) throw new Error('no sticky action bar on a phone');
        // Scrolled away from the actions, the bar takes over: one download button stays in reach.
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(600);
        const s = await page.evaluate(() => {
          const bar = document.querySelector('[data-sticky]');
          const b = bar?.querySelector('button')?.getBoundingClientRect();
          return { hidden: bar?.hidden, redundant: bar?.classList.contains('is-redundant'), top: b?.top, bottom: b?.bottom, vh: innerHeight };
        });
        if (s.hidden || s.redundant) throw new Error(`sticky bar hidden=${s.hidden} redundant=${s.redundant}`);
        if (!(s.top >= 0 && s.bottom <= s.vh)) throw new Error(`sticky button at ${Math.round(s.top)}–${Math.round(s.bottom)} of ${s.vh}`);
        await expectDownload(page, '[data-result] [data-download-btn]', (name, buf) => {
          if (name !== 'subrick-chapters.txt') throw new Error(`sticky name ${name}`);
          if (buf.toString('utf8') !== '00:00 Intro\n00:10 One\n00:20 Two\n') throw new Error('sticky content');
        });
        passed++; console.log('PASS', label);
      } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
      await page.close();
    }
    if (size.tag === 'desktop') {
      // Chapters: the result's main action stays on screen after a run.
      {
        const label = `${size.tag} ${lang || '/en'} /youtube-chapters/ result action above the fold`;
        const page = await ctx.newPage();
        try {
          await page.goto(`${BASE}${lang}/youtube-chapters/`);
          await page.fill('#ch-input', '00:00 Intro\n00:10 One\n00:20 Two');
          await page.locator('[data-chapters] [data-run]').click();
          await page.waitForSelector('[data-result] .result-actions .btn-primary');
          await page.waitForTimeout(300);
          const b = await page.evaluate(() => { const r = document.querySelector('[data-result] .result-actions .btn-primary').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; });
          if (b.top < 0 || b.bottom > b.vh) throw new Error(`action at ${Math.round(b.top)}–${Math.round(b.bottom)} of ${b.vh}`);
          passed++; console.log('PASS', label);
        } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
        await page.close();
      }
      // Reflow from pasted text, and the chapters copy button.
      {
        const label = `${size.tag} ${lang || '/en'} /shorts-caption-reflow/ (pasted text) + /youtube-chapters/ (copy)`;
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        try {
          await page.goto(`${BASE}${lang}/shorts-caption-reflow/`);
          await page.locator('[data-paste] summary').click();
          await page.fill('#rf-paste', '1\n00:00:00,000 --> 00:00:03,000\nPaste this sentence into short captions and check every line before you download the file.\n');
          await page.locator('[data-paste-use]').click();
          await page.locator('[data-options] [data-run]').click();
          await page.waitForSelector('[data-result] [data-download-btn]');
          const rows = await page.locator('[data-result] .timing-table tbody tr').count();
          if (rows < 3) throw new Error(`pasted text gave ${rows} captions`);
          await page.goto(`${BASE}${lang}/youtube-chapters/`);
          await page.fill('#ch-input', '00:00 Intro\n00:10 One\n00:20 Two');
          await page.locator('[data-chapters] [data-run]').click();
          await page.waitForSelector('[data-result] [data-download-btn]');
          await page.locator('[data-result] .btn-tonal').first().click();
          const copied = await page.evaluate(() => navigator.clipboard.readText());
          if (copied.trim() !== '00:00 Intro\n00:10 One\n00:20 Two') throw new Error(`clipboard ${JSON.stringify(copied)}`);
          if (errors.length) throw new Error(`console errors: ${errors.join(' | ')}`);
          passed++; console.log('PASS', label);
        } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
        await page.close();
      }
    }
    // Tool search matches what the card shows: the Chinese chip is searchable on Chinese pages.
    {
      const label = `${size.tag} ${lang || '/en'} /tools/ search`;
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}${lang}/tools/`);
        await page.fill('#tool-filter', lang ? '简介' : 'description');
        const shown = await page.evaluate(() => [...document.querySelectorAll('[data-tool-card]:not([hidden])')].map((c) => c.getAttribute('href')));
        if (!shown.includes(`${lang}/youtube-chapters/`)) throw new Error(`chapters card not found: ${shown.join(', ')}`);
        passed++; console.log('PASS', label);
      } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
      await page.close();
    }
    // Missing URL: GitHub Pages serves the root 404.html; under /zh/ it must show the Chinese page.
    {
      const label = `${size.tag} ${lang || '/en'} 404`;
      const page = await ctx.newPage();
      try {
        const res = await page.goto(`${BASE}${lang}/no-such-page-xyz/`);
        if (res.status() !== 404) throw new Error(`status ${res.status()}`);
        await page.waitForFunction((zh) => document.documentElement.lang === (zh ? 'zh-Hans' : 'en') && getComputedStyle(document.documentElement).visibility !== 'hidden', !!lang, { timeout: 5000 });
        const r = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim(), tab: document.querySelector('.tabbar .tab span')?.textContent?.trim(), home: document.querySelector('.notfound .btn-primary')?.getAttribute('href') }));
        const want = lang ? { h1: '页面不存在', tab: '首页', home: '/zh/' } : { h1: 'Page not found', tab: 'Home', home: '/' };
        for (const k of Object.keys(want)) if (r[k] !== want[k]) throw new Error(`${k}: ${r[k]} ≠ ${want[k]}`);
        passed++; console.log('PASS', label);
      } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
      await page.close();
    }
    // Old short addresses: they exist now and land on the real tool page (GitHub Pages has no server redirect, so the
    // page itself answers 200 and moves the visitor on).
    {
      const label = `${size.tag} ${lang || '/en'} short addresses`;
      const page = await ctx.newPage();
      try {
        for (const [from, to] of [['/timing-fixer/', '/subtitle-timing-fixer/'], ['/line-checker/', '/subtitle-line-checker/']]) {
          const res = await page.goto(`${BASE}${lang}${from}?from=test`);
          if (res.status() !== 200) throw new Error(`${from} status ${res.status()}`);
          await page.waitForURL((u) => u.pathname === `${lang}${to}` && u.searchParams.get('from') === 'test', { timeout: 5000 });
          const r = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent?.trim() ?? '', lang: document.documentElement.lang, canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '' }));
          if (r.lang !== (lang ? 'zh-Hans' : 'en')) throw new Error(`${from} → ${r.lang}`);
          if (r.canonical !== `https://subrick.com${lang}${to}`) throw new Error(`${from} canonical ${r.canonical}`);
          if (!r.h1 || r.h1.length < 5) throw new Error(`${from} h1 "${r.h1}"`);
        }
        passed++; console.log('PASS', label);
      } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log('FAIL', label, e.message); }
      await page.close();
    }
    // Static screenshots: home + one tool page (idle)
    for (const p of ['/', '/srt-to-vtt/']) {
      const page = await ctx.newPage();
      await page.goto(`${BASE}${lang}${p}`);
      const name = `${size.tag}-${lang ? 'zh' : 'en'}-${p === '/' ? 'home' : 'srt-to-vtt'}`;
      await page.screenshot({ path: `${SCREENS}/${name}.png`, fullPage: false });
      await page.screenshot({ path: `${SCREENS}/${name}-full.png`, fullPage: true });
      await page.close();
    }
    await ctx.close();
  }
}
await browser.close();
server.close();
console.log(`\nSmoke: ${passed} passed, ${failed} failed`);
if (failures.length) console.log(failures.join('\n'));
process.exit(failed ? 1 : 0);
