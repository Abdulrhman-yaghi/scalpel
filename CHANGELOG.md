# Changelog

All notable changes to this project are recorded here. The project uses
[Semantic Versioning](https://semver.org/). From 1.1.0 on, release-please
writes each entry from the Conventional Commits merged to `main`; do not edit
the generated sections by hand.

## [1.1.0](https://github.com/alvarotroya/scalpel/compare/v1.0.0...v1.1.0) (2026-12-16)


### Features

* add a live demo on GitHub Pages ([92e62a6](https://github.com/alvarotroya/scalpel/commit/92e62a6d171357dd8de479cbb1bdd9fa53b447e1))
* generate store screenshots, demo GIF and social preview with Playwright ([650c59e](https://github.com/alvarotroya/scalpel/commit/650c59e6526617c7d3ae7af418beca52d9eeb1db))
* **ui:** new extension icon ([7d9da77](https://github.com/alvarotroya/scalpel/commit/7d9da779a7cb087b6ece9965eae89f74b4b64c1b))


### Bug Fixes

* **core:** reject out-of-range indices in URL model edits ([5ae0e41](https://github.com/alvarotroya/scalpel/commit/5ae0e41042958d707fb2cd1edbdf15b5a282fae8)), refs [#24](https://github.com/alvarotroya/scalpel/issues/24)
* **popup:** keep the button role on Add segment and Add parameter ([116f66c](https://github.com/alvarotroya/scalpel/commit/116f66c525efd21e8b985ca013f007bb8590df95)), refs [#22](https://github.com/alvarotroya/scalpel/issues/22)

## 1.0.0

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
