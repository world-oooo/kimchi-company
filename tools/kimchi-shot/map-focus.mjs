// The map framed on given countries with the engine's own focus, the pointer away from the land, plus
// one shot with the pointer on the country's middle so the note shows. Needs the dev server.
//   node map-focus.mjs [save] ISO ISO ...
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'late';
const isos = process.argv.slice(3).length ? process.argv.slice(3) : ['KOR', 'USA', 'FRA'];
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', `${name}.json`), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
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
await page.keyboard.press('Space');
for (const iso of isos) {
  const centre = await page.evaluate(async (iso) => {
    const { COUNTRIES } = await import('/src/data/world.ts');
    const k = COUNTRIES.findIndex((c) => c.id === iso);
    window.__engine.focusCountry(k, 2.4);
    return k;
  }, iso);
  await page.mouse.move(5, 450);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(out, `focus-${name}-${iso}.png`) });
  // The pointer on the country's label point, where the note should name a state or province.
  const [x, y] = await page.evaluate(async (k) => {
    const { COUNTRIES } = await import('/src/data/world.ts');
    const [u, v] = COUNTRIES[k].label;
    return window.__engine.toScreen(u, v);
  }, centre);
  await page.mouse.move(x, y);
  await page.waitForTimeout(500);
  const tip = await page.evaluate(() => document.querySelector('.map-tip.on')?.textContent ?? '(no note)');
  await page.screenshot({ path: join(out, `focus-${name}-${iso}-tip.png`) });
  console.log(iso, '→', tip);
}
if (errors.length) console.log('errors:', errors.slice(0, 5));
await browser.close();
