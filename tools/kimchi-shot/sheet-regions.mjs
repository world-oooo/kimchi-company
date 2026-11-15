// The country card of a saved company opened on a few countries, to see the "지역별 김치" list; then one
// row hovered (its state lights up on the map) and clicked (the camera glides there). Needs the dev server.
//   node sheet-regions.mjs [save] ISO ISO ...
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'late';
const isos = process.argv.slice(3).length ? process.argv.slice(3) : ['KOR', 'USA'];
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', `${name}.json`), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300));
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
for (const iso of isos) {
  await page.evaluate(async (iso) => {
    const { COUNTRIES } = await import('/src/data/world.ts');
    const k = COUNTRIES.findIndex((c) => c.id === iso);
    const s = window.store;
    s.selected = k;
    window.__engine.setSelected(k);
    window.__engine.focusCountry(k, 2.4);
    s.notify();
  }, iso);
  await page.mouse.move(5, 450);
  await page.waitForTimeout(1600);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.ms-reg')].map((b) => b.textContent));
  console.log(iso, rows.length ? rows.join(' | ') : '(no region list)');
  await page.screenshot({ path: join(out, `sheet-${iso}.png`) });
  const row = page.locator('.ms-reg').first();
  if (await row.count()) {
    await row.hover();
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(out, `sheet-${iso}-hover.png`) });
    await row.click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: join(out, `sheet-${iso}-focus.png`) });
  }
}
if (errors.length) console.log('errors:', errors.slice(0, 5));
await browser.close();
