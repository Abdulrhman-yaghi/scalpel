// Lucide icons, inlined as SVG strings. `currentColor` so they pick up the
// button's foreground across every theme; `width`/`height` set on the
// element in CSS so one icon fits any button size.
//
// Source: https://lucide.dev (ISC). Each path copied verbatim from the
// corresponding icon's SVG; stroke attributes set once on the <svg>.

const WRAP = (path) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ` +
  `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
  path +
  `</svg>`;

export const ICON = {
  copy: WRAP(
    `<rect x="9" y="9" width="13" height="13" rx="2"/>` +
    `<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`,
  ),
  copyUntil: WRAP(
    `<path d="M3 19V5"/>` +
    `<path d="M12 19l-7-7 7-7"/>` +
    `<path d="M5 12h16"/>`,
  ),
  edit: WRAP(
    `<path d="M12 20h9"/>` +
    `<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>`,
  ),
  delete: WRAP(
    `<path d="M3 6h18"/>` +
    `<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>` +
    `<path d="M10 11v6M14 11v6"/>` +
    `<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>`,
  ),
  // Scissors: "delete after here" — trim the URL to this part, like cutting
  // a strip off the right end. Different silhouette from delete/trash so the
  // two dangerous actions are easy to tell apart.
  cut: WRAP(
    `<circle cx="6" cy="6" r="3"/>` +
    `<circle cx="6" cy="18" r="3"/>` +
    `<line x1="20" y1="4" x2="8.12" y2="15.88"/>` +
    `<line x1="14.47" y1="14.48" x2="20" y2="20"/>` +
    `<line x1="8.12" y1="8.12" x2="12" y2="12"/>`,
  ),
  plus: WRAP(
    `<path d="M12 5v14M5 12h14"/>`,
  ),
};
