# Scalpel

[![CI](https://github.com/alvarotroya/scalpel/actions/workflows/ci.yml/badge.svg)](https://github.com/alvarotroya/scalpel/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/alvarotroya/scalpel)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/alvarotroya/scalpel)](https://github.com/alvarotroya/scalpel/releases/latest)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/alvarotroya/scalpel/badge)](https://scorecard.dev/viewer/?uri=github.com/alvarotroya/scalpel)
<!-- Once the Chrome Web Store listing is live:
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/<id>)](https://chromewebstore.google.com/detail/<id>)
-->

A browser extension for Chrome, Edge and Firefox that splits the current tab's URL into its parts, so you can copy, edit, insert, reorder or delete one part without retyping the rest.

![Changing a parameter, picking a date and deleting a path segment in the Scalpel popup](docs/media/demo.gif)

[![Try it in your browser](https://img.shields.io/badge/Try_it-in_your_browser-8839ef?style=for-the-badge)](https://alvarotroya.github.io/scalpel/)
[![Install: load unpacked](https://img.shields.io/badge/Install-load_unpacked-1e66f5?style=for-the-badge)](#install-from-source)
<!-- Once the listings are live:
[![Chrome Web Store](https://img.shields.io/badge/Chrome_Web_Store-install-1e66f5?style=for-the-badge)](https://chromewebstore.google.com/detail/<id>)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox_Add--ons-install-ff7139?style=for-the-badge)](https://addons.mozilla.org/firefox/addon/<slug>/)
-->

It has no runtime dependencies beyond a vendored date picker.

## Features

- **One line, coloured by part.** The popup shows the URL with the host, path
  segments, query keys, query values and fragment each in its own colour.
  When the fragment is a single-page-app route (`#/users/42?tab=x` or
  `#!/…`), its path segments and parameters are split out as well.
- **Rows for every part.** Below the line, the host, each path segment and
  each query or fragment parameter get their own row with Copy, Copy URL
  until here, Edit, Trim URL after here and Delete buttons where they
  apply. Rows can be reordered by drag and drop, and hovering the gap
  between two rows shows an *Insert here* button. *Add segment* and *Add parameter*
  append new parts.
- **Edit in place.** Editing a part opens a text input with the part's
  decoded text. Enter navigates the tab to the new URL; Escape cancels. The
  URL bar also has Copy URL and Edit full URL buttons.
- **Exact round trips.** Parts you do not touch keep their original bytes:
  `%20` stays `%20`, `a,b` stays `a,b`, a bare `debug` stays bare, and a
  trailing slash is kept.
- **Configurable clicks.** By default a single click copies a part, a double
  click edits it and a triple click edits the full URL. Each click can be set
  to copy, edit, edit full URL or nothing.
- **Hover tray.** Hovering or focusing a part shows its actions in a
  labelled menu (default), as a row of icons, or not at all.
- **Keyboard.** Left/Right, Home and End move between parts; Enter or Space
  edits; Backspace or Delete removes; Ctrl/Cmd+C copies the active part.
- **Date picker.** Query values that are ISO dates (`2026-12-16`) or ISO
  datetimes (`2026-12-16T09:30:00Z`) get a calendar button. The picker has a
  calendar, a time field for datetimes and quick choices such as Today,
  +7 days or Now. The value's format and timezone suffix are kept.
- **Decoded values.** The menu offers *Copy decoded* when a value is
  percent-encoded, base64, JSON, a JWT or a nested URL.
- **Read-only pages.** On pages extensions may not navigate (`chrome://`,
  `about:`, `view-source:`, `devtools:`, `edge:`, `moz-extension:` and
  similar), the URL is shown and can be copied, but editing is disabled and
  a notice says why.
- **Themes.** Nine themes: Graphite (default), Midnight, Catppuccin Mocha,
  Tokyo Night, Dracula, Nord, Gruvbox Dark, Paper and Catppuccin Latte, plus
  *System*, which follows the operating system (Paper when light, Graphite
  when dark). A Custom CSS box applies your own CSS after the theme.
- **Shortcut.** Ctrl+Shift+U (Cmd+Shift+U on macOS) opens the popup. Change
  it at `chrome://extensions/shortcuts` or in Firefox's add-on shortcut
  settings.

Settings are on the options page: right-click the toolbar icon and choose
**Options**. Every control saves when it changes; there is no Save button.

## Install from source

The extension is not yet in the Chrome Web Store or on addons.mozilla.org.
Build it from a clone of this repository (Node.js 22 or newer and pnpm, see
[Development](#development)):

```sh
pnpm install
pnpm build           # Chrome and Edge: .output/chrome-mv3
pnpm build:firefox   # Firefox: .output/firefox-mv3
```

### Chrome and Edge

1. Open `chrome://extensions/` (or `edge://extensions/`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select `.output/chrome-mv3`.
4. Pin **Scalpel** to the toolbar.

### Firefox

Firefox only keeps signed add-ons installed, so a local build is loaded as a
temporary add-on and removed when Firefox closes.

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select
   `.output/firefox-mv3/manifest.json`.

## Development

Requirements: Node.js (the version in `.nvmrc`) and pnpm (the version in
`package.json`'s `packageManager`; `corepack enable` provides it).

```sh
pnpm install
pnpm dev             # Chrome with the extension loaded, reloading on change
pnpm dev:firefox     # the same in Firefox
pnpm typecheck       # tsc --noEmit
pnpm lint            # Biome
pnpm test            # unit tests (Vitest)
pnpm test:e2e        # end-to-end tests (Playwright, Chromium)
pnpm zip             # .output/scalpel-<version>-chrome.zip
pnpm zip:firefox     # the Firefox zip and the sources zip for AMO
pnpm dev:demo        # the GitHub Pages demo, served locally
pnpm media           # store screenshots, README GIF, social preview (needs ffmpeg)
```

Run `pnpm exec playwright install chromium` once before the end-to-end tests.
See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and
[docs/architecture.md](docs/architecture.md) for how the code is organised.

## Project layout

| Path | Contents |
| --- | --- |
| `wxt.config.ts` | Build config and manifest: permissions, keyboard command, Firefox add-on id |
| `entrypoints/popup/` | The popup: URL bar, rows, tray, editing, date picker |
| `entrypoints/options/` | The settings page |
| `src/core/` | Pure logic: URL model, tokens, value decoding, dates, edit decisions, settings normalisation |
| `src/browser/` | Adapters for the browser's tab and storage APIs |
| `src/ui/` | Themes, icons, look and styles shared by both pages |
| `public/icon/` | Extension icons (generated by `tools/make-icons.sh`) |
| `vendor/cally/` | The Cally date picker, unmodified, with its licences |
| `tests/unit/` | Unit tests (Vitest) |
| `tests/e2e/` | End-to-end tests (Playwright) |
| `demo/` | The GitHub Pages demo: the real popup with a fake browser around it |
| `store/` | Store listing text and screenshots |
| `docs/` | Architecture notes and screenshots; not shipped |

## Permissions and privacy

- `activeTab` lets the extension read and change the URL of the current tab,
  and only after you click the toolbar icon or press the shortcut.
- `storage` saves your settings.

Neither permission shows an install warning. The extension reads the URL on
your device and sends nothing anywhere. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE). Third-party components and their licences are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
