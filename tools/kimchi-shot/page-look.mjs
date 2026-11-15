// One look at a local page at desktop and phone width (no window opens).   node page-look.mjs <file> <outPrefix>
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
const [file, prefix] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const [name, vp] of [['desk', { width: 1440, height: 1000 }], ['phone', { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport: vp });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(file).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${prefix}-${name}.png`, fullPage: false });
  await page.evaluate(() => document.getElementById('map')?.scrollIntoView());
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${prefix}-${name}-map.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  console.log(name, 'horizontal overflow px:', wide, 'figures:', await page.evaluate(() => document.querySelectorAll('figure').length), 'errors:', errors);
  await page.close();
}
await browser.close();
