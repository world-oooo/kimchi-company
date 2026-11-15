// What the HUD rewrites while the map runs at 3x: DOM mutations per part over five seconds.
//   node hud-mutations.mjs <url>
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5675/';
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
await page.keyboard.press('3');
const out = await page.evaluate(
  () =>
    new Promise((done) => {
      const counts = {};
      const part = (n) => {
        const el = n.nodeType === 1 ? n : n.parentElement;
        const p = el?.closest('.hq-dock, .world-read, .time-box, .news-bar, .harvest, .toasts, .tip, .market-sheet, .card-layer');
        return p ? p.className.split(' ')[0] : 'other';
      };
      const obs = new MutationObserver((list) => {
        for (const m of list) {
          const key = `${part(m.target)} ${m.type}${m.attributeName ? `:${m.attributeName}` : ''}`;
          counts[key] = (counts[key] ?? 0) + 1;
        }
      });
      obs.observe(document.body, { subtree: true, attributes: true, childList: true, characterData: true });
      const clear = setInterval(() => {
        const ok = document.querySelector('.moment-ok');
        if (ok) ok.click();
        const options = document.querySelectorAll('.docsheet .paper-option:not(:disabled)');
        if (options.length) options[options.length - 1].click();
      }, 250);
      setTimeout(() => {
        obs.disconnect();
        clearInterval(clear);
        done(Object.entries(counts).sort((a, b) => b[1] - a[1]));
      }, 5000);
    }),
);
for (const [k, v] of out) console.log(String(v).padStart(6), k);
await browser.close();
