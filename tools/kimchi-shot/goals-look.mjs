// A new tutorial company at PC sizes: the goals box under the counters.  node goals-look.mjs
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
for (const [w, h] of [[1920, 945], [1366, 768]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    const s = window.store;
    s.setSetup({ name: '테스트', tutorial: true });
    await s.foundCompany();
    s.cards.length = 0;
    s.notify();
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(out, `goals-${w}.png`) });
  // Do the first goal: collect a coin worth.
  const after = await page.evaluate(() => {
    const s = window.store;
    s.game.rpFrom.coins = 1;
    s.dispatch({ type: 'collectAll' });
    s.notify();
    return { goals: [...document.querySelectorAll('.goal-text')].map((e) => e.textContent), toasts: s.toasts.map((t) => t.text) };
  });
  await page.waitForTimeout(600);
  const after2 = await page.evaluate(() => ({ goals: [...document.querySelectorAll('.goal-text')].map((e) => e.textContent), toasts: window.store.toasts.map((t) => t.text), done: window.store.game.goals }));
  console.log(w, JSON.stringify(after), JSON.stringify(after2));
  await page.screenshot({ path: join(out, `goals-${w}-b.png`) });
  await page.close();
}
await browser.close();
