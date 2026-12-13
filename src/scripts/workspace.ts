/** Workspace controller: dropzone, file selection + validation, file rows, result area, sticky bar. */
import { MAX_FILES, formatSize, validateFile } from '../lib/subtitle/files';
import { announce, button, h, icon, isTouch, msgText, num, supported, t } from './ui';

export interface FileMeta {
  cues?: number;
  reading?: boolean;
  error?: string;
}

export interface WorkspaceOptions {
  multiple: boolean;
  onFiles: (files: File[]) => void;
  onClear?: () => void;
}

export class Workspace {
  root: HTMLElement;
  input: HTMLInputElement;
  dropzone: HTMLButtonElement;
  errorEl: HTMLElement;
  fileList: HTMLElement;
  result: HTMLElement;
  options: HTMLElement | null;
  sticky: HTMLElement;
  files: File[] = [];
  meta = new Map<File, FileMeta>();
  busy = false;
  expanded = false;
  private opts: WorkspaceOptions;
  private dragDepth = 0;

  constructor(root: HTMLElement, opts: WorkspaceOptions) {
    this.root = root;
    this.opts = opts;
    this.input = root.querySelector('[data-input]')!;
    this.dropzone = root.querySelector('[data-dropzone]')!;
    this.errorEl = root.querySelector('[data-dz-error]')!;
    this.fileList = root.querySelector('[data-files]')!;
    this.result = root.querySelector('[data-result]')!;
    this.options = root.querySelector('[data-options]');
    this.sticky = document.querySelector('[data-sticky]')!;

    if (!supported()) {
      root.querySelector<HTMLElement>('[data-unsupported]')!.hidden = false;
      this.dropzone.disabled = true;
      return;
    }
    // iOS greys out .srt/.vtt in the picker when accept lists extensions it has no type for.
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      this.input.removeAttribute('accept');
    }
    this.dropzone.addEventListener('click', () => this.pick());
    this.input.addEventListener('change', () => {
      if (this.input.files?.length) this.add(Array.from(this.input.files));
      this.input.value = '';
    });
    this.bindDrop();
  }

  pick() {
    if (!this.busy) this.input.click();
  }

  private bindDrop() {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
    window.addEventListener('dragenter', (e) => {
      if (!hasFiles(e) || this.busy) return;
      e.preventDefault();
      this.dragDepth++;
      this.root.classList.add('is-dragging');
      this.dropzone.classList.add('is-over');
    });
    window.addEventListener('dragover', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = this.busy ? 'none' : 'copy';
    });
    window.addEventListener('dragleave', () => {
      this.dragDepth = Math.max(0, this.dragDepth - 1);
      if (this.dragDepth === 0) this.endDrag();
    });
    window.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      this.dragDepth = 0;
      this.endDrag();
      if (this.busy) return;
      const list = Array.from(e.dataTransfer?.files ?? []);
      if (list.length) this.add(list);
    });
  }

  private endDrag() {
    this.root.classList.remove('is-dragging');
    this.dropzone.classList.remove('is-over');
  }

  /** Validate and add files. Single mode replaces the current file. */
  add(list: File[]) {
    const errors: string[] = [];
    let incoming = list;
    if (!this.opts.multiple && incoming.length > 1) {
      const firstValid = incoming.find((f) => !validateFile(f)) ?? incoming[0];
      errors.push(t('err.single', { name: firstValid.name }));
      incoming = [firstValid];
    }
    const valid: File[] = [];
    for (const f of incoming) {
      const err = validateFile(f);
      if (err) errors.push(msgText(err));
      else valid.push(f);
    }
    let next = this.opts.multiple ? [...this.files, ...valid] : valid.length ? valid : this.files;
    if (next.length > MAX_FILES) {
      errors.push(t('err.tooMany', { count: next.length - MAX_FILES }));
      next = next.slice(0, MAX_FILES);
    }
    this.showErrors(errors);
    if (!valid.length) return;
    this.files = next;
    for (const f of [...this.meta.keys()]) if (!next.includes(f)) this.meta.delete(f);
    this.renderFiles();
    announce(t('live.ready', { count: this.files.length }));
    this.opts.onFiles(this.files);
  }

  showErrors(errors: string[]) {
    if (!errors.length) {
      this.errorEl.hidden = true;
      this.errorEl.replaceChildren();
      this.dropzone.classList.remove('is-rejected');
      return;
    }
    this.errorEl.replaceChildren(...errors.slice(0, 4).map((e) => h('span', { class: 'dz-error-line' }, icon('error', 18), h('span', {}, e))));
    if (errors.length > 4) this.errorEl.append(h('span', { class: 'dz-error-line' }, `+ ${errors.length - 4}`));
    this.errorEl.hidden = false;
    if (!this.files.length) this.dropzone.classList.add('is-rejected');
  }

  setMeta(f: File, m: FileMeta) {
    this.meta.set(f, { ...(this.meta.get(f) ?? {}), ...m });
    this.renderFiles();
  }

  remove(f: File) {
    this.files = this.files.filter((x) => x !== f);
    this.meta.delete(f);
    announce(t('live.removed', { name: f.name }));
    if (!this.files.length) this.clear();
    else {
      this.renderFiles();
      this.opts.onFiles(this.files);
    }
  }

  clear() {
    this.files = [];
    this.meta.clear();
    this.expanded = false;
    this.renderFiles();
    this.clearResult();
    this.showErrors([]);
    if (this.options) this.options.hidden = true;
    this.opts.onClear?.();
    this.dropzone.focus();
  }

  renderFiles() {
    const has = this.files.length > 0;
    this.dropzone.hidden = has;
    this.fileList.hidden = !has;
    if (!has) {
      this.fileList.replaceChildren();
      return;
    }
    const rows: HTMLElement[] = [];
    const visible = this.expanded ? this.files : this.files.slice(0, 6);
    for (const f of visible) rows.push(this.row(f));
    const list = h('ul', { class: 'file-rows', 'aria-label': t('file.list') }, ...rows.map((r) => h('li', {}, r)));
    const bits: HTMLElement[] = [list];
    if (this.files.length > 6) {
      bits.push(
        button({
          label: this.expanded ? t('file.less') : t('file.more', { count: this.files.length - 6 }),
          variant: 'text',
          size: 'sm',
          onClick: () => {
            this.expanded = !this.expanded;
            this.renderFiles();
          },
        }),
      );
    }
    if (this.opts.multiple) {
      const add = button({ label: t('file.addMore'), variant: 'secondary', icon: 'upload', size: 'sm', onClick: () => this.pick() });
      const clr = button({ label: t('file.clearAll'), variant: 'danger-text', size: 'sm', onClick: () => { this.clear(); announce(t('live.cleared')); } });
      add.disabled = clr.disabled = this.busy;
      bits.push(h('div', { class: 'btn-row file-actions' }, add, clr));
    }
    this.fileList.replaceChildren(...bits);
  }

  private row(f: File): HTMLElement {
    const m = this.meta.get(f) ?? {};
    const sub: string[] = [formatSize(f.size)];
    if (m.cues !== undefined) sub.push(t('file.cues', { count: m.cues }).replace(String(m.cues), num(m.cues)));
    const status = m.reading
      ? h('span', { class: 'file-reading' }, icon('spinner', 16, 'spin'), t('file.reading'))
      : m.error
        ? h('span', { class: 'file-err' }, icon('error', 16), m.error)
        : null;
    const actions = h('div', { class: 'file-row-actions' });
    if (!this.opts.multiple) {
      const rep = button({ label: t('file.replace'), variant: 'secondary', size: 'sm', onClick: () => this.pick() });
      rep.disabled = this.busy;
      actions.append(rep);
    }
    const rm = h('button', { type: 'button', class: 'icon-btn file-remove', 'aria-label': t('file.remove', { name: f.name }), onclick: () => this.remove(f) }, icon('close', 20));
    rm.disabled = this.busy;
    actions.append(rm);
    return h(
      'div',
      { class: `file-row${m.error ? ' has-error' : ''}` },
      h('span', { class: 'file-icon' }, icon('file', 22)),
      h('span', { class: 'file-main' }, h('span', { class: 'file-name', title: f.name }, f.name), h('span', { class: 'file-sub' }, sub.join(' · ')), status),
      actions,
    );
  }

  setBusy(b: boolean) {
    this.busy = b;
    this.root.classList.toggle('is-busy', b);
    this.renderFiles();
  }

  /** Show reading state only if it takes longer than 300 ms. */
  readingIndicator(f: File): () => void {
    const id = window.setTimeout(() => this.setMeta(f, { reading: true }), 300);
    return () => {
      window.clearTimeout(id);
      if (this.meta.get(f)?.reading) this.setMeta(f, { reading: false });
    };
  }

  clearResult() {
    this.result.hidden = true;
    this.result.replaceChildren();
    this.setSticky(null);
  }

  showResult(...nodes: (Node | string)[]) {
    this.result.replaceChildren(...nodes);
    this.result.hidden = false;
  }

  focusResult() {
    const head = this.result.querySelector<HTMLElement>('[data-result-heading]');
    (head ?? this.result).focus({ preventScroll: false });
    // Wide screens have no sticky download bar: when the result's main action is below the fold (the timing fixer
    // keeps its settings above the result), bring the result heading to the top so the action is on screen.
    const action = this.result.querySelector<HTMLElement>('.result-actions .btn-primary');
    if (head && action && matchMedia('(min-width: 640px)').matches && action.getBoundingClientRect().bottom > innerHeight) {
      head.scrollIntoView({ block: 'start' });
    }
  }

  /** Mobile sticky action bar (above the tab bar). Mirrors a primary action. */
  private stickyObs?: IntersectionObserver;
  private stickyMo?: MutationObserver;
  setSticky(btn: HTMLButtonElement | null) {
    this.stickyObs?.disconnect();
    this.stickyMo?.disconnect();
    this.sticky.classList.remove('is-redundant');
    if (!btn) {
      this.sticky.hidden = true;
      this.sticky.replaceChildren();
      document.body.classList.remove('has-sticky');
      return;
    }
    const clone = btn.cloneNode(true) as HTMLButtonElement;
    clone.removeAttribute('id');
    clone.addEventListener('click', () => btn.click());
    // Mirror the in-page button's state (e.g. "Preparing ZIP…", disabled) so the bar never looks idle while busy.
    const sync = () => {
      const fresh = btn.cloneNode(true) as HTMLButtonElement;
      clone.replaceChildren(...Array.from(fresh.childNodes));
      clone.className = btn.className;
      clone.disabled = btn.disabled;
      if (btn.hasAttribute('aria-busy')) clone.setAttribute('aria-busy', btn.getAttribute('aria-busy')!); else clone.removeAttribute('aria-busy');
    };
    this.stickyMo?.disconnect();
    this.stickyMo = new MutationObserver(sync);
    this.stickyMo.observe(btn, { attributes: true, attributeFilter: ['class', 'disabled', 'aria-busy'], childList: true, subtree: true, characterData: true });
    this.sticky.replaceChildren(clone);
    this.sticky.hidden = false;
    document.body.classList.add('has-sticky');
    // Only one download button on screen: the bar steps aside while the in-page button is visible.
    if ('IntersectionObserver' in window) {
      this.stickyObs = new IntersectionObserver(([e]) => this.sticky.classList.toggle('is-redundant', e.isIntersecting), { rootMargin: '0px 0px -150px 0px' });
      this.stickyObs.observe(btn);
    }
  }

  touchCopy() {
    return isTouch();
  }
}
