/** App shell: rail expand/collapse (desktop) and drawer (tablet/mobile). */
const DESKTOP = window.matchMedia('(min-width: 1024px)');
const body = document.body;
const rail = document.getElementById('rail');
const toggles = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-menu-toggle]'));
let lastFocus: HTMLElement | null = null;

function setExpanded(v: boolean) {
  toggles.forEach((b) => b.setAttribute('aria-expanded', String(v)));
}

function openDrawer() {
  lastFocus = document.activeElement as HTMLElement;
  body.classList.add('drawer-open');
  setExpanded(true);
  const first = rail?.querySelector<HTMLElement>('[data-menu-close]');
  first?.focus();
}
function closeDrawer(restore = true) {
  if (!body.classList.contains('drawer-open')) return;
  body.classList.remove('drawer-open');
  setExpanded(false);
  if (restore) lastFocus?.focus();
}

toggles.forEach((b) =>
  b.addEventListener('click', () => {
    if (DESKTOP.matches) {
      const open = body.classList.toggle('rail-open');
      setExpanded(open);
      try { localStorage.setItem('subrick.rail', open ? 'open' : 'closed'); } catch { /* storage blocked: choice lasts this page only */ }
      b.setAttribute('aria-label', open ? b.dataset.labelClose ?? '' : b.dataset.labelOpen ?? '');
    } else if (body.classList.contains('drawer-open')) closeDrawer();
    else openDrawer();
  }),
);
document.querySelectorAll('[data-menu-close]').forEach((el) => el.addEventListener('click', () => closeDrawer()));
rail?.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('a')) closeDrawer(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDrawer();
  if (e.key === 'Tab' && body.classList.contains('drawer-open') && rail) {
    const f = Array.from(rail.querySelectorAll<HTMLElement>('a, button'));
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
DESKTOP.addEventListener('change', () => {
  closeDrawer(false);
  const b = toggles[0];
  if (b) b.setAttribute('aria-label', DESKTOP.matches ? (body.classList.contains('rail-open') ? b.dataset.labelClose! : b.dataset.labelOpen!) : b.dataset.labelDrawer!);
});
if (DESKTOP.matches && toggles[0]) {
  const open = body.classList.contains('rail-open');
  setExpanded(open);
  toggles[0].setAttribute('aria-label', (open ? toggles[0].dataset.labelClose : toggles[0].dataset.labelOpen) ?? '');
}
// Expanded desktop rail on a short screen: bring the current page's item into the rail's view.
// Adjusts only the rail's own scrollTop, so the page itself never scrolls.
if (DESKTOP.matches && rail && body.classList.contains('rail-open')) {
  const cur = rail.querySelector<HTMLElement>('[aria-current="page"]');
  if (cur) {
    const r = cur.getBoundingClientRect();
    const box = rail.getBoundingClientRect();
    if (r.top < box.top || r.bottom > box.bottom) rail.scrollTop += r.top - box.top - (box.height - r.height) / 2;
  }
}
