/**
 * The phone action bar above the tab bar. It mirrors a result's primary button so the next step
 * stays in reach while the page is scrolled; on wide screens the bar is not shown (CSS).
 */
export class StickyBar {
  private obs?: IntersectionObserver;
  private mo?: MutationObserver;

  constructor(private readonly bar: HTMLElement) {}

  set(btn: HTMLButtonElement | null) {
    this.obs?.disconnect();
    this.mo?.disconnect();
    this.bar.classList.remove('is-redundant');
    if (!btn) {
      this.bar.hidden = true;
      this.bar.replaceChildren();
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
    this.mo = new MutationObserver(sync);
    this.mo.observe(btn, { attributes: true, attributeFilter: ['class', 'disabled', 'aria-busy'], childList: true, subtree: true, characterData: true });
    this.bar.replaceChildren(clone);
    this.bar.hidden = false;
    document.body.classList.add('has-sticky');
    // Only one download button on screen: the bar steps aside while the in-page button is visible.
    if ('IntersectionObserver' in window) {
      this.obs = new IntersectionObserver(([e]) => this.bar.classList.toggle('is-redundant', e.isIntersecting), { rootMargin: '0px 0px -150px 0px' });
      this.obs.observe(btn);
    }
  }
}
