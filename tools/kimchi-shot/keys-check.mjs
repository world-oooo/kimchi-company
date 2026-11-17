// The map moves by keyboard as well as by mouse: W, A, S, D and the arrows slide it, Shift speeds it up,
// and nothing moves while typing in a box or while head office covers the map.
//   node keys-check.mjs [url]     against the dev server (npm run dev), which exposes store and engine
import { chromium } from 'playwright-core';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5660/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));

await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.evaluate(async () => {
  const { store } = window;
  store.setSetup({ name: '키보드점검', tutorial: false });
  await store.foundCompany();
  store.cards = [];
  store.notify();
});
await page.locator('.hq-dock').waitFor({ timeout: 30000 });
await page.waitForTimeout(1200);

const cam = () => page.evaluate(() => ({ x: window.engine.targetX, y: window.engine.targetY, zoom: window.engine.targetZoom }));
const hold = async (key, ms, shift = false) => {
  if (shift) await page.keyboard.down('Shift');
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  if (shift) await page.keyboard.up('Shift');
  await page.waitForTimeout(150);
};
const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

// Zoom in first so there is room to move every way.
await page.evaluate(() => window.engine.zoomBy(3));
await page.waitForTimeout(800);

let a = await cam();
await hold('d', 500);
let b = await cam();
check('D slides the view right (map moves left)', b.x < a.x - 50, `${a.x.toFixed(0)} -> ${b.x.toFixed(0)}`);

a = await cam();
await hold('a', 500);
b = await cam();
check('A slides the view left', b.x > a.x + 50, `${a.x.toFixed(0)} -> ${b.x.toFixed(0)}`);

a = await cam();
await hold('w', 500);
b = await cam();
check('W slides the view up', b.y > a.y + 30, `${a.y.toFixed(0)} -> ${b.y.toFixed(0)}`);

a = await cam();
await hold('s', 500);
b = await cam();
check('S slides the view down', b.y < a.y - 30, `${a.y.toFixed(0)} -> ${b.y.toFixed(0)}`);

a = await cam();
await hold('ArrowRight', 500);
b = await cam();
check('Arrow right works too', b.x < a.x - 50, `${a.x.toFixed(0)} -> ${b.x.toFixed(0)}`);

a = await cam();
await hold('a', 400);
b = await cam();
const plain = Math.abs(b.x - a.x);
a = await cam();
await hold('d', 400, true);
b = await cam();
const fast = Math.abs(b.x - a.x);
check('Shift moves faster', fast > plain * 1.5, `plain ${plain.toFixed(0)} · shift ${fast.toFixed(0)}`);

// Released means stopped: no drift after the key comes up.
a = await cam();
await page.waitForTimeout(500);
b = await cam();
check('Stops when the key is let go', Math.abs(b.x - a.x) < 1 && Math.abs(b.y - a.y) < 1, `${(b.x - a.x).toFixed(2)}, ${(b.y - a.y).toFixed(2)}`);

// Typing in the country search does not move the map.
await page.keyboard.press('f');
await page.waitForTimeout(300);
a = await cam();
await page.keyboard.type('wasd', { delay: 60 });
await page.waitForTimeout(300);
b = await cam();
check('Typing in the search box does not move the map', Math.abs(b.x - a.x) < 1 && Math.abs(b.y - a.y) < 1, `${(b.x - a.x).toFixed(1)}`);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// Head office covers the map: keys do nothing there.
await page.keyboard.press('e');
await page.locator('.office').waitFor({ timeout: 10000 });
a = await cam();
await hold('d', 400);
b = await cam();
check('Head office open: the map stays put', Math.abs(b.x - a.x) < 1, `${(b.x - a.x).toFixed(1)}`);
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

// The mouse still drags.
const box = await page.locator('canvas').boundingBox();
a = await cam();
await page.mouse.move(box.x + 600, box.y + 400);
await page.mouse.down();
await page.mouse.move(box.x + 450, box.y + 330, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(300);
b = await cam();
check('Mouse drag still moves the map', Math.abs(b.x - a.x) > 40, `${a.x.toFixed(0)} -> ${b.x.toFixed(0)}`);

check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}  (${r.detail})`);
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
