// Every screen of 김치 주식회사 in one run, for the UI art pass: a new company through the setup, then a
// late save for the map, the country sheet, every head office page and each kind of pop-up.
//   node ui-look.mjs <label> [url] [only]
// Needs the dev server (window.store / window.__stepDay). Shots: shots/kimchi/ui/<label>-NN-name.png.
// [only] is a comma list of shot names to keep (the rest are still visited, just not saved).
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? 'now';
const url = process.argv[3] ?? 'http://localhost:5660/';
const only = process.argv[4] ? new Set(process.argv[4].split(',')) : null;
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
mkdirSync(out, { recursive: true });
// VIEWPORT=1366x768 node ui-look.mjs ... for a laptop screen.
const [vw, vh] = (process.env.VIEWPORT ?? '1920x945').split('x').map(Number);
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
// A phone-sized viewport is a phone: touch, and the page laid out at the device width.
const device = { viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: vw <= 700, hasTouch: vw <= 700 };
let page = await browser.newPage(device);
const errors = [];
const watch = (p) => {
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
};
watch(page);

let n = 0;
const shot = async (name, clip) => {
  n++;
  if (only && !only.has(name)) return;
  const file = join(out, `${label}-${String(n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file, clip });
  console.log('shot', file);
};
const wait = (ms) => page.waitForTimeout(ms);
const click = (text, exact = false) => page.getByRole('button', { name: text, exact }).first().click();
/** Answers whatever stands between us and the map: cards, papers on the desk, reports. */
const clearAll = () =>
  page.evaluate(() => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.length = 0;
    s.game.reportQueue.length = 0;
    s.game.feed.length = 0;
    s.reading = null;
    s.setPanel(null);
    s.selected = -1;
    s.notify();
  });

// ------------------------------------------------------------ a new company
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await wait(1800);
await shot('title');
await click('회사 세우기');
await wait(700);
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await shot('name');
await click('다음');
await wait(900);
await shot('difficulty');
await page.locator('.su-card').nth(1).click();
await wait(800);
await shot('question');
for (let q = 0; q < 3; q++) {
  await page.locator('.su-card').nth(q % 3).click();
  await wait(700);
}
await shot('summary');
await click('회사 세우기');
await wait(2200);
await shot('brief');
await click('다음');
await click('다음');
await click('시작하기');
await wait(900);
await shot('unlock');
await click('확인');
await wait(3200);
await shot('map-early');
await shot('hud-early-right', { x: Math.max(0, vw - 480), y: 0, width: Math.min(vw, 480), height: 260 });
await shot('hud-early-bottom', { x: 0, y: vh - 165, width: vw, height: 165 });

// ------------------------------------------------------------ a late company
// A fresh page with its own storage: reloading the first one would save the new company over the late one.
await page.close();
page = await (await browser.newContext(device)).newPage();
watch(page);
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await page.reload({ waitUntil: 'networkidle' });
await wait(1200);
await shot('title-continue');
await click('이어하기');
await wait(2000);
await clearAll();
await page.keyboard.press('Space');
await wait(900);
await shot('map-late');
await shot('hud-late-top', { x: 0, y: 0, width: vw, height: 240 });
await shot('hud-late-bottom', { x: 0, y: vh - 165, width: vw, height: 165 });
await page.evaluate(() => window.store.showCountry(window.store.game.startCountry));
await wait(1200);
await shot('sheet');
await page.evaluate(() => window.store.showCountry(window.store.game.countries.findIndex((c) => c.mode === 'none')));
await wait(1200);
await shot('sheet-closed-market');
await page.keyboard.press('Escape');
await wait(400);

const tabs = ['home', 'global', 'sales', 'ops', 'rnd', 'people', 'finance', 'stock', 'rivals', 'news'];
for (const t of tabs) {
  await page.evaluate((t) => window.store.openOffice(t), t);
  await wait(t === 'home' ? 1500 : 900);
  await shot(`office-${t}`);
}
await clearAll();
await wait(500);

// A paper on the desk.
const step = (kind) =>
  page.evaluate((kind) => {
    const s = window.store;
    for (let i = 0; i < 500; i++) {
      window.__stepDay(s.game);
      if (kind === 'doc' && s.game.desk.length) break;
      // A report now goes to the notes beside the map; open it as the player would from there.
      if (kind === 'report' && s.game.reportQueue.length) {
        s.game.desk.length = 0;
        s.openReport(s.game.reportQueue[0]);
        break;
      }
      if (kind !== 'doc') s.game.desk.length = 0;
      s.cards.length = 0;
    }
    s.cards.length = 0;
    s.game.feed.length = 0;
    s.notify();
    return { day: s.game.day, desk: s.game.desk.map((d) => d.kind), reports: s.game.reportQueue.length };
  }, kind);
console.log('paper', JSON.stringify(await step('doc')));
await wait(1100);
await shot('paper');
await clearAll();
await page.evaluate(() => {
  const s = window.store;
  const k = s.game.countries.findIndex((c, i) => !c.intel && c.mode === 'none' && i !== s.game.startCountry);
  s.dispatch({ type: 'informant', country: k, level: 1 });
});
console.log('report', JSON.stringify(await step('report')));
await wait(1100);
await shot('report');
await clearAll();

// A moment, a good and a bad news card.
await page.evaluate(() => {
  const s = window.store;
  s.cards.push({ type: 'moment', id: 'spy_ok', data: { rival: 1, points: 31, deep: 1 } });
  s.notify();
});
await wait(1100);
await shot('moment');
await clearAll();
for (const kind of ['kdrama', 'quarantine']) {
  await page.evaluate(async (kind) => {
    const { fireEvent } = await import('/src/sim/events.ts');
    const s = window.store;
    fireEvent(s.game, kind);
    s.notify();
  }, kind);
  await wait(1100);
  await shot(`event-${kind}`);
  await clearAll();
}

// Settings and the skill tree.
await page.evaluate(() => window.store.setPanel('settings'));
await wait(700);
await shot('settings');
await page.evaluate(() => window.store.setPanel(null));
await page.evaluate(() => window.store.openSkills());
await wait(1500);
await shot('skills');
await page.evaluate(() => window.store.setPanel(null));
await wait(400);

// The end.
await page.evaluate(() => {
  const g = window.store.game;
  g.status = 'ended';
  g.end = { won: true, reason: 'goal', day: g.day, stars: 3, score: 149923 };
  window.store.notify();
});
await wait(3200);
await shot('end');

console.log(errors.length ? `console errors:\n${[...new Set(errors)].slice(0, 12).join('\n')}` : 'no console errors');
await browser.close();
