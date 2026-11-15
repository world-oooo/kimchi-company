// Checks the five PC bugs from the 2026-11-15 review after their fixes, on the dev server.
//   node verify-bugs.mjs
// 1. 이어하기 pressed while Pixi's renderer is still on its way: the save must survive and the game open.
// 2. A card the screen cannot draw (event, moment) and an unknown paper: set aside, the clock goes on.
// 3. Founding a new company over a saved one: a check first, and the old company kept on the shelf.
// 4. Tab with a card, a paper or head office open stays inside that window.
// 5. The memo button waits a moment after the memo changes under it.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const URL = 'http://localhost:5660/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const r = {};

async function fresh({ hold = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
  }, save);
  if (hold) {
    await page.route(/browserAll|webworkerAll|WebGLRenderer|WebGPURenderer|autoDetectRenderer|init-/, async (route) => {
      await new Promise((res) => setTimeout(res, 5000));
      await route.continue();
    });
  }
  await page.reload({ waitUntil: hold ? 'domcontentloaded' : 'networkidle' });
  return { page, errors };
}

// 1 --------------------------------------------------------------------------------------------
{
  const { page, errors } = await fresh({ hold: true });
  await page.getByRole('button', { name: /이어하기/ }).waitFor({ state: 'visible' });
  const readyWhenPressed = await page.evaluate(() => window.store.mapLoaded);
  await page.getByRole('button', { name: /이어하기/ }).click();
  await page.waitForTimeout(400);
  const label = await page.evaluate(() => document.querySelector('.menu-item.strong')?.textContent ?? null);
  const savedDuring = await page.evaluate(() => !!localStorage.getItem('kimchi-company/save/v5'));
  await page.waitForFunction(() => window.store.screen === 'play', null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  r.continueEarly = {
    mapReadyWhenPressed: readyWhenPressed,
    buttonWhileWaiting: label,
    saveKeptWhileWaiting: savedDuring,
    screen: await page.evaluate(() => window.store.screen),
    day: await page.evaluate(() => window.store.game?.day ?? null),
    saveKept: await page.evaluate(() => !!localStorage.getItem('kimchi-company/save/v5')),
    errors,
  };
  await page.close();
}

// 1b ------------------------------------------------------------------- a save that is not JSON
{
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', '{"version":5,"name":"깨진회사","day":3');
  });
  await page.reload({ waitUntil: 'networkidle' });
  const continueShown = await page.getByRole('button', { name: /이어하기/ }).count();
  // The title only offers 이어하기 for a readable save; ask the store directly, as an old build's save would.
  await page.evaluate(() => window.store.continueGame());
  await page.waitForTimeout(400);
  r.brokenSave = {
    continueShown,
    notice: await page.evaluate(() => window.store.notice),
    shelf: await page.evaluate(() => window.store.shelf().map((e) => `${e.kind}:${e.name}`)),
    noticeOnScreen: await page.evaluate(() => document.querySelector('.title-notice')?.textContent ?? null),
  };
  await page.close();
}

// 2 --------------------------------------------------------------------------------------------
{
  const { page, errors } = await fresh();
  await page.getByRole('button', { name: /이어하기/ }).click();
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(1200);
  const tryCard = async (card) => {
    const before = await page.evaluate((c) => {
      const s = window.store;
      s.cards.length = 0;
      s.game.desk.length = 0;
      s.reading = null;
      s.paused = false;
      s.panel = null;
      s.cards.push(c);
      s.notify();
      return s.game.day;
    }, card);
    await page.waitForTimeout(2200);
    return page.evaluate((d) => ({ cardsLeft: window.store.cards.length, dayMoved: window.store.game.day - d, hud: !!document.querySelector('.hud'), toast: window.store.toasts.map((t) => t.text).slice(-1)[0] ?? null }), before);
  };
  const day = await page.evaluate(() => window.store.game.day);
  const eventCard = await tryCard({ type: 'event', card: { id: 999, kind: 'gone_in_v6', tone: 'good', day, data: {} } });
  const momentCard = await tryCard({ type: 'moment', id: 'gone_in_v6' });
  const paper = await page.evaluate(() => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.length = 0;
    s.game.desk.push({ id: 99999, kind: 'gone_in_v6', day: s.game.day, data: {} });
    s.notify();
    return s.game.day;
  });
  await page.waitForTimeout(2200);
  const paperResult = await page.evaluate((d) => ({ deskLeft: window.store.game.desk.length, dayMoved: window.store.game.day - d }), paper);
  r.unknownCards = { eventCard, momentCard, paper: paperResult, errors: errors.filter((e) => !/gone_in_v6/.test(e)).slice(0, 3) };
  await page.close();
}

// 3 --------------------------------------------------------------------------------------------
{
  const { page } = await fresh();
  await page.getByRole('button', { name: '회사 세우기' }).click();
  await page.waitForTimeout(600);
  const check = await page.evaluate(() => document.querySelector('.sheet.confirm')?.innerText ?? null);
  await page.getByRole('button', { name: '새 회사 세우기' }).click();
  await page.waitForTimeout(500);
  await page.locator('input[aria-label="회사 이름"]').fill('새회사');
  await page.getByRole('button', { name: '다음' }).first().click();
  await page.waitForTimeout(600);
  for (let q = 0; q < 4; q++) {
    await page.locator('.su-card').nth(0).click();
    await page.waitForTimeout(500);
  }
  await page.getByRole('button', { name: '회사 세우기' }).first().click();
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.store.save());
  const shelfAfter = await page.evaluate(() => window.store.shelf().map((e) => `${e.kind}:${e.name}:${e.day}`));
  // Back to the title and bring the old company back from the shelf.
  await page.evaluate(() => window.store.quitToTitle());
  await page.waitForTimeout(500);
  const menu = await page.evaluate(() => [...document.querySelectorAll('.title-menu .menu-item')].map((b) => b.textContent.trim().slice(0, 12)));
  await page.getByRole('button', { name: '저장 불러오기' }).click();
  await page.waitForTimeout(500);
  const rows = await page.evaluate(() => [...document.querySelectorAll('.shelf-list li')].map((li) => li.innerText.replace(/\s+/g, ' ')));
  await page.locator('.shelf-list li.company button').first().click();
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(800);
  r.newOverSaved = {
    check,
    shelfAfterFounding: shelfAfter,
    titleMenu: menu,
    shelfRows: rows,
    restored: await page.evaluate(() => `${window.store.game.name} ${window.store.game.day}`),
    shelfAfterRestore: await page.evaluate(() => window.store.shelf().map((e) => `${e.kind}:${e.name}`)),
  };
  await page.close();
}

// 4 --------------------------------------------------------------------------------------------
{
  const { page } = await fresh();
  await page.getByRole('button', { name: /이어하기/ }).click();
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(1200);
  const tabWalk = async (n) => {
    const where = [];
    for (let i = 0; i < n; i++) {
      await page.keyboard.press('Tab');
      where.push(
        await page.evaluate(() => {
          const a = document.activeElement;
          const dlg = a?.closest('[role=dialog],[role=alertdialog]');
          return dlg ? 'in' : a === document.body ? 'body' : `OUT:${a?.className ?? a?.tagName}`.slice(0, 40);
        }),
      );
    }
    return where;
  };
  // A card.
  await page.evaluate(() => {
    const s = window.store;
    s.cards.push({ type: 'unlock', feature: 'finance' });
    s.notify();
  });
  await page.waitForTimeout(900);
  const card = await tabWalk(6);
  await page.evaluate(() => window.store.dismissCard());
  await page.waitForTimeout(800);
  // A paper.
  await page.evaluate(() => {
    const s = window.store;
    s.dispatch({ type: 'noop' });
    s.game.desk.push({ id: 88888, kind: 'audit', day: s.game.day, data: {} });
    s.notify();
  });
  await page.waitForTimeout(900);
  const paper = await tabWalk(6);
  await page.evaluate(() => {
    window.store.game.desk.length = 0;
    window.store.notify();
  });
  await page.waitForTimeout(600);
  // Head office.
  await page.evaluate(() => window.store.openOffice('home'));
  await page.waitForTimeout(900);
  const office = await tabWalk(12);
  r.tabTrap = { card, paper, office };
  await page.close();
}

// 5 --------------------------------------------------------------------------------------------
{
  const { page } = await fresh();
  await page.getByRole('button', { name: /이어하기/ }).click();
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(1000);
  // Two memos in a row: show the inbox memo, then empty the inbox so the next memo takes its place.
  const first = await page.evaluate(() => {
    const s = window.store;
    s.profile.tipsSeen = [];
    s.updateSettings({ tips: true });
    s.cards.length = 0;
    s.game.desk.length = 0;
    s.paused = true;
    s.notify();
    return document.querySelector('.tip p')?.textContent?.slice(0, 20) ?? null;
  });
  await page.waitForTimeout(300);
  const id1 = await page.evaluate(() => document.querySelector('.tip p')?.textContent?.slice(0, 20) ?? null);
  // Make the first memo's moment pass by changing what it looks at.
  await page.evaluate(() => {
    const s = window.store;
    s.game.coins.length = 0;
    s.game.inbox.length = 0;
    s.notes.length = 0;
    s.notify();
  });
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => ({ text: document.querySelector('.tip p')?.textContent?.slice(0, 20) ?? null, disabled: document.querySelector('.tip-ok')?.disabled ?? null }));
  await page.waitForTimeout(1100);
  const later = await page.evaluate(() => ({ disabled: document.querySelector('.tip-ok')?.disabled ?? null }));
  r.memo = { first, shown: id1, rightAfterChange: after, aSecondLater: later };
  await page.close();
}

console.log(JSON.stringify(r, null, 1));
await browser.close();
