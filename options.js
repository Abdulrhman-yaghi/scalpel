// Scalpel - options.js
//
// A single-column settings page served in its own tab (see manifest.json's
// `options_ui.open_in_tab`). Every control saves itself: a theme card on
// click, a tray radio on change, the custom CSS with a 400 ms debounce.
// No Save button anywhere.

import {
  loadSettings,
  saveSettings,
  onSettingsChanged,
  DEFAULT_SETTINGS,
  ICON_STYLES,
  CLICK_ACTIONS,
  CUSTOM_CSS_MAX,
} from './settings.js';

const CLICK_LABELS = {
  'copy': 'Copy the part',
  'edit': 'Edit the part',
  'edit-full-url': 'Edit full URL in the bar',
  'none': 'Do nothing',
};
import { SYSTEM_THEME, THEMES, themeCss } from './themes.js';

const $ = id => document.getElementById(id);

// Variables worth advertising in the "Variables you can override" table.
// Kept short on purpose: an exhaustive list in themes.js would be noise.
const VARS = [
  ['--base', 'Page background'],
  ['--mantle', 'URL bar and row background'],
  ['--text', 'Primary text'],
  ['--muted', 'Secondary text (labels, hints)'],
  ['--mauve', 'Accent (focus, header)'],
  ['--blue', 'Query parameter names, hash prefix'],
  ['--green', 'Query parameter values, success toast'],
  ['--peach', 'Path segments'],
  ['--red', 'Destructive actions, errors'],
];

let summaryTimer = null;
let cssTimer = null;

// --- Look: theme stylesheet + custom CSS. Same shape as popup.js. ---

function applyLook(settings) {
  let themeStyle = $('theme-styles');
  if (!themeStyle) {
    themeStyle = document.createElement('style');
    themeStyle.id = 'theme-styles';
    themeStyle.textContent = themeCss();
    document.head.prepend(themeStyle);
  }
  document.documentElement.dataset.theme = settings.theme;
  let customStyle = $('custom-css');
  if (!customStyle) {
    customStyle = document.createElement('style');
    customStyle.id = 'custom-css';
    document.head.append(customStyle);
  }
  customStyle.textContent = settings.customCss || '';
}

// --- Theme grid ---

function themeCard(id, label, kind, current, palette) {
  const card = document.createElement('label');
  card.className = 'theme-card';
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'theme';
  input.value = id;
  input.dataset.testid = `theme-${id}`;
  input.checked = id === current;
  input.addEventListener('change', () => {
    document.documentElement.dataset.theme = id;
    save({ theme: id });
  });
  const swatch = document.createElement('span');
  swatch.className = 'theme-swatch';
  for (const color of palette) {
    const chip = document.createElement('i');
    chip.style.background = color;
    swatch.append(chip);
  }
  const text = document.createElement('span');
  text.className = 'theme-label';
  text.append(label);
  const kindTag = document.createElement('span');
  kindTag.className = 'theme-kind';
  kindTag.textContent = kind;
  text.append(kindTag);
  card.append(input, swatch, text);
  return card;
}

function renderThemes(current) {
  const panel = $('themes');
  panel.replaceChildren();
  const addSection = (title, cards) => {
    const h = document.createElement('h3');
    h.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'theme-grid';
    grid.append(...cards);
    panel.append(h, grid);
  };
  const systemPalette = [
    THEMES.find(t => t.id === 'paper').palette.base,
    THEMES.find(t => t.id === 'graphite').palette.base,
    THEMES.find(t => t.id === 'paper').palette.mauve,
    THEMES.find(t => t.id === 'graphite').palette.mauve,
  ];
  addSection('Automatic', [
    themeCard(SYSTEM_THEME.id, SYSTEM_THEME.label, 'auto', current, systemPalette),
  ]);
  const paletteOf = t => [t.palette.base, t.palette.text, t.palette.mauve, t.palette.green];
  addSection(
    'Dark',
    THEMES.filter(t => t.kind === 'dark').map(t => themeCard(t.id, t.label, 'dark', current, paletteOf(t))),
  );
  addSection(
    'Light',
    THEMES.filter(t => t.kind === 'light').map(t => themeCard(t.id, t.label, 'light', current, paletteOf(t))),
  );
}

// --- Status line ---

function showSummary(text, kind) {
  const node = $('summary');
  node.className = 'summary' + (kind ? ' ' + kind : '');
  node.textContent = text;
  clearTimeout(summaryTimer);
  if (kind === 'saved') summaryTimer = setTimeout(() => { node.textContent = ''; }, 1500);
}

function showWhere(area) {
  $('where').textContent = area === 'sync'
    ? "Settings are kept in your browser profile's synced extension storage, so they follow you to other devices signed in to the same profile."
    : 'Settings are kept on this device only: synced extension storage is not available here.';
}

// --- Save ---

async function save(patch) {
  try {
    const current = await loadSettings(chrome);
    const area = await saveSettings(chrome, { ...current, ...patch });
    showSummary('Saved.', 'saved');
    showWhere(area);
  } catch (e) {
    showSummary(`Could not save: ${e.message || e}`, 'failed');
  }
}

// --- Shortcut panel ---

async function paintShortcut() {
  const kbd = $('shortcut');
  if (!chrome.commands || !chrome.commands.getAll) {
    kbd.textContent = 'not available in this browser';
    return;
  }
  try {
    const cmds = await new Promise(resolve => chrome.commands.getAll(resolve));
    const action = cmds.find(c => c.name === '_execute_action');
    kbd.textContent = action && action.shortcut ? action.shortcut : 'not set';
  } catch {
    kbd.textContent = 'not set';
  }
}

// --- Variables reference ---

function paintVars() {
  const table = $('vars-table');
  for (const [name, what] of VARS) {
    const row = table.insertRow();
    const nameCell = row.insertCell();
    nameCell.innerHTML = `<code>${name}</code>`;
    row.insertCell().textContent = what;
  }
}

// --- Boot ---

async function main() {
  const settings = await loadSettings(chrome);
  applyLook(settings);
  renderThemes(settings.theme);

  for (const input of document.querySelectorAll('input[name="iconStyle"]')) {
    input.checked = input.value === settings.iconStyle;
    input.addEventListener('change', () => {
      if (ICON_STYLES.includes(input.value)) save({ iconStyle: input.value });
    });
  }

  for (const key of ['single', 'double', 'triple']) {
    const sel = document.querySelector(`select[name="clicks.${key}"]`);
    if (!sel) continue;
    for (const action of CLICK_ACTIONS) {
      const opt = document.createElement('option');
      opt.value = action;
      opt.textContent = CLICK_LABELS[action];
      sel.append(opt);
    }
    sel.value = settings.clicks[key];
    sel.addEventListener('change', () => {
      if (CLICK_ACTIONS.includes(sel.value)) {
        save({ clicks: { ...settings.clicks, [key]: sel.value } });
        settings.clicks = { ...settings.clicks, [key]: sel.value };
      }
    });
  }

  const gapSizeFmt = n => `${n} px`;
  const gapDebounceFmt = n => `${n} ms`;
  const gapSliders = [
    { key: 'size', fmt: gapSizeFmt },
    { key: 'debounceMs', fmt: gapDebounceFmt },
  ];
  for (const { key, fmt } of gapSliders) {
    const input = document.querySelector(`input[name="gap.${key}"]`);
    const out = document.querySelector(`output[name="gap.${key}-out"]`);
    if (!input || !out) continue;
    const paint = v => { out.textContent = fmt(Number(v)); };
    input.value = String(settings.gap[key]);
    paint(input.value);
    input.addEventListener('input', () => paint(input.value));
    input.addEventListener('change', () => {
      const n = Number(input.value);
      save({ gap: { ...settings.gap, [key]: n } });
      settings.gap = { ...settings.gap, [key]: n };
    });
  }

  const css = $('customCss');
  css.value = settings.customCss;
  css.maxLength = CUSTOM_CSS_MAX;
  $('css-limit').textContent = CUSTOM_CSS_MAX.toLocaleString();
  css.addEventListener('input', () => {
    clearTimeout(cssTimer);
    cssTimer = setTimeout(() => save({ customCss: css.value }), 400);
  });
  $('clear-css').addEventListener('click', () => {
    css.value = '';
    save({ customCss: '' });
  });

  $('open-shortcuts').addEventListener('click', e => {
    e.preventDefault();
    if (chrome.tabs && chrome.tabs.create) {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    }
  });

  await paintShortcut();
  paintVars();
  showWhere(chrome.storage && chrome.storage.sync ? 'sync' : 'local');

  // React to a write from the popup or from another device.
  onSettingsChanged(chrome, next => {
    applyLook(next);
    renderThemes(next.theme);
    for (const input of document.querySelectorAll('input[name="iconStyle"]')) {
      input.checked = input.value === next.iconStyle;
    }
    for (const key of ['single', 'double', 'triple']) {
      const sel = document.querySelector(`select[name="clicks.${key}"]`);
      if (sel) sel.value = next.clicks[key];
    }
    settings.clicks = next.clicks;
    for (const { key, fmt } of gapSliders) {
      const input = document.querySelector(`input[name="gap.${key}"]`);
      const out = document.querySelector(`output[name="gap.${key}-out"]`);
      if (input) input.value = String(next.gap[key]);
      if (out) out.textContent = fmt(Number(next.gap[key]));
    }
    settings.gap = next.gap;
    if (css.value !== next.customCss) css.value = next.customCss;
  });
}

main();
