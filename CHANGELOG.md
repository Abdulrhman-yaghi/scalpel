# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Renamed from Snatch URL to Scalpel. The Firefox add-on id is now
  `scalpel@alvarotroya.github.io`. Saved settings are kept: the storage key
  did not change.

### Added

- End-to-end tests (Playwright, Chromium) that load the real extension and
  cover every popup and options feature. CI runs them in the `e2e` job.
- `npm run package` builds the store zip from an allowlist of runtime files.
- Continuous integration: tests, packaging and `web-ext lint` on every pull
  request.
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
