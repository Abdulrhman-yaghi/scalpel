// Scalpel - popup.js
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
  addSegment,
  setKey,
  setValue,
  deleteEntry,
  addEntry,
  insertSegment,
  insertEntry,
  moveSegment,
  moveEntry,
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
  return settings.iconStyle || DEFAULT_SETTINGS.iconStyle;
}
function clicksCfg() {
  return settings.clicks || DEFAULT_SETTINGS.clicks;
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
  renderBarActions();
}

/**
 * The action cluster to the right of the URL bar: Copy (whole URL) and Edit
 * (opens the full-URL input, same as a triple-click on a part). Rendered
 * next to the bar so the two most common whole-URL actions have a stable
 * target - the per-part actions are still a hover away.
 */
function renderBarActions() {
  const cell = $('url-actions');
  cell.replaceChildren();
  const btn = (svg, label, run, extra) => {
    const b = el('button', `row-btn${extra ? ' ' + extra : ''}`);
    b.type = 'button';
    b.innerHTML = svg;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.addEventListener('click', e => { e.stopPropagation(); run(); });
    cell.append(b);
  };
  btn(ICON.copy, 'Copy URL', () => {
    copyToClipboard(buildUrl(model));
    flash($('url-line'));
  });
  if (!restricted) btn(ICON.edit, 'Edit full URL', () => editFullUrl());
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
  // Path and Query always show when the URL is editable, even when empty, so
  // the Add row is always within reach. Hash sections still appear only when
  // they exist; a hash route is specific enough that silently materialising
  // one would surprise.
  if (!restricted || model.segments.length > 0) {
    sections.push({ label: 'Path', kind: 'path', role: 'seg', add: !restricted ? 'seg' : null });
  }
  if (!restricted || model.entries.length > 0) {
    sections.push({
      label: 'Query parameters', kind: 'kv', keyRole: 'key', valRole: 'val',
      add: !restricted ? 'param' : null,
    });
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
      continue;
    }
    const list = el('div', 'prow-list');
    list.dataset.list = sec.kind === 'path' ? sec.role : sec.keyRole;
    if (sec.kind === 'path') {
      const rows = tok.tokens.filter(t => t.role === sec.role);
      rows.forEach((s, i) => {
        if (i > 0) list.append(makeGap(sec.role, i));
        list.append(makePathRow(s, i, sec.role));
      });
    } else {
      const keys = tok.tokens.filter(t => t.role === sec.keyRole);
      keys.forEach((k, i) => {
        if (i > 0) list.append(makeGap(sec.keyRole, i));
        const v = tok.tokens.find(t => t.role === sec.valRole && t.index === k.index);
        list.append(makeParamRow(k, v, i, sec.keyRole));
      });
    }
    panel.append(list);
    if (sec.add === 'seg') panel.append(makeAddRow('Add segment', 'add-segment', addPathSegment));
    if (sec.add === 'param') panel.append(makeAddRow('Add parameter', 'add-parameter', addQueryParam));
  }
}

/**
 * The spacer between two rows. Normally 6 px with nothing in it. When the
 * pointer dwells on it for ~280 ms the spacer arms: a line widens and an
 * "Insert here +" pill appears. Click arms-or-fires the insert. A sweep that
 * leaves the spacer before the dwell completes cancels silently.
 *
 * `role` scopes the gap to a section (seg vs key vs hashseg/hashkey) so a
 * click resolves to the right insert function. `index` is the model slot the
 * new entry would land at - between row i-1 and row i, the gap inserts at i.
 */
function makeGap(role, index) {
  const gap = el('div', 'prow-gap');
  gap.dataset.testid = 'insert-gap';
  gap.dataset.role = role;
  gap.dataset.index = String(index);
  const g = (settings && settings.gap) || DEFAULT_SETTINGS.gap;
  gap.style.setProperty('--gap-size', `${g.size}px`);
  const pill = el('button', 'prow-gap-pill');
  pill.type = 'button';
  pill.setAttribute('aria-label', 'Insert here');
  pill.innerHTML = `${ICON.plus}<span>Insert here</span>`;
  gap.append(el('span', 'prow-gap-line'));
  gap.append(pill);
  let armTimer = null;
  gap.addEventListener('mouseenter', () => {
    clearTimeout(armTimer);
    armTimer = setTimeout(() => gap.classList.add('armed'), g.debounceMs);
  });
  gap.addEventListener('mouseleave', () => {
    clearTimeout(armTimer);
    gap.classList.remove('armed');
  });
  pill.addEventListener('click', e => {
    e.stopPropagation();
    startInsert(role, index);
  });
  return gap;
}

function startInsert(role, index) {
  if (restricted) return;
  const placeholder = (role === 'seg' || role === 'hashseg') ? 'new' : 'key';
  let result;
  if (role === 'seg') result = insertSegment(model, index, placeholder);
  else if (role === 'key') result = insertEntry(model, index, placeholder, '');
  else return;
  if (!result.ok) { showError(result.error); return; }
  render();
  const kindRole = (role === 'seg') ? 'seg' : 'key';
  const inserted = tok.tokens.filter(t => t.role === kindRole)[index];
  if (!inserted) return;
  activeId = inserted.id;
  editPart(inserted.id, 'params');
  if (editing) {
    const kind = (role === 'seg') ? 'seg' : 'key';
    editing.fresh = { kind, index, placeholder };
  }
}

function makeAddRow(label, testid, run) {
  const row = el('button', 'prow prow-add');
  row.dataset.testid = testid;
  row.type = 'button';
  row.setAttribute('role', 'listitem');
  const plus = el('span', 'prow-add-plus');
  plus.innerHTML = ICON.plus;
  row.append(plus);
  row.append(el('span', 'prow-add-label', label));
  row.addEventListener('click', e => { e.stopPropagation(); run(); });
  return row;
}

/**
 * "Add" flows are two-step: the model and the tab stay as they are until
 * the user commits the typed-over placeholder. Cancelling (Escape, blur
 * with the placeholder text unchanged) drops the pending row without
 * touching the URL. A commit navigates in the usual path through the
 * edit's finish handler.
 */
function addPathSegment() {
  if (restricted) return;
  const result = addSegment(model, 'new');
  if (!result.ok) { showError(result.error); return; }
  render();
  const segs = tok.tokens.filter(x => x.role === 'seg');
  const last = segs[segs.length - 1];
  if (!last) return;
  activeId = last.id;
  editPart(last.id, 'params');
  if (editing) editing.fresh = { kind: 'seg', index: model.segments.length - 1, placeholder: 'new' };
}

function addQueryParam() {
  if (restricted) return;
  const result = addEntry(model, 'key', '');
  if (!result.ok) { showError(result.error); return; }
  render();
  const keys = tok.tokens.filter(x => x.role === 'key');
  const last = keys[keys.length - 1];
  if (!last) return;
  activeId = last.id;
  editPart(last.id, 'params');
  if (editing) editing.fresh = { kind: 'key', index: model.entries.length - 1, placeholder: 'key' };
}

function makeHostRow(scheme, userinfo, host, port) {
  const row = el('div', 'prow prow-host');
  row.setAttribute('role', 'listitem');
  row.dataset.testid = 'row-host';
  if (scheme) row.append(el('span', 'prow-scheme', scheme.raw));
  if (userinfo) row.append(el('span', 'prow-userinfo', userinfo.raw));
  row.append(makeRowPart(host));
  if (port) row.append(el('span', 'prow-port', port.raw));
  row.append(rowActions(host));
  return row;
}

function makePathRow(s, index, role) {
  const row = el('div', 'prow prow-path');
  row.setAttribute('role', 'listitem');
  row.dataset.testid = role === 'seg' ? 'row-seg' : 'row-hashseg';
  if (!restricted && role === 'seg') attachDrag(row, 'seg', index);
  row.append(el('span', 'prow-sep', '/'));
  row.append(makeRowPart(s));
  row.append(rowActions(s));
  return row;
}

function makeParamRow(k, v, index, role) {
  const row = el('div', 'prow');
  row.setAttribute('role', 'listitem');
  row.dataset.testid = role === 'key' ? 'row-param' : 'row-hashparam';
  if (!restricted && role === 'key') attachDrag(row, 'key', index);
  row.append(makeRowPart(k));
  if (v) {
    row.append(el('span', 'prow-eq', '='));
    row.append(makeRowPart(v));
    const dv = parseDateValue(v.text);
    if (dv) row.append(makeDateButton(v, dv.kind));
  } else {
    row.append(el('span', 'prow-flag', 'flag'));
  }
  row.append(rowActions(v || k));
  return row;
}

/**
 * Drag-and-drop reordering. The grip on the left is the only drag affordance
 * - `draggable` lives on the handle rather than the row so clicks on the row's
 * text select-to-edit rather than start a drag. On dragover we set a
 * `.drop-before` / `.drop-after` class on the row the pointer is in, so the
 * accent line renders where the row will land. On drop we read both indices
 * and call moveSegment / moveEntry.
 */
function attachDrag(row, kind, index) {
  const handle = el('span', 'prow-handle');
  handle.innerHTML = ICON.grip;
  handle.setAttribute('aria-label', 'Drag to reorder');
  handle.setAttribute('role', 'button');
  handle.draggable = true;
  handle.dataset.dragKind = kind;
  handle.dataset.dragIndex = String(index);
  row.dataset.rowIndex = String(index);
  row.dataset.rowKind = kind;
  handle.addEventListener('dragstart', e => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${kind}:${index}`);
    e.dataTransfer.setDragImage(row, 20, 20);
    row.classList.add('dragging');
    document.body.dataset.dragKind = kind;
  });
  handle.addEventListener('dragend', () => {
    row.classList.remove('dragging');
    delete document.body.dataset.dragKind;
    clearDropMarks();
  });
  row.addEventListener('dragover', e => {
    if (document.body.dataset.dragKind !== kind) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = row.getBoundingClientRect();
    const before = (e.clientY - rect.top) < rect.height / 2;
    clearDropMarks();
    row.classList.add(before ? 'drop-before' : 'drop-after');
  });
  row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after'));
  row.addEventListener('drop', e => {
    if (document.body.dataset.dragKind !== kind) return;
    e.preventDefault();
    const raw = e.dataTransfer.getData('text/plain');
    const [, fromStr] = raw.split(':');
    const from = Number(fromStr);
    const rect = row.getBoundingClientRect();
    const before = (e.clientY - rect.top) < rect.height / 2;
    let to = index + (before ? 0 : 1);
    if (from < to) to -= 1;
    clearDropMarks();
    if (from === to || Number.isNaN(from)) return;
    const result = (kind === 'seg') ? moveSegment(model, from, to) : moveEntry(model, from, to);
    if (!result.ok) { showError(result.error); return; }
    render();
    navigate(buildUrl(model));
  });
  row.prepend(handle);
}

function clearDropMarks() {
  for (const row of document.querySelectorAll('.prow.drop-before, .prow.drop-after')) {
    row.classList.remove('drop-before', 'drop-after');
  }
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
  // Tooltips are generic: the row itself shows which part the buttons act on,
  // so "Copy" beats "Copy /v2". Screen-reader users still get the row's own
  // aria-label for context.
  if (restricted) {
    btn(ICON.copy, 'Copy', () => copyPart(t, 'raw'));
    if (COPY_UNTIL_HERE.has(t.role)) btn(ICON.copyUntil, 'Copy URL until here', () => copyUntilHere(t));
    return wrap;
  }
  btn(ICON.copy, 'Copy', () => copyPart(t, 'raw'));
  if (COPY_UNTIL_HERE.has(t.role)) btn(ICON.copyUntil, 'Copy URL until here', () => copyUntilHere(t));
  if (isEditable(t)) btn(ICON.edit, 'Edit', () => { activeId = t.id; render(); editPart(t.id, 'params'); });
  if (COPY_UNTIL_HERE.has(t.role)) btn(ICON.cut, 'Trim URL after here', () => deleteAfterHere(t), 'danger');
  if (DELETABLE.has(t.role)) btn(ICON.delete, 'Delete', () => deletePart(t), 'danger');
  return wrap;
}

/**
 * The calendar chip next to a date-valued query parameter. Clicking the
 * value itself still opens the plain text editor (to type an ISO date
 * directly); clicking this chip opens the same editor AND the Cally
 * picker, so the user can pick with the mouse. Was a plain "date" badge
 * before - now it's the affordance that says "pick instead of type".
 */
function makeDateButton(t, kind) {
  const b = el('button', 'prow-datebtn');
  b.type = 'button';
  b.innerHTML = ICON.calendar;
  const label = kind === 'datetime' ? 'Pick a date & time' : 'Pick a date';
  b.setAttribute('aria-label', label);
  b.title = label;
  b.addEventListener('click', e => {
    e.stopPropagation();
    activeId = t.id;
    editPart(t.id, 'params', { openPicker: true });
  });
  return b;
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
  if (iconStyle() === 'off') return false;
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
  tray.dataset.testid = 'part-tray';
  tray.dataset.container = containerId;
  tray.setAttribute('role', asMenu ? 'menu' : 'toolbar');
  tray.addEventListener('mouseenter', cancelTrayHide);
  tray.addEventListener('mouseleave', scheduleTrayHide);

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
  const canTrim = canCopyUntil;  // the roles that have a "prefix" also have a "suffix".

  if (restricted) {
    btn(ICON.copy, 'Copy', () => copyPart(t, 'raw'));
    if (canCopyUntil) btn(ICON.copyUntil, 'Copy URL until here', () => copyUntilHere(t));
  } else if (asMenu) {
    item('Copy', '', () => copyPart(t, 'raw'));
    if (plainOf(t) !== t.raw) item('Copy decoded', '', () => copyPart(t, 'decoded'));
    if (canCopyUntil) item('Copy URL until here', '', () => copyUntilHere(t));
    if (isEditable(t)) item('Edit', 'dbl-click', () => { activeId = t.id; render(); editPart(t.id, containerId); });
    if (canTrim) item('Trim URL after here', '', () => deleteAfterHere(t), 'danger');
    if (DELETABLE.has(t.role)) item('Delete', '', () => deletePart(t), 'danger');
  } else {
    btn(ICON.copy, 'Copy', () => copyPart(t, 'raw'));
    if (canCopyUntil) btn(ICON.copyUntil, 'Copy URL until here', () => copyUntilHere(t));
    if (isEditable(t)) btn(ICON.edit, 'Edit', () => { activeId = t.id; render(); editPart(t.id, containerId); });
    if (canTrim) btn(ICON.cut, 'Trim URL after here', () => deleteAfterHere(t), 'danger');
    if (DELETABLE.has(t.role)) btn(ICON.delete, 'Delete', () => deletePart(t), 'danger');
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
function editPart(id, containerId = 'url-line', opts = {}) {
  if (restricted) { showError(CANNOT_EDIT); return; }
  const t = tokenById(id);
  if (!t || !isEditable(t)) return;
  if (editing) editing.finish(true);

  const container = $(containerId) || $('url-line');
  const host = container.querySelector(`.pt[data-id="${CSS.escape(id)}"]`)
    || $('url-line').querySelector(`.pt[data-id="${CSS.escape(id)}"]`);
  if (!host) return;

  // Date detection drives what kind of input to render; the calendar
  // popover only opens when the user asked for it (by clicking the
  // calendar chip, `openPicker: true`), not on a plain click of the
  // value, which now just opens the text editor.
  const dateInfo = (t.role === 'val' || t.role === 'hashval') ? parseDateValue(t.text) : null;
  const openPicker = !!opts.openPicker;
  const input = el('input', 'type-over');
  // Date-only values get Cally's themeable calendar; the input stays a
  // plain text box the user can type ISO into (Enter commits, as with any
  // text value). Datetime still uses the native datetime-local widget
  // because Cally does not ship a time picker.
  // Every value edits as text now: ISO dates and datetimes stay readable
  // and copy-pastable, and the Cally popover (opened via the calendar
  // chip) is the mouse-friendly path. Native date / datetime-local
  // widgets would hide the raw string, which is exactly the thing this
  // tool exists to show.
  if (dateInfo?.kind === 'date') {
    input.type = 'text';
    input.value = t.text;
    input.size = Math.max(10, t.text.length + 1);
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
  } else if (dateInfo?.kind === 'datetime') {
    input.type = 'text';
    input.value = t.text;
    input.size = Math.max(19, t.text.length + 1);
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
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

  // The Grafana-split popover: named ranges down the left, absolute
  // date + time fields on the right with a calendar underneath. Each
  // named range resolves to ONE datetime (not a range); the popover
  // never assumes we have a from/to pair. Commit on any pick; Escape
  // on the main input dismisses as before.
  let popover = null;
  if (dateInfo && openPicker) {
    popover = buildDateTimePopover(input, t, dateInfo, () => finish(true));
    $('app').append(popover);
    const anchor = input.getBoundingClientRect();
    const appRect = $('app').getBoundingClientRect();
    popover.style.left = `${Math.round(anchor.left - appRect.left)}px`;
    // Flip above when there is room; otherwise sit below. Flight-sized
    // layouts (~340 px tall) usually fit above when the row is low in
    // the popup, and growing the page is OK when they don't.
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
  }
  const closePopover = () => { if (popover) { popover.remove(); popover = null; } };

  let done = false;
  const finish = (go) => {
    // Idempotency guard: Enter fires keydown AND blur on the same input, so
    // without this both would run the outcome below.
    if (done) return;
    // `editing.fresh` is set by the Add-row flow to say "this entry was
    // just appended to the model as a placeholder; drop it on cancel so
    // the tab's URL is never touched by an abandoned Add".
    const fresh = editing && editing.fresh;
    // An unedited placeholder counts as cancel, not commit: typing nothing
    // over "new" / "key" should not commit that string to the URL.
    const unchangedPlaceholder = fresh && input.value === fresh.placeholder;
    const outcome = decideEditOutcome({
      go: go && !unchangedPlaceholder,
      initialText: t.text, inputText: input.value, dateInfo, pickerOpen: !!popover,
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
      if (fresh) {
        if (fresh.kind === 'seg') model.segments.splice(fresh.index, 1);
        else if (fresh.kind === 'key') model.entries.splice(fresh.index, 1);
      }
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

/** One-click dispatch. `action` is a Clicks member; callers pass the token
 *  under the click and the id of the container the click was in, so Edit
 *  stays on whichever side (bar or list) the user acted from. */
// --- Date / datetime popover ---
//
// The Grafana-split picker: named ranges on the left, absolute date +
// time fields + a calendar on the right. Each named range resolves to
// ONE datetime (single-point vocabulary like "5 min ago"), not a span,
// so the popover works for a lone timestamp URL param.

/**
 * Split an ISO-ish string into {date, time}: `2026-07-15T13:30:00Z` →
 * {date: '2026-07-15', time: '13:30:00'}, with time empty for a bare date.
 * The tz suffix stays on `dateInfo.tz` and is not part of either half.
 */
function splitDateTime(text, kind) {
  if (kind === 'date') return { date: text, time: '' };
  const [date, rest] = text.split('T');
  const time = (rest || '').replace(/(Z|[+-]\d{2}:?\d{2})$/, '');
  return { date: date || '', time };
}

/** Pad a number to two digits: 5 -> '05', 12 -> '12'. */
const pad2 = n => String(n).padStart(2, '0');

/** `now` in the given tz suffix, formatted as the original text was.
 *  For 'Z' or '' or UTC-fixed, return UTC. For `+HH:MM` / `-HH:MM`,
 *  shift the clock so the local-time digits match that offset. */
function nowInTz(tzSuffix) {
  const now = new Date();
  if (!tzSuffix || tzSuffix === 'Z') return now;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tzSuffix);
  if (!m) return now;
  const sign = m[1] === '+' ? 1 : -1;
  const offsetMinutes = sign * (Number(m[2]) * 60 + Number(m[3]));
  return new Date(now.getTime() + offsetMinutes * 60 * 1000);
}

/** The ISO wall-clock string of a Date, in the form the URL used. */
function formatDate(d) {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
function formatTime(d, seconds = true) {
  const base = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
  return seconds ? `${base}:${pad2(d.getUTCSeconds())}` : base;
}

/**
 * The named ranges down the left column. Each entry is a label and a
 * function that returns the final string to commit to the URL (same
 * shape the value already has: date-only or datetime+tz).
 */
function quickRangesFor(dateInfo) {
  const kind = dateInfo.kind;
  if (kind === 'date') {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const shift = (days) => {
      const d = new Date(today);
      d.setUTCDate(d.getUTCDate() + days);
      return formatDate(d);
    };
    const startOfWeek = () => {
      const d = new Date(today);
      const dow = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() - (dow - 1));
      return formatDate(d);
    };
    const endOfMonth = () => {
      const d = new Date(today);
      d.setUTCMonth(d.getUTCMonth() + 1, 0);
      return formatDate(d);
    };
    return [
      { label: 'Today', value: () => shift(0) },
      { label: 'Yesterday', value: () => shift(-1) },
      { label: 'Tomorrow', value: () => shift(1) },
      { label: '+7 days', value: () => shift(7) },
      { label: '+30 days', value: () => shift(30) },
      { label: 'Start of week', value: startOfWeek },
      { label: 'End of month', value: endOfMonth },
    ];
  }
  // datetime: shift relative to now, emit date+time+tz.
  const tz = dateInfo.tz || '';
  const hasSeconds = /^\d{2}:\d{2}:\d{2}/.test(dateInfo.time);
  const build = (minutesBack, hour, minute, second) => () => {
    const d = nowInTz(tz);
    if (minutesBack != null) d.setUTCMinutes(d.getUTCMinutes() - minutesBack);
    if (hour != null) { d.setUTCHours(hour, minute || 0, second || 0, 0); }
    return `${formatDate(d)}T${formatTime(d, hasSeconds)}${tz}`;
  };
  return [
    { label: 'Now', value: build(0) },
    { label: '5 min ago', value: build(5) },
    { label: '15 min ago', value: build(15) },
    { label: '1 hour ago', value: build(60) },
    { label: '24 hours ago', value: build(60 * 24) },
    { label: '7 days ago', value: build(60 * 24 * 7) },
    { label: '30 days ago', value: build(60 * 24 * 30) },
    { label: 'Start of day', value: build(null, 0, 0, 0) },
  ];
}

/**
 * Build the popover node. `onPick` is called after the input's value
 * has been set to a commit-ready string; it should run the parent
 * edit's finish(true).
 */
function buildDateTimePopover(input, token, dateInfo, onPick) {
  const popover = el('div', 'date-popover gf-pop');
  popover.dataset.testid = 'date-popover';
  const kind = dateInfo.kind;
  const ranges = quickRangesFor(dateInfo);
  const { date: initDate, time: initTime } = splitDateTime(token.text, kind);
  const chev = (dir) =>
    `<svg aria-label="${dir}" slot="${dir === 'Previous' ? 'previous' : 'next'}" viewBox="0 0 24 24" ` +
    `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    `<path d="${dir === 'Previous' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'}"/></svg>`;
  popover.innerHTML =
    `<div class="gf-left">` +
      `<div class="gf-lb">Quick</div>` +
      ranges.map((r, i) =>
        `<button type="button" class="gf-range" data-index="${i}">${r.label}</button>`,
      ).join('') +
    `</div>` +
    `<div class="gf-right">` +
      `<div class="gf-lb">Absolute</div>` +
      `<div class="gf-fields">` +
        `<label class="gf-field">` +
          `<span class="gf-field-lb">Date</span>` +
          `<input class="gf-date" type="text" inputmode="numeric" autocomplete="off" value="${initDate}" placeholder="YYYY-MM-DD">` +
        `</label>` +
        (kind === 'datetime'
          ? `<label class="gf-field">` +
              `<span class="gf-field-lb">Time${dateInfo.tz ? ' &middot; ' + dateInfo.tz : ''}</span>` +
              `<input class="gf-time" type="text" inputmode="numeric" autocomplete="off" value="${initTime}" placeholder="HH:MM">` +
            `</label>`
          : '') +
      `</div>` +
      `<calendar-date value="${initDate}">` +
        chev('Previous') + chev('Next') +
        `<calendar-month></calendar-month>` +
      `</calendar-date>` +
      `<div class="gf-preview" aria-live="polite"></div>` +
    `</div>`;

  const dateField = popover.querySelector('.gf-date');
  const timeField = popover.querySelector('.gf-time');
  const cal = popover.querySelector('calendar-date');
  const preview = popover.querySelector('.gf-preview');

  // mousedown preventDefault keeps the parent input from losing focus
  // when the user clicks anywhere in the popover (blur would finish the
  // edit as a cancel).
  popover.addEventListener('mousedown', e => {
    if (e.target.tagName !== 'INPUT') e.preventDefault();
  });

  const paintPreview = () => {
    const d = dateField.value;
    if (!d) { preview.textContent = ''; return; }
    const [y, m, day] = d.split('-').map(Number);
    if (!y || !m || !day) { preview.textContent = ''; return; }
    const date = new Date(Date.UTC(y, m - 1, day));
    const wd = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][date.getUTCDay()];
    const mo = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m - 1];
    const today = new Date(); today.setUTCHours(0, 0, 0, 0);
    const diff = Math.round((date - today) / 86400000);
    const rel = diff === 0 ? 'today'
      : diff === 1 ? 'tomorrow'
      : diff === -1 ? 'yesterday'
      : diff > 0 ? `in ${diff} days`
      : `${-diff} days ago`;
    const t = kind === 'datetime' && timeField?.value ? ` · ${timeField.value}` : '';
    preview.textContent = `${wd}, ${day} ${mo} ${y}${t} · ${rel}`;
  };
  paintPreview();

  const compose = () => {
    const d = dateField.value.trim();
    if (!d) return '';
    if (kind === 'date') return d;
    const t = (timeField?.value || '').trim();
    return `${d}T${t}${dateInfo.tz || ''}`;
  };
  const commitNow = () => {
    const v = compose();
    if (!v) return;
    input.value = v;
    onPick();
  };

  // Quick range click: set input + close.
  popover.querySelectorAll('.gf-range').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const i = Number(btn.dataset.index);
      input.value = ranges[i].value();
      onPick();
    });
  });

  // Calendar interactions: focusday updates the Date field (and the
  // preview); change (an actual click on a day) commits.
  cal.addEventListener('focusday', e => {
    const d = e.detail;
    dateField.value = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
    paintPreview();
  });
  cal.addEventListener('change', e => {
    const picked = e.target.value;
    if (!picked) return;
    dateField.value = picked;
    commitNow();
  });

  // Date / Time field edits: live preview; Enter commits. Only push into
  // Cally when the field holds a complete ISO date; partial input (while
  // the user is still typing) would throw or jump to an unrelated month.
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  dateField.addEventListener('input', () => {
    if (ISO_DATE.test(dateField.value)) {
      try { cal.value = dateField.value; } catch {}
    }
    paintPreview();
  });
  dateField.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commitNow(); }
  });
  if (timeField) {
    timeField.addEventListener('input', paintPreview);
    timeField.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); commitNow(); }
    });
  }

  return popover;
}

function runClickAction(action, t, containerId) {
  if (action === 'none') return;
  if (action === 'copy') { copyPart(t, 'raw'); markActive(); return; }
  if (action === 'edit') {
    if (!isEditable(t) || restricted) { copyPart(t, 'raw'); return; }
    editPart(t.id, containerId);
    return;
  }
  if (action === 'edit-full-url') {
    if (restricted) { copyPart(t, 'raw'); return; }
    editFullUrl();
    return;
  }
}

/** Replace the URL bar with one input holding the current URL; Enter
 *  navigates to it, Escape cancels. Nothing is staged - the model is
 *  rebuilt from the new URL on the next render. */
function editFullUrl() {
  if (restricted) { showError(CANNOT_EDIT); return; }
  if (editing) editing.finish(true);
  const line = $('url-line');
  const input = el('input', 'type-over full-url-input');
  input.type = 'text';
  input.value = tok.text;
  input.setAttribute('aria-label', 'Edit full URL');
  line.replaceChildren(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (go) => {
    if (done) return;
    done = true;
    editing = null;
    const next = input.value.trim();
    if (!go || next === '' || next === tok.text) { render(); return; }
    const parsed = parseUrl(next);
    if (!parsed) { showError('Not a valid URL.'); done = false; editing = { finish }; input.select(); return; }
    model = parsed;
    activeId = null;
    render();
    navigate(buildUrl(model));
  };
  editing = { finish };
  input.addEventListener('blur', () => finish(false));
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
}

/** Trim the URL at this part - keep the prefix through `t.end`, drop the
 *  rest. Reparse so model/tokens line up with what the browser will show.
 *  Allowed on every part except the host (which is the start of the URL). */
function deleteAfterHere(t) {
  if (restricted) { showError(CANNOT_EDIT); return; }
  if (!t || t.role === 'host' || t.role === 'scheme' || t.role === 'userinfo' || t.role === 'port') return;
  const trimmed = tok.text.slice(0, t.end);
  const next = parseUrl(trimmed);
  if (!next) { showError('Cannot trim here.'); return; }
  model = next;
  activeId = null;
  render();
  navigate(buildUrl(model));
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
  // Click is dispatched by `detail` (1/2/3+) to the user-configured actions
  // in `settings.clicks`. Every count waits a short tick so a follow-up
  // click can supersede it - otherwise detail=2 would run `double` even
  // when a triple is on its way. 220ms matches a comfortable multi-click
  // cadence without making a bare single-click copy feel sluggish.
  container.addEventListener('click', e => {
    const part = e.target.closest('.pt');
    if (!part) return;
    const t = tokenById(part.dataset.id);
    if (!t) return;
    activeId = t.id;
    if (singleClickTimer) { clearTimeout(singleClickTimer); singleClickTimer = null; }
    const cfg = clicksCfg();
    const detail = e.detail;
    // Triple (or more) can't be superseded by a higher count in practice,
    // so fire it now.
    const wait = detail >= 3 ? 0 : 220;
    singleClickTimer = setTimeout(() => {
      singleClickTimer = null;
      const action = detail >= 3 ? cfg.triple
                   : detail === 2 ? cfg.double
                   : cfg.single;
      runClickAction(action, t, container.id);
      markActive();
    }, wait);
  });

  // dblclick fires in addition to the counted clicks above; we rely on the
  // click handler for dispatch and only prevent the browser's own "select
  // word" behaviour that would otherwise land on the part.
  container.addEventListener('dblclick', e => {
    if (e.target.closest('.pt')) e.preventDefault();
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

/**
 * The tab the popup works on: the active tab. The end-to-end build (which
 * adds the `tabs` permission) also accepts `popup.html?tabId=N`, so a test
 * can open the popup as an ordinary tab and point it at another one.
 */
function withTargetTab(callback) {
  const perms = chrome.runtime.getManifest?.().permissions || [];
  const override = Number(new URLSearchParams(location.search).get('tabId'));
  if (perms.includes('tabs') && Number.isInteger(override) && override > 0) {
    chrome.tabs.get(override, tab => callback(chrome.runtime.lastError ? undefined : tab));
    return;
  }
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => callback(tab));
}

function navigate(url) {
  withTargetTab(tab => {
    if (chrome.runtime.lastError || !tab) { showError(CANNOT_EDIT); return; }
    chrome.tabs.update(tab.id, { url }, () => {
      if (chrome.runtime.lastError) showError(CANNOT_EDIT);
    });
  });
}

function loadCurrentTab() {
  withTargetTab(tab => {
    if (!tab || !tab.url) {
      // A tab the extension cannot read (chrome's own pages, the Web
      // Store, a page that has not finished loading). Not an error state:
      // the extension is working, just nothing to work on.
      setNotice(null);
      showEmptyState('Scalpel works on web pages.\nSwitch to an http or https tab.');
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
