/** Shorts Caption Reflow: file or pasted text → short captions → preview → download. */
import type { FileResult } from '../../lib/subtitle/pipeline';
import type { ReflowOptions } from '../../lib/subtitle/reflow';
import { Workspace } from '../workspace';
import { runFiles } from '../runner';
import { announce, button, copyText, downloadFile, h, nextFrame, setLoading, t, toast } from '../ui';
import { actionsBar, errorPanel, messages, optionsChangedBanner, skeleton, summary, warningsOf } from '../results';
import { codeView, tabs, timingTable } from '../preview';
import { pasteToFile } from '../paste';

const root = document.querySelector<HTMLElement>('[data-workspace]')!;
const optionsEl = root.querySelector<HTMLElement>('[data-options]')!;
const runBtn = optionsEl.querySelector<HTMLButtonElement>('[data-run]')!;
const customEl = optionsEl.querySelector<HTMLElement>('[data-custom]')!;
const wordsInput = optionsEl.querySelector<HTMLInputElement>('#rf-words')!;
const charsInput = optionsEl.querySelector<HTMLInputElement>('#rf-chars')!;
const customErr = optionsEl.querySelector<HTMLElement>('[data-custom-err]')!;
let lastKey = '';
let runId = 0;

const ws = new Workspace(root, {
  multiple: false,
  onFiles() {
    ws.clearResult();
    optionsEl.hidden = false;
    if (paste) { paste.open = false; paste.hidden = true; }
    sync();
  },
  onClear() {
    runId++;
    optionsEl.hidden = false;
    if (paste) paste.hidden = false;
  },
});
// The options and the button are usable before a file is chosen; the button opens the picker.
optionsEl.hidden = false;
const paste = optionsEl.querySelector<HTMLDetailsElement>('[data-paste]');
const pasteArea = optionsEl.querySelector<HTMLTextAreaElement>('#rf-paste');
const pasteErr = optionsEl.querySelector<HTMLElement>('[data-paste-err]');
optionsEl.querySelector('[data-paste-use]')?.addEventListener('click', () => {
  const f = pasteToFile(pasteArea?.value ?? '');
  if (pasteErr) pasteErr.hidden = !!f;
  if (f) ws.add([f]);
});

const presetInputs = [...optionsEl.querySelectorAll<HTMLInputElement>('input[name="rf-preset"]')];
const preset = () => presetInputs.find((r) => r.checked)?.value ?? '3-4';
const outFormat = (): 'srt' | 'vtt' =>
  optionsEl.querySelector<HTMLInputElement>('input[name="rf-format"]:checked')?.value === 'vtt' ? 'vtt' : 'srt';

/** Read the settings; null when a custom word or character limit is not a usable number. */
function readOptions(): { options: ReflowOptions; format: 'srt' | 'vtt' } | null {
  const p = preset();
  let maxWords = p === '1-3' ? 3 : 4;
  let maxChars = 0;
  if (p === 'custom') {
    const words = Number(wordsInput.value.trim());
    const chars = Number(charsInput.value.trim());
    const wordsOk = Number.isInteger(words) && words >= 1 && words <= 20;
    const charsOk = Number.isInteger(chars) && chars >= 0 && chars <= 200;
    customErr.textContent = !wordsOk ? t('rf.wordsErr') : !charsOk ? t('rf.charsErr') : '';
    customErr.hidden = wordsOk && charsOk;
    wordsInput.closest('.field-wrap')?.classList.toggle('has-error', !wordsOk);
    charsInput.closest('.field-wrap')?.classList.toggle('has-error', !charsOk);
    if (!wordsOk || !charsOk) return null;
    maxWords = words;
    maxChars = chars;
  } else {
    customErr.hidden = true;
    wordsInput.closest('.field-wrap')?.classList.remove('has-error');
    charsInput.closest('.field-wrap')?.classList.remove('has-error');
  }
  return {
    options: {
      maxWords,
      maxChars,
      stripEndPunctuation: optionsEl.querySelector<HTMLInputElement>('#rf-strip')!.checked,
    },
    format: outFormat(),
  };
}

/** Scrollable previews get a tab stop and a focus ring, so a keyboard reaches them. */
function focusable(el: HTMLElement, label: string): HTMLElement {
  el.querySelectorAll<HTMLElement>('.code, .table-wrap').forEach((box) => {
    box.tabIndex = 0;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', label);
  });
  return el;
}

const keyOf = (o: ReflowOptions, format: string) => JSON.stringify({ ...o, format });

function sync() {
  customEl.hidden = preset() !== 'custom';
  const key = readOptions();
  runBtn.disabled = !key;
  if (!key) return;
  const slot = ws.result.querySelector('[data-stale]');
  if (slot && !ws.result.hidden) slot.replaceChildren(keyOf(key.options, key.format) === lastKey ? '' : optionsChangedBanner(() => run()));
}
optionsEl.addEventListener('change', sync);
optionsEl.addEventListener('input', sync);
sync();
runBtn.addEventListener('click', () => (ws.files[0] ? run() : ws.pick()));

async function run() {
  const file = ws.files[0];
  if (!file) return;
  const read = readOptions();
  if (!read) return;
  const id = ++runId;
  ws.setBusy(true);
  setLoading(runBtn, true, t('rf.running'));
  ws.showResult(skeleton());
  announce(t('rf.running'));
  await nextFrame();
  const [r] = await runFiles([file], { kind: 'reflow', options: read.options, format: read.format });
  ws.setBusy(false);
  setLoading(runBtn, false);
  sync();
  if (id !== runId || !r) return;
  lastKey = keyOf(read.options, read.format);
  if (r.ok) ws.setMeta(file, { cues: r.cueCount });
  render(r);
}

function render(r: FileResult) {
  if (!r.ok) {
    ws.showResult(errorPanel(r), actionsBar(null, [button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() })]));
    ws.focusResult();
    return;
  }
  const before = r.doc!.cues.length;
  const headline = t('rf.headline', { count: r.cueCount, before });
  const dl = button({
    label: t('act.download', { name: r.outName! }), variant: 'primary', size: 'lg', icon: 'download', attrs: { 'data-download-btn': '' },
    onClick: () => {
      downloadFile(r.output!, r.outName!);
      toast(t('toast.downloaded', { name: r.outName! }), { label: t('toast.another'), onClick: () => ws.clear() });
    },
  });
  const copy = button({ label: t('act.copy'), variant: 'tonal', icon: 'copy', onClick: async () => toast((await copyText(r.output!)) ? t('act.copied') : t('act.copyFailed')) });
  const again = button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() });
  const notes = [...warningsOf(r), ...(r.reflow?.notes ?? []).map((m) => ({ status: 'info' as const, text: t(m.code, m.params) }))];
  ws.showResult(
    h('div', { 'data-stale': '' }),
    summary('success', headline, [{ label: t('m.cues'), value: r.cueCount }], t('rf.sumLine', { before, after: r.cueCount })),
    actionsBar(dl, [copy, again]),
    messages(notes) ?? '',
    tabs([
      { id: 'captions', label: t('rf.pv'), render: () => focusable(timingTable(r.outDoc!), t('rf.pv')) },
      { id: 'output', label: t('pv.output'), render: () => focusable(codeView(r.output!), t('pv.output')) },
      { id: 'original', label: t('rf.orig'), render: () => focusable(codeView(r.original!), t('rf.orig')) },
    ], 'captions'),
  );
  ws.setSticky(dl);
  announce(headline);
  ws.focusResult();
}
