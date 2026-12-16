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
  // Copy-until-here: a bar-and-arrow glyph (⇤, U+21E4) alongside the plain
  // copy icon. Reads as "copy, back to the start". Font-based so it stays
  // crisp at any size; pairs with the cut icon's trailing ⇥.
  copyUntil:
    `<span class="btn-arrow">⇤</span>` +
    WRAP(
      `<rect x="9" y="9" width="13" height="13" rx="2"/>` +
      `<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>`,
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
  // Trim-after-here: the plain trash icon followed by a bar-and-arrow glyph
  // (⇥, U+21E5). Reads as "delete, onward to the end". Pairs with
  // copyUntil's leading ⇤.
  cut:
    WRAP(
      `<path d="M3 6h18"/>` +
      `<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>` +
      `<path d="M10 11v6M14 11v6"/>` +
      `<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>`,
    ) +
    `<span class="btn-arrow">⇥</span>`,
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
