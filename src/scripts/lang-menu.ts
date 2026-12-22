/** Language dropdown: toggles the 文A menu, closes on Escape, outside click or moving focus outside. */
const wrap = document.querySelector<HTMLElement>('[data-lang-menu]');
if (wrap) {
  const btn = wrap.querySelector<HTMLButtonElement>('[data-lang-switch]');
  const menu = wrap.querySelector<HTMLElement>('[data-lang-list]');
  if (btn && menu) {
    const setOpen = (open: boolean) => {
      menu.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    };
    const close = (returnFocus = false) => {
      if (menu.hidden) return;
      setOpen(false);
      if (returnFocus) btn.focus();
    };
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(menu.hidden);
      if (!menu.hidden) {
        const first = menu.querySelector<HTMLAnchorElement>('a[aria-current="page"]') ?? menu.querySelector<HTMLAnchorElement>('a');
        first?.focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target as Node)) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) {
        e.preventDefault();
        close(true);
      }
    });
    wrap.addEventListener('focusout', (e) => {
      if (!wrap.contains(e.relatedTarget as Node | null)) close();
    });
    // Following the current-language link (same page) should still dismiss the menu.
    menu.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('a')) close();
    });
  }
}
