// The screens a design pass touches, at the user's PC size: title, map HUD (dock, buttons, news, notes),
// news drop, skill tree (whole and a picked skill), head office, a card, a paper, settings.
//   node design-look.mjs <label> [WxH]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? 'now';
const [W, H] = (process.argv[3] ?? '1920x945').split('x').map(Number);
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'design');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = async (name, wait = 900) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: join(out, `${label}-${name}-${W}.png`) });
};
const store = (fn, arg) => page.evaluate(fn, arg);

await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload({ waitUntil: 'networkidle' });
await shot('title', 1800);
await store(() => window.store.continueGame());
await page.waitForFunction(() => window.store.screen === 'play');
await store(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.paused = true;
  s.profile.tipsSeen = [];
  s.notify();
});
await shot('hud', 2500);
await page.evaluate(() => document.querySelector('.news-more')?.click());
await shot('news', 700);
await page.evaluate(() => document.querySelector('.news-more')?.click());
await store(() => window.store.openSkills());
await shot('tree', 1800);
await store(() => {
  const s = window.store;
  s.skillFocus = null;
});
await page.evaluate(() => document.querySelector('.st-node, .tree-node, [data-skill]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
await shot('tree-pick', 1200);
await store(() => window.store.setPanel(null));
await store(() => window.store.openOffice('home'));
await shot('office', 1400);
await store(() => window.store.openOffice('global'));
await shot('office-global', 1200);
await store(() => window.store.setPanel(null));
await store(() => {
  const s = window.store;
  s.cards.push({ type: 'unlock', feature: 'finance' });
  s.notify();
});
await shot('card', 1300);
await store(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.push({ id: 81000, kind: 'wage', day: s.game.day, data: { demand: 6 } });
  s.notify();
});
await shot('paper', 1300);
await store(() => {
  const s = window.store;
  s.game.desk.length = 0;
  s.setPanel('settings');
});
await shot('settings', 900);
console.log(JSON.stringify({ label, W, H, errors }));
await browser.close();
