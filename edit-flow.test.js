import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideEditOutcome } from './edit-flow.js';

test('go=false cancels regardless of the input value', () => {
  assert.deepEqual(
    decideEditOutcome({ go: false, initialText: 'a', inputText: 'b', dateInfo: null }),
    { kind: 'cancel' },
  );
});

test('go=false cancels even when dateInfo is set', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: false,
      initialText: '2026-01-15',
      inputText: '2026-02-20',
      dateInfo: { kind: 'date' },
    }),
    { kind: 'cancel' },
  );
});

test('text unchanged is a noop', () => {
  assert.deepEqual(
    decideEditOutcome({ go: true, initialText: 'hello', inputText: 'hello', dateInfo: null }),
    { kind: 'noop' },
  );
});

test('text changed commits the new text verbatim', () => {
  assert.deepEqual(
    decideEditOutcome({ go: true, initialText: 'old', inputText: 'new', dateInfo: null }),
    { kind: 'commit', text: 'new' },
  );
});

test('date unchanged is a noop', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15',
      inputText: '2026-01-15',
      dateInfo: { kind: 'date' },
    }),
    { kind: 'noop' },
  );
});

test('date changed commits the new date', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15',
      inputText: '2026-02-20',
      dateInfo: { kind: 'date' },
    }),
    { kind: 'commit', text: '2026-02-20' },
  );
});

// The datetime-local widget output lacks the tz suffix, so pickerOpen: true
// is the path where formatDateValue reattaches it. In text mode the user
// types the whole value including the tz, so no reattachment is needed.
test('datetime commit re-appends the Z suffix when the picker was open', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15T10:00Z',
      inputText: '2026-01-15T11:00',
      dateInfo: { kind: 'datetime', tz: 'Z' },
      pickerOpen: true,
    }),
    { kind: 'commit', text: '2026-01-15T11:00Z' },
  );
});

test('datetime commit preserves a numeric offset when the picker was open', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15T10:00+01:00',
      inputText: '2026-01-15T11:00',
      dateInfo: { kind: 'datetime', tz: '+01:00' },
      pickerOpen: true,
    }),
    { kind: 'commit', text: '2026-01-15T11:00+01:00' },
  );
});

test('datetime with no tz commits unadorned', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15T10:00',
      inputText: '2026-01-15T11:00',
      dateInfo: { kind: 'datetime', tz: '' },
      pickerOpen: true,
    }),
    { kind: 'commit', text: '2026-01-15T11:00' },
  );
});

test('text-mode datetime edit commits what the user typed, tz and all', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15T10:00Z',
      inputText: '2026-01-15T11:00+02:00',
      dateInfo: { kind: 'datetime', tz: 'Z' },
    }),
    { kind: 'commit', text: '2026-01-15T11:00+02:00' },
  );
});

test('a cleared date picker keeps the editor open', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15',
      inputText: '',
      dateInfo: { kind: 'date' },
      pickerOpen: true,
    }),
    { kind: 'keep-open', reason: 'empty-date' },
  );
});

test('a cleared text-mode date commits the empty value instead of blocking', () => {
  assert.deepEqual(
    decideEditOutcome({
      go: true,
      initialText: '2026-01-15',
      inputText: '',
      dateInfo: { kind: 'date' },
    }),
    { kind: 'commit', text: '' },
  );
});

// --- Regression: the double-Enter bug (2026-12-16) ---
//
// decideEditOutcome is pure, so it cannot by itself reproduce the bug - which
// lived in editPart's closure: a `done` flag that stayed set after commit,
// so the input (still in the DOM because editPart never re-rendered) silently
// dropped the next Enter. The fix: editPart now renders after a commit
// outcome, replacing the input with a fresh .pt so the next edit opens its
// own session with the committed value as the new baseline.
//
// The two calls below simulate what should happen then: a second Enter in
// a fresh session on the same token commits again, not a no-op.
test('a fresh session after commit can commit again (regression)', () => {
  const first = decideEditOutcome({
    go: true, initialText: 'orders', inputText: 'baskets', dateInfo: null,
  });
  assert.deepEqual(first, { kind: 'commit', text: 'baskets' });

  const second = decideEditOutcome({
    go: true, initialText: 'baskets', inputText: 'crates', dateInfo: null,
  });
  assert.deepEqual(second, { kind: 'commit', text: 'crates' });
});
