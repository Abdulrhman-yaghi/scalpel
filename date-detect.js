// Snatch URL - date-detect.js
//
// Detects whether a query-param value looks like a date, so the popup can swap
// its text input for a native date / datetime picker when the user edits it.
// Returns the shape needed to format the picker's output back into the exact
// style the URL carried: `YYYY-MM-DD` stays date-only, an ISO datetime keeps
// its `Z` or `+hh:mm` suffix, and sub-minute precision is dropped on commit.
//
// Epoch timestamps are not detected here: a bare number is ambiguous (ids,
// counters, seconds since 1970, milliseconds since 1970) and the risk of
// silently reinterpreting one as a time is worse than a missed convenience.

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * @param {string} s
 * @returns {{kind: 'date'} | {kind: 'datetime', date: string, time: string, tz: string} | null}
 */
export function parseDateValue(s) {
  if (typeof s !== 'string') return null;
  if (DATE_ONLY.test(s)) return { kind: 'date' };
  const m = ISO_DATETIME.exec(s);
  if (m) return { kind: 'datetime', date: m[1], time: m[2], tz: m[3] || '' };
  return null;
}

/**
 * Format a picker's output back into the URL's original style.
 *   date      -> inputValue as-is ("YYYY-MM-DD")
 *   datetime  -> inputValue + the original tz suffix
 *
 * @param {{kind: 'date'} | {kind: 'datetime', tz: string}} info
 * @param {string} inputValue
 * @returns {string}
 */
export function formatDateValue(info, inputValue) {
  if (info.kind === 'date') return inputValue;
  return inputValue + info.tz;
}
