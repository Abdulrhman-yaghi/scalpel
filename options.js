// Snatch URL - options.js
//
// Two settings worth saving: a theme and an icon style. Both are a single
// choice from a dropdown, so each change saves itself - there is nothing
// resembling a form, and no Save button to find.

import { loadSettings, saveSettings, DEFAULT_SETTINGS, THEMES, ICON_STYLES } from './settings.js';

const $ = id => document.getElementById(id);

let summaryTimer = null;

function applyTheme(name) {
  const theme = THEMES.includes(name) ? name : THEMES[0];
  document.documentElement.setAttribute('data-theme', theme);
  const link = $('theme-link');
  if (link) link.href = `theme-${theme}.css`;
}

function showSummary(text, kind) {
  const node = $('summary');
  node.className = 'summary' + (kind ? ' ' + kind : '');
  node.textContent = text;
  clearTimeout(summaryTimer);
  if (kind === 'saved') summaryTimer = setTimeout(() => { node.textContent = ''; }, 2000);
}

function showWhere(area) {
  $('where').textContent = area === 'sync'
    ? 'Settings are kept in your browser profile\'s synced extension storage, so they follow you to other devices signed in to the same profile.'
    : 'Settings are kept on this device only: synced extension storage is not available here.';
}

async function save() {
  const theme = THEMES.includes($('theme').value) ? $('theme').value : DEFAULT_SETTINGS.theme;
  const iconStyle = ICON_STYLES.includes($('iconStyle').value) ? $('iconStyle').value : DEFAULT_SETTINGS.iconStyle;
  try {
    const area = await saveSettings(chrome, { theme, iconStyle });
    showSummary('Saved.', 'saved');
    showWhere(area);
  } catch (e) {
    showSummary(`Could not save: ${e.message || e}`, 'failed');
  }
}

async function load() {
  const settings = await loadSettings(chrome);
  $('theme').value = settings.theme;
  $('iconStyle').value = settings.iconStyle;
  applyTheme(settings.theme);
  // Which area holds them is only known from a write; say the likely one.
  showWhere(chrome.storage && chrome.storage.sync ? 'sync' : 'local');
}

$('theme').addEventListener('change', e => {
  applyTheme(e.target.value);
  save();
});
$('iconStyle').addEventListener('change', save);

// Chrome refuses to let an extension navigate to chrome:// URLs with
// tabs.update, but tabs.create opens a new one just fine.
$('open-shortcuts').addEventListener('click', e => {
  e.preventDefault();
  if (chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  }
});

load();
