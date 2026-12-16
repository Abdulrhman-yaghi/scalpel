// Installs a fake `chrome` in the popup and options frames before their own
// scripts run. The fake forwards every call to the demo page around them
// (window.parent.scalpelDemo), which plays the browser: one tab, in-memory
// storage, and a log of what the extension asked for.

import type { DemoBrowser } from './demo';

const host = (window.parent as Window & { scalpelDemo?: DemoBrowser }).scalpelDemo;
if (!host) throw new Error('Open the demo through demo/index.html');
(globalThis as unknown as { chrome: unknown }).chrome = host.chromeStub();
