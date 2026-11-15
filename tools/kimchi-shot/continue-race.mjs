// "이어하기" pressed before the map data has arrived on a slow connection: does the save survive?
//   node continue-race.mjs <url> [delay ms after the button shows] [slow|fast]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const delay = Number(process.argv[3] ?? 0);
const slow = (process.argv[4] ?? 'slow') === 'slow';
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
if (slow) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
const t0 = Date.now();
await page.reload({ waitUntil: 'commit' });
await page.getByRole('button', { name: '이어하기' }).waitFor({ state: 'visible', timeout: 120000 });
const shown = (Date.now() - t0) / 1000;
await page.waitForTimeout(delay);
await page.getByRole('button', { name: '이어하기' }).click();
const pressed = (Date.now() - t0) / 1000;
await page.waitForTimeout(2500);
const after = await page.evaluate(() => ({
  toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent),
  saveKept: !!localStorage.getItem('kimchi-company/save/v5'),
  continueButton: [...document.querySelectorAll('button')].some((b) => b.textContent.includes('이어하기')),
  onMap: !!document.querySelector('.hq-dock'),
  loading: document.querySelector('.map-loading')?.textContent ?? null,
}));
// Wait for everything, then see where we are.
await page.waitForLoadState('networkidle', { timeout: 120000 }).catch(() => {});
const later = await page.evaluate(() => ({ onMap: !!document.querySelector('.hq-dock'), saveKept: !!localStorage.getItem('kimchi-company/save/v5') }));
console.log(JSON.stringify({ url, slow, delay, buttonShownS: shown, pressedS: pressed, after, later, errors: errors.slice(0, 4) }, null, 1));
await browser.close();
