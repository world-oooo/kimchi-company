// Each map lens on a mid-game save.  node lens-look.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: /이어하기/ }).click();
await page.waitForFunction(() => window.store.screen === 'play');
await page.waitForTimeout(1200);
await page.evaluate(() => { const s = window.store; s.cards.length = 0; s.game.desk.length = 0; s.paused = true; s.profile.tipsSeen = ['coins','skill','map','hire','tray','notes','capacity','lab','spy','plan','vc','ipo','listed']; s.notify(); });
for (const id of ['share', 'taste', 'profit', 'rival', 'intel', 'supply']) {
  await page.evaluate((l) => window.store.setLens(l), id);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(out, `lens-${id}.png`) });
}
console.log(JSON.stringify({ errors: errors.slice(0, 5) }));
await browser.close();
