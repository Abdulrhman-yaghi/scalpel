// Writes the store screenshots, the README GIF and the social preview from the
// demo build (the real popup with a simulated browser). Run with `pnpm media`;
// needs ffmpeg for the GIF. Not part of CI: the outputs are committed.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type Browser, chromium, type FrameLocator, type Page } from '@playwright/test';
import { preview } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const screenshots = path.join(root, 'store/screenshots');
const mediaDir = path.join(root, 'docs/media');

const server = await preview({ configFile: path.join(root, 'demo/vite.config.ts'), preview: { port: 0 } });
const origin = server.resolvedUrls?.local[0]?.replace(/\/$/, '');
if (!origin) throw new Error('vite preview did not report a URL');

const browser = await chromium.launch();

/** Opens the demo in a media layout and waits for the popup to render. */
async function openDemo(
  page: Page,
  { media, sample }: { media: 'store' | 'social'; sample: number },
): Promise<FrameLocator> {
  await page.goto(`${origin}/demo/?media=${media}&sample=${sample}`);
  const popup = page.frameLocator('#popup-frame');
  await popup.getByRole('group', { name: 'URL of this tab' }).getByRole('button').first().waitFor();
  // Let the iframe settle at its final height.
  await page.waitForTimeout(300);
  return popup;
}

async function newPage(b: Browser, width: number, height: number, video?: string): Promise<Page> {
  const context = await b.newContext({
    viewport: { width, height },
    colorScheme: 'dark',
    ...(video ? { recordVideo: { dir: video, size: { width, height } } } : {}),
  });
  return context.newPage();
}

async function storeScreenshots(): Promise<void> {
  mkdirSync(screenshots, { recursive: true });
  const shot = (page: Page, name: string) => page.screenshot({ path: path.join(screenshots, name) });

  const page = await newPage(browser, 1280, 800);
  await openDemo(page, { media: 'store', sample: 0 });
  await shot(page, '1-parts.png');

  let popup = await openDemo(page, { media: 'store', sample: 0 });
  await popup
    .getByTestId('row-param')
    .filter({ hasText: '2026-07-01' })
    .getByRole('button', { name: 'Pick a date' })
    .click();
  await popup.getByTestId('date-popover').waitFor();
  await shot(page, '2-date-picker.png');

  popup = await openDemo(page, { media: 'store', sample: 2 });
  await popup.getByTestId('row-param').first().getByRole('button', { name: /^value of token/ }).hover();
  await popup.getByTestId('part-tray').getByRole('menuitem', { name: 'Copy decoded' }).hover();
  await shot(page, '3-copy-decoded.png');

  popup = await openDemo(page, { media: 'store', sample: 1 });
  await shot(page, '4-spa-route.png');

  popup = await openDemo(page, { media: 'store', sample: 0 });
  await popup.getByRole('button', { name: 'Open settings' }).click();
  const options = page.frameLocator('#options-frame');
  await options.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio').first().waitFor();
  await options.getByTestId('theme-catppuccin-latte').check({ force: true });
  await page.waitForTimeout(300);
  await shot(page, '5-settings.png');
  await page.context().close();
}

async function socialPreview(): Promise<void> {
  mkdirSync(mediaDir, { recursive: true });
  const page = await newPage(browser, 1280, 640);
  await openDemo(page, { media: 'social', sample: 0 });
  await page.screenshot({ path: path.join(mediaDir, 'social-preview.png') });
  await page.context().close();
}

/** A short, realistic session: change a sort order, pick a date, drop a tracking parameter. */
async function demoGif(): Promise<void> {
  const videoDir = mkdtempSync(path.join(tmpdir(), 'scalpel-video-'));
  const page = await newPage(browser, 1280, 800, videoDir);
  const popup = await openDemo(page, { media: 'store', sample: 0 });
  const pause = (ms: number) => page.waitForTimeout(ms);
  const started = Date.now();
  await pause(1800);

  const sortRow = popup.getByTestId('row-param').filter({ hasText: 'price_desc' });
  await sortRow.hover();
  await pause(400);
  await sortRow.getByRole('button', { name: 'Edit', exact: true }).click();
  const input = popup.getByRole('textbox', { name: 'Edit value of sort' });
  await pause(500);
  await input.pressSequentially('rating', { delay: 120 });
  await pause(500);
  await input.press('Enter');
  await pause(2200);

  const fromRow = popup.getByTestId('row-param').filter({ hasText: '2026-07-01' });
  await fromRow.getByRole('button', { name: 'Pick a date' }).click();
  await pause(1800);
  await popup.getByTestId('date-popover').getByRole('button', { name: 'July 15', exact: true }).click();
  await pause(2000);

  const pathRow = popup.getByTestId('row-seg').filter({ hasText: 'eu' });
  await pathRow.hover();
  await pause(500);
  await pathRow.getByRole('button', { name: 'Delete' }).click();
  await pause(2500);
  const seconds = (Date.now() - started) / 1000;

  await page.context().close();
  const [video] = readdirSync(videoDir).filter((f) => f.endsWith('.webm'));
  if (!video) throw new Error('Playwright wrote no video');
  const gif = path.join(mediaDir, 'demo.gif');
  // Skip the page load before `started`; 10 fps, 880 px wide, one shared palette.
  const total = Number(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(videoDir, video)])
      .toString()
      .trim(),
  );
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-ss',
    String(Math.max(0, total - seconds)),
    '-i',
    path.join(videoDir, video),
    '-vf',
    'fps=10,scale=880:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-loop',
    '0',
    gif,
  ]);
  rmSync(videoDir, { recursive: true, force: true });
  console.log(`demo.gif: ${seconds.toFixed(1)} s, ${(statSync(gif).size / 1e6).toFixed(2)} MB`);
}

try {
  await storeScreenshots();
  await socialPreview();
  await demoGif();
} finally {
  await browser.close();
  await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
}
