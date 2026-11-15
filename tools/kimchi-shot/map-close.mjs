// The map close up from a saved company: centred on a longitude and latitude at a zoom (1 = whole world,
// 7 = the closest the game allows), optionally with one country selected, and the pointer resting on a
// spot so the hovered country's outline and the state note show. Needs the dev server.
//   node map-close.mjs <tag> <lon> <lat> [zoom] [selectISO] [pointerLon pointerLat]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const [tag = 'close', lon = '127', lat = '37', zoom = '7', select = '', pLon, pLat] = process.argv.slice(2);
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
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
// Pause, so no new report opens over the map while the camera settles.
await page.keyboard.press('Space');
const toUV = (lo, la) => [(Number(lo) + 180) / 360, ((100 - Number(la)) * 13.65) / 2560];
const [u, v] = toUV(lon, lat);
await page.evaluate(
  async ({ u, v, zoom, select }) => {
    const e = window.__engine;
    const { COUNTRIES } = await import('/src/data/world.ts');
    const box = e.app.canvas.getBoundingClientRect();
    e.targetZoom = e.minZoom() * zoom;
    e.targetX = box.width / 2 - u * 4096 * e.targetZoom;
    e.targetY = box.height / 2 - v * 2560 * e.targetZoom;
    e.clampTarget();
    // Straight there, no glide.
    e.zoom = e.targetZoom;
    e.x = e.targetX;
    e.y = e.targetY;
    e.velX = e.velY = 0;
    if (select) e.setSelected(COUNTRIES.findIndex((c) => c.id === select));
  },
  { u, v, zoom: Number(zoom), select },
);
await page.mouse.move(5, 450);
await page.waitForTimeout(2200);
if (pLon !== undefined) {
  const [pu, pv] = toUV(pLon, pLat);
  const [x, y] = await page.evaluate(({ pu, pv }) => window.__engine.toScreen(pu, pv), { pu, pv });
  await page.mouse.move(x, y);
  await page.waitForTimeout(600);
}
const tip = await page.evaluate(() => document.querySelector('.map-tip.on')?.textContent ?? '(no note)');
await page.screenshot({ path: join(out, `close-${tag}.png`) });
console.log(tag, '→', tip);
if (errors.length) console.log('errors:', errors.slice(0, 5));
await browser.close();
