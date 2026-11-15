// At phone width nothing this round added may show or behave differently; at PC width it all must.
//   node phone-same.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });

async function run(label, ctxOpts) {
  const page = await browser.newPage(ctxOpts);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const r = {};
  const q = (sel) => page.evaluate((x) => !!document.querySelector(x), sel);
  const press = (t) => page.evaluate((x) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(x))?.click(), t);
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
    localStorage.setItem('kimchi-company/shelf/v1', JSON.stringify([{ id: 'x1', kind: 'company', name: '예전', day: 300, at: Date.now() }]));
    localStorage.setItem('kimchi-company/profile/v4', JSON.stringify({ best: { wins: 1, stars: 2, bestDay: 1500, score: 900 }, tipsSeen: [], played: 3, losses: 2, history: [] }));
  }, save);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  r.titleItems = await page.evaluate(() => [...document.querySelectorAll('.title-menu button')].map((b) => b.textContent.trim().slice(0, 6)));
  await press('사업 기록');
  await page.waitForTimeout(500);
  r.records = await page.evaluate(() => document.querySelector('.records')?.innerText.replace(/\s+/g, ' ').slice(0, 60));
  await page.evaluate(() => document.querySelector('.sheet-back')?.click());
  await page.waitForTimeout(500);
  await press('설정');
  await page.waitForTimeout(500);
  r.settings = { size: await q('.choice'), notify: await q('.notify-set'), glossary: await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '용어 사전')), keysF: await page.evaluate(() => (document.querySelector('.keys')?.textContent ?? '').includes('나라 찾기')) };
  await page.evaluate(() => document.querySelector('.sheet-back')?.click());
  await page.waitForTimeout(500);
  // A new company: is there a check, and the setup rows.
  await press('회사 세우기');
  await page.waitForTimeout(500);
  r.confirmSheet = await q('.sheet.confirm');
  if (r.confirmSheet) await press('새 회사 세우기');
  await page.waitForTimeout(400);
  await page.locator('input[aria-label="회사 이름"]').fill('비교');
  await press('다음');
  await page.waitForTimeout(600);
  r.veryHotRow = await q('.su-extra');
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => document.querySelector('.su-card')?.click());
    await page.waitForTimeout(400);
  }
  r.scenarioRow = await q('.su-scenarios');
  const historyBefore = await page.evaluate(() => history.length);
  await page.evaluate(async () => {
    window.store.setSetup({ tutorial: true });
    await window.store.foundCompany();
  });
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const s = window.store;
    s.cards.length = 0;
    s.notify();
  });
  await page.waitForTimeout(400);
  r.historyGuard = (await page.evaluate(() => history.length)) > historyBefore;
  r.hud = { goals: await q('.goals'), lens: await q('.lens-bar'), find: await q('.news-find'), numsClickable: await page.evaluate(() => document.querySelector('.wr-nums')?.getAttribute('role') === 'button') };
  r.goalsDone = await page.evaluate(() => window.store.game.goals?.length ?? 0);
  // A paper with odds and business words.
  await page.evaluate(() => {
    const s = window.store;
    s.game.desk.push({ id: 71000, kind: 'termsheet', day: s.game.day, data: { round: 'A', investor: '한강벤처스', amount: 30, pre: 200, seat: 0, haggled: 0 } });
    s.notify();
  });
  await page.waitForTimeout(900);
  r.paper = { terms: await q('.paper-body .term'), odds: await q('.paper-option .odds'), chips: await q('.paper-option .num-chip') };
  await page.evaluate(() => {
    window.store.game.desk.length = 0;
    window.store.notify();
  });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.store.openOffice('news'));
  await page.waitForTimeout(700);
  r.trends = await q('.trends-box');
  await page.evaluate(() => window.store.setPanel(null));
  // The end of a lost game.
  await page.evaluate(() => {
    const s = window.store;
    s.paused = false;
    s.game.cash = -5000;
    s.game.finance.brokeDays = 999;
    s.setSpeed(3);
  });
  await page.waitForFunction(() => window.store.screen === 'end', null, { timeout: 20000 });
  await page.waitForTimeout(800);
  r.end = { why: await q('.end-why'), share: await q('.end-share') };
  r.achievements = await page.evaluate(() => Object.keys(window.store.profile.achievements ?? {}).length);
  r.errors = errors;
  await page.close();
  console.log(label, JSON.stringify(r));
}

await run('PHONE', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await run('PC', { viewport: { width: 1366, height: 768 } });
await browser.close();
