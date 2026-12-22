/** Outlined 24px icons (stroke = currentColor). `*Fill` variants are used for selected tabs. */
const O = (d: string) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>`;
const CIRCLE = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z';

export const ICONS: Record<string, string> = {
  home: O('M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z'),
  homeFill: `<path d="M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z" fill="currentColor" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/>`,
  grid: O('M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z'),
  gridFill: `<path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z" fill="currentColor" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/>`,
  convert: O('M4 8h14M14.5 4.5 18 8l-3.5 3.5M20 16H6M9.5 12.5 6 16l3.5 3.5'),
  convertFill: `<rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="currentColor"/><path d="M6.5 9h10M13.5 6l3 3-3 3M17.5 15h-10M10.5 12l-3 3 3 3" fill="none" stroke="#fff" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>`,
  toVtt: O('M13 3.5H6.5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9zM13 3.5V9h5.5M8.5 15h6M12.5 13l2 2-2 2'),
  toSrt: O('M13 3.5H6.5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9zM13 3.5V9h5.5M15.5 15h-6M11.5 13l-2 2 2 2'),
  timing: O(`${CIRCLE}M12 7v5l3.5 2`),
  timingFill: `<path d="${CIRCLE}" fill="currentColor"/><path d="M12 7v5l3.5 2" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`,
  clean: O('M4.5 7V5h11v2M10 5 7.5 19M5 19h5.5M14.5 13.5l6 6M20.5 13.5l-6 6'),
  cleanFill: `<rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="currentColor"/><path d="M6.5 8V6.5h8V8M10.5 6.5 8.8 16.5M7 16.5h3.5M13.5 12.5l4 4M17.5 12.5l-4 4" fill="none" stroke="#fff" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>`,
  check: O('M4 6h16M4 11h11M4 16h6M14 17l2.5 2.5L21 15'),
  batch: O('M12 3.5 3 8l9 4.5L21 8zM3 12.5 12 17l9-4.5M3 16.5 12 21l9-4.5'),
  upload: O('M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 15v4a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4'),
  download: O('M12 4v11.5M7.5 11 12 15.5l4.5-4.5M4.5 15v4a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4'),
  file: O('M13 3.5H6.5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9zM13 3.5V9h5.5M8.5 13h7M8.5 16.5h4.5'),
  copy: O('M9 9h10.5v10.5H9zM15 9V5a.5.5 0 0 0-.5-.5h-10A.5.5 0 0 0 4 5v10a.5.5 0 0 0 .5.5H9'),
  close: O('M6 6l12 12M18 6 6 18'),
  menu: O('M4 7h16M4 12h16M4 17h16'),
  success: O(`${CIRCLE}M8 12.2l2.8 2.8L16 9.5`),
  warning: O('M12 4 2.8 19.5h18.4zM12 10v4.2M12 17v.3'),
  error: O(`${CIRCLE}M12 7.5v5.5M12 16v.3`),
  info: O(`${CIRCLE}M12 11v5.5M12 7.8v.3`),
  shield: O('M12 3.5 5 6.2v5.6c0 4.3 3 7.6 7 8.7 4-1.1 7-4.4 7-8.7V6.2zM9 12l2.2 2.2L15.5 10'),
  noAccount: O('M12 11.5a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5zM4.5 20c0-3.6 3.3-5.5 7.5-5.5 1.4 0 2.7.2 3.8.6M16.5 16.5l4 4M20.5 16.5l-4 4'),
  free: O('M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0zM8 8h.01'),
  chevronRight: O('M9.5 6l6 6-6 6'),
  chevronDown: O('M6 9.5l6 6 6-6'),
  globe: O(`${CIRCLE}M3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3z`),
  // Rounded 文A language glyph with a stronger stroke (2.1) to match the reference artwork: 文 upper-left, A lower-right.
  languages: `<path d="M7.05 2.6h1M3 5.4h10M11 6.4 4.6 13.8M5.4 8.3c1.7 1.5 3.7 3.2 5.2 5.5M11.8 21.3 16.1 11.4l4.7 9.9M13.8 17.5h4.7" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
  search: O('M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4.5-4.5'),
  settings: O('M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'),
  refresh: O('M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4'),
  spinner: `<path d="M12 3a9 9 0 1 0 9 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`,
  zip: O('M13 3.5H6.5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9zM13 3.5V9h5.5M10 4v2M10 7.5v2M10 11v2M9 14.5h2v3H9z'),
  privacy: O('M12 3.5 5 6.2v5.6c0 4.3 3 7.6 7 8.7 4-1.1 7-4.4 7-8.7V6.2z'),
  aboutIcon: O(`${CIRCLE}M12 11v5.5M12 7.8v.3`),
  feedback: O('M4.5 5.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7.5L7.5 20v-3.5h-3a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM8 10h8M8 13h5'),
};

export function svg(name: string, size = 24, cls = ''): string {
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] ?? ''}</svg>`;
}

/** Subrick logo mark: a brick-coloured tile with two subtitle bars. */
export const LOGO_MARK = `<svg class="logo-mark" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><rect x="1" y="3" width="26" height="22" rx="6" fill="#C2502E"/><rect x="6" y="14" width="16" height="3" rx="1.5" fill="#fff"/><rect x="9" y="19" width="10" height="3" rx="1.5" fill="#fff" opacity=".85"/><path d="M8 7.5h5M15 7.5h5" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/></svg>`;
