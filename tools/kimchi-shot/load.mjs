// What a first visit downloads: bytes over the wire until the title screen, and until a new game is on
// the map, with the network slowed to a school's shared line (10 Mbit/s, 40 ms).
//   node load.mjs [url] [fast]
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5675/';
const fast = process.argv[3] === 'fast';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
if (!fast) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (5 * 1024 * 1024) / 8 });
let bytes = 0;
let count = 0;
const byType = {};
const types = new Map();
cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type));
cdp.on('Network.loadingFinished', (e) => {
  bytes += e.encodedDataLength;
  count++;
  const t = types.get(e.requestId) ?? 'Other';
  byType[t] = (byType[t] ?? 0) + e.encodedDataLength;
});
const mb = (b) => `${(b / 1048576).toFixed(2)} MB`;
const t0 = Date.now();
await page.goto(url);
await page.getByRole('button', { name: '회사 세우기' }).waitFor();
const title = Date.now() - t0;
const atTitle = { bytes, count, byType: { ...byType } };
await page.waitForLoadState('networkidle');
console.log(`제목 화면까지 ${(title / 1000).toFixed(1)}초, ${mb(atTitle.bytes)} (${atTitle.count}개 파일)`, Object.fromEntries(Object.entries(atTitle.byType).map(([k, v]) => [k, mb(v)])));
console.log(`제목 화면이 조용해질 때까지 ${mb(bytes)} (${count}개)`);
// A new game, the quickest way in.
await page.getByRole('button', { name: '회사 세우기' }).click();
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await page.getByRole('button', { name: '다음' }).first().click();
await page.waitForTimeout(400);
await page.locator('.su-card').nth(1).click();
for (let q = 0; q < 3; q++) {
  await page.waitForTimeout(400);
  await page.locator('.su-card').nth(0).click();
}
await page.waitForTimeout(400);
const t1 = Date.now();
await page.getByRole('button', { name: '회사 세우기' }).last().click();
await page.waitForLoadState('networkidle');
console.log(`게임 시작부터 지도가 조용해질 때까지 ${((Date.now() - t1) / 1000).toFixed(1)}초, 누적 ${mb(bytes)} (${count}개)`, Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, mb(v)])));
await browser.close();
