// Last looks: an informant on its way with its trail, the browser's back button, today's challenge,
// the title with every menu item, the glossary.   node final-look.mjs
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
const r = {};
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
await page.reload({ waitUntil: 'networkidle' });
// A shelf entry so every title item shows.
await page.evaluate(() => {
  localStorage.setItem('kimchi-company/shelf/v1', JSON.stringify([{ id: 'x1', kind: 'company', name: '예전회사', day: 300, at: Date.now() - 3600e3 }]));
  localStorage.setItem('kimchi-company/shelf/x1', JSON.stringify({ game: localStorage.getItem('kimchi-company/save/v5'), cards: null }));
  window.store.notify();
});
await page.waitForTimeout(1200);
await page.screenshot({ path: join(out, 'final-title.png') });
// Into the game; send an informant far away and watch it travel.
await page.evaluate(() => window.store.continueGame());
await page.waitForFunction(() => window.store.screen === 'play');
await page.waitForTimeout(1200);
await page.evaluate(() => {
  const s = window.store;
  s.cards.length = 0; s.game.desk.length = 0; s.profile.tipsSeen = ['coins','skill','map','hire','tray','notes','capacity','lab','spy','plan','vc','ipo','listed'];
  s.game.cash += 500; s.game.finance.capital += 500;
  const bra = s.game.countries.findIndex((c, k) => k !== s.game.startCountry && !c.intel && c.mode === 'none' && k > 20);
  s.dispatch({ type: 'informant', country: bra, level: 1 });
  s.setSpeed(1);
  s.notify();
});
await page.waitForTimeout(2500);
await page.screenshot({ path: join(out, 'final-informant.png') });
// The browser's back button: open head office, go back, it closes; go back on the bare map twice.
await page.evaluate(() => window.store.openOffice('home'));
await page.waitForTimeout(600);
await page.goBack();
await page.waitForTimeout(600);
r.backClosesOffice = await page.evaluate(() => ({ panel: window.store.panel, screen: window.store.screen, url: location.href }));
await page.goBack();
await page.waitForTimeout(400);
r.firstBareBack = await page.evaluate(() => ({ screen: window.store.screen, toast: window.store.toasts.map((t) => t.text).slice(-1)[0] }));
await page.goBack();
await page.waitForTimeout(800);
r.secondBareBack = await page.evaluate(() => ({ screen: window.store.screen, saved: !!localStorage.getItem('kimchi-company/save/v5') }));
// Today's challenge from the title.
await page.evaluate(() => window.store.dailyFlow());
await page.waitForTimeout(400);
await page.locator('input[aria-label="회사 이름"]').fill('도전');
await page.evaluate(() => window.store.go('setup'));
await page.waitForTimeout(900);
await page.screenshot({ path: join(out, 'final-daily.png') });
// The glossary.
await page.evaluate(() => window.store.go('title'));
await page.waitForTimeout(600);
console.log(JSON.stringify(r, null, 1));
r.titleButtons = await page.evaluate(() => [...document.querySelectorAll('button')].map((b) => b.textContent.trim().slice(0, 10)));
const press = (t) => page.evaluate((x) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === x)?.click(), t);
await press('설정');
await page.waitForTimeout(600);
await press('용어 사전');
await page.waitForTimeout(600);
await page.screenshot({ path: join(out, 'final-glossary.png') });
r.errors = errors;
console.log(JSON.stringify(r, null, 1));
await browser.close();
