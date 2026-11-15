// The live site after a new company's first card, once the HUD has finished building itself.
//   node live-look.mjs [url]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'https://kimchi-company.vercel.app/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.screenshot({ path: fileURLToPath(new URL('../../../shots/kimchi/ui/live-01-title.png', import.meta.url)) });
const click = (name) => page.getByRole('button', { name }).first().click();
await click('회사 세우기');
await page.waitForTimeout(500);
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await click('다음');
await page.waitForTimeout(600);
await page.locator('.su-card').nth(1).click();
for (let q = 0; q < 3; q++) {
  await page.waitForTimeout(500);
  await page.locator('.su-card').nth(0).click();
}
await page.waitForTimeout(500);
await click('회사 세우기');
await page.waitForTimeout(2000);
await click('다음');
await click('다음');
await click('시작하기');
await page.waitForTimeout(900);
await click('확인');
await page.waitForTimeout(4000);
await page.screenshot({ path: fileURLToPath(new URL('../../../shots/kimchi/ui/live-02-map.png', import.meta.url)) });
console.log(errors.length ? errors : 'no page errors');
await browser.close();
