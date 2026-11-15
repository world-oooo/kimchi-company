// The rest of the screens with buttons: head office rooms full of them, a proposal in the tray, the
// setup pages, the end screen, the save shelf and the records.   node design-more.mjs <label>
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? 'more';
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'design');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (name, wait = 900) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: join(out, `${label}-${name}.png`) });
};
const store = (fn, arg) => page.evaluate(fn, arg);
const press = (t) => page.evaluate((x) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(x))?.click(), t);

await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
  localStorage.setItem('kimchi-company/shelf/v1', JSON.stringify([{ id: 'x1', kind: 'company', name: '예전회사', day: 300, at: Date.now() - 7200e3 }]));
}, save);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await press('저장 불러오기');
await shot('shelf', 900);
await page.evaluate(() => document.querySelector('.sheet-back')?.click());
await page.waitForTimeout(500);
await press('사업 기록');
await shot('records', 900);
await page.evaluate(() => document.querySelector('.sheet-back')?.click());
await page.waitForTimeout(500);
await store(() => window.store.continueGame());
await page.waitForFunction(() => window.store.screen === 'play');
await store(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.paused = true;
  s.notify();
});
for (const tab of ['people', 'finance', 'stock', 'sales', 'ops', 'rivals']) {
  await store((t) => window.store.openOffice(t), tab);
  await shot(`office-${tab}`, 1100);
}
// A proposal in the tray, if the save has none.
await store(() => {
  const s = window.store;
  if (!s.game.inbox.length) s.game.inbox.push({ id: 91000, role: 'global', kind: 'informant', title: '시험 기안: 이집트 소비자 패널', day: s.game.day, data: {} });
  s.openOffice('home');
});
await shot('office-tray', 1100);
await store(() => window.store.setPanel(null));
await store(() => window.store.showCountry(5));
await shot('market', 1200);
// Setup pages.
await store(() => window.store.quitToTitle());
await page.waitForTimeout(600);
await store(() => window.store.newGameFlow());
await page.waitForTimeout(400);
await page.locator('input[aria-label="회사 이름"]').fill('디자인');
await press('다음');
await shot('setup-heat', 900);
for (let i = 0; i < 4; i++) {
  await page.evaluate(() => document.querySelector('.su-card')?.click());
  await page.waitForTimeout(500);
}
await shot('setup-summary', 900);
console.log(JSON.stringify({ label, errors }));
await browser.close();
