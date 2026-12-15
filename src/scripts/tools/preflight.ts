/** Subtitle Preflight: one file (or pasted text) → clean, retime, merge, check → download. */
import type { FileResult } from '../../lib/subtitle/pipeline';
import { LINE_PRESETS, type PreflightIssue, type PreflightOptions, type PreflightResult } from '../../lib/subtitle/preflight';
import type { SubtitleDoc } from '../../lib/subtitle/types';
import { formatTimeFor } from '../../lib/subtitle/time';
import { Workspace } from '../workspace';
import { runFiles } from '../runner';
import { announce, button, copyText, downloadFile, h, icon, nextFrame, num, scrollable, setLoading, t, toast, PATHS } from '../ui';
import { actionsBar, errorPanel, messages, optionsChangedBanner, skeleton, summary, warningsOf } from '../results';
import { codeView, tabs, timingTable, toggle } from '../preview';
import { pasteToFile } from '../paste';
import { setFieldError } from '../modal';

const root = document.querySelector<HTMLElement>('[data-workspace]')!;
const optionsEl = root.querySelector<HTMLElement>('[data-options]')!;
const runBtn = optionsEl.querySelector<HTMLButtonElement>('[data-run]')!;
const presetSel = optionsEl.querySelector<HTMLSelectElement>('#pf-preset')!;
const charsEl = optionsEl.querySelector<HTMLInputElement>('#pf-chars')!;
const linesEl = optionsEl.querySelector<HTMLInputElement>('#pf-lines')!;
const cpsSel = optionsEl.querySelector<HTMLSelectElement>('#pf-cps')!;
const cpsCustomEl = optionsEl.querySelector<HTMLInputElement>('#pf-cps-custom')!;
const gapEl = optionsEl.querySelector<HTMLInputElement>('#pf-gap')!;
const cleanEl = optionsEl.querySelector<HTMLInputElement>('#pf-clean')!;
const repairEl = optionsEl.querySelector<HTMLInputElement>('#pf-repair')!;
const mergeEl = optionsEl.querySelector<HTMLInputElement>('#pf-merge')!;
const reflowEl = optionsEl.querySelector<HTMLInputElement>('#pf-reflow')!;
const reflowOpts = optionsEl.querySelector<HTMLElement>('[data-reflow-opts]')!;
const reflowCustom = optionsEl.querySelector<HTMLElement>('[data-reflow-custom]')!;
const reflowWordsEl = optionsEl.querySelector<HTMLInputElement>('#pf-reflow-words')!;
const reflowCharsEl = optionsEl.querySelector<HTMLInputElement>('#pf-reflow-chars')!;
const paste = optionsEl.querySelector<HTMLDetailsElement>('[data-paste]');
const pasteArea = optionsEl.querySelector<HTMLTextAreaElement>('#pf-paste');
const pasteErr = optionsEl.querySelector<HTMLElement>('[data-paste-err]');

const CPS: Record<string, number> = { off: 0, en20: 20, en17: 17, zh9: 9, ko12: 12, ja4: 4 };
/** Line-length presets the page offers, by id (the source of each is in preflight.ts). */
const LINE: Record<string, { maxChars: number; maxLines: number }> = Object.fromEntries(
  LINE_PRESETS.map((p) => [p.id, p.limits]),
);
let lastKey = '';
let lastOptions: PreflightOptions | null = null;
let runId = 0;
/** What Auto chose for the file on screen, so the fields can show it. Null until a run under Auto. */
let detected: PreflightResult['auto'] = null;
/** The Auto reading of the result on screen, for wording that depends on whether the file is mixed. */
let lastAuto: PreflightResult['auto'] = null;
const presetHelp = document.getElementById('pf-preset-help');

const ws = new Workspace(root, {
  multiple: false,
  onFiles() {
    ws.clearResult();
    optionsEl.hidden = false;
    lastKey = '';
    // A new file is read again: Auto must follow its text, not the previous file's.
    detected = null;
    renderPresetHelp();
    if (paste) {
      paste.open = false;
      paste.hidden = true;
    }
    run();
  },
  onClear() {
    runId++;
    optionsEl.hidden = false;
    lastKey = '';
    detected = null;
    renderPresetHelp();
    if (paste) paste.hidden = false;
  },
});
// The settings are usable before a file is chosen; the run button opens the picker until then.
optionsEl.hidden = false;

optionsEl.querySelector('[data-paste-use]')?.addEventListener('click', () => {
  const f = pasteToFile(pasteArea?.value ?? '');
  if (pasteErr) pasteErr.hidden = !!f;
  if (f) ws.add([f]);
});

const reflowPreset = () =>
  optionsEl.querySelector<HTMLInputElement>('input[name="pf-reflow-preset"]:checked')?.value ?? '1-3';

/** Read the settings; null when a custom number is not usable. Fields that do not apply are ignored. */
function readOptions(): { options: PreflightOptions; key: string } | null {
  let ok = true;
  const lineAuto = presetSel.value === 'auto';
  const cpsAuto = cpsSel.value === 'auto';
  const int = (el: HTMLInputElement, min: number, max: number) => {
    const v = el.value.trim();
    const n = /^\d+$/.test(v) ? Number(v) : NaN;
    const bad = !Number.isFinite(n) || n < min || n > max;
    setFieldError(el, bad ? t('pf.numErr') : null);
    if (bad) ok = false;
    return n;
  };
  const maxChars = lineAuto ? 0 : int(charsEl, 1, 200);
  const maxLines = lineAuto ? 0 : int(linesEl, 1, 200);
  if (lineAuto) {
    setFieldError(charsEl, null);
    setFieldError(linesEl, null);
  }

  const cpsId = cpsSel.value;
  const cps = cpsId === 'custom' ? int(cpsCustomEl, 1, 60) : CPS[cpsId] ?? 0;
  const merge = mergeEl.checked;
  const gap = merge ? int(gapEl, 0, 5000) : 300;

  const split = reflowEl.checked;
  let reflow: PreflightOptions['reflow'] = null;
  if (split) {
    const p = reflowPreset();
    let maxWords = p === '1-3' ? 3 : 4;
    let wordsChars = 0;
    if (p === 'custom') {
      maxWords = int(reflowWordsEl, 1, 20);
      wordsChars = int(reflowCharsEl, 0, 200);
    } else {
      setFieldError(reflowWordsEl, null);
      setFieldError(reflowCharsEl, null);
    }
    reflow = { maxWords, maxChars: wordsChars, stripEndPunctuation: false };
  } else {
    setFieldError(reflowWordsEl, null);
    setFieldError(reflowCharsEl, null);
  }
  if (!ok) return null;
  const options: PreflightOptions = {
    clean: cleanEl.checked,
    // null means Auto: the run reads the subtitle's own script and picks the numbers (preflight.ts).
    limits: lineAuto ? null : { maxChars, maxLines },
    cps: cpsAuto ? null : cps,
    repairTiming: repairEl.checked,
    merge,
    mergeGapMs: gap,
    reflow,
  };
  return { options, key: JSON.stringify(options) };
}

function sync() {
  cpsCustomEl.closest<HTMLElement>('.field-wrap')!.hidden = cpsSel.value !== 'custom';
  gapEl.closest<HTMLElement>('.field-wrap')!.hidden = !mergeEl.checked;
  reflowOpts.hidden = !reflowEl.checked;
  reflowCustom.hidden = !reflowEl.checked || reflowPreset() !== 'custom';
  const read = readOptions();
  if (!read) return;
  renderPresetHelp();
  // A result made with other settings is stale: keep its download bar out of the way so the
  // settings and the run button are not covered on a phone.
  if (!lastKey || read.key !== lastKey) ws.setSticky(null);
  const slot = ws.result.querySelector('[data-stale]');
  if (slot && !ws.result.hidden) slot.replaceChildren(lastKey && read.key !== lastKey ? optionsChangedBanner(() => run()) : '');
}

/**
 * Show the preset whose numbers the fields hold, or Custom. Called when a number is edited, never when the
 * preset itself changes: the browser fires `input` before `change` on a <select>, so reading the numbers
 * here would reset the selection the user just made back to the old preset.
 */
function syncPreset() {
  const maxChars = Number(charsEl.value);
  const maxLines = Number(linesEl.value);
  const chosen = LINE[presetSel.value];
  if (chosen && chosen.maxChars === maxChars && chosen.maxLines === maxLines) return;
  presetSel.value = LINE_PRESETS.find((p) => p.limits.maxChars === maxChars && p.limits.maxLines === maxLines)?.id ?? 'custom';
}
charsEl.addEventListener('input', syncPreset);
charsEl.addEventListener('change', syncPreset);
linesEl.addEventListener('input', syncPreset);
linesEl.addEventListener('change', syncPreset);

presetSel.addEventListener('change', () => {
  // Picking Auto (again) is a request to follow the subtitle's text; picking a language fixes it.
  const p = LINE[presetSel.value];
  if (p) {
    charsEl.value = String(p.maxChars);
    linesEl.value = String(p.maxLines);
    setFieldError(charsEl, null);
    setFieldError(linesEl, null);
  }
  renderPresetHelp();
  sync();
});
optionsEl.addEventListener('change', sync);
optionsEl.addEventListener('input', sync);
sync();

/**
 * The help under the line preset says what Auto read and chose, so the choice is never silent.
 * It only ever describes the selects' current state; the fields themselves are never moved back
 * to Auto by an `input` event, so a number a user typed stays theirs.
 */
function renderPresetHelp() {
  if (!presetHelp) return;
  const lineAuto = presetSel.value === 'auto';
  const cpsAuto = cpsSel.value === 'auto';
  if (!lineAuto && !cpsAuto) {
    presetHelp.textContent = t('pf.presetFixed');
    return;
  }
  if (!detected) {
    presetHelp.textContent = t('pf.autoNote');
    return;
  }
  // A mixed file has no single language: say that each cue is read by its own text, and list the numbers
  // each script it holds is checked by, instead of naming one language for the whole file.
  if (detected.mixed) {
    const list = detected.present
      .map((p) => t('pf.perPairs', { script: t(`pf.script.${p.script}`), chars: p.limits.maxChars, cps: p.cpsLimit }))
      .join(t('pf.listSep'));
    presetHelp.textContent = t(lineAuto && cpsAuto ? 'pf.autoMixed' : lineAuto ? 'pf.autoMixedLine' : 'pf.autoMixedCps', { list });
    return;
  }
  const params = {
    script: t(`pf.script.${detected.script}`),
    chars: detected.limits.maxChars,
    lines: detected.limits.maxLines,
    cps: detected.cpsLimit,
  };
  presetHelp.textContent = t(lineAuto && cpsAuto ? 'pf.autoBoth' : lineAuto ? 'pf.autoLine' : 'pf.autoCps', params);
}
runBtn.addEventListener('click', () => (ws.files[0] ? run() : ws.pick()));

async function run() {
  const file = ws.files[0];
  if (!file) return;
  const read = readOptions();
  if (!read) return;
  const id = ++runId;
  ws.setBusy(true);
  setLoading(runBtn, true, t('pf.running'));
  ws.setSticky(null);
  ws.showResult(skeleton());
  announce(t('pf.running'));
  let r: FileResult | null | undefined;
  try {
    // Let the skeleton paint. A backgrounded tab can stop animation frames, so a timer also releases it.
    await Promise.race([nextFrame(), new Promise<void>((resolve) => window.setTimeout(resolve, 60))]);
    [r] = await runFiles([file], { kind: 'preflight', options: read.options });
  } finally {
    ws.setBusy(false);
    setLoading(runBtn, false);
  }
  if (id !== runId || !r) return;
  lastKey = read.key;
  // Auto resolved inside the run: show the numbers it chose in the fields and in the summary.
  const auto = r.ok ? r.preflight?.auto ?? null : null;
  detected = auto;
  lastAuto = auto;
  if (auto && read.options.limits === null) {
    charsEl.value = String(auto.limits.maxChars);
    linesEl.value = String(auto.limits.maxLines);
  }
  lastOptions = auto ? { ...read.options, limits: auto.limits, cps: auto.cpsLimit } : read.options;
  if (r.ok) ws.setMeta(file, { cues: r.preflight!.finalCues.length });
  render(r);
  // After the result exists: a stale-settings banner (and the run button the phone layout hides behind it)
  // is computed against the result now on screen, not the one the run replaced.
  sync();
}

const issueText = (i: PreflightIssue) => t(i.code === 'pf.cps' ? 'pf.cpsIssue' : i.code, i.params);

function issueSection(title: string, items: PreflightIssue[], tone: 'error' | 'suggestion', checked: PreflightResultCues, reveal: (src: number) => void): HTMLElement | null {
  if (!items.length) return null;
  const list = h('ul', { class: 'issues' });
  let showAll = false;
  const draw = () => {
    const shown = showAll ? items : items.slice(0, 6);
    list.replaceChildren(
      ...shown.map((is) => {
        const cue = checked(is.cue);
        return h('li', { class: 'issue' },
          h('span', { class: `status-ic st-${tone === 'error' ? 'error' : 'warning'}` }, icon(tone === 'error' ? 'error' : 'warning', 18)),
          h('span', { class: 'issue-where mono' }, t('pf.issueWhere', { n: is.cue + 1, time: cue ? formatTimeFor(cue.start, cue.format) : '' })),
          h('span', { class: 'issue-msg' }, issueText(is)),
          h('button', { type: 'button', class: 'btn btn-text btn-sm', onclick: () => reveal(cue?.src ?? 0) }, t('act.showInPreview')));
      }),
    );
    if (items.length > 6 && !showAll) {
      list.append(h('li', { class: 'issue-more' }, button({ label: t('act.showAll', { count: items.length }), variant: 'text', size: 'sm', onClick: () => { showAll = true; draw(); } })));
    }
  };
  draw();
  return h('div', {}, h('h3', { class: 'pf-h3' }, title), list);
}

type PreflightResultCues = (i: number) => ({ start: number; src: number; format: string } | null);

function render(r: FileResult) {
  if (!r.ok || !r.preflight) {
    ws.showResult(errorPanel(r), actionsBar(null, [button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() })]));
    ws.focusResult();
    return;
  }
  const pf = r.preflight;
  const original = r.doc!;
  const format = pf.format;
  const errors = pf.issues.filter((i) => i.severity === 'error');
  const suggestions = pf.issues.filter((i) => i.severity === 'suggestion');
  const status = errors.length ? 'error' : suggestions.length ? 'warning' : 'success';
  const headline = errors.length
    ? t('pf.headline.errors', { count: errors.length })
    : suggestions.length
      ? t('pf.headline.suggestions', { count: suggestions.length })
      : t('pf.headline.clear');
  const sub = [
    pf.reflow
      ? t('pf.subSplit', { cuesIn: pf.stats.cuesIn, captions: pf.stats.cuesOut })
      : t('pf.sub', { cuesIn: pf.stats.cuesIn, cuesOut: pf.stats.cuesOut }),
  ];
  if (lastOptions?.cps) {
    if (!pf.stats.cpsOver) sub.push(t('pf.subCps', { value: pf.stats.cpsMax }));
    // A mixed file under Auto has no single limit: every cue was read against its own script's ceiling.
    else if (lastAuto?.mixed) sub.push(t('pf.subCpsOverMixed', { count: pf.stats.cpsOver }));
    else sub.push(t('pf.subCpsOver', { count: pf.stats.cpsOver, limit: lastOptions.cps }));
  }

  const download = button({
    label: t('act.download', { name: r.outName! }), variant: 'primary', size: 'lg', icon: 'download', attrs: { 'data-download-btn': '' },
    onClick: () => {
      downloadFile(r.output!, r.outName!);
      toast(t('toast.downloaded', { name: r.outName! }), { label: t('toast.another'), onClick: () => ws.clear() });
    },
  });
  const copy = button({
    label: t('act.copy'), variant: 'tonal', icon: 'copy',
    onClick: async () => toast((await copyText(r.output!)) ? t('act.copied') : t('act.copyFailed')),
  });
  const again = button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() });

  const sum = summary(status, headline, [
    { label: t('m.cues'), value: pf.stats.cuesOut },
    { label: t('m.errors'), value: errors.length },
    { label: t('m.suggestions'), value: suggestions.length },
    { label: t('pf.changesTitle'), value: pf.stats.changes },
  ], sub.join(' · '));
  sum.querySelector('.metrics')?.classList.add('metrics-4');

  const view = diffView(original, pf, format);
  const notes = pf.notes.map((m) => ({ status: 'info' as const, text: m.code === 'note.rolling' ? t('note.rolling', m.params) : t(m.code, m.params) }));
  const changes = h('div', {},
    h('h3', { class: 'pf-h3' }, t('pf.changesTitle')),
    notes.length
      ? h('ul', { class: 'msgs' }, ...notes.map((n) => h('li', { class: 'msg msg-info' }, h('span', { class: 'status-ic st-info' }, icon('info', 20)), h('span', {}, n.text))))
      : h('p', { class: 'empty-note' }, t('pf.changesNone')),
  );

  const checked = (i: number) => {
    const c = pf.checkedCues[i];
    return c ? { start: c.start, src: c.src, format } : null;
  };
  const errorList = issueSection(t('pf.errorsTitle'), errors, 'error', checked, view.reveal);
  const suggestionList = issueSection(t('pf.suggestionsTitle'), suggestions, 'suggestion', checked, view.reveal);

  // SRT cannot escape `<` or `-->`: the text is in the file exactly as written, and some players still
  // read those characters as a tag or a timing line. Say so on the page, with a way to get VTT output.
  const playerNote = pf.playerRisks.length
    ? h('div', { class: 'panel panel-warning', role: 'note', 'data-player-note': '' },
      h('span', { class: 'status-ic st-warning' }, icon('warning', 20)),
      h('div', { class: 'panel-body' },
        h('strong', {}, t('pf.warn.srtTagTitle', { count: pf.playerRisks.length })),
        h('p', {}, t('pf.warn.srtTagBody')),
        h('p', {}, h('a', { href: PATHS['srt-to-vtt'] ?? '/srt-to-vtt/' }, t('pf.warn.srtTagLink')))))
    : null;

  // `<v Ann>` / `<lang>` / `<c.x>` in an SRT source: the clean step removed them as tags, so the name
  // inside is gone from the written file. Counted and said on the page; not claimed as "no words lost".
  const vttTagNote = pf.srtVttTagCues.length
    ? h('div', { class: 'panel panel-warning', role: 'note', 'data-vtt-tag-note': '' },
      h('span', { class: 'status-ic st-warning' }, icon('warning', 20)),
      h('div', { class: 'panel-body' },
        h('strong', {}, t('pf.warn.vttTagTitle', { count: pf.srtVttTagCues.length })),
        h('p', {}, t('pf.warn.vttTagBody')),
        h('p', {}, h('a', { href: PATHS['srt-to-vtt'] ?? '/srt-to-vtt/' }, t('pf.warn.srtTagLink')))))
    : null;

  const tabDefs = [
    { id: 'diff', label: t('pf.pv.beforeAfter'), render: () => view.el },
    { id: 'output', label: t('pv.output'), render: () => codeView(r.output!) },
    { id: 'original', label: t('pv.original'), render: () => codeView(r.original!) },
  ];
  if (pf.reflow) tabDefs.push({ id: 'captions', label: t('pf.pv.captions'), render: () => h('div', {}, h('p', { class: 'empty-note' }, t('pf.estimated')), timingTable(pf.doc)) });

  ws.showResult(
    h('div', { 'data-stale': '' }),
    sum,
    actionsBar(download, [copy, again]),
    messages(warningsOf(r)) ?? '',
    playerNote ?? '',
    vttTagNote ?? '',
    pf.reflow ? messages([{ status: 'info', text: t('pf.splitNote') }]) ?? '' : '',
    errorList ?? '',
    suggestionList ?? '',
    changes,
    tabs(tabDefs, 'diff'),
  );
  ws.setSticky(download);
  announce(headline);
  ws.focusResult();
}

/** Per-cue before/after: one row for every checked cue, plus a row for each cue the clean removed. */
function diffView(original: SubtitleDoc, pf: PreflightResult, format: string): { el: HTMLElement; reveal: (src: number) => void } {
  interface Row { start: number; node: HTMLElement; changed: boolean }
  const rows: Row[] = [];
  for (const c of pf.checkedCues) {
    const before = original.cues.slice(c.src, c.srcEnd + 1);
    if (!before.length) continue;
    const beforeText = before.map((x) => x.text).join('\n');
    const beforeStart = before[0].start;
    const beforeEnd = before[before.length - 1].end;
    const merged = c.srcEnd > c.src;
    const changed = merged || beforeText !== c.text || beforeStart !== c.start || beforeEnd !== c.end;
    const head = h('div', { class: 'diff-head mono' },
      h('span', {}, merged ? `#${c.src + 1}–#${c.srcEnd + 1}` : `#${c.src + 1}`),
      h('span', {}, t('pf.was') + ` ${formatTimeFor(beforeStart, format)} → ${formatTimeFor(beforeEnd, format)}`),
      h('span', {}, t('pf.after') + ` ${formatTimeFor(c.start, format)} → ${formatTimeFor(c.end, format)}`));
    const body = changed
      ? h('div', {},
        h('del', { class: 'diff-del' }, beforeText),
        h('ins', { class: 'diff-add' }, c.text),
        merged ? h('div', { class: 'diff-reason' }, t('pf.mergedFrom', { first: c.src + 1, last: c.srcEnd + 1 })) : null)
      : h('div', { class: 'diff-same' }, c.text);
    rows.push({
      start: beforeStart,
      changed,
      node: h('li', { class: `diff-item${changed ? ' is-changed' : ''}`, id: `pf-src-${c.src}`, tabindex: -1 }, head, body),
    });
  }
  for (const gone of pf.removed) {
    const c = original.cues[gone.src];
    if (!c) continue;
    rows.push({
      start: c.start,
      changed: true,
      node: h('li', { class: 'diff-item is-changed', id: `pf-src-${gone.src}`, tabindex: -1 },
        h('div', { class: 'diff-head mono' }, h('span', {}, `#${gone.src + 1}`), h('span', {}, formatTimeFor(c.start, format))),
        h('div', {}, h('del', { class: 'diff-del' }, c.text), h('div', { class: 'diff-reason' }, t('pf.removed', { reason: gone.reason === 'rolling' ? t('pf.reason.rolling') : t('pf.reason.empty') })))),
    });
  }
  rows.sort((a, b) => a.start - b.start);
  const list = h('ol', { class: 'diff-list' });
  const empty = h('p', { class: 'empty-note' }, t('pf.noChanges'));
  const moreWrap = h('div', {});
  let changedOnly = true;
  let limit = 200;
  const draw = () => {
    const shown = rows.filter((row) => !changedOnly || row.changed);
    list.replaceChildren(...shown.slice(0, limit).map((row) => row.node));
    empty.hidden = shown.length > 0;
    moreWrap.replaceChildren();
    if (shown.length > limit) {
      moreWrap.append(button({ label: t('pv.showAllCues', { count: num(shown.length) as unknown as number }), variant: 'text', onClick: () => { limit = Infinity; draw(); } }));
    }
  };
  draw();
  const el = h('div', { class: 'diff' }, toggle(t('pv.changedOnly'), true, (v) => { changedOnly = v; draw(); }), scrollable(h('div', { class: 'scroll-y' }, list, empty), t('pv.regionChanges')), moreWrap);
  return {
    el,
    reveal(src) {
      let node = document.getElementById(`pf-src-${src}`);
      if (!node) {
        limit = Infinity;
        changedOnly = false;
        draw();
        node = document.getElementById(`pf-src-${src}`);
      }
      if (!node) return;
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      node.classList.add('flash');
      node.focus({ preventScroll: true });
      window.setTimeout(() => node!.classList.remove('flash'), 1600);
    },
  };
}
