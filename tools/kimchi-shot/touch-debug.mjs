// Pinch then lift, and one-finger drag, with the pointer events the map receives counted.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await page.goto('http://localhost:5660/');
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
  s.paused = true;
  s.notify();
  window.__ev = [];
  const c = document.querySelector('canvas');
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) c.addEventListener(t, (e) => window.__ev.push(`${t[7] ?? t[5]}${e.pointerId}`));
});
await page.waitForTimeout(400);
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })) });
const cam = () => page.evaluate(() => ({ zoom: +window.__engine.zoom.toFixed(3), x: Math.round(window.__engine.targetX), y: Math.round(window.__engine.targetY), sel: window.store.selected, ev: window.__ev.splice(0).join(' ') }));
// Zoom in a little first so the map can move both ways.
await page.evaluate(() => { const e = window.__engine; e.focusCountry(94, 3); });
await page.waitForTimeout(1200);
console.log('start', JSON.stringify(await cam()));
// One-finger drag.
await touch('touchStart', [[200, 400]]);
for (let i = 1; i <= 10; i++) {
  await touch('touchMove', [[200 - i * 12, 400 - i * 6]]);
  await page.waitForTimeout(16);
}
await touch('touchEnd', []);
await page.waitForTimeout(800);
console.log('after drag', JSON.stringify(await cam()));
// Pinch, then lift both fingers.
await touch('touchStart', [[170, 420], [230, 420]]);
for (let i = 1; i <= 8; i++) {
  await touch('touchMove', [[170 - i * 6, 420], [230 + i * 6, 420]]);
  await page.waitForTimeout(16);
}
await touch('touchEnd', []);
await page.waitForTimeout(800);
console.log('after pinch', JSON.stringify(await cam()));
// Pinch, lift one finger, keep moving the other (the usual way a pinch ends).
await page.evaluate(() => { window.store.selected = -1; window.__engine.setSelected(-1); });
await touch('touchStart', [[170, 420], [230, 420]]);
for (let i = 1; i <= 4; i++) {
  await touch('touchMove', [[170 - i * 6, 420], [230 + i * 6, 420]]);
  await page.waitForTimeout(16);
}
const before = await cam();
// CDP: the remaining touch keeps its id; lift touch 1 by sending only touch 2.
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: 254, y: 420, id: 2 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 250, y: 418, id: 2 }] });
await page.waitForTimeout(16);
await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 246, y: 416, id: 2 }] });
await touch('touchEnd', []);
await page.waitForTimeout(800);
console.log('one finger left', JSON.stringify(before), '->', JSON.stringify(await cam()));
await browser.close();
