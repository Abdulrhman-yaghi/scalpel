# Snatch URL

<!--
Store badges go here once the listings are live, for example:
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/<id>)](https://chromewebstore.google.com/detail/<id>)
[![Firefox Add-ons](https://img.shields.io/amo/v/<slug>)](https://addons.mozilla.org/firefox/addon/<slug>/)
-->

A browser extension for Chrome, Edge and Firefox that shows the current tab's
URL split into its parts, so you can copy, edit, insert or delete one part
without retyping the rest. It has no build step and no runtime dependencies.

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
Load it from a clone of this repository.

### Chrome and Edge

1. Clone the repository.
2. Open `chrome://extensions/` (or `edge://extensions/`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the repository folder.
5. Pin **Snatch URL** to the toolbar.

After changing a file, click the reload button on the extension's card.

### Firefox

Firefox only keeps signed add-ons installed, so a source checkout is loaded
as a temporary add-on and removed when Firefox closes.

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `manifest.json` in the
   repository folder.

`npx web-ext run --source-dir .` starts Firefox with a temporary profile and
the add-on loaded.

## Development

Requirements: Node.js 20 or newer (for the tests and the packaging check),
and `zip`. There is nothing to install: the project has no npm dependencies.

```sh
npm test          # runs node --test over the *.test.js files
npm run package   # builds dist/snatch-url-<version>.zip
npx web-ext lint --source-dir .   # Firefox add-on linter
```

`npm run package` copies only the files listed in `tools/package.sh` and fails
if the versions in `manifest.json` and `package.json` differ.

To try the popup without installing it, serve the repository root over HTTP
and open the demo, which loads the real popup with a stubbed `chrome` API:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/docs/demo/
```

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## Project layout

| Path | Contents |
| --- | --- |
| `manifest.json` | MV3 manifest: popup, options page, permissions, keyboard command, Firefox add-on id |
| `popup.html`, `popup.js` | The popup: URL line, rows, hover tray, editing, date picker |
| `options.html`, `options.js` | The settings page |
| `styles.css` | Styles for the popup and the settings page |
| `url-model.js` | Parses and rebuilds URLs; every per-part edit |
| `url-tokens.js` | Maps each part of a URL to its character range, for the URL line |
| `value-inspect.js` | Decoded form of a value (percent, base64, JSON, JWT, nested URL) |
| `date-detect.js` | Detects ISO date and datetime values |
| `edit-flow.js` | Decides whether an edit commits, cancels or stays open |
| `settings.js` | Reads and writes settings in `chrome.storage.sync`, with a local fallback |
| `themes.js` | Theme palettes and the CSS generated from them |
| `icons.js` | Inline SVG icons |
| `vendor/` | Third-party code, unmodified (see `vendor/README.md`) |
| `icon16.png`, `icon48.png`, `icon128.png` | Extension icons |
| `tools/make-icons.sh` | Regenerates the icon PNGs (needs ImageMagick 7) |
| `tools/package.sh` | Builds the store zip |
| `*.test.js` | Tests, run with `node --test` |
| `docs/demo/` | The popup in a mock browser, for trying without installing |
| `docs/` (other) | Design notes and screenshots; not shipped |

## Architecture

The popup is plain ES modules loaded from `popup.html`; there is no bundler.

- `url-model.js` is the only place a URL is parsed or rebuilt. It keeps the
  raw text of every part and re-encodes only the part an edit changes, so a
  parse followed by a build returns the same URL. Edit functions return
  `{ ok: true }` or `{ ok: false, error }` instead of throwing.
- `url-tokens.js` reads the model and lays character ranges over the built
  URL, which the popup turns into one button per part.
- Every edit goes straight to `chrome.tabs.update`. Nothing is staged; the
  popup re-reads the tab's URL after navigation.
- `settings.js` and `themes.js` hold the appearance settings. Themes are data
  in `themes.js`, and the CSS for all of them is generated at load time.

## Permissions and privacy

- `activeTab` lets the extension read and change the URL of the current tab,
  and only after you click the toolbar icon or press the shortcut.
- `storage` saves your settings.

Neither permission shows an install warning. The extension reads the URL on
your device and sends nothing anywhere. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE). Third-party components and their licences are listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
