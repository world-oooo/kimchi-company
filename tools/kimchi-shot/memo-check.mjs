// The memo button after the memo changes under it, and an unknown paper on the desk.  node memo-check.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: /이어하기/ }).click();
await page.waitForFunction(() => window.store.screen === 'play');
await page.waitForTimeout(1000);
const out = {};
out.before = await page.evaluate(() => {
  const s = window.store;
  const all = ['coins', 'skill', 'map', 'hire', 'tray', 'notes', 'capacity', 'lab', 'spy', 'plan', 'vc', 'ipo', 'listed'];
  s.profile.tipsSeen = all.filter((x) => x !== 'tray' && x !== 'notes');
  s.updateSettings({ tips: true });
  s.cards.length = 0; s.game.desk.length = 0; s.paused = true;
  if (!s.game.inbox.length) s.game.inbox.push({ id: 77777, title: '테스트', day: s.game.day });
  if (!s.notes.length) s.notes.push({ id: 900, kind: 'report', day: s.game.day, countries: [5] });
  s.notify();
  return null;
});
await page.waitForTimeout(400);
out.first = await page.evaluate(() => document.querySelector('.tip p')?.textContent?.slice(0, 16));
await page.evaluate(() => { window.store.game.inbox.length = 0; window.store.notify(); });
await page.waitForTimeout(150);
out.rightAfter = await page.evaluate(() => ({ text: document.querySelector('.tip p')?.textContent?.slice(0, 16), disabled: document.querySelector('.tip-ok')?.disabled, trayRetired: window.store.profile.tipsSeen.includes('tray') }));
// A press right away does nothing.
await page.locator('.tip-ok').click({ force: true }).catch(() => {});
out.afterEarlyPress = await page.evaluate(() => ({ text: document.querySelector('.tip p')?.textContent?.slice(0, 16) ?? null, notesSeen: window.store.profile.tipsSeen.includes('notes') }));
await page.waitForTimeout(1000);
out.later = await page.evaluate(() => ({ disabled: document.querySelector('.tip-ok')?.disabled }));
// Unknown paper.
const d0 = await page.evaluate(() => { const s = window.store; s.paused = false; s.profile.tipsSeen.push('notes'); s.game.desk.length = 0; s.game.desk.push({ id: 99999, kind: 'gone_in_v6', day: s.game.day, data: {} }); s.notify(); return s.game.day; });
await page.waitForTimeout(150);
out.paper = await page.evaluate((d) => ({ desk: window.store.game.desk.map((x) => x.kind), dayMoved: window.store.game.day - d }), d0);
console.log(JSON.stringify(out, null, 1));
await browser.close();
