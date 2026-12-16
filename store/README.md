# Store listing

Text and images for the Chrome Web Store and addons.mozilla.org. Not shipped
in the extension.

## Name

Scalpel

## Summary (132 characters max)

Split the current tab's URL into its parts. Copy, edit, insert, reorder or delete one part and navigate to the result.

## Description

Scalpel shows the current tab's URL split into its parts: host, path
segments, query parameters and fragment. Single-page-app routes in the
fragment (`#/users/42?tab=x`) are split too.

Each part has its own row with Copy, Copy URL until here, Edit, Trim URL after
here and Delete. Edits navigate the tab right away. You can add a path segment
or a parameter, insert one between two rows, drag rows to reorder them, or
edit the whole URL at once.

- Untouched parts keep their exact bytes: `%20` stays `%20`.
- Date values get a calendar with quick ranges.
- Copy decoded reads percent-encoding, base64, JSON, JWTs and nested URLs.
- Pages the browser does not let extensions change (`chrome://` and similar)
  are read-only, but every part can still be copied.
- Nine themes plus System, custom CSS, and configurable click actions.
- Keyboard shortcut: Ctrl+Shift+U (Cmd+Shift+U on macOS).

Scalpel collects no data and makes no network requests. It asks for
`activeTab` (to read and change the URL of the tab you open it on) and
`storage` (for your settings).

## Category

Developer Tools (Chrome Web Store), Web Development (AMO).

## Privacy

Privacy policy: [PRIVACY.md](../PRIVACY.md).

Single purpose (Chrome Web Store): view and edit the parts of the current
tab's URL.

Permission justifications:

- `activeTab`: read the URL of the tab the user opened the popup on and
  navigate that tab after an edit.
- `storage`: keep the user's appearance and click settings.

## Screenshots

`screenshots/`, 1280 × 800, written by `pnpm media` from the demo build.
