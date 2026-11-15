// The settings sheet in the game, and the map at each screen size.  node settings-look.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
for (const [w, h] of [[1366, 768], [1920, 945]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /이어하기/ }).click();
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const s = window.store; s.cards.length = 0; s.game.desk.length = 0; s.paused = true; s.setPanel('settings'); });
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(out, `settings-${w}.png`) });
  for (const ui of [0.9, 1.12]) {
    await page.evaluate((u) => { window.store.updateSettings({ ui: u }); window.store.setPanel(null); }, ui);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(out, `ui-${ui}-${w}.png`) });
    const over = await page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll('.time-box, .world-strip, .harvest, .notes, .news-bar')) {
        const r = el.getBoundingClientRect();
        if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1 || r.top < -1) bad.push(`${el.className.split(' ')[0]} ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
      }
      return bad;
    });
    console.log(w, ui, JSON.stringify(over));
  }
  await page.evaluate(() => window.store.updateSettings({ ui: 1 }));
  await page.close();
}
await browser.close();
