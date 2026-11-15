// The map from a saved company: the whole world, then zoomed onto a few markets, with the pointer
// resting on a coloured state so its note shows. Needs the dev server.   node map-look.mjs [save]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'late';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', `${name}.json`), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 200)}`);
});
await page.goto('http://localhost:5660/');
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1800);
for (let i = 0; i < 12; i++) {
  const more = await page.evaluate(() => {
    const live = (sel) => [...document.querySelectorAll(sel)].filter((x) => !x.closest('.leaving'));
    const ok = live('.moment-ok')[0];
    if (ok) return ok.click() ?? true;
    const options = live('.docsheet .paper-option:not(:disabled)');
    if (options.length) return options[options.length - 1].click() ?? true;
    const report = live('.report-actions .btn.ghost');
    if (report.length) return report[report.length - 1].click() ?? true;
    return false;
  });
  if (!more) break;
  await page.waitForTimeout(300);
}
await page.evaluate(() => document.querySelectorAll('.tip-x, .tips button').forEach((b) => b.click()));
await page.keyboard.press('Space');
await page.waitForTimeout(1500);
await page.screenshot({ path: join(out, `map-${name}-world.png`) });
console.log('world');

// Zoom onto a spot: wheel at a screen point, then rest the pointer there.
async function zoomOn(x, y, steps, tag) {
  await page.mouse.move(x, y);
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(1300);
  await page.mouse.move(x + 3, y + 2);
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, `map-${name}-${tag}.png`) });
  const tip = await page.evaluate(() => document.querySelector('.map-tip.on')?.textContent ?? '(no note)');
  console.log(tag, '→', tip);
  // Back out to the whole world.
  for (let i = 0; i < steps + 2; i++) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1000);
}
await zoomOn(470, 300, 5, 'usa');
await zoomOn(1010, 215, 5, 'europe');
await zoomOn(1640, 265, 6, 'korea');
if (errors.length) console.log('console:', errors.slice(0, 6));
await browser.close();
