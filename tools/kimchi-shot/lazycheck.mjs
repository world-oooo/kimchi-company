// Screenshot of the overseas department scrolled to its country table, to check the lazy table still draws.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await page.goto('http://localhost:5660/');
await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2000);
await page.evaluate(() => { const s = window.__store; s.cards.length = 0; s.game.desk.length = 0; s.game.reportQueue.length = 0; s.openOffice('global'); });
await page.waitForTimeout(800);
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
await page.screenshot({ path: join(out, 'perf-global-top.png') });
const info = await page.evaluate(() => {
  const box = document.querySelector('.box.lazy');
  box.scrollIntoView({ block: 'start' });
  return { rows: box.querySelectorAll('tbody tr').length };
});
await page.waitForTimeout(600);
await page.screenshot({ path: join(out, 'perf-global-table.png') });
console.log(JSON.stringify(info));
await browser.close();
