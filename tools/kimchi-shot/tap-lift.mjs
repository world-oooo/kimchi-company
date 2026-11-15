// On a phone, pressing a country low on the map slides the map up so the country stays above the
// country card that rises from the bottom.   node tap-lift.mjs [url]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1800);
const r = await page.evaluate(async () => {
  const s = window.__store;
  const e = window.__engine;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.paused = true;
  const { COUNTRIES, WORLD } = await import('/src/data/world.ts');
  const k = COUNTRIES.findIndex((c) => c.name === '남아프리카');
  const z = e.minZoom() * 2.4;
  e.zoom = e.targetZoom = z;
  // South Africa near the bottom of the screen, where the card would cover it.
  e.x = e.targetX = 195 - COUNTRIES[k].label[0] * WORLD.width * z;
  e.y = e.targetY = 700 - COUNTRIES[k].label[1] * WORLD.height * z;
  const before = e.targetY + COUNTRIES[k].label[1] * WORLD.height * z;
  s.clickCountry(k);
  const after = e.targetY + COUNTRIES[k].label[1] * WORLD.height * e.targetZoom;
  return { k, before: Math.round(before), after: Math.round(after), sheetTop: Math.round(844 * 0.44) };
});
console.log(JSON.stringify(r));
await page.waitForTimeout(1500);
await page.screenshot({ path: join(here, '..', '..', '..', 'shots', 'kimchi', 'ui', 'phone-tap-lift.png') });
await browser.close();
