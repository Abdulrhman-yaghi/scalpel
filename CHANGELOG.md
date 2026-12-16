# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- README: a one-line summary, the demo GIF, a link to the live demo and the
  CI, licence and release badges at the top.
- Renamed from Snatch URL to Scalpel. The Firefox add-on id is now
  `scalpel@alvarotroya.github.io`. Saved settings are kept: the storage key
  did not change.

### Added

- `pnpm media` writes the store screenshots, the README GIF and the social
  preview with Playwright.
- A live demo on GitHub Pages that runs the real popup and settings page
  with a simulated browser, and the privacy policy as a web page.
- End-to-end tests (Playwright, Chromium) that load the real extension and
  cover every popup and options feature. CI runs them in the `e2e` job.
- Build with WXT, strict TypeScript and pnpm; `pnpm zip` and
  `pnpm zip:firefox` build the store zips (Firefox also gets a sources zip).
- A 32 px icon. The 128 px icon now has 96 px of artwork inside 16 px of
  transparent padding, as the stores expect.
- Continuous integration: typecheck, lint, unit tests, both builds with
  `web-ext lint`, and end-to-end tests on every pull request.
- Contributor documentation, code of conduct, security policy, privacy policy
  and third-party notices.

## [1.0.0]

First version, loaded unpacked from source.

- URL shown as one line split into coloured parts, with a row per host, path
  segment and query or fragment parameter.
- Copy, copy URL until here, edit, trim URL after here, delete, insert and
  drag-and-drop reorder for each part.
- Hash-route fragments (`#/…`, `#!/…`) parsed into their own path and
  parameters.
- Date and datetime picker for ISO date values.
- Copy decoded for percent-encoded, base64, JSON, JWT and nested URL values.
- Read-only mode on restricted pages.
- Nine themes plus System, custom CSS, configurable click actions and hover
  tray style.
- Ctrl+Shift+U (Cmd+Shift+U on macOS) keyboard shortcut.

[Unreleased]: https://github.com/alvarotroya/scalpel/commits/main
[1.0.0]: https://github.com/alvarotroya/scalpel/commits/main
