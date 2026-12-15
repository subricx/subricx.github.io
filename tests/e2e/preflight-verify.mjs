// Extra verification for Subtitle Preflight (not part of the deploy gate):
// Chinese and English pages at 390, 540 and 1440, real upload / paste / process / download,
// covering VTT escaping, literal comparison text, <br>, UTF-16 without a BOM, rolling captions,
// reverse timecodes, CJK graphemes, overlaps and zero duration. Writes screenshots and a JSON
// summary (PREFLIGHT_OUT, default screens/preflight-verify/).
import { chromium } from 'playwright';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { serve } from './server.mjs';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');
const ROOT = new URL('../../dist/', import.meta.url).pathname;
const FX = new URL('../fixtures/', import.meta.url).pathname;
const OUT = process.env.PREFLIGHT_OUT || new URL('../../screens/preflight-verify/', import.meta.url).pathname;
const SHOTS = `${OUT}screens/`;
const FILES = `${OUT}files/`;
const PORT = 4345;
const BASE = `http://localhost:${PORT}`;
await mkdir(SHOTS, { recursive: true });
await mkdir(FILES, { recursive: true });
const saved = [];

const widths = [390, 540, 1440];
const langs = ['', '/zh'];
let passed = 0;
const failures = [];
const results = [];
const check = (label, ok, detail = '') => {
  if (ok) passed++;
  else {
    failures.push(`${label}${detail ? `: ${detail}` : ''}`);
    console.log('FAIL', label, detail);
  }
};

const time = (v) => {
  const m = /^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/.exec(v);
  if (!m) throw new Error(`bad timestamp ${v}`);
  return ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
};
/** Parse an SRT file the way a player would and return its cues. */
const parseSrt = (text) => text.trim().split(/\n{2,}/).map((block) => {
  const lines = block.split('\n');
  const m = /^(\S+) --> (\S+)$/.exec(lines[1] ?? '');
  if (!m) throw new Error(`bad cue block ${JSON.stringify(block.slice(0, 60))}`);
  return { start: time(m[1]), end: time(m[2]), text: lines.slice(2).join('\n') };
});
const parseVtt = (text) => {
  if (!text.startsWith('WEBVTT')) throw new Error('no WEBVTT header');
  return text.replace(/^WEBVTT[^\n]*\n/, '').trim().split(/\n{2,}/).filter(Boolean).map((block) => {
    const lines = block.split('\n');
    const timing = lines.findIndex((l) => l.includes('-->'));
    const m = /^(\S+) --> (\S+)/.exec(lines[timing] ?? '');
    if (!m) throw new Error(`bad vtt cue ${JSON.stringify(block.slice(0, 60))}`);
    return { start: time(m[1]), end: time(m[2]), text: lines.slice(timing + 1).join('\n') };
  });
};
const expectTimes = (cues, label) => {
  let prevEnd = -1;
  for (const c of cues) {
    check(`${label} cue has positive duration`, c.end > c.start, `${c.start}–${c.end}`);
    check(`${label} cues do not overlap`, c.start >= prevEnd, `${c.start} < ${prevEnd}`);
    prevEnd = c.end;
  }
};
const allText = (cues) => cues.map((c) => c.text).join('\n').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function download(page, label) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.locator('[data-result] [data-download-btn]').click()]);
  const text = await readFile(await dl.path(), 'utf8');
  const name = dl.suggestedFilename();
  if (label) {
    const file = `${FILES}${label}--${name}`;
    await writeFile(file, text);
    saved.push({ label, name, bytes: Buffer.byteLength(text), firstLine: text.split('\n')[0] });
  }
  return { name, text };
}

async function axe(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
    return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} ×${v.nodes.length}`);
  });
}

const server = await serve(ROOT, PORT);
const browser = await chromium.launch();
for (const width of widths) {
  for (const lang of langs) {
    const tag = `${width}${lang || '/en'}`;
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 600, hasTouch: width < 600, acceptDownloads: true });
    await ctx.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const row = { tag, checks: 0 };
    const startPassed = passed;

    try {
      // 1. A file with every shape the brief names (tag, spaces, fragments, zero duration, CJK, emoji, <br>, comparison text).
      await page.goto(`${BASE}${lang}/subtitle-preflight/`);
      await page.setInputFiles('[data-input]', FX + 'preflight.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      check(`${tag} idle has no horizontal overflow`, (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
      check(`${tag} result has no horizontal overflow`, (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
      const dl = await download(page, `${width}-${lang ? 'zh' : 'en'}`);
      const cues = parseSrt(dl.text);
      expectTimes(cues, `${tag} preflight.srt`);
      const text = allText(cues);
      check(`${tag} output name`, dl.name === 'preflight.preflight.srt', dl.name);
      check(`${tag} comparison text kept`, text.includes('a<b and c>d'));
      check(`${tag} <br> became a line break`, text.includes('a line break') && text.includes('is not lost') && !/<br/i.test(dl.text));
      check(`${tag} tags removed`, !/<font/i.test(dl.text));
      check(`${tag} spaces tidied`, !/ {2,}/.test(dl.text));
      check(`${tag} CJK and emoji kept`, text.includes('我们今天') && text.includes('👨‍👩‍👧‍👦'));
      check(`${tag} fragments kept`, text.includes('and this fragment') && text.includes('continues right after it'));
      check(`${tag} zero duration repaired`, !cues.some((c) => c.end === c.start));
      const zero = await page.locator('[data-result] .summary-error').count();
      check(`${tag} defaults report no error`, zero === 0);
      // The SRT holds `a<b and c>d`: the page must say what a player may do with it, with a way to VTT.
      const playerNote = page.locator('[data-player-note]');
      check(`${tag} SRT player note visible`, await playerNote.isVisible(), 'no [data-player-note]');
      const noteText = (await playerNote.textContent()) ?? '';
      check(`${tag} player note names the risk`, /player|播放器/i.test(noteText) && /VTT/.test(noteText), noteText.slice(0, 120));
      check(`${tag} player note links to the VTT converter`, (await playerNote.locator('a').getAttribute('href')) === `${lang}/srt-to-vtt/`);
      // The phone action bar fades in; measure it at rest (same rule as tests/e2e/a11y-check.mjs).
      await page.waitForTimeout(600);
      const serious = await axe(page);
      check(`${tag} axe serious/critical on result`, serious.length === 0, serious.join('; '));
      await page.screenshot({ path: `${SHOTS}${width}-${lang ? 'zh' : 'en'}-preflight-result.png`, fullPage: false });

      // 2. UTF-16 without a BOM.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'utf16le-nobom.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const u16 = await download(page, `${width}-${lang ? 'zh' : 'en'}-utf16`);
      check(`${tag} UTF-16 no BOM read`, u16.text.includes('UTF-16 无 BOM'), u16.text.slice(0, 60));
      check(`${tag} UTF-16 no BOM output is UTF-8`, u16.text.charCodeAt(0) !== 0xfeff);
      expectTimes(parseSrt(u16.text), `${tag} utf16`);

      // 3. YouTube rolling captions: merged, not doubled, no word-timing tags left.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'youtube-rolling.vtt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const roll = await download(page, `${width}-${lang ? 'zh' : 'en'}-rolling`);
      const rollCues = parseVtt(roll.text);
      expectTimes(rollCues, `${tag} rolling`);
      check(`${tag} rolling repeats merged`, !/<c>|<\d\d:\d\d/.test(roll.text), roll.text.slice(0, 80));
      check(`${tag} rolling sentence once`, allText(rollCues).split('hi everyone, welcome back to the channel').length - 1 === 1);

      // 4. WebVTT paste with bare &, <, > and -->.
      await page.reload();
      await page.locator('[data-paste] summary').click();
      await page.fill('#pf-paste', 'WEBVTT\n\n00:00:00.000 --> 00:00:04.000\nTom & Jerry say a < b and c > d, then use --> carefully.\n');
      await page.locator('[data-paste-use]').click();
      await page.waitForSelector('[data-result] [data-download-btn]');
      const vtt = await download(page, `${width}-${lang ? 'zh' : 'en'}-vtt-paste`);
      check(`${tag} VTT name`, vtt.name === 'pasted.preflight.vtt', vtt.name);
      check(`${tag} VTT amp escaped`, vtt.text.includes('Tom &amp; Jerry'));
      check(`${tag} VTT angle brackets escaped`, vtt.text.includes('a &lt; b') && vtt.text.includes('c &gt; d'));
      check(`${tag} VTT arrow escaped`, vtt.text.includes('--&gt;'));
      check(`${tag} VTT not double escaped`, !vtt.text.includes('&amp;amp;'));
      check(`${tag} VTT one cue`, parseVtt(vtt.text).length === 1);

      // 5. Reverse timecodes and overlaps repaired.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'overlaps.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const fixed = await download(page, `${width}-${lang ? 'zh' : 'en'}-overlaps`);
      expectTimes(parseSrt(fixed.text), `${tag} overlaps`);

      // 6. Shorts/CJK split with a grapheme-heavy line.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'shorts.srt');
      await page.locator('#pf-reflow').scrollIntoViewIfNeeded();
      await page.check('#pf-reflow', { force: true });
      await page.locator('[data-options] [data-run]').click();
      await page.waitForSelector('[data-result] [data-download-btn]');
      const split = await download(page, `${width}-${lang ? 'zh' : 'en'}-split`);
      const caps = parseSrt(split.text);
      expectTimes(caps, `${tag} split`);
      const capText = allText(caps).replace(/\s+/g, '');
      check(`${tag} split kept every word`, ['quick', 'brown', 'fox', 'lazy', 'dog', '电影', '吃饭'].every((w) => capText.includes(w)));
      check(`${tag} split made short captions`, caps.length >= 5, String(caps.length));
      check(`${tag} estimated label shown`, /估算|estimated/i.test(await page.locator('[data-result]').textContent()));

      // 7. Two speakers: SRT dialogue lines and VTT voices are never merged, and the name survives.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'preflight-speakers.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const spk = await download(page, `${width}-${lang ? 'zh' : 'en'}-speakers`);
      const spkCues = parseSrt(spk.text);
      check(`${tag} SRT dialogue lines kept apart`, spkCues.length === 2 && spkCues[0].text.trim() === '-Hello?' && spkCues[1].text.trim() === '-In a minute.', JSON.stringify(spkCues.map((c) => c.text)));
      check(`${tag} no fragment merge claimed for dialogue`, !/Merged 1 short fragment|合并 1 条碎片/.test(await page.locator('[data-result]').textContent()));

      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'preflight-speakers.vtt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const voices = await download(page, `${width}-${lang ? 'zh' : 'en'}-speakers-vtt`);
      const vc = parseVtt(voices.text);
      check(`${tag} VTT speakers kept apart`, vc.length === 2, String(vc.length));
      check(`${tag} VTT speaker names kept`, vc[0].text.trim().startsWith('<v Ann>') && vc[1].text.trim().startsWith('<v Bob>'), JSON.stringify(vc.map((c) => c.text)));

      // 8. A zero-length cue that shares its start with the next one: left as written, not stretched over it.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'zero-same-start.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const zs = await download(page, `${width}-${lang ? 'zh' : 'en'}-zero-same-start`);
      const zc = parseSrt(zs.text);
      check(`${tag} shared-start zero cue left as written`, zc[0].start === 1000 && zc[0].end === 1000, `${zc[0].start}–${zc[0].end}`);
      check(`${tag} next cue keeps its times`, zc[1].start === 1000 && zc[1].end === 3000, `${zc[1].start}–${zc[1].end}`);
      check(`${tag} zero-length cue reported as an error`, /显示时长|Display time/.test(await page.locator('[data-result]').textContent()));

      // 9. Auto reads the subtitle's own script, on either language page, and a hand-fixed
      //    setting is never taken back by a run, an input event or a new file.
      const runAuto = async (fx) => {
        await page.reload();
        await page.setInputFiles('[data-input]', FX + fx);
        await page.waitForSelector('[data-result] .summary');
        return {
          chars: await page.inputValue('#pf-chars'),
          lines: await page.inputValue('#pf-lines'),
          preset: await page.inputValue('#pf-preset'),
          cps: await page.inputValue('#pf-cps'),
          help: (await page.textContent('#pf-preset-help')) ?? '',
          suggestions: Number((await page.locator('[data-result] .metric').nth(2).locator('.metric-value').textContent()) ?? '0'),
          result: (await page.textContent('[data-result]')) ?? '',
        };
      };
      const en = await runAuto('preflight-en-34.srt');
      check(`${tag} auto keeps 34–39 char English at 42`, en.chars === '42' && en.lines === '2', `${en.chars}/${en.lines}`);
      check(`${tag} auto leaves English suggestions at zero`, en.suggestions === 0, String(en.suggestions));
      check(`${tag} auto stays selected after a run`, en.preset === 'auto' && en.cps === 'auto', `${en.preset}/${en.cps}`);
      check(`${tag} auto names the detected script`, /English|英语/.test(en.help) && /42/.test(en.help), en.help.slice(0, 120));

      const zh = await runAuto('preflight-zh.srt');
      check(`${tag} auto checks Chinese at 16 with its own CPS`, zh.chars === '16' && zh.lines === '2', `${zh.chars}/${zh.lines}`);
      check(`${tag} auto reports Chinese line and CPS findings`, zh.suggestions >= 2 && /16/.test(zh.result) && /9/.test(zh.result), String(zh.suggestions));
      check(`${tag} auto names Chinese`, /Chinese|中文/.test(zh.help), zh.help.slice(0, 120));

      const ja = await runAuto('preflight-ja.srt');
      check(`${tag} auto checks Japanese at 13 (kana outranks Han)`, ja.chars === '13', ja.chars);
      check(`${tag} auto names Japanese`, /Japanese|日语/.test(ja.help), ja.help.slice(0, 120));

      const ko = await runAuto('preflight-ko.srt');
      check(`${tag} auto checks Korean at 16`, ko.chars === '16', ko.chars);
      check(`${tag} auto names Korean`, /Korean|韩语/.test(ko.help), ko.help.slice(0, 120));

      const mix = await runAuto('preflight-mixed.srt');
      check(`${tag} mixed file shows its dominant width in the fields`, mix.chars === '42', mix.chars);
      check(`${tag} mixed file says each caption is read by its own text`, /混合|mixed/i.test(mix.help), mix.help.slice(0, 160));
      check(`${tag} mixed help lists the Japanese 13/4 too`, /13/.test(mix.help) && /日语|Japanese/.test(mix.help), mix.help.slice(0, 200));

      // One foreign word never becomes the file's ruler: 7 English cues keep 42/20 and only the Japanese
      // cue is read at 4 CPS.
      const one = await runAuto('pf-7en-1ja.srt');
      check(`${tag} one Japanese word keeps the English 42`, one.chars === '42', one.chars);
      check(`${tag} one Japanese word: 1 suggestion, not 7`, one.suggestions === 1, String(one.suggestions));
      check(`${tag} one Japanese word: the suggestion is the Japanese 4 CPS`, /上限 4|limit 4/.test(one.result), one.result.slice(0, 200));
      check(`${tag} one Japanese word: no line-width suggestion`, !/13 字|13 character/.test(one.result), one.result.slice(0, 200));

      const big = await runAuto('pf-60en-1ja.srt');
      check(`${tag} 60 English cues + one Japanese word: no suggestions`, big.suggestions === 0, String(big.suggestions));
      check(`${tag} 60 English cues + one Japanese word: never 120 suggestions`, !/120/.test(big.result), big.result.slice(0, 200));

      const bi = await runAuto('pf-bilingual.srt');
      check(`${tag} bilingual file: only its 5 Chinese lines are long`, bi.suggestions === 5, String(bi.suggestions));
      check(`${tag} bilingual file says it is mixed`, /混合|mixed/i.test(bi.help), bi.help.slice(0, 160));

      // A preset picked by hand stays picked: the next file must not be detected again.
      await page.selectOption('#pf-preset', 'en42');
      await page.selectOption('#pf-cps', 'en20');
      await page.setInputFiles('[data-input]', FX + 'preflight-zh.srt');
      await page.waitForSelector('[data-result] .summary');
      const manual = {
        chars: await page.inputValue('#pf-chars'),
        preset: await page.inputValue('#pf-preset'),
        suggestions: Number((await page.locator('[data-result] .metric').nth(2).locator('.metric-value').textContent()) ?? '0'),
      };
      check(`${tag} hand-picked 42/2 survives a new file`, manual.preset === 'en42' && manual.chars === '42', `${manual.preset}/${manual.chars}`);
      check(`${tag} hand-picked 42/2 stops the 16 suggestions`, manual.suggestions === 0, String(manual.suggestions));
      // The same hand-fixed 42/20 covers every cue of a mixed file, including its Chinese lines.
      await page.setInputFiles('[data-input]', FX + 'pf-bilingual.srt');
      await page.waitForSelector('[data-result] .summary');
      check(`${tag} hand-picked 42/20 leaves the bilingual file with 0`, Number((await page.locator('[data-result] .metric').nth(2).locator('.metric-value').textContent()) ?? '-1') === 0);

      // English fragments merge into one cue even when a Japanese word appears elsewhere in the file.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'pf-frag.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const fragPlain = await download(page, `${width}-${lang ? 'zh' : 'en'}-fragments`);
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'pf-frag-1ja.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const fragStray = await download(page, `${width}-${lang ? 'zh' : 'en'}-fragments-stray`);
      const plainFirst = parseSrt(fragPlain.text)[0].text.trim();
      const strayFirst = parseSrt(fragStray.text)[0].text.trim();
      check(`${tag} English fragments merge next to a Japanese cue`, strayFirst === 'This is the first half of one sentence.', strayFirst);
      check(`${tag} the merge is identical with and without the stray word`, strayFirst === plainFirst, `${plainFirst} | ${strayFirst}`);
      check(`${tag} the stray Japanese cue stays its own cue`, parseSrt(fragStray.text).length === 2, String(parseSrt(fragStray.text).length));

      // A typed number becomes Custom and is not reset by the next file either.
      await page.fill('#pf-chars', '10');
      check(`${tag} typing a number selects Custom`, (await page.inputValue('#pf-preset')) === 'custom', await page.inputValue('#pf-preset'));
      await page.setInputFiles('[data-input]', FX + 'preflight-en-34.srt');
      await page.waitForSelector('[data-result] .summary');
      check(`${tag} typed 10 survives a new file`, (await page.inputValue('#pf-chars')) === '10' && (await page.inputValue('#pf-preset')) === 'custom', `${await page.inputValue('#pf-preset')}/${await page.inputValue('#pf-chars')}`);
      check(`${tag} typed 10 reports the long English lines`, Number((await page.locator('[data-result] .metric').nth(2).locator('.metric-value').textContent()) ?? '0') > 0);

      // Back on Auto, a new input is read again from its own text.
      await page.selectOption('#pf-preset', 'auto');
      await page.selectOption('#pf-cps', 'auto');
      await page.setInputFiles('[data-input]', FX + 'preflight-zh.srt');
      await page.waitForSelector('[data-result] .summary');
      check(`${tag} Auto re-detects the new file`, (await page.inputValue('#pf-chars')) === '16', await page.inputValue('#pf-chars'));

      // 10. ANN:/BOB: labels are kept, and a literal <v Ann> in an SRT is counted, not denied.
      await page.reload();
      await page.setInputFiles('[data-input]', FX + 'preflight-names.srt');
      await page.waitForSelector('[data-result] [data-download-btn]');
      const names = await download(page, `${width}-${lang ? 'zh' : 'en'}-names`);
      const nameCues = parseSrt(names.text);
      check(`${tag} ANN:/BOB: cues stay apart`, nameCues.length === 2 && nameCues[0].text.trim() === 'ANN: Where are we going?' && nameCues[1].text.trim() === 'BOB: To the station.', JSON.stringify(nameCues.map((c) => c.text)));
      check(`${tag} ANN:/BOB: names kept`, names.text.includes('ANN:') && names.text.includes('BOB:'));

      await page.reload();
      await page.locator('[data-paste] summary').click();
      await page.fill('#pf-paste', '1\n00:00:01,000 --> 00:00:02,000\nUse <v Ann> for speakers\n');
      await page.locator('[data-paste-use]').click();
      await page.waitForSelector('[data-result] [data-download-btn]');
      const vttNote = page.locator('[data-vtt-tag-note]');
      check(`${tag} literal <v Ann> in an SRT is announced`, await vttNote.isVisible(), 'no [data-vtt-tag-note]');
      const vttNoteText = (await vttNote.textContent()) ?? '';
      check(`${tag} the notice names the removal`, /removed|删/.test(vttNoteText) && /<v Ann>/.test(vttNoteText), vttNoteText.slice(0, 120));
      check(`${tag} the notice does not promise every word`, !/no words|nothing was deleted|没有删字/.test(vttNoteText), vttNoteText.slice(0, 160));
      const tagged = await download(page, `${width}-${lang ? 'zh' : 'en'}-vtt-tag`);
      check(`${tag} SRT output drops the WebVTT tag`, !tagged.text.includes('<v Ann>') && tagged.text.includes('Use for speakers'), tagged.text.slice(0, 80));

      check(`${tag} no console errors`, errors.length === 0, errors.join(' | '));
    } catch (e) {
      check(`${tag} completed without exception`, false, e.message.split('\n')[0]);
      await page.screenshot({ path: `${SHOTS}${width}-${lang ? 'zh' : 'en'}-preflight-fail.png.ts`, fullPage: true }).catch(() => {});
    }
    row.checks = passed - startPassed;
    results.push(row);
    await ctx.close();
  }
}
await browser.close();
server.close();
const summary = { at: new Date().toISOString(), widths, langs, passed, failed: failures.length, failures, combos: results, downloads: saved };
await writeFile(`${OUT}preflight-verify.json`, JSON.stringify(summary, null, 2));
console.log(`Preflight verification: ${passed} passed, ${failures.length} failed`);
console.log(JSON.stringify(results));
if (failures.length) console.log(failures.join('\n'));
process.exit(failures.length ? 1 : 0);
