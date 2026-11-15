// The same race on the dev server, with the map data held back by a few seconds and the error that
// continueGame swallows caught on its way out.   node continue-dev.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const held = [];
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
// Hold back what the map engine needs to start: its data, or (HOLD=engine) Pixi's renderer chunks.
const pattern = process.env.HOLD === 'engine' ? /browserAll|webworkerAll|WebGLRenderer|WebGPURenderer|autoDetectRenderer|init-/ : /\/map\//;
await page.route(pattern, async (route) => {
  held.push(route.request().url().split('/').pop());
  await new Promise((r) => setTimeout(r, 6000));
  await route.continue();
});
await page.reload({ waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: '이어하기' }).waitFor({ state: 'visible' });
const engineReady = await page.evaluate(() => !!window.__engine.app?.renderer);
await page.evaluate(() => {
  const e = window.__engine;
  const orig = e.resetForNewGame.bind(e);
  e.resetForNewGame = () => {
    try {
      orig();
    } catch (err) {
      window.__err = String(err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err);
      throw err;
    }
  };
});
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1500);
console.log(JSON.stringify({ engineReadyWhenPressed: engineReady, held, err: await page.evaluate(() => window.__err ?? null), saveKept: await page.evaluate(() => !!localStorage.getItem('kimchi-company/save/v5')), screen: await page.evaluate(() => window.store.screen), toasts: await page.evaluate(() => window.store.toasts.map((t) => t.text)) }, null, 1));
await browser.close();
