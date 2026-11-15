// How long the screen takes to redraw after one simulated day, on the dev server (React in
// development mode, so slower than the real thing), CPU slowed 4 times.   node hudcost.mjs [url]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2500);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const result = await page.evaluate(async () => {
  const s = window.__store;
  s.setPanel(null);
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.game.reportQueue.length = 0;
  s.paused = true;
  s.notify();
  await new Promise((r) => setTimeout(r, 800));
  const tick = () =>
    new Promise((r) => {
      const c = new MessageChannel();
      c.port1.onmessage = () => r();
      c.port2.postMessage(0);
    });
  const time = async (n, act) => {
    let base = 0;
    let all = 0;
    for (let i = 0; i < n; i++) {
      let t = performance.now();
      await tick();
      base += performance.now() - t;
      t = performance.now();
      act();
      await tick();
      all += performance.now() - t;
    }
    return +((all - base) / n).toFixed(2);
  };
  const day = () => {
    window.__stepDay(s.game);
    s.game.feed.length = 0;
    s.game.desk.length = 0;
    s.game.reportQueue.length = 0;
  };
  const out = {};
  out.simDay = await time(20, day);
  out.redraw = await time(20, () => s.notify());
  out.dayAndRedraw = await time(20, () => {
    day();
    s.notify();
  });
  const k = s.game.countries.findIndex((c, i) => c.mode === 'branch' && i !== s.game.startCountry);
  s.selected = k;
  s.notify();
  await new Promise((r) => setTimeout(r, 400));
  out.redrawWithMarketCard = await time(20, () => s.notify());
  s.selected = -1;
  s.notify();
  return out;
});
console.log(JSON.stringify(result));
await browser.close();
