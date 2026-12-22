// Inline SVG icons. All are drawn on a 16px grid with a 1.5px stroke and
// inherit `currentColor`.

const svg = (body) =>
  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" ` +
  `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  // Row icons
  search: svg('<circle cx="7" cy="7" r="4.25"/><path d="m10.25 10.25 3.25 3.25"/>'),
  globe: svg(
    '<circle cx="8" cy="8" r="5.75"/><path d="M2.25 8h11.5M8 2.25c1.75 1.6 2.6 3.5 2.6 5.75S9.75 12.15 8 13.75C6.25 12.15 5.4 10.25 5.4 8S6.25 3.85 8 2.25Z"/>'
  ),
  clock: svg('<circle cx="8" cy="8" r="5.75"/><path d="M8 4.75V8l2.25 1.5"/>'),
  equals: svg('<path d="M3.5 5.75h9M3.5 10.25h9"/>'),
  browser: svg('<rect x="2.25" y="3.25" width="11.5" height="9.5" rx="1.5"/><path d="M2.25 6.5h11.5"/>'),
  plus: svg('<path d="M8 3.25v9.5M3.25 8h9.5"/>'),
  sliders: svg(
    '<path d="M2.5 5h5.25M11.75 5h1.75M2.5 11h1.75M8.25 11h5.25"/><circle cx="9.75" cy="5" r="1.75"/><circle cx="6.25" cy="11" r="1.75"/>'
  ),
  undo: svg('<path d="M3.5 6.5h6a3.25 3.25 0 0 1 0 6.5H6.5"/><path d="M6 4 3.5 6.5 6 9"/>'),
  copy: svg(
    '<rect x="5.75" y="5.75" width="7.75" height="7.75" rx="1.5"/><path d="M10.25 5.75V4A1.5 1.5 0 0 0 8.75 2.5H4A1.5 1.5 0 0 0 2.5 4v4.75a1.5 1.5 0 0 0 1.5 1.5h1.75"/>'
  ),
  pin: svg('<path d="M5.75 2.75h4.5M6.5 2.75v4L4.75 10h6.5L9.5 6.75v-4M8 10v3.5"/>'),
  volume: svg(
    '<path d="M2.75 6.25h2L8 3.5v9L4.75 9.75h-2Z"/><path d="M10.5 6.25a2.5 2.5 0 0 1 0 3.5M12.25 4.5a5 5 0 0 1 0 7"/>'
  ),
  close: svg('<path d="m4.25 4.25 7.5 7.5M11.75 4.25l-7.5 7.5"/>'),

  // Keycap icons
  arrowUp: svg('<path d="M8 12.5v-9M4.25 7.25 8 3.5l3.75 3.75"/>'),
  arrowDown: svg('<path d="M8 3.5v9M4.25 8.75 8 12.5l3.75-3.75"/>'),
  return: svg('<path d="M12.5 3.5v4.25a2 2 0 0 1-2 2h-7"/><path d="M6.25 7 3.5 9.75l2.75 2.75"/>'),
  shift: svg('<path d="M8 2.75 2.75 8.5h2.75v4.25h5V8.5h2.75L8 2.75Z"/>'),
  backspace: svg(
    '<path d="M5.75 3.5h6.75a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H5.75L2 8l3.75-4.5Z"/><path d="m8 6.5 3 3M11 6.5l-3 3"/>'
  ),
};

/** A keyboard key drawn as a small bordered cap holding an icon or a word. */
export function keycap(content) {
  const cap = document.createElement('kbd');
  cap.className = 'keycap';
  if (ICONS[content]) cap.innerHTML = ICONS[content];
  else cap.textContent = content;
  return cap;
}
