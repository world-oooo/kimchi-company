// Do map names show through the dock? Puts Ethiopia's and Somalia's names right under the dock (what
// the player saw on the live site), shoots the dock, then moves the map away and shoots it again: an
// opaque dock is the same pixels both times. Also shoots the same spot with the HUD hidden, to prove
// the names really were under it.   node dock-verify.mjs [url] [WxH]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const [vw, vh] = (process.argv[3] ?? '1920x945').split('x').map(Number);
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
mkdirSync(out, { recursive: true });
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.game.feed.length = 0;
  s.paused = true;
  s.notify();
});
// OLD=1 puts back the panel colour the live site had (97% opaque), to see the fault itself.
if (process.env.OLD) await page.addStyleTag({ content: ':root{--lq-glass:linear-gradient(180deg, rgba(21, 45, 64, 0.97), rgba(8, 20, 31, 0.97))}' });
await page.waitForTimeout(600);
const dock = await page.evaluate(() => {
  const r = document.querySelector('.hq-dock').getBoundingClientRect();
  return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
});
/** Moves the map so a country's name sits at (px, py) on screen, zoomed in far enough to show names. */
const place = (name, px, py, zoom) =>
  page.evaluate(
    async ({ name, px, py, zoom }) => {
      // The running game's engine (main.tsx hands it over in development); a fresh import would be a second one.
      const engine = window.__engine;
      const { COUNTRIES, WORLD } = await import('/src/data/world.ts');
      const k = COUNTRIES.findIndex((c) => c.name === name);
      const [u, v] = COUNTRIES[k].label;
      const z = engine.minZoom() * zoom;
      engine.zoom = engine.targetZoom = z;
      engine.x = engine.targetX = px - u * WORLD.width * z;
      engine.y = engine.targetY = py - v * WORLD.height * z;
      engine.velX = engine.velY = 0;
      return { k, x: engine.x, y: engine.y, z };
    },
    { name, px, py, zoom },
  );
const clip = { x: dock.x - 20, y: dock.y - 30, width: dock.w + 40, height: dock.h + 40 };
console.log('dock', JSON.stringify(dock));
console.log('ethiopia', JSON.stringify(await place('에티오피아', dock.x + dock.w * 0.35, dock.y + dock.h * 0.5, 3)));
await page.waitForTimeout(1500);
await page.screenshot({ path: join(out, `dock-verify${process.env.OLD ? '-old' : ''}-a.png`), clip });
await page.addStyleTag({ content: '.hud{visibility:hidden !important}' });
await page.waitForTimeout(300);
await page.screenshot({ path: join(out, 'dock-verify-under.png'), clip });
await page.evaluate(() => document.querySelectorAll('style').forEach((s) => s.textContent.includes('.hud{visibility:hidden') && s.remove()));
await page.waitForTimeout(300);
// Now the open sea under the dock.
console.log('away', JSON.stringify(await place('뉴질랜드', dock.x + dock.w + 900, dock.y - 500, 3)));
await page.waitForTimeout(1500);
await page.screenshot({ path: join(out, `dock-verify${process.env.OLD ? '-old' : ''}-b.png`), clip });
// Compare the inside of the dock (away from its rounded corners) between the two shots, in the page.
const files = [`dock-verify${process.env.OLD ? '-old' : ''}-a.png`, `dock-verify${process.env.OLD ? '-old' : ''}-b.png`].map((f) => `data:image/png;base64,${readFileSync(join(out, f)).toString('base64')}`);
const diff = await page.evaluate(
  async ({ files, inset, w, h }) => {
    const load = (src) =>
      new Promise((ok) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.src = src;
      });
    const [a, b] = await Promise.all(files.map(load));
    const read = (img) => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return g.getImageData(inset.x, inset.y, inset.w, inset.h).data;
    };
    const da = read(a);
    const db = read(b);
    let differing = 0;
    let worst = 0;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
      if (d > 2) differing++;
      worst = Math.max(worst, d);
    }
    return { pixels: inset.w * inset.h, differing, worst };
  },
  { files, inset: { x: 20 + 16, y: 30 + 16, w: dock.w - 32, h: dock.h - 32 }, w: clip.width, h: clip.height },
);
console.log('inside the dock, map under it changed:', JSON.stringify(diff));
await browser.close();
