/** Preview: tabs, code view with line numbers, timing table, cue diff, line-length view. */
import type { SubtitleDoc } from '../lib/subtitle/types';
import { formatTime, formatTimeFor, formatSeconds } from '../lib/subtitle/time';
import type { LineLimits, LineReport } from '../lib/subtitle/lines';
import { button, h, num, scrollable, t } from './ui';

const CUE_LIMIT = 200;
let uid = 0;

export interface TabDef { id: string; label: string; render: () => HTMLElement }

/** Accessible tabs with lazy panels. */
export function tabs(defs: TabDef[], initial = defs[0].id): HTMLElement {
  const base = `pv${++uid}`;
  const list = h('div', { class: 'tabs', role: 'tablist', 'aria-label': t('pv.label') });
  const panels = h('div', { class: 'tab-panels' });
  const btns: HTMLButtonElement[] = [];
  const panelEls: HTMLElement[] = [];
  const select = (i: number, focus = false) => {
    btns.forEach((b, k) => {
      const on = k === i;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      panelEls[k].hidden = !on;
      if (on && !panelEls[k].dataset.ready) {
        panelEls[k].append(defs[k].render());
        panelEls[k].dataset.ready = '1';
      }
    });
    if (focus) btns[i].focus();
  };
  defs.forEach((d, i) => {
    const b = h('button', { type: 'button', role: 'tab', id: `${base}-t-${d.id}`, 'aria-controls': `${base}-p-${d.id}`, class: 'tab-btn', 'data-tab': d.id }, d.label) as HTMLButtonElement;
    b.addEventListener('click', () => select(i));
    b.addEventListener('keydown', (e) => {
      const k = (e as KeyboardEvent).key;
      if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'Home' || k === 'End') {
        e.preventDefault();
        const n = k === 'Home' ? 0 : k === 'End' ? defs.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + defs.length) % defs.length;
        select(n, true);
      }
    });
    btns.push(b);
    list.append(b);
    const p = h('div', { role: 'tabpanel', id: `${base}-p-${d.id}`, 'aria-labelledby': `${base}-t-${d.id}`, class: 'tab-panel', tabindex: 0 });
    panelEls.push(p);
    panels.append(p);
  });
  select(Math.max(0, defs.findIndex((d) => d.id === initial)));
  return h('div', { class: 'preview' }, list, panels);
}

/** Count cues in serialized text by timing lines; returns the line index where cue N+1 begins. */
function cutAfterCues(lines: string[], n: number): { cut: number; total: number } {
  let count = 0;
  let cut = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('-->')) {
      count++;
      if (count === n + 1 && cut === lines.length) {
        // step back over an id line
        cut = i > 0 && lines[i - 1].trim() !== '' ? i - 1 : i;
      }
    }
  }
  return { cut, total: count };
}

export function codeView(text: string): HTMLElement {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
  const { cut, total } = cutAfterCues(lines, CUE_LIMIT);
  const box = h('div', { class: 'code mono' });
  const render = (upto: number) => {
    const frag = document.createDocumentFragment();
    for (let i = box.childElementCount; i < upto; i++) {
      frag.append(h('div', { class: 'ln' }, h('span', { class: 'ln-no', 'aria-hidden': 'true' }, String(i + 1)), h('span', { class: 'ln-tx' }, lines[i] || '\u200b')));
    }
    box.append(frag);
  };
  render(cut);
  const wrap = h('div', { class: 'code-wrap' }, scrollable(box, t('pv.regionCode')));
  if (cut < lines.length) {
    const more = button({
      label: t('pv.showAllCues', { count: num(total) as unknown as number }),
      variant: 'text',
      onClick: () => {
        render(lines.length);
        more.remove();
      },
    });
    wrap.append(more);
  }
  return wrap;
}

/** Timing table with changed cells highlighted. */
export function timingTable(doc: SubtitleDoc, changed?: Array<{ start: boolean; end: boolean }>, changedOnlyDefault = false): HTMLElement {
  const showToggle = !!changed;
  let changedOnly = changedOnlyDefault;
  let limit = CUE_LIMIT;
  const tbody = h('tbody');
  const table = h('table', { class: 'table timing-table' },
    h('thead', {}, h('tr', {}, h('th', { scope: 'col', class: 'num' }, t('th.num')), h('th', { scope: 'col' }, t('th.start')), h('th', { scope: 'col' }, t('th.end')), h('th', { scope: 'col', class: 'num' }, t('th.duration')), h('th', { scope: 'col' }, t('th.text')))),
    tbody);
  const moreWrap = h('div', {});
  const empty = h('p', { class: 'empty-note' }, t('pv.noChanges'));
  const draw = () => {
    const idx = doc.cues.map((_, i) => i).filter((i) => !changedOnly || (changed && (changed[i].start || changed[i].end)));
    const rows = idx.slice(0, limit).map((i) => {
      const c = doc.cues[i];
      const ch = changed?.[i];
      const cell = (txt: string, on: boolean | undefined, label: string) =>
        h('td', { class: `mono${on ? ' is-changed' : ''}`, 'data-label': label }, on ? h('span', { class: 'dot', 'aria-hidden': 'true' }) : null, txt, on ? h('span', { class: 'sr-only' }, ` (${t('th.changed')})`) : null);
      return h('tr', {},
        h('td', { class: 'num mono', 'data-label': t('th.num') }, String(i + 1)),
        cell(formatTime(c.start, doc.format === 'srt' ? ',' : '.'), ch?.start, t('th.start')),
        cell(formatTime(c.end, doc.format === 'srt' ? ',' : '.'), ch?.end, t('th.end')),
        h('td', { class: 'num mono', 'data-label': t('th.duration') }, formatSeconds(c.end - c.start)),
        h('td', { class: 'c-text', 'data-label': t('th.text') }, c.text));
    });
    tbody.replaceChildren(...rows);
    empty.hidden = idx.length > 0;
    moreWrap.replaceChildren();
    if (idx.length > limit) {
      moreWrap.append(button({ label: t('pv.showAllCues', { count: num(idx.length) as unknown as number }), variant: 'text', onClick: () => { limit = Infinity; draw(); } }));
    }
  };
  draw();
  const head = showToggle ? toggle(t('pv.changedOnly'), changedOnly, (v) => { changedOnly = v; draw(); }) : null;
  return h('div', { class: 'table-block' }, head, scrollable(h('div', { class: 'table-wrap scroll-y' }, table), t('pv.regionTable')), empty, moreWrap);
}

export function toggle(label: string, on: boolean, onChange: (v: boolean) => void): HTMLElement {
  const input = h('input', { type: 'checkbox', class: 'switch-input', role: 'switch' }) as HTMLInputElement;
  input.checked = on;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'switch' }, input, h('span', { class: 'switch-track', 'aria-hidden': 'true' }), h('span', {}, label));
}

/** Cleaner diff: per-cue before/after. */
export function diffView(
  original: SubtitleDoc,
  changes: Array<{ index: number; before: string; after: string | null; reason?: string }>,
  initial = CUE_LIMIT,
): HTMLElement {
  let changedOnly = true;
  let limit = initial;
  const byIndex = new Map(changes.map((c) => [c.index, c]));
  const list = h('ol', { class: 'diff-list' });
  const empty = h('p', { class: 'empty-note' }, t('pv.noChanges'));
  const moreWrap = h('div', {});
  const draw = () => {
    const idx = original.cues.map((_, i) => i).filter((i) => !changedOnly || byIndex.has(i));
    const items = idx.slice(0, limit).map((i) => {
      const c = original.cues[i];
      const ch = byIndex.get(i);
      const head = h('div', { class: 'diff-head mono' }, h('span', {}, `#${i + 1}`), h('span', {}, `${formatTimeFor(c.start, original.format)} → ${formatTimeFor(c.end, original.format)}`));
      let body: HTMLElement;
      if (!ch) body = h('div', { class: 'diff-same' }, c.text);
      else if (ch.after === null)
        body = h('div', {}, h('del', { class: 'diff-del' }, ch.before || ' '), h('div', { class: 'diff-reason' }, ch.reason === 'duplicate' ? t('pv.removedDup') : ch.reason === 'rolling' ? t('pv.removedRolling') : t('pv.removedEmpty')));
      else body = h('div', {}, h('del', { class: 'diff-del' }, ch.before), h('ins', { class: 'diff-add' }, ch.after));
      return h('li', { class: `diff-item${ch ? ' is-changed' : ''}` }, head, body);
    });
    list.replaceChildren(...items);
    empty.hidden = idx.length > 0;
    moreWrap.replaceChildren();
    if (idx.length > limit) moreWrap.append(button({ label: t('pv.showAllCues', { count: num(idx.length) as unknown as number }), variant: 'text', onClick: () => { limit = limit < CUE_LIMIT ? CUE_LIMIT : Infinity; draw(); } }));
  };
  draw();
  return h('div', { class: 'diff' }, toggle(t('pv.changedOnly'), true, (v) => { changedOnly = v; draw(); }), scrollable(h('div', { class: 'scroll-y' }, list, empty), t('pv.regionChanges')), moreWrap);
}

/** Line-length view: overflow characters shaded. Returns element and a focus function. */
export function lineView(doc: SubtitleDoc, report: LineReport, limits: LineLimits): { el: HTMLElement; reveal: (cue: number) => void } {
  let problemsOnly = false;
  let limit = CUE_LIMIT;
  const bad = new Set(report.issues.map((i) => i.cue));
  const list = h('ol', { class: 'cue-list' });
  const empty = h('p', { class: 'empty-note' }, t('pv.noProblems'));
  const moreWrap = h('div', {});
  const draw = () => {
    const idx = doc.cues.map((_, i) => i).filter((i) => !problemsOnly || bad.has(i));
    list.replaceChildren(
      ...idx.slice(0, limit).map((i) => {
        const c = doc.cues[i];
        const info = report.cues[i];
        const lines = info.lines.map((line, k) => {
          const chars = Array.from(line);
          const over = chars.length > limits.maxChars;
          return h('div', { class: `cue-line${over ? ' is-over' : ''}${k >= limits.maxLines ? ' is-extra' : ''}` },
            h('span', { class: 'cue-line-text' }, over ? chars.slice(0, limits.maxChars).join('') : line, over ? h('mark', { class: 'overflow' }, chars.slice(limits.maxChars).join('')) : null),
            h('span', { class: 'cue-line-len mono', 'aria-label': t('pv.lineChars', { line: k + 1, len: chars.length }) }, String(chars.length)));
        });
        return h('li', { class: `cue${bad.has(i) ? ' has-issue' : ''}`, id: `cue-${i}`, tabindex: -1 },
          h('div', { class: 'diff-head mono' }, h('span', {}, `#${i + 1}`), h('span', {}, `${formatTimeFor(c.start, doc.format)} → ${formatTimeFor(c.end, doc.format)}`)), ...lines);
      }),
    );
    empty.hidden = idx.length > 0;
    moreWrap.replaceChildren();
    if (idx.length > limit) moreWrap.append(button({ label: t('pv.showAllCues', { count: num(idx.length) as unknown as number }), variant: 'text', onClick: () => { limit = Infinity; draw(); } }));
  };
  draw();
  const scroller = scrollable(h('div', { class: 'scroll-y' }, list, empty), t('pv.regionCues'));
  const el = h('div', { class: 'lines-view' }, toggle(t('pv.problemsOnly'), false, (v) => { problemsOnly = v; draw(); }), scroller, moreWrap);
  return {
    el,
    reveal(cue) {
      let node = document.getElementById(`cue-${cue}`);
      if (!node) {
        limit = Infinity;
        draw();
        node = document.getElementById(`cue-${cue}`);
      }
      if (!node) return;
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
      node.classList.add('flash');
      node.focus({ preventScroll: true });
      window.setTimeout(() => node!.classList.remove('flash'), 1600);
    },
  };
}
