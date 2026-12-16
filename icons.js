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
  // Copy-until-here: left arrow + copy glyph. Reads as "copy, going left" —
  // the URL reads left-to-right, so left means prefix. Pairs visually with
  // the cut icon's rightward arrow.
  copyUntil: WRAP(
    `<path d="M8 12H3"/>` +
    `<path d="M6 10l-3 2 3 2"/>` +
    `<rect x="12" y="9" width="10" height="12" rx="1.5"/>` +
    `<path d="M10 16H9a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v1"/>`,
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
  // Trim-after-here: trash + right arrow. Reads as "delete, going right" —
  // the URL reads left-to-right, so right means suffix. Pairs visually with
  // the copyUntil icon's leftward arrow.
  cut: WRAP(
    `<path d="M2 6h11"/>` +
    `<path d="M11 6l-.5 11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1L2.5 6"/>` +
    `<path d="M5 6V4.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V6"/>` +
    `<path d="M16 12h5"/>` +
    `<path d="M19 10l2 2-2 2"/>`,
  ),
  plus: WRAP(
    `<path d="M12 5v14M5 12h14"/>`,
  ),
  // Six-dot grip for the drag handle. Fade-in on row hover; the whole row
  // becomes the drag preview once grabbed.
  grip:
    `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">` +
    `<circle cx="9" cy="5" r="1.5"/><circle cx="15" cy="5" r="1.5"/>` +
    `<circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/>` +
    `<circle cx="9" cy="19" r="1.5"/><circle cx="15" cy="19" r="1.5"/>` +
    `</svg>`,
};
