/** Studio-style settings dialog: section list on the left, Close / Save footer. */
export interface ModalHooks {
  /** Fill the form from current settings. */
  onOpen: () => void;
  /** Validate and commit. Return false to keep the dialog open. */
  onSave: () => boolean;
  /** Any input change (for live previews). */
  onInput?: () => void;
}

export class SettingsModal {
  dialog: HTMLDialogElement;
  save: HTMLButtonElement;
  private hooks: ModalHooks;
  private opener: HTMLElement | null = null;

  constructor(dialog: HTMLDialogElement, hooks: ModalHooks) {
    this.dialog = dialog;
    this.hooks = hooks;
    this.save = dialog.querySelector('[data-modal-save]')!;
    dialog.querySelectorAll('[data-modal-close]').forEach((b) => b.addEventListener('click', () => this.close()));
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.close();
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) this.close(); // click on the scrim
    });
    const onChange = () => {
      this.save.disabled = false;
      hooks.onInput?.();
    };
    dialog.addEventListener('input', onChange);
    dialog.addEventListener('change', onChange);
    this.save.addEventListener('click', () => {
      if (this.hooks.onSave()) this.close();
    });
    const secs = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-sec]'));
    secs.forEach((b) => b.addEventListener('click', () => this.section(b.dataset.sec!)));
  }

  section(id: string) {
    this.dialog.querySelectorAll<HTMLButtonElement>('[data-sec]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.sec === id)));
    this.dialog.querySelectorAll<HTMLElement>('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== id));
  }

  open(section?: string) {
    this.opener = document.activeElement as HTMLElement;
    this.hooks.onOpen();
    this.save.disabled = true;
    const first = this.dialog.querySelector<HTMLButtonElement>('[data-sec]');
    this.section(section ?? first?.dataset.sec ?? '');
    if (typeof this.dialog.showModal === 'function') this.dialog.showModal();
    else this.dialog.setAttribute('open', '');
    document.documentElement.classList.add('modal-open');
    this.dialog.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }

  close() {
    if (typeof this.dialog.close === 'function') this.dialog.close();
    else this.dialog.removeAttribute('open');
    document.documentElement.classList.remove('modal-open');
    this.opener?.focus();
  }
}

/** Field error helpers (aria-describedby is wired in markup). */
export function setFieldError(input: HTMLInputElement, msg: string | null) {
  const wrap = input.closest('.field-wrap');
  const err = wrap?.querySelector<HTMLElement>('.field-err');
  input.setAttribute('aria-invalid', String(!!msg));
  wrap?.classList.toggle('has-error', !!msg);
  if (err) {
    err.textContent = msg ?? '';
    err.hidden = !msg;
  }
}
