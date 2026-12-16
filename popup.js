// Snatch URL - popup.js
//
// One URL bar. Every part has a copy and an edit affordance. Editing a part
// navigates the tab to the new URL; nothing is staged. The hover style shows
// icons beside a hovered part; the menu style shows a ⋯ button that opens a
// small menu, and double-click copies, triple-click edits.

import { tokenizeModel, isPunct, ROLE_LABEL } from './url-tokens.js';
import {
  parseUrl,
  buildUrl,
  setSegment,
  deleteSegment,
  setKey,
  setValue,
  deleteEntry,
  setHost,
  setHash,
  setHashSegment,
  deleteHashSegment,
  setHashKey,
  setHashValue,
  deleteHashEntry,
  safeDecode,
  decodeQueryPart,
} from './url-model.js';
import { plainText } from './value-inspect.js';
import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged } from './settings.js';
import { themeCss, themeIds } from './themes.js';
import { parseDateValue } from './date-detect.js';
import { ICON } from './icons.js';
// Side-effect import: registers <calendar-date> as a custom element so the
// date picker in editPart can drop it in. Cally is a web component with no
// framework coupling; we ship the compiled file under vendor/.
import './vendor/cally.js';
import { decideEditOutcome } from './edit-flow.js';

const EDITABLE = new Set(['seg', 'key', 'val', 'host', 'hash', 'hashseg', 'hashkey', 'hashval']);
const DELETABLE = new Set(['seg', 'key', 'val', 'hashseg', 'hashkey', 'hashval']);
// Parts for which "Copy URL until here" is meaningful: parts that have a
// position in the URL beyond the host. The host, port and user info are at the
// origin, so a copy ending there is just the origin, which is nothing new.
const COPY_UNTIL_HERE = new Set(['seg', 'key', 'val', 'hash', 'hashseg', 'hashkey', 'hashval']);
const CANNOT_EDIT = "Can't edit this page.";

// URL schemes a web extension is not allowed to navigate to or from. The
// popup still shows the URL on these pages - copying works - but every
// write-side affordance is hidden.
const RESTRICTED_SCHEMES = new Set([
  'chrome', 'chrome-extension', 'chrome-untrusted', 'chrome-search',
  'edge', 'opera', 'brave', 'devtools', 'view-source', 'about',
  'moz-extension', 'resource',
]);

let model = null;
let settings = DEFAULT_SETTINGS;
let tok = { text: '', tokens: [] };
let activeId = null;
let editing = null;
let tray = null;
let trayTimer = null;
let toastTimer = null;
let restricted = false;
let singleClickTimer = null;

// --- DOM helpers ---

const $ = id => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function iconStyle() {
  return settings.iconStyle === 'menu' ? 'menu' : 'hover';
}

// --- Toasts ---

function showToast(msg, kind) {
  const node = $('toast');
  node.textContent = msg;
  node.classList.remove('hidden', 'notice', 'error');
  if (kind) node.classList.add(kind);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.add('hidden'), 1800);
}

const showError = msg => showToast(msg, 'error');
const showNotice = msg => showToast(msg, 'notice');

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(
    () => showNotice('Copied!'),
    () => showError('Clipboard denied.'),
  );
}

function setNotice(text, kind) {
  const n = $('notice');
  if (!text) { n.classList.add('hidden'); n.textContent = ''; return; }
  n.textContent = text;
  n.classList.remove('hidden', 'error');
  if (kind === 'error') n.classList.add('error');
}

/** Render just a message in the bar when there is no URL to show. */
function showEmptyState(msg) {
  const line = $('url-line');
  line.replaceChildren();
  line.classList.add('empty');
  line.classList.remove('readonly');
  line.append(document.createTextNode(msg));
}

function schemeOf(url) {
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(String(url || ''));
  return m ? m[1].toLowerCase() : null;
}

function isRestrictedUrl(url) {
  const s = schemeOf(url);
  return s !== null && RESTRICTED_SCHEMES.has(s);
}

// --- Tokens ---

function retokenize() { tok = tokenizeModel(model); }

function tokenById(id) { return tok.tokens.find(t => t.id === id) || null; }

function parts() { return tok.tokens.filter(t => !isPunct(t.role)); }

function isEditable(t) { return EDITABLE.has(t.role); }

function decoderOf(t) {
  // The query and the hash-route query read `+` as a space, the way a form
  // would send it; a path segment or the fragment keep it a plus.
  return (t.group === 'query' || t.role === 'hashkey' || t.role === 'hashval')
    ? decodeQueryPart
    : safeDecode;
}

function plainOf(t) { return plainText(t.raw, decoderOf(t)); }

function paramOf(index) {
  return {
    key: tok.tokens.find(t => t.role === 'key' && t.index === index),
    val: tok.tokens.find(t => t.role === 'val' && t.index === index) || null,
  };
}

function hashParamOf(index) {
  return {
    key: tok.tokens.find(t => t.role === 'hashkey' && t.index === index),
    val: tok.tokens.find(t => t.role === 'hashval' && t.index === index) || null,
  };
}

function describe(t) {
  if (t.role === 'seg') return `path segment ${t.index + 1}`;
  if (t.role === 'key') return `name of parameter ${t.index + 1}`;
  if (t.role === 'val') return `value of ${paramOf(t.index).key.text || `parameter ${t.index + 1}`}`;
  if (t.role === 'hashseg') return `fragment path segment ${t.index + 1}`;
  if (t.role === 'hashkey') return `name of fragment parameter ${t.index + 1}`;
  if (t.role === 'hashval') return `value of ${hashParamOf(t.index).key.text || `fragment parameter ${t.index + 1}`}`;
  return ROLE_LABEL[t.role];
}

// --- Render ---

function render(focusKey = document.activeElement?.dataset?.fk) {
  retokenize();
  renderBar();
  renderParams();
  if (focusKey) {
    const target = document.querySelector(`[data-fk="${CSS.escape(focusKey)}"]`);
    if (target) target.focus({ preventScroll: true });
  }
}

function renderBar() {
  const line = $('url-line');
  line.dataset.style = iconStyle();
  line.classList.remove('empty');
  line.classList.toggle('readonly', restricted);
  line.replaceChildren();

  const firstPart = parts()[0];

  for (const t of tok.tokens) {
    if (isPunct(t.role)) {
      line.append(el('span', `r-${t.role}`, t.raw));
      continue;
    }
    const shown = t.role === 'hash' ? `#${t.text}` : t.text;
    const part = el('span', `pt r-${t.role}`, shown);
    part.dataset.id = t.id;
    part.dataset.fk = `pt:${t.id}`;
    part.setAttribute('role', 'button');
    part.tabIndex = (activeId ? t.id === activeId : t === firstPart) ? 0 : -1;
    const editable = isEditable(t) && !restricted;
    part.classList.toggle('readonly', !editable);
    part.setAttribute('aria-label', `${describe(t)}: ${t.text}`);
    part.title = ROLE_LABEL[t.role];
    if (t.id === activeId) part.classList.add('on');
    line.append(part);
  }
}

// --- Vertical parameters ---
//
// A row per query (and fragment-route query) parameter, below the URL bar.
// Each row's key and value are the same `.pt` elements the bar uses, so copy,
// edit, delete and the floating tray all work unchanged - only the layout is
// different. The section hides itself when there are no parameters.

function renderParams() {
  const panel = $('params');
  panel.replaceChildren();
  if (restricted) return;

  const sections = [];
  const hostToken = tok.tokens.find(t => t.role === 'host');
  if (hostToken) {
    sections.push({
      label: 'Host',
      kind: 'host',
      scheme: tok.tokens.find(t => t.role === 'scheme'),
      userinfo: tok.tokens.find(t => t.role === 'userinfo'),
      host: hostToken,
      port: tok.tokens.find(t => t.role === 'port'),
    });
  }
  if (model.segments.length > 0) {
    sections.push({ label: 'Path', kind: 'path', role: 'seg' });
  }
  if (model.entries.length > 0) {
    sections.push({ label: 'Query parameters', kind: 'kv', keyRole: 'key', valRole: 'val' });
  }
  if (model.hashRoute && model.hashRoute.segments.length > 0) {
    sections.push({ label: 'Fragment path', kind: 'path', role: 'hashseg' });
  }
  if (model.hashRoute && model.hashRoute.entries.length > 0) {
    sections.push({ label: 'Fragment parameters', kind: 'kv', keyRole: 'hashkey', valRole: 'hashval' });
  }
  const needLabels = sections.length > 1;
  for (const sec of sections) {
    if (needLabels) panel.append(el('div', 'params-label', sec.label));
    if (sec.kind === 'host') {
      panel.append(makeHostRow(sec.scheme, sec.userinfo, sec.host, sec.port));
    } else if (sec.kind === 'path') {
      for (const s of tok.tokens.filter(t => t.role === sec.role)) {
        panel.append(makePathRow(s));
      }
    } else {
      const keys = tok.tokens.filter(t => t.role === sec.keyRole);
      for (const k of keys) {
        const v = tok.tokens.find(t => t.role === sec.valRole && t.index === k.index);
        panel.append(makeParamRow(k, v));
      }
    }
  }
}

function makeHostRow(scheme, userinfo, host, port) {
  const row = el('div', 'prow prow-host');
  row.setAttribute('role', 'listitem');
  if (scheme) row.append(el('span', 'prow-scheme', scheme.raw));
  if (userinfo) row.append(el('span', 'prow-userinfo', userinfo.raw));
  row.append(makeRowPart(host));
  if (port) row.append(el('span', 'prow-port', port.raw));
  row.append(rowActions(host));
  return row;
}

function makePathRow(s) {
  const row = el('div', 'prow prow-path');
  row.setAttribute('role', 'listitem');
  row.append(el('span', 'prow-sep', '/'));
  row.append(makeRowPart(s));
  row.append(rowActions(s));
  return row;
}

function makeParamRow(k, v) {
  const row = el('div', 'prow');
  row.setAttribute('role', 'listitem');
  row.append(makeRowPart(k));
  if (v) {
    row.append(el('span', 'prow-eq', '='));
    row.append(makeRowPart(v));
    if (parseDateValue(v.text)) row.append(el('span', 'prow-badge', 'date'));
  } else {
    row.append(el('span', 'prow-flag', 'flag'));
  }
  row.append(rowActions(v || k));
  return row;
}

/** Always-visible per-row action buttons. Mirrors the hover-tray actions so
 * users can act on a row without hovering - handier than chasing a popover,
 * and the popover does not have to open to grow the popup below the row. */
function rowActions(t) {
  const wrap = el('div', 'row-actions');
  wrap.setAttribute('role', 'toolbar');
  const btn = (svg, label, run, extra) => {
    const b = el('button', `row-btn${extra ? ' ' + extra : ''}`);
    b.type = 'button';
    b.innerHTML = svg;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', e => { e.stopPropagation(); run(); });
    wrap.append(b);
  };
  const what = describe(t);
  if (restricted) {
    btn(ICON.copy, `Copy ${what}`, () => copyPart(t, 'raw'));
    if (COPY_UNTIL_HERE.has(t.role)) btn(ICON.copyUntil, `Copy URL up to ${what}`, () => copyUntilHere(t));
    return wrap;
  }
  btn(ICON.copy, `Copy ${what}`, () => copyPart(t, 'raw'));
  if (COPY_UNTIL_HERE.has(t.role)) btn(ICON.copyUntil, `Copy URL up to ${what}`, () => copyUntilHere(t));
  if (isEditable(t)) btn(ICON.edit, `Edit ${what}`, () => { activeId = t.id; render(); editPart(t.id, 'params'); });
  if (DELETABLE.has(t.role)) btn(ICON.delete, `Delete ${what}`, () => deletePart(t), 'danger');
  return wrap;
}

function makeRowPart(t) {
  const part = el('span', `pt r-${t.role}`, t.text);
  part.dataset.id = t.id;
  part.dataset.fk = `pt:${t.id}:row`;
  part.setAttribute('role', 'button');
  part.tabIndex = -1;
  const editable = isEditable(t) && !restricted;
  part.classList.toggle('readonly', !editable);
  part.setAttribute('aria-label', `${describe(t)}: ${t.text}`);
  part.title = ROLE_LABEL[t.role];
  if (t.id === activeId) part.classList.add('on');
  return part;
}

// --- Copy ---

function flash(node) {
  if (!node) return;
  node.classList.remove('flash');
  void node.offsetWidth;
  node.classList.add('flash');
  setTimeout(() => node.classList.remove('flash'), 500);
}

function copyPart(t, mode = 'raw') {
  if (!t) return;
  const text = mode === 'decoded' ? plainOf(t) : t.raw;
  copyToClipboard(text);
  for (const node of document.querySelectorAll(`.pt[data-id="${CSS.escape(t.id)}"]`)) flash(node);
}

/** Copy the URL truncated to the end of this part. Length is in characters,
 * so `?from=2026-01-15` and `#/users/42` copy through the matched part's
 * raw bytes without re-encoding anything. Every editable part inside the
 * copied range flashes at once so the user sees the whole prefix that
 * landed on the clipboard, not just the one they clicked. */
function copyUntilHere(t) {
  if (!t) return;
  copyToClipboard(tok.text.slice(0, t.end));
  const inRange = new Set(
    tok.tokens.filter(x => !isPunct(x.role) && x.end <= t.end).map(x => x.id),
  );
  for (const id of inRange) {
    for (const node of document.querySelectorAll(`.pt[data-id="${CSS.escape(id)}"]`)) {
      flash(node);
    }
  }
}

// --- Floating tray ---
//
// One tray, anchored under the hovered or focused part. The URL text never
// shifts; the tray appears below, offers its actions, and goes away. Hover
// style shows copy/edit/delete icons; menu style shows a labeled list.

function cancelTrayHide() {
  if (trayTimer) { clearTimeout(trayTimer); trayTimer = null; }
}

function scheduleTrayHide() {
  cancelTrayHide();
  trayTimer = setTimeout(hideTray, 180);
}

function hideTray() {
  cancelTrayHide();
  if (!tray) return;
  tray.remove();
  tray = null;
}

function canShowTrayFor(t) {
  // Non-editable roles (scheme, userinfo, port) have no actions, so no tray.
  return isEditable(t);
}

function showTrayFor(t, anchor, opts = {}) {
  if (!canShowTrayFor(t)) { hideTray(); return; }
  cancelTrayHide();
  if (tray && tray.dataset.id === t.id) { positionTray(anchor, opts.x); return; }
  hideTray();

  // Remember which container (URL bar or parameters list) the tray belongs
  // to, so Edit replaces the part the user was hovering rather than the one
  // in the bar when the user triggered it from a parameter row.
  const container = anchor.closest('#url-line, #params');
  const containerId = container ? container.id : 'url-line';
  const style = iconStyle();
  const asMenu = !restricted && style === 'menu';
  tray = el('div', `pt-tray${asMenu ? ' menu' : ''}`);
  tray.dataset.id = t.id;
  tray.dataset.container = containerId;
  tray.setAttribute('role', asMenu ? 'menu' : 'toolbar');
  tray.addEventListener('mouseenter', cancelTrayHide);
  tray.addEventListener('mouseleave', scheduleTrayHide);

  const what = describe(t);
  const btn = (svg, label, run, extra) => {
    const b = el('button', `pt-btn${extra ? ' ' + extra : ''}`);
    b.type = 'button';
    b.innerHTML = svg;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', e => { e.stopPropagation(); hideTray(); run(); });
    tray.append(b);
  };
  const item = (label, hint, run, extra) => {
    const b = el('button', `pt-menu-item${extra ? ' ' + extra : ''}`);
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.append(el('span', 'lb', label));
    if (hint) b.append(el('span', 'hi', hint));
    b.addEventListener('click', e => { e.stopPropagation(); hideTray(); run(); });
    tray.append(b);
  };

  const canCopyUntil = COPY_UNTIL_HERE.has(t.role);

  if (restricted) {
    btn(ICON.copy, `Copy ${what}`, () => copyPart(t, 'raw'));
    if (canCopyUntil) btn(ICON.copyUntil, `Copy URL up to ${what}`, () => copyUntilHere(t));
  } else if (asMenu) {
    item('Copy', '', () => copyPart(t, 'raw'));
    if (plainOf(t) !== t.raw) item('Copy decoded', '', () => copyPart(t, 'decoded'));
    if (canCopyUntil) item('Copy URL until here', '', () => copyUntilHere(t));
    if (isEditable(t)) item('Edit', 'dbl-click', () => { activeId = t.id; render(); editPart(t.id, containerId); });
    if (DELETABLE.has(t.role)) item('Delete', '', () => deletePart(t), 'danger');
  } else {
    btn(ICON.copy, `Copy ${what}`, () => copyPart(t, 'raw'));
    if (canCopyUntil) btn(ICON.copyUntil, `Copy URL up to ${what}`, () => copyUntilHere(t));
    if (isEditable(t)) btn(ICON.edit, `Edit ${what}`, () => { activeId = t.id; render(); editPart(t.id, containerId); });
    if (DELETABLE.has(t.role)) btn(ICON.delete, `Delete ${what}`, () => deletePart(t), 'danger');
  }

  const app = $('app');
  app.append(tray);
  positionTray(anchor, opts.x);
}

/**
 * Position the tray under the part, or above when putting it below would
 * push past the popup's current height (which would grow the Chrome
 * popup window). When the mouse `x` is known, the tray centers on it;
 * otherwise (keyboard focus), it sits at the part's left edge. Horizontal
 * position is clamped so the tray stays inside the popup.
 */
function positionTray(anchor, mouseX) {
  if (!tray) return;
  const app = $('app');
  const appRect = app.getBoundingClientRect();
  const rect = anchor.getBoundingClientRect();
  requestAnimationFrame(() => {
    if (!tray) return;
    const trayHeight = tray.offsetHeight;
    const trayWidth = tray.offsetWidth;
    const bodyHeight = document.body.clientHeight;
    const spaceBelow = bodyHeight - (rect.bottom - appRect.top);
    const spaceAbove = rect.top - appRect.top;
    const placeAbove = trayHeight + 12 > spaceBelow && trayHeight + 12 <= spaceAbove;
    const top = placeAbove
      ? rect.top - appRect.top - trayHeight - 8
      : rect.bottom - appRect.top + 8;
    let left = typeof mouseX === 'number'
      ? mouseX - appRect.left - trayWidth / 2
      : rect.left - appRect.left;
    const maxLeft = app.clientWidth - trayWidth - 8;
    left = Math.max(8, Math.min(left, maxLeft));
    tray.style.top = `${Math.round(top)}px`;
    tray.style.left = `${Math.round(left)}px`;
  });
}

document.addEventListener('click', e => {
  if (tray && !tray.contains(e.target) && !e.target.closest('.pt')) hideTray();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && tray) { hideTray(); e.stopPropagation(); }
});

// --- Edit navigates ---

function commitEdit(t, text) {
  if (text === t.text) return { ok: true, changed: false };
  const result =
      t.role === 'seg' ? setSegment(model, t.index, text)
    : t.role === 'key' ? setKey(model, t.index, text)
    : t.role === 'val' ? setValue(model, t.index, text)
    : t.role === 'host' ? setHost(model, text)
    : t.role === 'hash' ? setHash(model, text)
    : t.role === 'hashseg' ? setHashSegment(model, t.index, text)
    : t.role === 'hashkey' ? setHashKey(model, t.index, text)
    : t.role === 'hashval' ? setHashValue(model, t.index, text)
    : { ok: false, error: `Cannot edit ${describe(t)}.` };
  if (!result.ok) { showError(result.error); return result; }
  return { ok: true, changed: true };
}

/**
 * Type over a part: its span becomes an input with the decoded text selected.
 * Enter navigates to the new URL, Escape cancels, blur commits without
 * navigation (nothing to navigate to if the text was not changed).
 *
 * When the part is a query value that looks like an ISO date or datetime,
 * the input is a native `<input type="date">` or `type="datetime-local">`.
 * The original timezone suffix (`Z` or `±hh:mm`) is preserved on commit;
 * sub-minute precision (milliseconds) is dropped, since the picker cannot
 * carry it.
 *
 * `containerId` says which container (`url-line` or `params`) owns the part
 * being edited, so the row the user clicked becomes the input rather than
 * always the URL bar.
 */
function editPart(id, containerId = 'url-line') {
  if (restricted) { showError(CANNOT_EDIT); return; }
  const t = tokenById(id);
  if (!t || !isEditable(t)) return;
  if (editing) editing.finish(true);

  const container = $(containerId) || $('url-line');
  const host = container.querySelector(`.pt[data-id="${CSS.escape(id)}"]`)
    || $('url-line').querySelector(`.pt[data-id="${CSS.escape(id)}"]`);
  if (!host) return;

  const dateInfo = (t.role === 'val' || t.role === 'hashval') ? parseDateValue(t.text) : null;
  const input = el('input', 'type-over');
  // Date-only values get Cally's themeable calendar; the input stays a
  // plain text box the user can type ISO into (Enter commits, as with any
  // text value). Datetime still uses the native datetime-local widget
  // because Cally does not ship a time picker.
  if (dateInfo?.kind === 'date') {
    input.type = 'text';
    input.value = t.text;
    input.size = 10;
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
  } else if (dateInfo?.kind === 'datetime') {
    const timeNoFraction = dateInfo.time.replace(/\.\d+$/, '');
    input.type = 'datetime-local';
    input.step = timeNoFraction.length >= 8 ? '1' : '60';
    input.value = `${dateInfo.date}T${timeNoFraction}`;
  } else {
    input.type = 'text';
    input.value = t.role === 'hash' ? `#${t.text}` : t.text;
    input.size = Math.max(4, Math.min(80, input.value.length + 1));
  }
  input.setAttribute('aria-label', `Edit ${describe(t)}`);
  input.dataset.fk = host.dataset.fk;
  host.replaceWith(input);
  input.focus();
  if (input.type === 'text') input.select();

  // Cally popover for date values: appended to #app, absolutely positioned
  // under the input. Picking a date sets the input value and commits
  // immediately (that was the user's intent); Escape dismisses the whole
  // edit as before.
  let popover = null;
  if (dateInfo?.kind === 'date') {
    popover = el('div', 'date-popover');
    popover.innerHTML =
      `<calendar-date value="${t.text}">` +
        `<svg aria-label="Previous" slot="previous" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>` +
        `<svg aria-label="Next" slot="next" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>` +
        `<calendar-month></calendar-month>` +
      `</calendar-date>`;
    $('app').append(popover);
    const anchor = input.getBoundingClientRect();
    const appRect = $('app').getBoundingClientRect();
    popover.style.left = `${Math.round(anchor.left - appRect.left)}px`;
    // Flip above the input when there is room; otherwise fall through to
    // below (which grows the popup until it is visible).
    requestAnimationFrame(() => {
      if (!popover) return;
      const popH = popover.offsetHeight;
      const bodyH = document.body.clientHeight;
      const spaceBelow = bodyH - (anchor.bottom - appRect.top);
      const spaceAbove = anchor.top - appRect.top;
      const above = popH + 12 > spaceBelow && popH + 12 <= spaceAbove;
      const top = above
        ? anchor.top - appRect.top - popH - 6
        : anchor.bottom - appRect.top + 6;
      popover.style.top = `${Math.round(top)}px`;
    });
    const cal = popover.querySelector('calendar-date');
    cal.addEventListener('change', e => {
      const picked = e.target.value;
      if (!picked) return;
      input.value = picked;
      finish(true);
    });
  }
  const closePopover = () => { if (popover) { popover.remove(); popover = null; } };

  let done = false;
  const finish = (go) => {
    // Idempotency guard: Enter fires keydown AND blur on the same input, so
    // without this both would run the outcome below.
    if (done) return;
    const outcome = decideEditOutcome({
      go, initialText: t.text, inputText: input.value, dateInfo,
    });
    if (outcome.kind === 'keep-open') {
      // A cleared picker returned '', which setValue would commit as `key=`.
      // Stay in edit mode and let the user press Escape instead.
      input.focus();
      return;
    }
    if (outcome.kind === 'cancel' || outcome.kind === 'noop') {
      done = true;
      editing = null;
      closePopover();
      render();
      return;
    }
    // commit
    const result = commitEdit(t, outcome.text);
    if (!result.ok) {
      // The error toast has fired; keep the input open and re-select the
      // text so the user can fix the one bad character without retyping.
      if (input.type === 'text') input.select();
      return;
    }
    done = true;
    editing = null;
    closePopover();
    // Dispose the input BEFORE navigating: otherwise the input stays in the
    // DOM over a stale `done` flag, and the next Enter in it is silent.
    render();
    navigate(buildUrl(model));
  };
  editing = { finish };

  // Clicking inside the Cally popover must not blur the input (that would
  // run finish(false) before Cally's change event commits the pick).
  if (popover) popover.addEventListener('mousedown', e => e.preventDefault());
  input.addEventListener('blur', e => {
    if (popover && e.relatedTarget && popover.contains(e.relatedTarget)) return;
    finish(false);
  });
  input.addEventListener('input', () => {
    if (input.type === 'text') {
      input.size = Math.max(4, Math.min(80, input.value.length + 1));
    }
  });
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
}

function deletePart(t) {
  if (restricted) { showError(CANNOT_EDIT); return; }
  if (!DELETABLE.has(t.role)) return;
  const result =
      t.role === 'seg' ? deleteSegment(model, t.index)
    : (t.role === 'key' || t.role === 'val') ? deleteEntry(model, t.index)
    : t.role === 'hashseg' ? deleteHashSegment(model, t.index)
    : (t.role === 'hashkey' || t.role === 'hashval') ? deleteHashEntry(model, t.index)
    : { ok: false, error: 'Cannot delete this.' };
  if (!result.ok) { showError(result.error); return; }
  // Re-render from the mutated model so the deleted row disappears
  // immediately. The popup doesn't observe tab URL changes, so without a
  // render here the old row stays visible until the user re-opens the
  // popup even though chrome.tabs.update navigated the tab.
  activeId = null;
  render();
  navigate(buildUrl(model));
}

// --- Interaction ---

function markActive() {
  for (const node of document.querySelectorAll('.pt')) {
    node.classList.toggle('on', node.dataset.id === activeId);
    node.tabIndex = node.dataset.id === activeId ? 0 : -1;
  }
}

function bindUi() {
  bindContainer($('url-line'), { arrows: true });
  bindContainer($('params'), { arrows: false });
}

/**
 * Wire part-level interactions on a container (`#url-line` or `#params`).
 * Both use the same `.pt` elements and the same tray, so the handlers are
 * identical except for keyboard arrow navigation, which only belongs on the
 * URL bar (a linear list of parts the user can walk through).
 */
function bindContainer(container, { arrows }) {
  // Click = copy, dbl-click = edit. The single-click action is deferred by
  // the dbl-click interval so a dbl-click can cancel it; otherwise typing
  // over a part would always be preceded by a stray copy toast.
  container.addEventListener('click', e => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && container.contains(sel.anchorNode)) return;
    const part = e.target.closest('.pt');
    if (!part) return;
    const t = tokenById(part.dataset.id);
    if (!t) return;
    activeId = t.id;
    if (e.detail !== 1) return;
    if (singleClickTimer) clearTimeout(singleClickTimer);
    singleClickTimer = setTimeout(() => {
      singleClickTimer = null;
      copyPart(t, 'raw');
      markActive();
    }, 180);
  });

  container.addEventListener('dblclick', e => {
    if (singleClickTimer) { clearTimeout(singleClickTimer); singleClickTimer = null; }
    const part = e.target.closest('.pt');
    if (!part) return;
    const t = tokenById(part.dataset.id);
    if (!t || !isEditable(t) || restricted) return;
    e.preventDefault();
    activeId = t.id;
    editPart(t.id, container.id);
  });

  // Hover the text of a part to show the floating tray under the mouse;
  // keyboard focus shows it at the part's left edge. Hovering gaps,
  // separators or badges does NOT show the tray - the per-row inline
  // buttons handle that case, and firing on gaps made the tray open on
  // too many spots.
  container.addEventListener('mouseover', e => {
    const part = e.target.closest('.pt');
    if (!part) return;
    const t = tokenById(part.dataset.id);
    if (t) showTrayFor(t, part, { x: e.clientX });
  });
  container.addEventListener('mouseout', e => {
    const to = e.relatedTarget;
    if (to && (to.closest('.pt-tray') || to.closest('.pt'))) return;
    scheduleTrayHide();
  });

  // Horizontal scroll inside the bar moves the parts, so the tray's old
  // position would be wrong; hide it rather than chase.
  container.addEventListener('scroll', hideTray);

  container.addEventListener('focusin', e => {
    const part = e.target.closest('.pt');
    if (!part) return;
    if (part.dataset.id !== activeId) { activeId = part.dataset.id; markActive(); }
    const t = tokenById(part.dataset.id);
    if (t) showTrayFor(t, part);
  });
  container.addEventListener('focusout', e => {
    const to = e.relatedTarget;
    if (to && (to.closest('.pt-tray') || to.closest('.pt'))) return;
    scheduleTrayHide();
  });

  container.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (arrows) {
      const list = parts();
      const at = list.findIndex(t => t.id === activeId);
      const go = t => { if (t) { activeId = t.id; render(`pt:${t.id}`); } };
      if (e.key === 'ArrowRight' && !e.altKey) { e.preventDefault(); go(list[Math.min(list.length - 1, at + 1)]); return; }
      if (e.key === 'ArrowLeft' && !e.altKey) { e.preventDefault(); go(list[Math.max(0, at - 1)]); return; }
      if (e.key === 'Home') { e.preventDefault(); go(list[0]); return; }
      if (e.key === 'End') { e.preventDefault(); go(list[list.length - 1]); return; }
    }
    if ((e.key === 'Enter' || e.key === ' ') && activeId) {
      e.preventDefault();
      const t = tokenById(activeId);
      if (t && isEditable(t)) editPart(t.id, container.id);
    }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && activeId) {
      const t = tokenById(activeId);
      if (t && DELETABLE.has(t.role)) { e.preventDefault(); deletePart(t); }
    }
    else if (e.key === 'c' && (e.ctrlKey || e.metaKey) && activeId) {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      const t = tokenById(activeId);
      if (t) { e.preventDefault(); copyPart(t, 'raw'); }
    }
  });
}

// --- Tab ---

function navigate(url) {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (chrome.runtime.lastError || !tab) { showError(CANNOT_EDIT); return; }
    chrome.tabs.update(tab.id, { url }, () => {
      if (chrome.runtime.lastError) showError(CANNOT_EDIT);
    });
  });
}

function loadCurrentTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!tab || !tab.url) {
      // A tab the extension cannot read (chrome's own pages, the Web
      // Store, a page that has not finished loading). Not an error state:
      // the extension is working, just nothing to work on.
      setNotice(null);
      showEmptyState('Snatch URL works on web pages.\nSwitch to an http or https tab.');
      return;
    }
    restricted = isRestrictedUrl(tab.url);
    model = parseUrl(tab.url);
    if (!model) {
      setNotice("Couldn't parse this URL.", 'error');
      showEmptyState(tab.url);
      return;
    }
    if (restricted) {
      const scheme = schemeOf(tab.url);
      setNotice(`${scheme}:// pages are read-only. Parts are still copyable.`);
    } else {
      setNotice(null);
    }
    render();
    bindUi();
  });
}

/**
 * Inject the theme stylesheet (once) plus the user's custom CSS (as text, so
 * live updates do not reload stylesheets). The data-theme attribute on
 * <html> picks which of the stylesheet's palettes applies.
 */
function applyLook(next) {
  let themeStyle = $('theme-styles');
  if (!themeStyle) {
    themeStyle = document.createElement('style');
    themeStyle.id = 'theme-styles';
    themeStyle.textContent = themeCss();
    document.head.prepend(themeStyle);
  }
  const theme = themeIds().includes(next.theme) ? next.theme : DEFAULT_SETTINGS.theme;
  document.documentElement.dataset.theme = theme;
  let customStyle = $('custom-css');
  if (!customStyle) {
    customStyle = document.createElement('style');
    customStyle.id = 'custom-css';
    document.head.append(customStyle);
  }
  customStyle.textContent = next.customCss || '';
}

function openOptions() {
  if (chrome.runtime && chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
    window.close();
  }
}

function start() {
  applyLook(DEFAULT_SETTINGS);
  const settingsBtn = $('open-settings');
  if (settingsBtn) settingsBtn.addEventListener('click', openOptions);
  loadSettings(chrome).then(loaded => {
    settings = loaded;
    applyLook(settings);
    loadCurrentTab();
  });
  // A write from the options page while the popup is open: pick it up.
  onSettingsChanged(chrome, next => {
    settings = next;
    applyLook(settings);
    if (tok.tokens.length) render();
  });
}

document.addEventListener('DOMContentLoaded', start);
