/** Desktop rail: keep the current page's item in the rail's view without ever moving the page. */

type Box = { top: number; bottom: number; height: number };

/**
 * How far to move the rail's `scrollTop` so `item` sits centred in `box`.
 * `null` when the item is already fully visible, so a rail the user positioned by hand is left alone.
 */
export function revealOffset(item: Box, box: Box): number | null {
  if (item.top >= box.top && item.bottom <= box.bottom) return null;
  return item.top - box.top - (box.height - item.height) / 2;
}

/** Bring the rail's current-page item into view. Only the rail's own scrollTop changes. */
export function revealCurrent(rail: HTMLElement | null): void {
  const cur = rail?.querySelector<HTMLElement>('[aria-current="page"]');
  if (!rail || !cur) return;
  const d = revealOffset(cur.getBoundingClientRect(), rail.getBoundingClientRect());
  if (d !== null) rail.scrollTop += d;
}
