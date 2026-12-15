/** Subtitle Timing Fixer: diagnosis → settings (modal) → apply → timing table → download. */
import type { SubtitleDoc } from '../../lib/subtitle/types';
import type { FileResult } from '../../lib/subtitle/pipeline';
import { diagnoseTiming, DEFAULT_GAP_MS, DEFAULT_MAX_MS, DEFAULT_MIN_MS, type TimingChanges, type TimingOptions } from '../../lib/subtitle/timing';
import { formatTimeFor, parseOffset } from '../../lib/subtitle/time';
import { Workspace } from '../workspace';
import { runFiles } from '../runner';
import { announce, button, copyText, downloadFile, h, icon, nextFrame, num, setLoading, t, toast } from '../ui';
import { actionsBar, errorPanel, messages, optionsChangedBanner, skeleton, summary, unsupportedNotes, warningsOf, type Status } from '../results';
import { codeView, tabs, timingTable } from '../preview';
import { SettingsModal, setFieldError } from '../modal';

const root = document.querySelector<HTMLElement>('[data-workspace]')!;
const optionsEl = root.querySelector<HTMLElement>('[data-options]')!;
const dialog = document.querySelector<HTMLDialogElement>('[data-modal="timing"]')!;
const $ = <T extends HTMLElement>(id: string) => dialog.querySelector<T>(`#${id}`)!;

interface Settings {
  shift: { on: boolean; dir: 1 | -1; amount: string };
  invalid: { on: boolean };
  overlaps: { on: boolean; gap: number };
  duration: { on: boolean; min: number; max: number };
}
let settings: Settings = {
  shift: { on: false, dir: 1, amount: '1.5' },
  invalid: { on: true },
  overlaps: { on: true, gap: DEFAULT_GAP_MS },
  duration: { on: false, min: DEFAULT_MIN_MS, max: DEFAULT_MAX_MS },
};
let userSaved = false;
let doc: SubtitleDoc | null = null;
let inspected: FileResult | null = null;
let current: File | null = null;
let lastRunKey = '';
let runId = 0;

const ws = new Workspace(root, {
  multiple: false,
  onFiles(files) {
    ws.clearResult();
    inspect(files[0]);
  },
  onClear() {
    doc = null;
    inspected = null;
    current = null;
    runId++;
  },
});

const key = (s: Settings) => JSON.stringify(s);

function toOptions(s: Settings): TimingOptions {
  const off = s.shift.on ? parseOffset(s.shift.amount) : null;
  return {
    shiftMs: off ? Math.abs(off) * s.shift.dir * (off < 0 ? -1 : 1) : 0,
    fixInvalid: s.invalid.on,
    fixOverlaps: s.overlaps.on,
    gapMs: s.overlaps.gap,
    duration: s.duration.on ? { minMs: s.duration.min, maxMs: s.duration.max } : null,
  };
}

async function inspect(file: File) {
  const id = ++runId;
  current = file;
  ws.setBusy(true);
  const stop = ws.readingIndicator(file);
  optionsEl.hidden = false;
  optionsEl.replaceChildren(skeleton(2));
  await nextFrame();
  const [r] = await runFiles([file], { kind: 'inspect', collapseRolling: true });
  stop();
  ws.setBusy(false);
  if (id !== runId || !r) return;
  if (!r.ok) {
    optionsEl.hidden = true;
    ws.showResult(errorPanel(r), actionsBar(null, [button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() })]));
    ws.focusResult();
    return;
  }
  doc = r.doc!;
  inspected = r;
  ws.setMeta(file, { cues: doc.cues.length });
  const d = diagnoseTiming(doc, { minMs: settings.duration.min, maxMs: settings.duration.max });
  if (!userSaved) {
    settings.invalid.on = d.invalid.length > 0;
    settings.overlaps.on = d.overlaps.length > 0;
    settings.duration.on = d.tooShort.length + d.tooLong.length > 0;
  }
  renderOptions(r);
}

function renderOptions(r: FileResult | null = inspected) {
  if (!doc) return;
  const d = diagnoseTiming(doc, { minMs: settings.duration.min, maxMs: settings.duration.max });
  const total = d.overlaps.length + d.invalid.length + d.tooShort.length + d.tooLong.length;
  const tile = (label: string, n: number, bad: Status) =>
    h('div', { class: 'metric metric-status' }, h('span', { class: 'metric-label' }, h('span', { class: `status-ic st-${n ? bad : 'success'}` }, icon(n ? (bad === 'error' ? 'error' : 'warning') : 'success', 18)), label), h('span', { class: 'metric-value' }, num(n)));
  const diag = h('section', { class: 'diag', 'aria-labelledby': 'diag-title' },
    h('div', { class: 'diag-head' }, h('h2', { class: 'block-title', id: 'diag-title' }, t('tf.diagnosis')),
      h('span', { class: `status-chip tone-${total ? 'warning' : 'success'}` }, icon(total ? 'warning' : 'success', 16), total ? t('tf.problems', { count: total }) : t('tf.clean'))),
    h('div', { class: 'metrics metrics-4' }, tile(t('tf.overlaps'), d.overlaps.length, 'warning'), tile(t('tf.invalid'), d.invalid.length, 'error'), tile(t('tf.short'), d.tooShort.length, 'warning'), tile(t('tf.long'), d.tooLong.length, 'warning')));

  const s = settings;
  const amount = parseOffset(s.shift.amount);
  const rows: [string, string, boolean, string][] = [
    ['shift', t('tf.sec.shift'), s.shift.on, s.shift.on && amount !== null ? `${s.shift.dir > 0 ? '+' : '−'}${formatSecs(Math.abs(amount))}` : t('tf.off')],
    ['invalid', t('tf.sec.invalid'), s.invalid.on, s.invalid.on ? t('tf.on') : t('tf.off')],
    ['overlaps', t('tf.sec.overlaps'), s.overlaps.on, s.overlaps.on ? `${t('tf.on')} · ${s.overlaps.gap} ms` : t('tf.off')],
    ['duration', t('tf.sec.duration'), s.duration.on, s.duration.on ? `${num(s.duration.min)}–${num(s.duration.max)} ms` : t('tf.off')],
  ];
  const list = h('ul', { class: 'setting-list' }, ...rows.map(([id, label, on, val]) =>
    h('li', {}, h('button', { type: 'button', class: 'setting-row', onclick: () => modal.open(id) },
      h('span', { class: 'setting-label' }, label), h('span', { class: `setting-val${on ? '' : ' is-off'}` }, val), icon('chevronRight', 20)))));
  const anyOn = s.shift.on || s.invalid.on || s.overlaps.on || s.duration.on;
  const apply = button({ label: t('act.applyFixes'), variant: 'primary', size: 'lg', icon: 'timing', onClick: () => applyFixes(apply) });
  apply.disabled = !anyOn;
  const edit = button({ label: t('act.settings'), variant: 'secondary', icon: 'settings', onClick: () => modal.open() });
  optionsEl.replaceChildren(
    diag,
    h('section', { class: 'settings-card', 'aria-labelledby': 'set-title' },
      h('div', { class: 'diag-head' }, h('h2', { class: 'block-title', id: 'set-title' }, t('tf.settingsTitle'))), list,
      anyOn ? null : h('p', { class: 'field-help' }, t('tf.summary.none'))),
    r ? messages(warningsOf(r)) ?? '' : '',
    r ? unsupportedNotes(r) ?? '' : '',
    h('div', { class: 'btn-row options-actions' }, apply, edit),
  );
  optionsEl.hidden = false;
  // Phones: before there is a result, Apply fixes rides the sticky bar above the tab bar, so it is never half-hidden
  // under the tab bar (where a tap lands on a tab and leaves the page).
  if (document.querySelector<HTMLElement>('[data-result]')?.hidden !== false) ws.setSticky(anyOn ? apply : null);
}

const formatSecs = (ms: number) => `${(ms / 1000).toString()} s`;

async function applyFixes(btn?: HTMLButtonElement) {
  if (!current || !doc) return;
  const id = ++runId;
  ws.setBusy(true);
  if (btn) setLoading(btn, true, t('proc.applying'));
  ws.showResult(skeleton());
  announce(t('proc.applying'));
  await nextFrame();
  const [r] = await runFiles([current], { kind: 'timing', options: toOptions(settings) });
  ws.setBusy(false);
  if (btn) setLoading(btn, false);
  if (id !== runId || !r) return;
  lastRunKey = key(settings);
  renderResult(r);
}

const CHANGE_KEYS: (keyof TimingChanges)[] = ['shifted', 'removedBeforeZero', 'clampedToZero', 'invalidFixed', 'invalidUnfixable', 'reordered', 'overlapsFixed', 'overlapsUnfixable', 'extended', 'trimmed'];

function renderResult(r: FileResult) {
  if (!r.ok) {
    ws.showResult(errorPanel(r));
    ws.focusResult();
    return;
  }
  const tm = r.timing!;
  const changedCues = tm.changed.filter((c) => c.start || c.end).length + tm.changes.removedBeforeZero;
  const items: { status: Status; text: string }[] = [];
  for (const k of CHANGE_KEYS) {
    const v = tm.changes[k];
    if (!v) continue;
    items.push({ status: k === 'overlapsUnfixable' || k === 'clampedToZero' || k === 'invalidUnfixable' ? 'warning' : 'success', text: k === 'reordered' ? t('tf.c.reordered') : t(`tf.c.${k}`, { count: v as number }) });
  }
  const warn = warningsOf(r);
  const headline = changedCues ? t('res.fixed', { count: changedCues }) : t('res.noChanges');
  const dl = button({
    label: t('act.download', { name: r.outName! }),
    variant: 'primary',
    size: 'lg',
    icon: 'download',
    attrs: { 'data-download-btn': '' },
    onClick: () => {
      downloadFile(r.output!, r.outName!);
      toast(t('toast.downloaded', { name: r.outName! }), { label: t('toast.another'), onClick: () => ws.clear() });
    },
  });
  const copy = button({ label: t('act.copy'), variant: 'tonal', icon: 'copy', onClick: async () => toast((await copyText(r.output!)) ? t('act.copied') : t('act.copyFailed')) });
  const again = button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() });
  ws.showResult(
    h('div', { 'data-stale': '' }),
    summary(warn.length || tm.changes.overlapsUnfixable || tm.changes.clampedToZero || tm.changes.invalidUnfixable ? 'warning' : 'success', headline, [
      { label: t('m.cues'), value: r.cueCount },
      { label: t('m.changes'), value: changedCues },
      { label: t('m.warnings'), value: warn.length + (tm.changes.overlapsUnfixable ? 1 : 0) + (tm.changes.clampedToZero ? 1 : 0) + (tm.changes.invalidUnfixable ? 1 : 0) },
    ]),
    actionsBar(dl, [copy, again]),
    messages([...warn, ...items]) ?? '',
    unsupportedNotes(r) ?? '',
    tabs([
      { id: 'output', label: t('pv.output'), render: () => timingTable(r.outDoc!, tm.changed, false) },
      { id: 'changes', label: t('pv.changes'), render: () => timingTable(r.outDoc!, tm.changed, true) },
      { id: 'original', label: t('pv.original'), render: () => codeView(r.original!) },
    ]),
  );
  ws.setSticky(dl);
  announce(headline);
  ws.focusResult();
}

function markStale() {
  const slot = ws.result.querySelector('[data-stale]');
  if (!slot || ws.result.hidden) return;
  slot.replaceChildren(key(settings) === lastRunKey ? '' : optionsChangedBanner(() => applyFixes()));
}

/* ---------- Settings modal ---------- */
const shiftOn = () => $<HTMLInputElement>('tf-shift-on');
const amountEl = () => $<HTMLInputElement>('tf-amount');
const preview = () => $<HTMLElement>('tf-shift-preview');

function updateShiftPreview() {
  const p = preview();
  const ms = parseOffset(amountEl().value);
  const dir = dialog.querySelector<HTMLInputElement>('input[name="tf-dir"]:checked')?.value === '-1' ? -1 : 1;
  if (!doc || !doc.cues.length || ms === null || !shiftOn().checked) {
    p.hidden = true;
    return;
  }
  const c = doc.cues[0];
  const delta = Math.abs(ms) * dir * (ms < 0 ? -1 : 1);
  p.textContent = t('tf.firstCue', { before: formatTimeFor(c.start, doc.format), after: formatTimeFor(Math.max(0, c.start + delta), doc.format) });
  p.hidden = false;
}

const intVal = (el: HTMLInputElement) => (/^\d+$/.test(el.value.trim()) ? Number(el.value.trim()) : NaN);

const modal = new SettingsModal(dialog, {
  onOpen() {
    const s = settings;
    shiftOn().checked = s.shift.on;
    dialog.querySelector<HTMLInputElement>(`input[name="tf-dir"][value="${s.shift.dir}"]`)!.checked = true;
    amountEl().value = s.shift.amount;
    $<HTMLInputElement>('tf-invalid-on').checked = s.invalid.on;
    $<HTMLInputElement>('tf-overlaps-on').checked = s.overlaps.on;
    $<HTMLInputElement>('tf-gap').value = String(s.overlaps.gap);
    $<HTMLInputElement>('tf-duration-on').checked = s.duration.on;
    $<HTMLInputElement>('tf-min').value = String(s.duration.min);
    $<HTMLInputElement>('tf-max').value = String(s.duration.max);
    dialog.querySelectorAll<HTMLInputElement>('input[aria-invalid="true"]').forEach((i) => setFieldError(i, null));
    updateShiftPreview();
  },
  onInput: updateShiftPreview,
  onSave() {
    let ok = true;
    const amt = amountEl();
    const shift = shiftOn().checked;
    if (shift && parseOffset(amt.value) === null) {
      setFieldError(amt, t('tf.amountErr'));
      ok = false;
    } else setFieldError(amt, null);
    const gapEl = $<HTMLInputElement>('tf-gap');
    const gap = intVal(gapEl);
    if (Number.isNaN(gap) || gap > 10000) {
      setFieldError(gapEl, t('tf.numErr'));
      ok = false;
    } else setFieldError(gapEl, null);
    const minEl = $<HTMLInputElement>('tf-min');
    const maxEl = $<HTMLInputElement>('tf-max');
    const min = intVal(minEl);
    const max = intVal(maxEl);
    if (Number.isNaN(min) || Number.isNaN(max) || min <= 0 || min >= max) {
      setFieldError(minEl, t('tf.rangeErr'));
      ok = false;
    } else setFieldError(minEl, null);
    if (!ok) {
      const bad = dialog.querySelector<HTMLInputElement>('input[aria-invalid="true"]');
      const panel = bad?.closest<HTMLElement>('[data-panel]');
      if (panel) modal.section(panel.dataset.panel!);
      bad?.focus();
      return false;
    }
    settings = {
      shift: { on: shift, dir: dialog.querySelector<HTMLInputElement>('input[name="tf-dir"]:checked')?.value === '-1' ? -1 : 1, amount: amt.value.trim() },
      invalid: { on: $<HTMLInputElement>('tf-invalid-on').checked },
      overlaps: { on: $<HTMLInputElement>('tf-overlaps-on').checked, gap },
      duration: { on: $<HTMLInputElement>('tf-duration-on').checked, min, max },
    };
    userSaved = true;
    renderOptions();
    markStale();
    return true;
  },
});
