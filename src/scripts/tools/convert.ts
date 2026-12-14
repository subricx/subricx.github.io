/** Every A → B converter page (SRT, VTT, SBV, ASS). Single file auto-converts; several files show a list, then convert together. */
import { strToU8, zipSync } from 'fflate';
import type { Format } from '../../lib/subtitle/types';
import type { FileResult } from '../../lib/subtitle/pipeline';
import { uniqueNames, zipName } from '../../lib/subtitle/files';
import { recommendConverter, toolById } from '../../lib/tools';
import { Workspace } from '../workspace';
import { runFiles } from '../runner';
import { announce, button, downloadFile, downloadZip, copyText, h, msgText, nextFrame, num, t, toast, PATHS, setLoading } from '../ui';
import { actionsBar, errorPanel, messages, progress, resultsTable, rowStatusOf, skeleton, summary, unsupportedNotes, warningsOf } from '../results';
import { codeView, tabs } from '../preview';

const root = document.querySelector<HTMLElement>('[data-workspace]')!;
const to = root.dataset.to as Format;
const from = (root.dataset.from || undefined) as Format | undefined;
const optionsEl = root.querySelector<HTMLElement>('[data-options]')!;
let abort: AbortController | null = null;
let runId = 0;

const ws = new Workspace(root, {
  multiple: true,
  onFiles(files) {
    ws.clearResult();
    if (files.length === 1) {
      optionsEl.hidden = true;
      convertSingle(files[0]);
    } else {
      renderMultiStart(files.length);
    }
  },
  onClear() {
    abort?.abort();
    runId++;
  },
});

function startOver() {
  ws.clear();
}

function renderMultiStart(n: number) {
  const go = button({ label: t('act.convertN', { count: n }), variant: 'primary', size: 'lg', icon: 'convert', onClick: () => convertMany() });
  go.dataset.run = '';
  optionsEl.replaceChildren(h('div', { class: 'actions-main' }, go));
  optionsEl.hidden = false;
}

async function convertSingle(file: File) {
  const id = ++runId;
  ws.setBusy(true);
  const stop = ws.readingIndicator(file);
  ws.showResult(skeleton());
  announce(t('proc.converting'));
  await nextFrame();
  const [r] = await runFiles([file], { kind: 'convert', from, to });
  stop();
  ws.setBusy(false);
  if (id !== runId || !r) return;
  if (r.ok) ws.setMeta(file, { cues: r.cueCount });
  renderSingle(r);
}

function renderSingle(r: FileResult) {
  if (!r.ok) {
    const detected = r.error?.code === 'err.mismatch' ? String(r.error.params?.detected ?? '') : '';
    // Point to the converter that does take this file, keeping the format the page was going to write
    // (a file already in that format gets no detour into a different target).
    const other = detected ? recommendConverter(detected as Format, to, root.dataset.tool) : null;
    const link = other ? { href: PATHS[other], label: t('err.mismatch.link', { name: toolById(other).chip }) } : undefined;
    ws.showResult(errorPanel(r, link), actionsBar(null, [button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: startOver })]));
    ws.setSticky(null);
    announce(r.error?.code === 'err.mismatch' ? t(`err.mismatch.${detected}`) : r.error?.code === 'err.already' ? msgText(r.error) : t('err.headline', { name: r.name }));
    ws.focusResult();
    return;
  }
  const warn = warningsOf(r);
  const head = t('res.converted', { count: r.cueCount }).replace(String(r.cueCount), num(r.cueCount));
  const sub = warn.length ? t('res.withWarnings', { count: warn.length }) : undefined;
  const dl = button({
    label: t('act.download', { name: r.outName! }),
    variant: 'primary',
    size: 'lg',
    icon: 'download',
    attrs: { 'data-download-btn': '' },
    onClick: () => {
      downloadFile(r.output!, r.outName!);
      toast(t('toast.downloaded', { name: r.outName! }), { label: t('toast.another'), onClick: startOver });
    },
  });
  const copy = button({ label: t('act.copy'), variant: 'tonal', icon: 'copy', onClick: async () => toast((await copyText(r.output!)) ? t('act.copied') : t('act.copyFailed')) });
  const again = button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: startOver });
  ws.showResult(
    summary(warn.length ? 'warning' : 'success', head, [
      { label: t('m.cues'), value: r.cueCount },
      { label: t('m.warnings'), value: warn.length },
    ], sub),
    // Download sits right under the numbers so it is on screen without scrolling on desktop too.
    actionsBar(dl, [copy, again]),
    messages(warn) ?? document.createTextNode(''),
    unsupportedNotes(r) ?? document.createTextNode(''),
    tabs([
      { id: 'output', label: t('pv.output'), render: () => codeView(r.output!) },
      { id: 'original', label: t('pv.original'), render: () => codeView(r.original!) },
    ]),
  );
  ws.setSticky(dl);
  announce(head);
  ws.focusResult();
}

async function convertMany() {
  const files = [...ws.files];
  const id = ++runId;
  abort = new AbortController();
  ws.setBusy(true);
  const btn = optionsEl.querySelector<HTMLButtonElement>('[data-run]');
  if (btn) setLoading(btn, true, t('proc.converting'));
  const table = resultsTable(files.map((f) => f.name));
  let done = 0;
  const prog = progress(files.length, () => abort?.abort());
  ws.showResult(prog.el, table.el);
  files.forEach((_, i) => table.setRow(i, i === 0 ? 'processing' : 'waiting'));
  const results = await runFiles(files, { kind: 'convert', from, to }, {
    worker: true,
    signal: abort.signal,
    onProgress(i, r) {
      if (id !== runId) return;
      done++;
      prog.update(done);
      table.setRow(i, rowStatusOf(r), r, r.ok ? () => downloadFile(r.output!, r.outName!) : undefined);
      if (i + 1 < files.length) table.setRow(i + 1, 'processing');
      if (r.ok) ws.meta.set(files[i], { cues: r.cueCount });
    },
  });
  if (id !== runId) return;
  ws.setBusy(false);
  if (btn) setLoading(btn, false);
  optionsEl.hidden = true;
  results.forEach((r, i) => {
    if (!r) table.setRow(i, 'cancelled');
  });
  renderMultiDone(results, table.el, abort.signal.aborted);
}

function renderMultiDone(results: (FileResult | null)[], tableEl: HTMLElement, cancelled: boolean) {
  const ok = results.filter((r): r is FileResult => !!r && r.ok);
  const failed = results.filter((r) => r && !r.ok).length;
  const total = results.length;
  const head = cancelled ? t('proc.cancelled', { done: ok.length + failed, total }) : t('res.convertedFiles', { done: ok.length, total });
  const status = ok.length === 0 ? 'error' : failed || cancelled ? 'warning' : 'success';
  const zip = button({
    label: t('act.downloadAll'),
    variant: 'primary',
    size: 'lg',
    icon: 'zip',
    attrs: { 'data-download-btn': '' },
    onClick: () => {
      const names = uniqueNames(ok.map((r) => r.outName!));
      const entries: Record<string, Uint8Array> = {};
      ok.forEach((r, i) => (entries[names[i]] = strToU8(r.output!)));
      const name = zipName(to);
      if (downloadZip(zip, () => zipSync(entries, { level: 6 }), name)) toast(t('toast.downloaded', { name }), { label: t('toast.another'), onClick: startOver });
    },
  });
  zip.disabled = ok.length === 0;
  const again = button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: startOver });
  ws.showResult(
    summary(status, head, [
      { label: t('m.files'), value: total },
      { label: t('m.done'), value: ok.length },
      { label: t('m.failed'), value: failed },
    ]),
    actionsBar(zip, [again]),
    tableEl,
  );
  ws.setSticky(ok.length ? zip : null);
  announce(head);
  ws.focusResult();
}
