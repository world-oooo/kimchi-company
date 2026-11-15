// The parts of the UI art pass that only show under the pointer or over time: game tooltips, the cash
// pop, the pause pill, the country card pushing the counters aside. Needs the dev server.
//   node ui-interact.mjs <label> [url]     shots: shots/kimchi/ui/<label>-i-NN-name.png
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? 'now';
const url = process.argv[3] ?? 'http://localhost:5660/';
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
mkdirSync(out, { recursive: true });
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let n = 0;
const shot = async (name, clip) => {
  const file = join(out, `${label}-i-${String(++n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file, clip });
  console.log('shot', file);
};
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await wait(2000);
await page.evaluate(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.game.reportQueue.length = 0;
  s.game.feed.length = 0;
  s.notify();
});
await page.keyboard.press('Space');
await wait(700);

// The pause pill, and a tooltip on a counter and on a dock button.
await shot('paused', { x: 560, y: 0, width: 1360, height: 260 });
await page.locator('#rp-chip').hover();
await wait(700);
await shot('tip-counter', { x: 1300, y: 0, width: 620, height: 300 });
await page.locator('.hq-dock button[data-tab="finance"]').hover();
await wait(700);
await shot('tip-dock', { x: 0, y: 640, width: 900, height: 305 });
const tips = await page.evaluate(() => ({ native: document.querySelectorAll('[title]').length, ours: document.querySelectorAll('[data-tip]').length }));
console.log('title attributes left after hovering:', JSON.stringify(tips));
await page.mouse.move(960, 500);

// A factory paid for: the cash pop, caught on its way up.
await page.evaluate(() => {
  const s = window.store;
  s.game.cash -= 746;
  s.notify();
});
await wait(260);
await shot('cash-pop-loss', { x: 1500, y: 60, width: 420, height: 160 });
await wait(1500);
await page.evaluate(() => {
  const s = window.store;
  s.game.cash += 1200;
  s.notify();
});
await wait(260);
await shot('cash-pop-gain', { x: 1500, y: 60, width: 420, height: 160 });

// A country's card: the counters below cash step aside.
await page.evaluate(() => window.store.showCountry(window.store.game.startCountry));
await wait(1200);
await shot('sheet-counters', { x: 1400, y: 0, width: 520, height: 420 });

// Head office: a tooltip inside a page.
await page.evaluate(() => window.store.openOffice('home'));
await wait(1400);
const seg = page.locator('.stake-bar i').first();
if (await seg.count()) {
  await seg.hover();
  await wait(700);
  await shot('tip-office', { x: 1100, y: 380, width: 820, height: 300 });
}
console.log(errors.length ? `errors:\n${errors.slice(0, 8).join('\n')}` : 'no console errors');
await browser.close();
