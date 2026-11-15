// A long session at 3x: does memory, the DOM or the frame rate drift as the game goes on? Cards and
// papers are answered as they come, like a player in a hurry.   node soak.mjs [seconds]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const seconds = Number(process.argv[2] ?? 150);
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5660/');
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2000);
await page.evaluate(() => {
  window.store.setSpeed(3);
  // Frames per second, counted by the page itself.
  window.__frames = 0;
  const tick = () => {
    window.__frames++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
const samples = [];
const t0 = Date.now();
let lastFrames = 0;
let lastT = Date.now();
while ((Date.now() - t0) / 1000 < seconds) {
  // Answer whatever stops the clock.
  await page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    if (!g || g.status !== 'playing') return;
    if (s.cards.length) s.dismissCard();
    if (g.desk.length) {
      const d = g.desk[0];
      s.dispatch({ type: 'answer', id: d.id, choice: 0 });
    }
    if (s.reading !== null) s.closeReport();
    if (s.paused) s.togglePause();
    if (g.coins.length) s.harvestAll();
  });
  await page.waitForTimeout(500);
  if (samples.length === 0 || Date.now() - samples[samples.length - 1].at > 10000) {
    const m = await page.evaluate(() => {
      if (window.gc) window.gc();
      const g = window.store.game;
      return {
        day: g?.day,
        status: g?.status,
        heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576),
        dom: document.getElementsByTagName('*').length,
        notes: window.store.notes.length,
        news: g?.newsLog.length,
        saveKB: Math.round((localStorage.getItem('kimchi-company/save/v5') ?? '').length / 1024),
        frames: window.__frames,
      };
    });
    const now = Date.now();
    m.fps = Math.round(((m.frames - lastFrames) * 1000) / (now - lastT));
    lastFrames = m.frames;
    lastT = now;
    m.at = now;
    m.t = Math.round((now - t0) / 1000);
    delete m.frames;
    samples.push(m);
    console.log(JSON.stringify(m));
    if (m.status !== 'playing') break;
  }
}
writeFileSync(join(here, '..', '..', '..', 'shots', 'kimchi', 'ui', 'soak.json'), JSON.stringify({ samples, errors }, null, 1));
console.log('errors', errors.slice(0, 5));
await browser.close();
