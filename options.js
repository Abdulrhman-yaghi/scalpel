// Snatch URL - options.js
//
// The settings page: one textarea holding the host groups, parsed as you
// type and saved on demand. The grammar and the storage are settings.js's;
// this file only moves text between the textarea and the settings.

import { parseGroups, formatGroups, loadSettings, saveSettings, DEFAULT_SETTINGS, THEMES, ICON_STYLES } from './settings.js';

const $ = id => document.getElementById(id);

// Last known-good appearance values, kept so a save after tweaking the groups
// does not drop whatever the theme/style was.
let currentTheme = DEFAULT_SETTINGS.theme;
let currentStyle = DEFAULT_SETTINGS.iconStyle;
let saved = '';   // the text as last loaded or saved, to say when there is something to save

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** Parse the textarea, show any problems, and say what would be saved. */
function check() {
  const { groups, errors } = parseGroups($('groups').value);
  const problems = $('problems');
  problems.replaceChildren();
  for (const e of errors) {
    const row = document.createElement('div');
    row.append(`Line ${e.line}: `);
    const code = document.createElement('code');
    code.textContent = e.text;
    row.append(code, ` - ${e.error}`);
    problems.append(row);
  }
  const hosts = groups.reduce((n, g) => n + g.length, 0);
  const summary = $('summary');
  summary.className = 'summary';
  summary.textContent = groups.length === 0 && errors.length === 0
    ? 'No host groups yet.'
    : `${plural(groups.length, 'group')}, ${plural(hosts, 'host')}`
      + ($('groups').value === saved ? '' : ' - not saved yet');
  $('save-btn').disabled = errors.length > 0;
  return { groups, errors };
}

/** Apply the theme to this options page too, so the picker previews it live. */
function applyTheme(name) {
  const theme = THEMES.includes(name) ? name : THEMES[0];
  document.documentElement.setAttribute('data-theme', theme);
  const link = $('theme-link');
  if (link) link.href = `theme-${theme}.css`;
}

async function save() {
  const { groups, errors } = check();
  if (errors.length > 0) return;
  const summary = $('summary');
  const theme = THEMES.includes($('theme').value) ? $('theme').value : DEFAULT_SETTINGS.theme;
  const iconStyle = ICON_STYLES.includes($('iconStyle').value) ? $('iconStyle').value : DEFAULT_SETTINGS.iconStyle;
  try {
    const area = await saveSettings(chrome, { groups, theme, iconStyle });
    saved = formatGroups(groups);
    currentTheme = theme;
    currentStyle = iconStyle;
    $('groups').value = saved;
    check();
    summary.className = 'summary saved';
    summary.textContent = `Saved: ${plural(groups.length, 'group')}, theme ${theme}, ${iconStyle} actions.`;
    showWhere(area);
  } catch (e) {
    summary.className = 'summary failed';
    summary.textContent = `Could not save: ${e.message || e}`;
  }
}

function showWhere(area) {
  $('where').textContent = area === 'sync'
    ? 'Settings are kept in your browser profile\'s synced extension storage, so they follow you to other devices signed in to the same profile.'
    : 'Settings are kept on this device only: synced extension storage is not available here.';
}

async function load() {
  const settings = await loadSettings(chrome);
  currentTheme = settings.theme;
  currentStyle = settings.iconStyle;
  saved = formatGroups(settings.groups);
  $('groups').value = saved;
  $('theme').value = settings.theme;
  $('iconStyle').value = settings.iconStyle;
  applyTheme(settings.theme);
  check();
  // Which area holds them is only known from a write; say the likely one.
  showWhere(chrome.storage && chrome.storage.sync ? 'sync' : 'local');
}

$('groups').addEventListener('input', check);
$('save-btn').addEventListener('click', save);
$('theme').addEventListener('change', e => {
  applyTheme(e.target.value);
  check();
});
$('iconStyle').addEventListener('change', check);

// Chrome refuses to let an extension navigate to chrome:// URLs with
// tabs.update, but tabs.create opens a new one just fine.
$('open-shortcuts').addEventListener('click', e => {
  e.preventDefault();
  if (chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  }
});

load();
