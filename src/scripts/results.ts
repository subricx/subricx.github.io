/** Result building blocks: summary with metrics, messages, error panel, actions, progress, results table, skeleton. */
import type { FileResult } from '../lib/subtitle/pipeline';
import { button, h, icon, msgText, num, t } from './ui';

export type Status = 'success' | 'warning' | 'error' | 'info';
const STATUS_ICON: Record<Status, string> = { success: 'success', warning: 'warning', error: 'error', info: 'info' };

export interface Metric { label: string; value: number | string }

export function summary(status: Status, headline: string, metrics: Metric[] = [], sub?: string): HTMLElement {
  return h(
    'div',
    { class: `summary summary-${status}` },
    h('div', { class: 'summary-head' }, h('span', { class: `status-ic st-${status}` }, icon(STATUS_ICON[status], 24)),
      h('h2', { class: 'summary-title', tabindex: -1, 'data-result-heading': true }, headline)),
    sub ? h('p', { class: 'summary-sub' }, sub) : null,
    metrics.length
      ? h('div', { class: 'metrics' }, ...metrics.map((m) => h('div', { class: 'metric' }, h('span', { class: 'metric-label' }, m.label), h('span', { class: 'metric-value' }, typeof m.value === 'number' ? num(m.value) : m.value))))
      : null,
  );
}

export function messages(items: { status: Status; text: string }[]): HTMLElement | null {
  if (!items.length) return null;
  return h('ul', { class: 'msgs' }, ...items.map((m) => h('li', { class: `msg msg-${m.status}` }, h('span', { class: `status-ic st-${m.status}` }, icon(STATUS_ICON[m.status], 20)), h('span', {}, m.text))));
}

export function infoPanel(title: string, text: string): HTMLElement {
  return h('div', { class: 'panel panel-info' }, h('span', { class: 'status-ic st-info' }, icon('info', 20)), h('div', {}, h('strong', {}, title), h('p', {}, text)));
}

/** what happened → why → what to do, plus optional snippet and link. */
export function errorPanel(r: FileResult, link?: { href: string; label: string }): HTMLElement {
  const e = r.error!;
  let text = msgText(e);
  if (e.code === 'err.mismatch') text = t(`err.mismatch.${e.params?.detected}`);
  const panel = h(
    'div',
    { class: 'panel panel-error', role: 'alert' },
    h('span', { class: 'status-ic st-error' }, icon('error', 24)),
    h(
      'div',
      { class: 'panel-body' },
      h('h2', { class: 'panel-title', tabindex: -1, 'data-result-heading': true }, t('err.headline', { name: r.name })),
      h('p', {}, text),
      e.snippet ? h('pre', { class: 'snippet mono' }, h('span', { class: 'snippet-no' }, String(e.line ?? 1)), e.snippet) : null,
      link ? h('p', {}, h('a', { href: link.href, class: 'btn btn-secondary' }, link.label)) : null,
    ),
  );
  return panel;
}

export function warningsOf(r: FileResult): { status: Status; text: string }[] {
  return r.warnings.map((w) => ({ status: 'warning' as Status, text: msgText(w) }));
}

/** Notes about time changes we made (shift past 0:00), shown as adjustments rather than as removed content. */
const TIMING_NOTES = new Set(['note.removedNeg', 'note.clampedZero']);

export function unsupportedNotes(r: FileResult): HTMLElement | null {
  const rolling = r.notes.find((n) => n.code === 'note.rolling');
  const timing = r.notes.filter((n) => TIMING_NOTES.has(n.code));
  const rest = r.notes.filter((n) => n.code !== 'note.rolling' && !TIMING_NOTES.has(n.code));
  const sep = t('list.and');
  const panels: HTMLElement[] = [];
  // YouTube repeats are a fix we made, not something the target format lacks: say so on its own.
  if (rolling) panels.push(infoPanel(t('note.rollingTitle'), msgText(rolling)));
  // Timing shifts are changes we made to the times, not content the format lacks: own panel, stated as-is.
  if (timing.length) panels.push(infoPanel(t('note.timingTitle'), timing.map((n) => msgText(n)).join(t('list.sentenceSep'))));
  if (rest.length) panels.push(infoPanel(t('note.unsupported', { format: (r.outFormat ?? 'srt').toUpperCase() }), t('note.removed', { list: rest.map((n) => msgText(n)).join(sep) })));
  if (!panels.length) return null;
  return panels.length === 1 ? panels[0] : h('div', { class: 'panel-stack' }, ...panels);
}

export function actionsBar(primary: HTMLButtonElement | null, secondary: HTMLButtonElement[]): HTMLElement {
  return h('div', { class: 'result-actions' }, primary ? h('div', { class: 'actions-main' }, primary) : null, secondary.length ? h('div', { class: 'btn-pair' }, ...secondary) : null);
}

export function skeleton(rows = 6): HTMLElement {
  return h(
    'div',
    { class: 'skeleton', 'aria-hidden': 'true' },
    h('div', { class: 'sk sk-title' }),
    h('div', { class: 'sk-metrics' }, h('div', { class: 'sk sk-metric' }), h('div', { class: 'sk sk-metric' }), h('div', { class: 'sk sk-metric' })),
    h('div', { class: 'sk sk-tabs' }),
    ...Array.from({ length: rows }, (_, i) => h('div', { class: 'sk sk-line', style: `width:${[92, 70, 84, 60, 88, 74][i % 6]}%` })),
  );
}

export function optionsChangedBanner(onApply: () => void): HTMLElement {
  return h('div', { class: 'panel panel-warning stale', role: 'status' },
    h('span', { class: 'status-ic st-warning' }, icon('refresh', 20)),
    h('div', { class: 'panel-body row' }, h('span', {}, t('res.optionsChanged')), button({ label: t('res.apply'), variant: 'primary', size: 'sm', onClick: onApply })));
}

/* ---------- Progress ---------- */
export interface ProgressHandle { el: HTMLElement; update: (done: number) => void; }
export function progress(total: number, onCancel: () => void): ProgressHandle {
  const bar = h('div', { class: 'progress-fill' });
  const track = h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': 0 }, bar);
  const label = h('span', { class: 'progress-label' }, t('proc.progress', { done: 0, total }));
  const el = h('div', { class: 'progress-wrap' }, h('div', { class: 'progress-top' }, label, button({ label: t('proc.cancel'), variant: 'secondary', size: 'sm', onClick: onCancel })), track);
  return {
    el,
    update(done) {
      bar.style.width = `${Math.round((done / total) * 100)}%`;
      track.setAttribute('aria-valuenow', String(done));
      label.textContent = t('proc.progress', { done: Math.min(done + 1, total), total });
      if (done >= total) label.textContent = t('proc.progress', { done: total, total });
    },
  };
}

/* ---------- Results table (batch / multi convert) ---------- */
export type RowStatus = 'waiting' | 'processing' | 'done' | 'warnings' | 'failed' | 'skipped' | 'cancelled';
const ROW_ICON: Record<RowStatus, [string, Status | 'neutral']> = {
  waiting: ['timing', 'neutral'],
  processing: ['spinner', 'neutral'],
  done: ['success', 'success'],
  warnings: ['warning', 'warning'],
  failed: ['error', 'error'],
  skipped: ['info', 'info'],
  cancelled: ['close', 'neutral'],
};

export interface ResultsTable {
  el: HTMLElement;
  setRow: (i: number, status: RowStatus, r?: FileResult | null, onDownload?: () => void) => void;
}

export function resultsTable(names: string[]): ResultsTable {
  const tbody = h('tbody');
  const rows = names.map((n) => {
    const tr = h('tr', {},
      h('td', { class: 'c-file', 'data-label': t('th.file') }, h('span', { class: 'file-name', title: n }, n)),
      h('td', { class: 'c-status', 'data-label': t('th.status') }),
      h('td', { class: 'c-cues num', 'data-label': t('th.cues') }, '–'),
      h('td', { class: 'c-notes', 'data-label': t('th.notes') }),
      h('td', { class: 'c-dl', 'data-label': t('th.download') }));
    tbody.append(tr);
    return tr;
  });
  const table = h('table', { class: 'table results-table' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('th.file')), h('th', { scope: 'col' }, t('th.status')), h('th', { scope: 'col', class: 'num' }, t('th.cues')), h('th', { scope: 'col' }, t('th.notes')), h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, t('th.download'))))),
    tbody);
  const api: ResultsTable = {
    el: h('div', { class: 'table-wrap' }, table),
    setRow(i, status, r, onDownload) {
      const tr = rows[i];
      const [ic, tone] = ROW_ICON[status];
      tr.className = `row-${status}`;
      (tr.children[1] as HTMLElement).replaceChildren(h('span', { class: `status-chip tone-${tone}` }, icon(ic, 16, status === 'processing' ? 'spin' : ''), t(`st.${status}`)));
      if (r) {
        (tr.children[2] as HTMLElement).textContent = r.ok ? num(r.cueCount) : '–';
        const notes: string[] = [];
        if (r.error) notes.push(r.error.code === 'err.mismatch' ? t(`err.mismatch.${r.error.params?.detected}`) : msgText(r.error));
        notes.push(...r.warnings.map(msgText));
        const roll = r.notes.find((n) => n.code === 'note.rolling');
        const timing = r.notes.filter((n) => TIMING_NOTES.has(n.code));
        const rest = r.notes.filter((n) => n.code !== 'note.rolling' && !TIMING_NOTES.has(n.code));
        if (r.ok && roll) notes.push(t('note.rollingTitle'));
        if (r.ok && timing.length) notes.push(...timing.map(msgText));
        if (r.ok && rest.length) notes.push(t('note.removed', { list: rest.map(msgText).join(t('list.and')) }));
        (tr.children[3] as HTMLElement).textContent = notes.join(' ');
      }
      const dl = tr.children[4] as HTMLElement;
      dl.replaceChildren();
      if (onDownload && r?.outName) {
        dl.append(h('button', { type: 'button', class: 'icon-btn', 'aria-label': t('act.downloadRow', { name: r.outName }), title: t('act.downloadRow', { name: r.outName }), onclick: onDownload }, icon('download', 20)));
      }
    },
  };
  names.forEach((_, i) => api.setRow(i, 'waiting'));
  return api;
}

export function rowStatusOf(r: FileResult | null): RowStatus {
  if (!r) return 'cancelled';
  if (!r.ok) return r.error?.code === 'err.mismatch' ? 'skipped' : 'failed';
  return r.warnings.length ? 'warnings' : 'done';
}
