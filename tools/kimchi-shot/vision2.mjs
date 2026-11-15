// The map's red (ours), purple (both) and teal (rivals) to colour-blind eyes, around a country where
// all three show.   node vision2.mjs [country name]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const name = process.argv[2] ?? '미국';
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await page.goto('http://localhost:5660/');
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1800);
await page.evaluate(async (name) => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.paused = true;
  s.settings.tips = false;
  s.notify();
  const { COUNTRIES } = await import('/src/data/world.ts');
  window.__engine.focusCountry(COUNTRIES.findIndex((c) => c.name === name), 2.6);
}, name);
await page.waitForTimeout(1600);
for (const type of ['none', 'deuteranopia', 'protanopia', 'tritanopia']) {
  await cdp.send('Emulation.setEmulatedVisionDeficiency', { type });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, `vision2-${type}.png`), clip: { x: 480, y: 170, width: 960, height: 600 } });
}
await browser.close();
console.log('ok');
