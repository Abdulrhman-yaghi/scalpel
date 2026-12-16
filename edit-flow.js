// Snatch URL - edit-flow.js
//
// Pure decision logic for an edit session on a URL part. Given what the user
// typed, whether they pressed Enter or Escape, and the original token text,
// return one of four outcomes the caller then acts on:
//
//   cancel     - the user dismissed the edit (Escape or a focused-out blur)
//   keep-open  - the input stays in place (e.g. a date picker cleared to '')
//   noop       - the value is unchanged, close the input without navigating
//   commit     - commit `text` to the model and navigate
//
// The caller MUST dispose the input after a `commit` outcome. If it doesn't,
// the user sees the input still there, types further, presses Enter, and
// nothing happens - the editPart closure's `done` guard swallows the event.
// That was the double-Enter bug fixed on 2026-12-16.

import { formatDateValue } from './date-detect.js';

/**
 * @param {Object} args
 * @param {boolean} args.go           Enter vs Escape/blur-cancel.
 * @param {string} args.initialText   The token's text when the edit began.
 * @param {string} args.inputText     The input's current value.
 * @param {?Object} args.dateInfo     `parseDateValue` result, or null for a
 *                                    plain text input.
 * @returns {{kind: 'cancel'}
 *   | {kind: 'keep-open', reason: string}
 *   | {kind: 'noop'}
 *   | {kind: 'commit', text: string}}
 */
export function decideEditOutcome({ go, initialText, inputText, dateInfo, pickerOpen = false }) {
  if (!go) return { kind: 'cancel' };
  // Only the Cally picker should refuse an empty commit; text-mode edits
  // may legitimately clear a value (`?from=` is a valid empty param).
  if (dateInfo && pickerOpen && inputText === '') {
    return { kind: 'keep-open', reason: 'empty-date' };
  }
  // formatDateValue reattaches the original tz suffix for datetime-local
  // widget output, which does not include it. Text-mode inputs carry the
  // user's whole string already, so commit it verbatim.
  const committed = (dateInfo && pickerOpen) ? formatDateValue(dateInfo, inputText) : inputText;
  if (committed === initialText) return { kind: 'noop' };
  return { kind: 'commit', text: committed };
}
