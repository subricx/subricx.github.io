/** Shared client helpers: i18n, DOM building, announcements, download, copy, toast. */
import { format } from '../i18n/format';
import { svg } from '../lib/icons';
import type { Msg } from '../lib/subtitle/types';

const dataEl = document.getElementById('sb-i18n');
const data = dataEl ? JSON.parse(dataEl.textContent || '{}') : { ui: {}, lang: 'en', paths: {} };
export const LANG: 'en' | 'zh' = data.lang;
export const PATHS: Record<string, string> = data.paths ?? {};
const table: Record<string, string> = data.ui;

export const t = (key: string, params?: Record<string, string | number>) => format(table, key, params);
export const has = (key: string) => key in table;

const nf = new Intl.NumberFormat(LANG === 'zh' ? 'zh-CN' : 'en-US');
export const num = (n: number) => nf.format(n);

/** Message codes from the subtitle library to text. */
export function msgText(m: Msg): string {
  const params = { ...(m.params ?? {}) };
  if (typeof params.count === 'number') params.count = params.count; // keep numeric for plural pick
  return t(m.code, params);
}

type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number | boolean | null | undefined | EventListener> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

export function icon(name: string, size = 20, cls = ''): SVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = svg(name, size, cls);
  return tpl.content.firstElementChild as SVGElement;
}

export interface BtnOpts {
  label: string;
  variant?: 'primary' | 'secondary' | 'tonal' | 'text' | 'danger-text';
  icon?: string;
  size?: 'sm' | 'lg';
  onClick?: (e: MouseEvent) => void;
  aria?: string;
  attrs?: Record<string, string>;
}
export function button(o: BtnOpts): HTMLButtonElement {
  const b = h('button', { type: 'button', class: `btn btn-${o.variant ?? 'secondary'}${o.size ? ` btn-${o.size}` : ''}`, 'aria-label': o.aria });
  if (o.icon) b.append(icon(o.icon, 20));
  b.append(h('span', { class: 'btn-label' }, o.label));
  if (o.onClick) b.addEventListener('click', o.onClick);
  if (o.attrs) for (const [k, v] of Object.entries(o.attrs)) b.setAttribute(k, v);
  return b;
}

/** Put a button into a loading state with locked width. */
export function setLoading(b: HTMLButtonElement, loading: boolean, label?: string) {
  const lbl = b.querySelector('.btn-label');
  if (loading) {
    b.style.width = `${b.offsetWidth}px`;
    b.dataset.prevLabel = lbl?.textContent ?? '';
    b.disabled = true;
    b.classList.add('is-loading');
    const ic = b.querySelector('svg');
    const sp = icon('spinner', 20);
    if (ic) ic.replaceWith(sp);
    else b.prepend(sp);
    if (label && lbl) lbl.textContent = label;
  } else {
    b.style.width = '';
    b.disabled = false;
    b.classList.remove('is-loading');
    b.querySelector('svg')?.remove();
    if (lbl && b.dataset.prevLabel) lbl.textContent = b.dataset.prevLabel;
  }
}

let liveEl: HTMLElement | null = null;
export function announce(text: string) {
  liveEl ??= document.querySelector('[data-live]');
  if (!liveEl) return;
  liveEl.textContent = '';
  window.setTimeout(() => {
    if (liveEl) liveEl.textContent = text;
  }, 60);
}

export function mimeFor(name: string) {
  if (/\.vtt$/i.test(name)) return 'text/vtt;charset=utf-8';
  if (/\.(ass|ssa)$/i.test(name)) return 'text/x-ssa;charset=utf-8';
  if (/\.sbv$/i.test(name)) return 'text/plain;charset=utf-8';
  if (/\.zip$/i.test(name)) return 'application/zip';
  return 'application/x-subrip;charset=utf-8';
}

/** Trigger a download of text (UTF-8, no BOM) or bytes. */
export function downloadFile(data: string | Uint8Array, name: string) {
  const part: BlobPart = typeof data === 'string' ? new TextEncoder().encode(data) : (data as Uint8Array<ArrayBuffer>);
  const blob = new Blob([part], { type: mimeFor(name) });
  const url = URL.createObjectURL(blob);
  // The anchor only triggers the download: keep it out of the Tab order and the accessibility tree, or every download
  // leaves a 1×1 focusable link with no name behind for the next 30 seconds.
  const a = h('a', { href: url, download: name, class: 'sr-only', 'data-download': name, tabindex: '-1', 'aria-hidden': 'true' });
  document.body.append(a);
  a.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 30000);
}

/**
 * Build a ZIP and download it from a button tap. Runs synchronously inside the tap (phones may block a download that
 * starts after an await), shows a short "Preparing" state, ignores repeat taps while busy, and reports a failure
 * instead of failing silently. Returns true when the download was handed to the browser.
 */
export function downloadZip(btn: HTMLButtonElement, build: () => Uint8Array, name: string): boolean {
  if (btn.dataset.busy) return false;
  btn.dataset.busy = '1';
  setLoading(btn, true, t('act.zipping'));
  let ok = false;
  try {
    const bytes = build();
    if (!bytes.length) throw new Error('empty zip');
    downloadFile(bytes, name);
    ok = true;
  } catch (e) {
    console.error('[subrick] zip download failed', e);
    toast(t('toast.zipFailed'));
  }
  window.setTimeout(() => {
    setLoading(btn, false);
    delete btn.dataset.busy;
  }, 800);
  return ok;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { class: 'sr-only', readonly: true });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

let toastTimer = 0;
export function toast(text: string, action?: { label: string; onClick: () => void }) {
  const el = document.querySelector<HTMLElement>('[data-toast]');
  if (!el) return;
  el.replaceChildren(h('span', {}, text));
  if (action) {
    el.append(
      h('button', { type: 'button', class: 'toast-action', onclick: () => { el.hidden = true; action.onClick(); } }, action.label),
    );
  }
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el.hidden = true), 4000);
}

/** Yield to the browser so spinners/skeletons can paint. */
export const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => window.setTimeout(r, 0)));

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let id = 0;
  return (...a: A) => {
    window.clearTimeout(id);
    id = window.setTimeout(() => fn(...a), ms);
  };
}

export const isTouch = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;
export const isMobile = () => window.matchMedia('(max-width: 639.98px)').matches;
export const supported = () =>
  typeof FileReader !== 'undefined' && typeof Blob !== 'undefined' && typeof TextDecoder !== 'undefined' && typeof URL !== 'undefined' && !!URL.createObjectURL;

/**
 * Keep a scroll container usable from the keyboard. While it really overflows it takes one Tab stop, with a name so
 * the stop is announced as the preview or table it is (CSS draws the ring inside, clear of the preview card's clipped
 * edge); once nothing overflows the stop is removed again, so a short preview never costs a Tab press. Re-checked on
 * resize (rotation, window size) and on content changes (more cues, another tab), not only at render time.
 */
export function scrollable(el: HTMLElement, label: string): HTMLElement {
  const sync = () => {
    const overflows = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (overflows) {
      el.tabIndex = 0;
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', label);
    } else if (el.hasAttribute('tabindex')) {
      el.removeAttribute('tabindex');
      el.removeAttribute('role');
      el.removeAttribute('aria-label');
    }
  };
  sync();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(sync).observe(el);
  new MutationObserver(sync).observe(el, { childList: true, subtree: true });
  return el;
}
