// Snatch URL - settings.js
//
// Appearance preferences: which palette the popup wears and how the per-part
// actions are reached. Settings live in `chrome.storage.sync` so they follow
// the browser profile, and fall back to `chrome.storage.local` where sync is
// not available (Firefox without an add-on id, or a browser that refuses
// sync). The `chrome` object is passed in rather than read from the global,
// so the tests and the demo can hand over a fake one.

/** @typedef {{theme: ThemeName, iconStyle: IconStyle}} Settings */
/** @typedef {'graphite'|'paper'|'midnight'|'catppuccin'} ThemeName */
/** @typedef {'hover'|'menu'} IconStyle */

/** The palettes the popup ships; adding one is one CSS file + one line here. */
export const THEMES = Object.freeze(['graphite', 'paper', 'midnight', 'catppuccin']);

/** The ways copy and edit are reached in the bar. */
export const ICON_STYLES = Object.freeze(['hover', 'menu']);

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'graphite',
  iconStyle: 'hover',
});

/** Where the settings sit in a storage area. */
export const STORAGE_KEY = 'settings';

/**
 * Whatever came out of storage, made into a Settings value the code can
 * trust: unknown theme or icon style falls back to the default. Extra keys
 * (such as a legacy `groups` field from an older build) are dropped.
 * @returns {Settings}
 */
export function normalizeSettings(raw) {
  const theme = raw && THEMES.includes(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme;
  const iconStyle = raw && ICON_STYLES.includes(raw.iconStyle) ? raw.iconStyle : DEFAULT_SETTINGS.iconStyle;
  return { theme, iconStyle };
}

// --- Storage ---

/**
 * The storage area to use: sync where the browser offers it, local
 * otherwise. Null when there is no storage API at all (the demo's stub, or
 * a popup opened as a plain page), in which case settings are the defaults.
 */
function areaOf(chrome) {
  const storage = chrome && chrome.storage;
  if (!storage) return null;
  return storage.sync || storage.local || null;
}

/** A callback-style storage call as a promise; a lastError rejects. */
function call(chrome, area, method, ...args) {
  return new Promise((resolve, reject) => {
    try {
      area[method](...args, result => {
        const err = chrome.runtime && chrome.runtime.lastError;
        if (err) reject(new Error(err.message || String(err)));
        else resolve(result);
      });
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Read the settings. Sync is tried first; when it errors - Firefox reports
 * sync as unavailable this way rather than by leaving it undefined - or holds
 * none, local is read instead. Never rejects: unreadable settings are the defaults.
 *
 * @param {object} chrome
 * @returns {Promise<Settings>}
 */
export async function loadSettings(chrome) {
  const area = areaOf(chrome);
  if (!area) return normalizeSettings(null);
  const areas = [area];
  if (chrome.storage.local && area !== chrome.storage.local) areas.push(chrome.storage.local);
  for (const a of areas) {
    try {
      const result = await call(chrome, a, 'get', STORAGE_KEY);
      if (result && result[STORAGE_KEY] !== undefined) return normalizeSettings(result[STORAGE_KEY]);
    } catch {
      // Try the next area.
    }
  }
  return normalizeSettings(null);
}

/**
 * Write the settings, to sync when it takes them and to local otherwise - a
 * sync that refuses the write (its quota, say) counts as not taking them, and
 * then sync's older copy is removed so it cannot hide the local one. Resolves
 * to the name of the area that kept them; rejects only when neither would.
 *
 * @param {object} chrome
 * @param {Settings} settings
 * @returns {Promise<'sync'|'local'>}
 */
export async function saveSettings(chrome, settings) {
  const clean = normalizeSettings(settings);
  const area = areaOf(chrome);
  if (!area) throw new Error('No storage available.');
  const candidates = [[area === chrome.storage.sync ? 'sync' : 'local', area]];
  if (chrome.storage.local && area !== chrome.storage.local) candidates.push(['local', chrome.storage.local]);
  let lastError = null;
  for (const [name, a] of candidates) {
    try {
      await call(chrome, a, 'set', { [STORAGE_KEY]: clean });
      if (a !== area) await call(chrome, area, 'remove', STORAGE_KEY).catch(() => {});
      return name;
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}
