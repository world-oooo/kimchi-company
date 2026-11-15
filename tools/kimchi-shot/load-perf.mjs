// How long a first visit takes on a phone-like connection: until the title shows, until its menu can
// be pressed, and until the map is drawn after "이어하기"; with the bytes by kind.
//   node load-perf.mjs <url> <phone|desktop> [label]
// phone = Lighthouse's mobile setting (4x slower CPU, 150 ms, 1.6 Mbit/s down) at 390x844.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'https://kimchi-company.vercel.app/';
const mode = process.argv[3] ?? 'phone';
const label = process.argv[4] ?? mode;
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const phone = mode !== 'desktop';
const cpuSlow = mode === 'phone' || mode === 'cpu';
const netSlow = mode === 'phone' || mode === 'net';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
if (cpuSlow) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
if (netSlow) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
const bytes = {};
const types = new Map();
cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type));
cdp.on('Network.loadingFinished', (e) => {
  const t = types.get(e.requestId) ?? 'Other';
  bytes[t] = (bytes[t] ?? 0) + e.encodedDataLength;
});
const kb = () => Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, Math.round(v / 1024)]));
const t0 = Date.now();
await page.goto(url, { waitUntil: 'commit' });
await page.getByRole('button', { name: '회사 세우기' }).first().waitFor({ state: 'visible', timeout: 120000 });
const title = (Date.now() - t0) / 1000;
const paint = await page.evaluate(() => Object.fromEntries(performance.getEntriesByType('paint').map((p) => [p.name, Math.round(p.startTime)])));
const atTitle = kb();
await page.waitForLoadState('networkidle', { timeout: 120000 }).catch(() => {});
const idle = (Date.now() - t0) / 1000;
const atIdle = kb();
// The map, from a saved company.
await page.evaluate((raw) => localStorage.setItem('kimchi-company/save/v5', raw), late);
await page.reload({ waitUntil: 'commit' });
await page.getByRole('button', { name: '이어하기' }).waitFor({ state: 'visible', timeout: 120000 });
for (const k of Object.keys(bytes)) delete bytes[k];
const t1 = Date.now();
await page.getByRole('button', { name: '이어하기' }).click();
// The map is drawn once its loading veil is gone and the world strip is up.
const mapOk = await page
  .waitForFunction(() => !document.querySelector('.map-loading') && document.querySelector('.hq-dock'), null, { timeout: 240000 })
  .then(() => true)
  .catch(() => false);
const mapReady = (Date.now() - t1) / 1000;
if (!mapOk) {
  await page.screenshot({ path: join(here, '..', '..', '..', 'shots', 'kimchi', 'ui', `load-${label}-stuck.png`) });
  console.log('map not ready', JSON.stringify(await page.evaluate(() => ({ loading: document.querySelector('.map-loading')?.textContent, dock: !!document.querySelector('.hq-dock'), screen: window.store?.screen, cards: document.querySelectorAll('.moment').length }))), JSON.stringify(kb()));
}
await page.waitForLoadState('networkidle', { timeout: 120000 }).catch(() => {});
const mapIdle = (Date.now() - t1) / 1000;
const result = { url, mode, titleVisibleS: title, paint, kbAtTitle: atTitle, networkIdleS: idle, kbAtIdle: atIdle, mapReadyS: mapReady, mapIdleS: mapIdle, kbForMap: kb() };
writeFileSync(join(here, '..', '..', '..', 'shots', 'kimchi', 'ui', `load-${label}.json`), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
await browser.close();
