// Screenshots of the kimchi sales race: head office's front page and the competitor page, from a saved
// company. Needs the dev server.   node race-look.mjs [save name in node_modules/.perf, default mid]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'mid';
const url = process.argv[3] ?? 'http://localhost:5660/';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', `${name}.json`), 'utf8');

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2000);
for (let i = 0; i < 12; i++) {
  const more = await page.evaluate(() => {
    const live = (sel) => [...document.querySelectorAll(sel)].filter((x) => !x.closest('.leaving'));
    const ok = live('.moment-ok')[0];
    if (ok) return ok.click() ?? true;
    const options = live('.docsheet .paper-option:not(:disabled)');
    if (options.length) return options[options.length - 1].click() ?? true;
    const report = live('.report-actions .btn.ghost');
    if (report.length) return report[report.length - 1].click() ?? true;
    return false;
  });
  if (!more) break;
  await page.waitForTimeout(300);
}
await page.keyboard.press('Space');
await page.waitForTimeout(400);
await page.screenshot({ path: join(out, `race-${name}-hud.png`), clip: { x: 1500, y: 0, width: 420, height: 300 } });
await page.keyboard.press('e');
await page.waitForTimeout(1200);
await page.screenshot({ path: join(out, `race-${name}-home.png`) });
await page.getByRole('button', { name: '경쟁사 동향' }).first().click();
await page.waitForTimeout(1200);
await page.screenshot({ path: join(out, `race-${name}-rivals.png`) });
console.log('shots', join(out, `race-${name}-*.png`));
const text = await page.evaluate(() => document.querySelector('.box.race')?.textContent ?? '(no board)');
console.log(text);
if (errors.length) console.log('errors:', errors.slice(0, 5));
await browser.close();
