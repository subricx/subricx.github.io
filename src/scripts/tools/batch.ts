/** Batch Subtitle Processor: files → fixed pipeline (modal settings) → progress + cancel → results table → ZIP. */
import { strToU8, zipSync } from 'fflate';
import type { FileResult, Operation } from '../../lib/subtitle/pipeline';
import { uniqueNames, zipName } from '../../lib/subtitle/files';
import { parseOffset } from '../../lib/subtitle/time';
import { Workspace } from '../workspace';
import { runFiles } from '../runner';
import { announce, button, downloadFile, downloadZip, h, setLoading, t, toast } from '../ui';
import { actionsBar, progress, resultsTable, rowStatusOf, summary } from '../results';
import { SettingsModal, setFieldError } from '../modal';

const root = document.querySelector<HTMLElement>('[data-workspace]')!;
const optionsEl = root.querySelector<HTMLElement>('[data-options]')!;
const dialog = document.querySelector<HTMLDialogElement>('[data-modal="batch"]')!;
const $ = <T extends HTMLElement>(id: string) => dialog.querySelector<T>(`#${id}`)!;
const CLEAN_KEYS = ['collapseRolling', 'removeTags', 'extraSpaces', 'removeEmpty', 'removeDuplicates'] as const;
type CleanKey = (typeof CLEAN_KEYS)[number];

interface Settings {
  format: 'keep' | 'srt' | 'vtt' | 'sbv' | 'ass';
  shift: { on: boolean; dir: 1 | -1; amount: string };
  clean: { on: boolean } & Record<CleanKey, boolean>;
  renumber: boolean;
}
let settings: Settings = {
  format: 'keep',
  shift: { on: false, dir: 1, amount: '1.5' },
  clean: { on: true, collapseRolling: true, removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false },
  renumber: true,
};
let abort: AbortController | null = null;
let runId = 0;

const ws = new Workspace(root, {
  multiple: true,
  onFiles() {
    ws.clearResult();
    renderOptions();
  },
  onClear() {
    abort?.abort();
    runId++;
  },
});

function shiftMs(s: Settings): number {
  if (!s.shift.on) return 0;
  const v = parseOffset(s.shift.amount);
  return v === null ? 0 : Math.abs(v) * s.shift.dir * (v < 0 ? -1 : 1);
}

function pipelineSentence(s: Settings): string {
  const parts: string[] = [];
  const ms = shiftMs(s);
  if (ms) parts.push(t('bp.s.shift', { amount: `${ms > 0 ? '+' : '−'}${Math.abs(ms) / 1000} s` }));
  if (s.clean.on) {
    const list = CLEAN_KEYS.filter((k) => s.clean[k]).map((k) => t(`bp.s.${k === 'collapseRolling' ? 'rolling' : k === 'removeTags' ? 'tags' : k === 'extraSpaces' ? 'spaces' : k === 'removeEmpty' ? 'empty' : 'duplicates'}`));
    if (list.length) {
      const joined = list.length > 1 ? `${list.slice(0, -1).join(t('list.and'))} ${t('bp.s.and')} ${list[list.length - 1]}` : list[0];
      parts.push(t('bp.s.clean', { list: document.documentElement.lang.startsWith('zh') ? joined.replace(/ /g, '') : ` ${joined}`.replace(/^ /, '') }));
    }
  }
  if (s.renumber) parts.push(t('bp.s.renumber'));
  parts.push(s.format === 'keep' ? t('bp.s.keep') : t('bp.s.as', { fmt: s.format.toUpperCase() }));
  const sep = t('list.and');
  const text = parts.join(sep);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function renderOptions() {
  if (!ws.files.length) {
    optionsEl.hidden = true;
    return;
  }
  const n = ws.files.length;
  const go = button({ label: t('act.processN', { count: n }), variant: 'primary', size: 'lg', icon: 'batch', onClick: () => processAll(go) });
  const edit = button({ label: t('act.settings'), variant: 'secondary', icon: 'settings', onClick: () => modal.open() });
  optionsEl.replaceChildren(
    h('section', { class: 'settings-card', 'aria-labelledby': 'bp-title' },
      h('div', { class: 'diag-head' }, h('h2', { class: 'block-title', id: 'bp-title' }, t('bp.pipeline'))),
      h('p', { class: 'pipeline', 'data-pipeline': '' }, pipelineSentence(settings)),
      h('p', { class: 'field-help' }, t('bp.steps'))),
    h('div', { class: 'btn-row options-actions' }, go, edit),
  );
  optionsEl.hidden = false;
}

function toOp(s: Settings): Operation {
  return {
    kind: 'batch',
    format: s.format,
    shiftMs: shiftMs(s),
    clean: s.clean.on ? { collapseRolling: s.clean.collapseRolling, removeTags: s.clean.removeTags, extraSpaces: s.clean.extraSpaces, removeEmpty: s.clean.removeEmpty, removeDuplicates: s.clean.removeDuplicates } : null,
    renumber: s.renumber,
  };
}

async function processAll(btn: HTMLButtonElement) {
  const files = [...ws.files];
  const id = ++runId;
  abort = new AbortController();
  ws.setBusy(true);
  setLoading(btn, true, t('proc.processing'));
  const edit = optionsEl.querySelector<HTMLButtonElement>('.btn-secondary');
  if (edit) edit.disabled = true;
  const table = resultsTable(files.map((f) => f.name));
  const prog = progress(files.length, () => abort?.abort());
  ws.showResult(prog.el, table.el);
  table.setRow(0, 'processing');
  let done = 0;
  const results = await runFiles(files, toOp(settings), {
    worker: true,
    signal: abort.signal,
    onProgress(i, r) {
      if (id !== runId) return;
      done++;
      prog.update(done);
      table.setRow(i, rowStatusOf(r), r, r.ok ? () => downloadFile(r.output!, r.outName!) : undefined);
      if (i + 1 < files.length) table.setRow(i + 1, 'processing');
    },
  });
  if (id !== runId) return;
  ws.setBusy(false);
  setLoading(btn, false);
  optionsEl.hidden = true;
  results.forEach((r, i) => {
    if (!r) table.setRow(i, 'cancelled');
  });
  const ok = results.filter((r): r is FileResult => !!r && r.ok);
  const failed = results.filter((r) => r && !r.ok).length;
  const cancelled = abort.signal.aborted;
  const total = files.length;
  const head = cancelled
    ? t('proc.cancelled', { done: ok.length + failed, total })
    : failed
      ? t('res.batchDone', { done: ok.length, failed })
      : t('res.batchAllDone', { count: ok.length, done: ok.length });
  const zip = button({
    label: t('act.downloadAll'), variant: 'primary', size: 'lg', icon: 'zip', attrs: { 'data-download-btn': '' },
    onClick: () => {
      const names = uniqueNames(ok.map((r) => r.outName!));
      const entries: Record<string, Uint8Array> = {};
      ok.forEach((r, i) => (entries[names[i]] = strToU8(r.output!)));
      const name = zipName('batch');
      if (downloadZip(zip, () => zipSync(entries, { level: 6 }), name)) toast(t('toast.downloaded', { name }), { label: t('toast.another'), onClick: () => ws.clear() });
    },
  });
  zip.disabled = ok.length === 0;
  ws.showResult(
    summary(ok.length === 0 ? 'error' : failed || cancelled ? 'warning' : 'success', head, [
      { label: t('m.files'), value: total },
      { label: t('m.done'), value: ok.length },
      { label: t('m.failed'), value: failed },
    ], pipelineSentence(settings)),
    actionsBar(zip, [button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() })]),
    table.el,
  );
  ws.setSticky(ok.length ? zip : null);
  announce(head);
  ws.focusResult();
}

/* ---------- Settings modal ---------- */
const modal = new SettingsModal(dialog, {
  onOpen() {
    const s = settings;
    dialog.querySelector<HTMLInputElement>(`input[name="bp-format"][value="${s.format}"]`)!.checked = true;
    $<HTMLInputElement>('bp-shift-on').checked = s.shift.on;
    dialog.querySelector<HTMLInputElement>(`input[name="bp-dir"][value="${s.shift.dir}"]`)!.checked = true;
    $<HTMLInputElement>('bp-amount').value = s.shift.amount;
    $<HTMLInputElement>('bp-clean-on').checked = s.clean.on;
    for (const k of CLEAN_KEYS) $<HTMLInputElement>(`bp-${k}`).checked = s.clean[k];
    $<HTMLInputElement>('bp-renumber').checked = s.renumber;
    setFieldError($<HTMLInputElement>('bp-amount'), null);
  },
  onSave() {
    const amt = $<HTMLInputElement>('bp-amount');
    const shiftOn = $<HTMLInputElement>('bp-shift-on').checked;
    if (shiftOn && parseOffset(amt.value) === null) {
      setFieldError(amt, t('tf.amountErr'));
      modal.section('shift');
      amt.focus();
      return false;
    }
    setFieldError(amt, null);
    const clean = { on: $<HTMLInputElement>('bp-clean-on').checked } as Settings['clean'];
    for (const k of CLEAN_KEYS) clean[k] = $<HTMLInputElement>(`bp-${k}`).checked;
    settings = {
      format: (dialog.querySelector<HTMLInputElement>('input[name="bp-format"]:checked')?.value ?? 'keep') as Settings['format'],
      shift: { on: shiftOn, dir: dialog.querySelector<HTMLInputElement>('input[name="bp-dir"]:checked')?.value === '-1' ? -1 : 1, amount: amt.value.trim() },
      clean,
      renumber: $<HTMLInputElement>('bp-renumber').checked,
    };
    renderOptions();
    return true;
  },
});


