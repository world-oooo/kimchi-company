// Things players do that nobody planned for.   node edge.mjs
//  1. Found a new company while a saved one exists: is there a warning, and what happens to the old save?
//  2. One card the UI cannot draw (an event kind a newer version removed, say): what is left on screen,
//     does the clock keep going, and does the game come back after a reload?
//  3. The browser's back button in the middle of a game (Android's back gesture does the same).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const r = {};
const fresh = async () => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
  const dialogs = [];
  page.on('dialog', async (d) => {
    dialogs.push(d.message());
    await d.dismiss();
  });
  await page.goto('http://localhost:5660/');
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
  }, save);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  return { page, errors, dialogs };
};
const savedDay = () => JSON.parse(save).day;

// 1 ------------------------------------------------------------ a new company over a saved one
{
  const { page, dialogs } = await fresh();
  await page.getByRole('button', { name: '회사 세우기' }).first().click();
  await page.waitForTimeout(600);
  const warnText = await page.evaluate(() => document.body.innerText.match(/[^\n]*(이어하던|저장된|사라|덮어)[^\n]*/)?.[0] ?? null);
  await page.locator('input[aria-label="회사 이름"]').fill('새회사');
  await page.getByRole('button', { name: '다음' }).first().click();
  await page.waitForTimeout(700);
  for (let q = 0; q < 4; q++) {
    await page.locator('.su-card').nth(0).click();
    await page.waitForTimeout(600);
  }
  const warnSummary = await page.evaluate(() => document.body.innerText.match(/[^\n]*(이어하던|저장된|사라|덮어)[^\n]*/)?.[0] ?? null);
  await page.getByRole('button', { name: '회사 세우기' }).first().click();
  await page.waitForTimeout(2000);
  const afterFound = await page.evaluate(() => JSON.parse(localStorage.getItem('kimchi-company/save/v5') ?? 'null')?.name ?? null);
  await page.evaluate(() => window.store.save());
  const afterSave = await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem('kimchi-company/save/v5') ?? 'null');
    return g ? `${g.name} day ${g.day}` : null;
  });
  r.newOverSaved = { savedWas: `${JSON.parse(save).name} day ${savedDay()}`, warningOnName: warnText, warningOnSummary: warnSummary, dialogs, saveRightAfterFounding: afterFound, saveAfterFirstAutosave: afterSave };
  await page.close();
}

// 2 ------------------------------------------------------------ a card the UI cannot draw
{
  const { page, errors } = await fresh();
  await page.getByRole('button', { name: '이어하기' }).click();
  await page.waitForTimeout(1500);
  const dayBefore = await page.evaluate(() => window.store.game.day);
  await page.evaluate(() => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.length = 0;
    s.paused = false;
    s.cards.push({ type: 'event', card: { kind: 'gone_in_v6', tone: 'good', day: s.game.day, data: {} } });
    s.notify();
  });
  await page.waitForTimeout(2500);
  const state = await page.evaluate(() => ({
    rootChildren: document.getElementById('root')?.children.length ?? -1,
    hud: !!document.querySelector('.hud'),
    canvas: !!document.querySelector('canvas'),
    text: document.body.innerText.trim().slice(0, 60),
    day: window.store.game?.day,
  }));
  await page.screenshot({ path: join(out, 'edge-crash.png') });
  // The player reloads.
  await page.evaluate(() => window.store.save());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const canContinue = await page.getByRole('button', { name: '이어하기' }).count();
  if (canContinue) await page.getByRole('button', { name: '이어하기' }).click();
  await page.waitForTimeout(2000);
  const afterReload = await page.evaluate(() => ({ rootChildren: document.getElementById('root')?.children.length ?? -1, hud: !!document.querySelector('.hud'), text: document.body.innerText.trim().slice(0, 40) }));
  r.renderCrash = { dayBefore, state, canContinue, afterReload, errors: errors.slice(0, 3) };
  await page.close();
}

// 3 ------------------------------------------------------------ the back button mid-game
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.goto('about:blank');
  await page.goto('http://localhost:5660/');
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
  }, save);
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '이어하기' }).click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.store.openOffice('finance'));
  await page.waitForTimeout(800);
  const historyLength = await page.evaluate(() => history.length);
  await page.goBack();
  await page.waitForTimeout(800);
  const where = page.url();
  await page.goForward();
  await page.waitForTimeout(1500);
  const back = await page.evaluate(() => ({ screen: window.store?.screen, hasContinue: [...document.querySelectorAll('button')].some((b) => b.textContent.includes('이어하기')) }));
  r.backButton = { historyLength, afterBackUrl: where, afterForward: back };
  await page.close();
}
console.log(JSON.stringify(r, null, 1));
await browser.close();
