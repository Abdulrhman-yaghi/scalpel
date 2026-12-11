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
import { DEFAULT_SETTINGS, loadSettings, THEMES } from './settings.js';

const EDITABLE = new Set(['seg', 'key', 'val', 'host', 'hash', 'hashseg', 'hashkey', 'hashval']);
const DELETABLE = new Set(['seg', 'key', 'val', 'hashseg', 'hashkey', 'hashval']);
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
    () => showNotice('Copied'),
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
  const node = $('url-line').querySelector(`.pt[data-id="${CSS.escape(t.id)}"]`);
  flash(node);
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

  const style = iconStyle();
  const asMenu = !restricted && style === 'menu';
  tray = el('div', `pt-tray${asMenu ? ' menu' : ''}`);
  tray.dataset.id = t.id;
  tray.setAttribute('role', asMenu ? 'menu' : 'toolbar');
  tray.addEventListener('mouseenter', cancelTrayHide);
  tray.addEventListener('mouseleave', scheduleTrayHide);

  const what = describe(t);
  const btn = (glyph, label, run, extra) => {
    const b = el('button', `pt-btn${extra ? ' ' + extra : ''}`);
    b.type = 'button';
    b.textContent = glyph;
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

  if (restricted) {
    btn('⎘', `Copy ${what}`, () => copyPart(t, 'raw'));
  } else if (asMenu) {
    item('Copy', '', () => copyPart(t, 'raw'));
    if (plainOf(t) !== t.raw) item('Copy decoded', '', () => copyPart(t, 'decoded'));
    if (isEditable(t)) item('Edit', 'dbl-click', () => { activeId = t.id; render(); editPart(t.id); });
    if (DELETABLE.has(t.role)) item('Delete', '', () => deletePart(t), 'danger');
  } else {
    btn('⎘', `Copy ${what}`, () => copyPart(t, 'raw'));
    if (isEditable(t)) btn('✎', `Edit ${what}`, () => { activeId = t.id; render(); editPart(t.id); });
    if (DELETABLE.has(t.role)) btn('✕', `Delete ${what}`, () => deletePart(t), 'danger');
  }

  const app = $('app');
  app.append(tray);
  positionTray(anchor, opts.x);
}

/**
 * Position the tray under the part. When the mouse `x` is known, the tray
 * centers on it; otherwise (keyboard focus), it sits at the part's left edge.
 * Horizontal position is clamped so the tray stays inside the popup.
 */
function positionTray(anchor, mouseX) {
  if (!tray) return;
  const app = $('app');
  const appRect = app.getBoundingClientRect();
  const rect = anchor.getBoundingClientRect();
  tray.style.top = `${Math.round(rect.bottom - appRect.top + 8)}px`;
  requestAnimationFrame(() => {
    if (!tray) return;
    const trayWidth = tray.offsetWidth;
    let left = typeof mouseX === 'number'
      ? mouseX - appRect.left - trayWidth / 2
      : rect.left - appRect.left;
    const maxLeft = app.clientWidth - trayWidth - 8;
    left = Math.max(8, Math.min(left, maxLeft));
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
 */
function editPart(id) {
  if (restricted) { showError(CANNOT_EDIT); return; }
  const t = tokenById(id);
  if (!t || !isEditable(t)) return;
  if (editing) editing.finish(true);

  const host = $('url-line').querySelector(`.pt[data-id="${CSS.escape(id)}"]`);
  if (!host) return;

  const input = el('input', 'type-over');
  input.type = 'text';
  input.value = t.role === 'hash' ? `#${t.text}` : t.text;
  input.size = Math.max(4, Math.min(80, input.value.length + 1));
  input.setAttribute('aria-label', `Edit ${describe(t)}`);
  input.dataset.fk = host.dataset.fk;
  host.replaceWith(input);
  input.focus();
  input.select();

  let done = false;
  const finish = (go) => {
    if (done) return;
    if (!go) {
      done = true;
      editing = null;
      render();
      return;
    }
    const result = commitEdit(t, input.value);
    if (!result.ok) {
      // The error toast has fired; keep the input open and re-select the
      // text so the user can fix the one bad character without retyping.
      input.select();
      return;
    }
    done = true;
    editing = null;
    if (!result.changed) { render(); return; }
    navigate(buildUrl(model));
  };
  editing = { finish };

  input.addEventListener('blur', () => finish(false));
  input.addEventListener('input', () => {
    input.size = Math.max(4, Math.min(80, input.value.length + 1));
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
  navigate(buildUrl(model));
}

// --- Interaction ---

function markActive() {
  for (const node of document.querySelectorAll('.pt')) {
    node.classList.toggle('on', node.dataset.id === activeId);
    node.tabIndex = node.dataset.id === activeId ? 0 : -1;
  }
}

function bindBar() {
  const line = $('url-line');

  // Click = copy, dbl-click = edit. The single-click action is deferred by
  // the dbl-click interval so a dbl-click can cancel it; otherwise typing
  // over a part would always be preceded by a stray copy toast.
  line.addEventListener('click', e => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && line.contains(sel.anchorNode)) return;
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

  line.addEventListener('dblclick', e => {
    if (singleClickTimer) { clearTimeout(singleClickTimer); singleClickTimer = null; }
    const part = e.target.closest('.pt');
    if (!part) return;
    const t = tokenById(part.dataset.id);
    if (!t || !isEditable(t) || restricted) return;
    e.preventDefault();
    activeId = t.id;
    editPart(t.id);
  });

  // Hover shows the floating tray under the mouse; keyboard focus shows it
  // at the part's left edge.
  line.addEventListener('mouseover', e => {
    const part = e.target.closest('.pt');
    if (!part) return;
    const t = tokenById(part.dataset.id);
    if (t) showTrayFor(t, part, { x: e.clientX });
  });
  line.addEventListener('mouseout', e => {
    const to = e.relatedTarget;
    if (to && (to.closest('.pt-tray') || to.closest('.pt'))) return;
    scheduleTrayHide();
  });

  // Horizontal scroll inside the bar moves the parts, so the tray's old
  // position would be wrong; hide it rather than chase.
  line.addEventListener('scroll', hideTray);

  line.addEventListener('focusin', e => {
    const part = e.target.closest('.pt');
    if (!part) return;
    if (part.dataset.id !== activeId) { activeId = part.dataset.id; markActive(); }
    const t = tokenById(part.dataset.id);
    if (t) showTrayFor(t, part);
  });
  line.addEventListener('focusout', e => {
    const to = e.relatedTarget;
    if (to && (to.closest('.pt-tray') || to.closest('.pt'))) return;
    scheduleTrayHide();
  });

  line.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    const list = parts();
    const at = list.findIndex(t => t.id === activeId);
    const go = t => { if (t) { activeId = t.id; render(`pt:${t.id}`); } };
    if (e.key === 'ArrowRight' && !e.altKey) { e.preventDefault(); go(list[Math.min(list.length - 1, at + 1)]); }
    else if (e.key === 'ArrowLeft' && !e.altKey) { e.preventDefault(); go(list[Math.max(0, at - 1)]); }
    else if (e.key === 'Home') { e.preventDefault(); go(list[0]); }
    else if (e.key === 'End') { e.preventDefault(); go(list[list.length - 1]); }
    else if ((e.key === 'Enter' || e.key === ' ') && activeId) {
      e.preventDefault();
      const t = tokenById(activeId);
      if (t && isEditable(t)) editPart(t.id);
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
      setNotice("Snatch URL can't read this tab's URL.", 'error');
      showEmptyState('Nothing to show here.\nTry a different tab.');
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
    bindBar();
  });
}

function applyTheme(name) {
  const theme = THEMES.includes(name) ? name : THEMES[0];
  document.documentElement.setAttribute('data-theme', theme);
  const link = $('theme-link');
  if (link) link.href = `theme-${theme}.css`;
}

function openOptions() {
  if (chrome.runtime && chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
    window.close();
  }
}

function start() {
  applyTheme('graphite');
  const settingsBtn = $('open-settings');
  if (settingsBtn) settingsBtn.addEventListener('click', openOptions);
  loadSettings(chrome).then(loaded => {
    settings = loaded;
    applyTheme(settings.theme);
    loadCurrentTab();
  });
}

document.addEventListener('DOMContentLoaded', start);
