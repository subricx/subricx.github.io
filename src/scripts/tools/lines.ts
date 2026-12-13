/** Subtitle Line Checker: auto-runs on upload; live re-check when limits change; Copy report. */
import type { SubtitleDoc } from '../../lib/subtitle/types';
import type { FileResult } from '../../lib/subtitle/pipeline';
import { checkLines, formatReport, DEFAULT_LIMITS, type LineLimits } from '../../lib/subtitle/lines';
import { formatTimeFor } from '../../lib/subtitle/time';
import { Workspace } from '../workspace';
import { runFiles } from '../runner';
import { announce, button, copyText, debounce, h, icon, nextFrame, t, toast } from '../ui';
import { actionsBar, errorPanel, messages, skeleton, summary, warningsOf } from '../results';
import { lineView } from '../preview';
import { setFieldError } from '../modal';

const root = document.querySelector<HTMLElement>('[data-workspace]')!;
const optionsEl = root.querySelector<HTMLElement>('[data-options]')!;
const preset = optionsEl.querySelector<HTMLSelectElement>('#lc-preset')!;
const charsEl = optionsEl.querySelector<HTMLInputElement>('#lc-chars')!;
const linesEl = optionsEl.querySelector<HTMLInputElement>('#lc-lines')!;
let doc: SubtitleDoc | null = null;
let inspected: FileResult | null = null;
let fileName = '';
let limits: LineLimits = { ...DEFAULT_LIMITS };
let runId = 0;

const ws = new Workspace(root, {
  multiple: false,
  onFiles(files) {
    ws.clearResult();
    load(files[0]);
  },
  onClear() {
    doc = null;
    inspected = null;
    runId++;
  },
});

async function load(file: File) {
  const id = ++runId;
  ws.setBusy(true);
  const stop = ws.readingIndicator(file);
  optionsEl.hidden = false;
  ws.showResult(skeleton());
  announce(t('proc.checking'));
  await nextFrame();
  const [r] = await runFiles([file], { kind: 'inspect' });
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
  fileName = file.name;
  ws.setMeta(file, { cues: doc.cues.length });
  render(true);
}

function readLimits(): LineLimits | null {
  let ok = true;
  const parse = (el: HTMLInputElement) => {
    const v = el.value.trim();
    const n = /^\d+$/.test(v) ? Number(v) : NaN;
    const bad = Number.isNaN(n) || n < 1 || n > 200;
    setFieldError(el, bad ? t('lc.numErr') : null);
    if (bad) ok = false;
    return n;
  };
  const maxChars = parse(charsEl);
  const maxLines = parse(linesEl);
  return ok ? { maxChars, maxLines } : null;
}

function updateHelp() {
  const ch = optionsEl.querySelector<HTMLElement>('#lc-chars-help');
  const ln = optionsEl.querySelector<HTMLElement>('#lc-lines-help');
  if (ch) ch.textContent = t('lc.maxCharsHelp', { count: limits.maxChars });
  if (ln) ln.textContent = t('lc.maxLinesHelp', { count: limits.maxLines });
}

preset.addEventListener('change', () => {
  if (preset.value === 'common') {
    charsEl.value = String(DEFAULT_LIMITS.maxChars);
    linesEl.value = String(DEFAULT_LIMITS.maxLines);
  }
  recheck();
});
const recheck = debounce(() => {
  const l = readLimits();
  if (!l) return;
  limits = l;
  preset.value = l.maxChars === DEFAULT_LIMITS.maxChars && l.maxLines === DEFAULT_LIMITS.maxLines ? 'common' : 'custom';
  updateHelp();
  if (doc) render(false);
}, 150);
charsEl.addEventListener('input', recheck);
linesEl.addEventListener('input', recheck);

function render(focus: boolean) {
  if (!doc || !inspected) return;
  const report = checkLines(doc, limits);
  const fail = report.cuesWithIssues > 0;
  const headline = fail ? t('res.checkFail', { count: report.cuesWithIssues }) : t('res.checkPass');
  const view = lineView(doc, report, limits);
  const issues = report.issues;
  const issueList = h('ul', { class: 'issues' });
  let showAll = false;
  const drawIssues = () => {
    const shown = showAll ? issues : issues.slice(0, 5);
    issueList.replaceChildren(...shown.map((is) => {
      const c = doc!.cues[is.cue];
      const msg = is.kind === 'chars' ? t('lc.issueChars', { line: is.lineNo ?? 1, len: is.length, max: is.limit }) : t('lc.issueLines', { len: is.length, max: is.limit });
      return h('li', { class: 'issue' },
        h('span', { class: 'status-ic st-error' }, icon('error', 18)),
        h('span', { class: 'issue-where mono' }, `#${is.cue + 1} · ${formatTimeFor(c.start, doc!.format)}`),
        h('span', { class: 'issue-msg' }, msg),
        h('button', { type: 'button', class: 'btn btn-text btn-sm', onclick: () => view.reveal(is.cue) }, t('act.showInPreview')));
    }));
    if (issues.length > 5 && !showAll) {
      issueList.append(h('li', { class: 'issue-more' }, button({ label: t('act.showAll', { count: issues.length }), variant: 'text', size: 'sm', onClick: () => { showAll = true; drawIssues(); } })));
    }
  };
  drawIssues();
  const copy = button({
    label: t('act.copyReport'), variant: 'primary', size: 'lg', icon: 'copy', attrs: { 'data-copy-report': '' },
    onClick: async () => {
      const text = formatReport(doc!, report, limits, fileName, t);
      const ok = await copyText(text);
      (window as unknown as { __lastReport?: string }).__lastReport = text;
      toast(ok ? t('act.copied') : t('act.copyFailed'));
    },
  });
  const again = button({ label: t('act.startOver'), variant: 'tonal', icon: 'refresh', onClick: () => ws.clear() });
  ws.showResult(
    summary(fail ? 'error' : 'success', headline, [
      { label: t('m.checked'), value: report.cuesChecked },
      { label: t('m.linesOver'), value: report.linesOver },
      { label: t('m.cuesOverLines'), value: report.cuesOverLines },
    ]),
    messages(warningsOf(inspected)) ?? '',
    issues.length ? issueList : '',
    h('div', { class: 'preview' }, view.el),
    actionsBar(copy, [again]),
  );
  ws.setSticky(copy);
  announce(headline);
  if (focus) ws.focusResult();
}
