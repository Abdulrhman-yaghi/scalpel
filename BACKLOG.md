# Backlog

Ideas worth doing eventually. Each entry lists a one-line description, the
value it adds, and the smallest place to start.

## Copy as JSON

Turn a URL into a JSON object (path array + query map) and copy that. Great
for sharing a parsed URL in a ticket or dropping it into a REST client.

- Value: `toJson(model)` in [url-model.js](url-model.js) already produces the
  shape; only the tray action and a clipboard call are missing.
- Start: a new tray action at the top of the "Copy" group; menu label `Copy as
  JSON`, icon `{}`. Optional options toggle `Add "Copy as JSON" to the tray`.

## Params filter

A `kbd filter...` input above the Query parameters section when a URL has 10+
params. Hides rows whose key does not match. One-key focus with `/`.

- Value: long tracking URLs become usable without scrolling.
- Start: a text input rendered only when `model.entries.length >= 10`;
  reuses the row elements with a `.hidden` toggle; `/` focuses the input.

## Inline base64 / JWT preview

[value-inspect.js](value-inspect.js) already decodes these. Expose it as a
one-line expander under values that detect: a JWT opens into a small claims
table; base64 shows the decoded string.

- Value: debugging tokens without a round trip to jwt.io.
- Start: a small `expand` chevron on rows whose value triggers a non-raw
  `plainText`; the expander renders a monospace block below the row.

## Stay-in-edit setting

The user said leaving the input open after Enter "is not bad". Expose a
per-tray toggle `Keep editing after Enter` for people who want to iterate on
a value quickly (think: typing a sequence of dates into `from=`).

- Value: fewer clicks when working through many values.
- Start: a boolean in settings; `editPart` skips the final `render()` when it
  is on, and resets the baseline to the committed value.

## Settings export / import

One `Export` and one `Import` button in Custom CSS. Carries `theme`,
`iconStyle` and `customCss` as a JSON blob the user can paste between
browsers or back up.

- Value: round-tripping a tuned-up setup to another install.
- Start: `Export` dumps `loadSettings()` as JSON to clipboard or download;
  `Import` opens a textarea, validates with `normalizeSettings`, saves.

## Pin a param

Star icon on a row keeps it at the top across URLs on the same host (e.g.
always surface `utm_source` on marketing pages). Needs per-host storage.

- Value: fast access to the one or two params that matter on a given app.
- Start: a new `chrome.storage.sync` key keyed by registrable-domain holding
  an ordered list of param names; `renderParams` sorts matching rows first.

## Strip tracking params one-click

Delete every `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `_ga`, `ref`...
in one tray action at the top of the Query section.

- Value: pasting a shareable URL is the single most common use for this
  extension; this is a shortcut to "the version I want to share".
- Start: a `TRACKING_PARAMS` set in a new module; a tray button that
  deletes every matching entry and navigates once.
