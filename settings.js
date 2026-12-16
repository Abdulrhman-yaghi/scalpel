// Snatch URL - settings.js
//
// Appearance preferences: which palette the popup wears, how the per-part
// actions are reached, and an optional custom-CSS block that applies after
// the theme. Settings live in `chrome.storage.sync` so they follow the
// browser profile, and fall back to `chrome.storage.local` where sync is
// not available (Firefox without an add-on id, or a browser that refuses
// sync). The `chrome` object is passed in rather than read from the global,
// so the tests and the demo can hand in a fake one.

import { themeIds } from './themes.js';

/** @typedef {{theme: string, iconStyle: IconStyle, customCss: string, clicks: Clicks, gap: Gap}} Settings */
/** @typedef {'off'|'hover'|'menu'} IconStyle */
/** @typedef {{single: ClickAction, double: ClickAction, triple: ClickAction}} Clicks */
/** @typedef {'copy'|'edit'|'edit-full-url'|'none'} ClickAction */
/** @typedef {{size: number, debounceMs: number}} Gap */

/** The ways copy and edit are reached in the bar: off (row buttons only),
 *  hover (icon tray under the part), menu (labelled list). */
export const ICON_STYLES = Object.freeze(['off', 'hover', 'menu']);

/** Actions a click on a part can trigger. `edit-full-url` swaps the URL bar
 *  for a text input of the whole URL; defaulting it to the triple-click
 *  keeps a familiar single/double rhythm for the common two actions. */
export const CLICK_ACTIONS = Object.freeze(['copy', 'edit', 'edit-full-url', 'none']);

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'graphite',
  iconStyle: 'menu',
  customCss: '',
  clicks: Object.freeze({ single: 'copy', double: 'edit', triple: 'edit-full-url' }),
  gap: Object.freeze({ size: 8, debounceMs: 280 }),
});

/** Bounds for the hover-plus spacer between rows. `size` is the idle height
 *  in pixels - the taller it is, the easier to hit on the way past a row.
 *  `debounceMs` is how long the pointer must dwell before the + reveals. */
export const GAP_SIZE_MIN = 4;
export const GAP_SIZE_MAX = 24;
export const GAP_DEBOUNCE_MIN = 0;
export const GAP_DEBOUNCE_MAX = 1000;

/** Hard cap on the custom-CSS blob, to keep writes under sync's per-item
 *  limit (8 KB). Enough for a theme tweak and a few rule overrides. */
export const CUSTOM_CSS_MAX = 6000;

/** Where the settings sit in a storage area. */
export const STORAGE_KEY = 'settings';

/**
 * Whatever came out of storage, made into a Settings value the code can
 * trust: unknown theme or icon style falls back to the default, oversized
 * custom CSS is truncated, non-string custom CSS is dropped. Extra keys
 * (such as a legacy `groups` field from an older build) are dropped.
 * @returns {Settings}
 */
export function normalizeSettings(raw) {
  const ids = themeIds();
  const theme = raw && ids.includes(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme;
  const iconStyle = raw && ICON_STYLES.includes(raw.iconStyle)
    ? raw.iconStyle
    : DEFAULT_SETTINGS.iconStyle;
  let customCss = raw && typeof raw.customCss === 'string' ? raw.customCss : '';
  if (customCss.length > CUSTOM_CSS_MAX) customCss = customCss.slice(0, CUSTOM_CSS_MAX);
  const defClicks = DEFAULT_SETTINGS.clicks;
  const pickClick = (v, def) => CLICK_ACTIONS.includes(v) ? v : def;
  const rawClicks = raw && raw.clicks || {};
  const clicks = {
    single: pickClick(rawClicks.single, defClicks.single),
    double: pickClick(rawClicks.double, defClicks.double),
    triple: pickClick(rawClicks.triple, defClicks.triple),
  };
  const defGap = DEFAULT_SETTINGS.gap;
  const rawGap = raw && raw.gap || {};
  const clamp = (v, lo, hi, def) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(hi, Math.max(lo, Math.round(n)));
  };
  const gap = {
    size: clamp(rawGap.size, GAP_SIZE_MIN, GAP_SIZE_MAX, defGap.size),
    debounceMs: clamp(rawGap.debounceMs, GAP_DEBOUNCE_MIN, GAP_DEBOUNCE_MAX, defGap.debounceMs),
  };
  return { theme, iconStyle, customCss, clicks, gap };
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

/**
 * Subscribe to storage-side changes to the settings, from any surface (the
 * options page writing while the popup is open, or sync pushing an update
 * from another device). The listener fires with the new settings.
 */
export function onSettingsChanged(chrome, listener) {
  if (!chrome || !chrome.storage || !chrome.storage.onChanged) return () => {};
  const handler = (changes, _area) => {
    if (!(STORAGE_KEY in changes)) return;
    const next = changes[STORAGE_KEY].newValue;
    listener(normalizeSettings(next));
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
