/** Subtitle Cleaner: checklist → Clean → per-operation counts + diff → download. */
import type { FileResult } from '../../lib/subtitle/pipeline';
import type { CleanOptions } from '../../lib/subtitle/clean';
import { Workspace } from '../workspace';
import { runFiles } from '../runner';
import { announce, button, copyText, downloadFile, h, icon, nextFrame, setLoading, t, toast } from '../ui';
import { actionsBar, errorPanel, messages, optionsChangedBanner, skeleton, summary, warningsOf } from '../results';
import { codeView, diffView, tabs } from '../preview';

const root = document.querySelector<HTMLElement>('[data-workspace]')!;
const optionsEl = root.querySelector<HTMLElement>('[data-options]')!;
const runBtn = optionsEl.querySelector<HTMLButtonElement>('[data-run]')!;
const noneMsg = optionsEl.querySelector<HTMLElement>('[data-none]')!;
const KEYS: (keyof CleanOptions)[] = ['collapseRolling', 'removeTags', 'extraSpaces', 'removeEmpty', 'removeDuplicates', 'renumber'];
const COUNT_KEY: Record<keyof CleanOptions, string> = { collapseRolling: 'rolling', removeTags: 'tags', extraSpaces: 'spaces', removeEmpty: 'empty', removeDuplicates: 'duplicates', renumber: 'renumbered' };
let lastKey = '';
let runId = 0;

const ws = new Workspace(root, {
  multiple: false,
  onFiles() {
    ws.clearResult();
    optionsEl.hidden = false;
    sync();
    // Reading happens on Clean; show the cue count early for the file row.
  },
  onClear() {
    runId++;
  },
});

function read(): CleanOptions {
  const o = {} as CleanOptions;
  for (const k of KEYS) o[k] = optionsEl.querySelector<HTMLInputElement>(`[name="cl-${k}"]`)!.checked;
  return o;
}
const keyOf = (o: CleanOptions) => JSON.stringify(o);

function sync() {
  const o = read();
  const any = KEYS.some((k) => o[k]);
  runBtn.disabled = !any;
  noneMsg.hidden = any;
  const slot = ws.result.querySelector('[data-stale]');
  if (slot && !ws.result.hidden) slot.replaceChildren(keyOf(o) === lastKey ? '' : optionsChangedBanner(() => run()));
}
optionsEl.addEventListener('change', sync);
runBtn.addEventListener('click', () => run());

async function run() {
  const file = ws.files[0];
  if (!file) return;
  const opts = read();
  const id = ++runId;
  ws.setBusy(true);
  setLoading(runBtn, true, t('proc.cleaning'));
  ws.showResult(skeleton());
  announce(t('proc.cleaning'));
  await nextFrame();
  const [r] = await runFiles([file], { kind: 'clean', options: opts });
  ws.setBusy(false);
  setLoading(runBtn, false);
  sync();
  if (id !== runId || !r) return;
  lastKey = keyOf(opts);
  if (r.ok) ws.setMeta(file, { cues: r.doc!.cues.length });
  render(r, opts);
}

function render(r: FileResult, opts: CleanOptions) {
  if (!r.ok) {
    ws.showResult(errorPanel(r), actionsBar(null, [button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() })]));
    ws.focusResult();
    return;
  }
  const c = r.clean!;
  const changed = c.changes.length;
  const removed = c.changes.filter((x) => x.after === null).length;
  const ops = h('ul', { class: 'op-list' }, ...KEYS.map((k) => {
    const n = c.counts[COUNT_KEY[k] as keyof typeof c.counts];
    const on = opts[k];
    const text = !on ? `${t(`cl.${k}`)} · ${t('cl.c.off')}` : n ? t(`cl.c.${COUNT_KEY[k]}`, { count: n }) : t(`cl.c.zero.${COUNT_KEY[k]}`);
    return h('li', { class: `op${on && n ? '' : ' is-zero'}` }, icon(on && n ? 'success' : on ? 'info' : 'close', 18), h('span', {}, text));
  }));
  const warn = warningsOf(r);
  const headline = changed ? t('res.cleaned', { count: changed }) : t('res.noChanges');
  const dl = button({
    label: t('act.download', { name: r.outName! }), variant: 'primary', size: 'lg', icon: 'download', attrs: { 'data-download-btn': '' },
    onClick: () => {
      downloadFile(r.output!, r.outName!);
      toast(t('toast.downloaded', { name: r.outName! }), { label: t('toast.another'), onClick: () => ws.clear() });
    },
  });
  const copy = button({ label: t('act.copy'), variant: 'tonal', icon: 'copy', onClick: async () => toast((await copyText(r.output!)) ? t('act.copied') : t('act.copyFailed')) });
  const again = button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() });
  ws.showResult(
    h('div', { 'data-stale': '' }),
    summary(warn.length ? 'warning' : 'success', headline, [
      { label: t('m.cues'), value: r.cueCount },
      { label: t('m.changes'), value: changed },
      { label: t('m.removed'), value: removed },
    ]),
    // Download sits right under the numbers so it is on screen after Clean on desktop too.
    actionsBar(dl, [copy, again]),
    messages(warn) ?? '',
    ops,
    tabs([
      { id: 'changes', label: t('pv.changes'), render: () => diffView(r.doc!, c.changes) },
      { id: 'output', label: t('pv.output'), render: () => codeView(r.output!) },
      { id: 'original', label: t('pv.original'), render: () => codeView(r.original!) },
    ], 'changes'),
  );
  ws.setSticky(dl);
  announce(headline);
  ws.focusResult();
}
