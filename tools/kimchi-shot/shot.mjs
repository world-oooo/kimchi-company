// Headless playtest of 김치 주식회사: drives the dev server in Edge and saves screenshots.
//   node shot.mjs [scenario] [url]
// Screenshots land in ../../shots/kimchi/<scenario>-NN-name.png. Nothing opens on screen.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const scenario = process.argv[2] ?? 'flow';
const url = process.argv[3] ?? 'http://localhost:5660/';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

let n = 0;
const shot = async (name, clip) => {
  const file = join(out, `${scenario}-${String(++n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file, clip });
  console.log('shot', file);
};
const wait = (ms) => page.waitForTimeout(ms);
const click = async (text, exact = false) => {
  await page.getByRole('button', { name: text, exact }).first().click();
};
/** Runs the simulation forward without waiting for real time. */
const days = (count) =>
  page.evaluate((count) => {
    const s = window.store;
    for (let i = 0; i < count && s.game.status === 'playing'; i++) {
      window.__stepDay(s.game);
      s.game.reportQueue.length = 0;
    }
    s.notify();
  }, count);

await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await wait(600);

const start = async ({ tutorial = true, difficulty = 1, origin = [0, 0, 0], shots = false } = {}) => {
  if (shots) await shot('title');
  await click('회사 세우기');
  await wait(300);
  await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
  if (shots) await shot('name');
  await click('다음');
  await wait(500);
  if (shots) await shot('difficulty');
  await page.locator('.su-card').nth(difficulty).click();
  await wait(450);
  for (let q = 0; q < 3; q++) {
    if (shots) await shot(`question-${q + 1}`);
    await page.locator('.su-card').nth(origin[q]).click();
    await wait(450);
  }
  if (!tutorial) await page.locator('.su-tutorial input').uncheck();
  if (shots) await shot('summary');
  await click('회사 세우기');
  await wait(1800);
};

if (scenario === 'flow') {
  await start({ shots: true });
  await shot('brief-1');
  await click('다음');
  await wait(350);
  await shot('brief-2');
  await click('다음');
  await wait(350);
  await shot('brief-3');
  await click('시작하기');
  await wait(600);
  await shot('unlock-skills');
  await click('확인');
  await wait(1200);
  await shot('map-coins');
  await shot('map-korea', { x: 1250, y: 150, width: 640, height: 420 });
  await page.locator('.harvest').click();
  await wait(250);
  await shot('harvest-flying');
  await wait(900);
  await shot('after-harvest');
  await page.locator('#rp-chip').click();
  await wait(700);
  await shot('skilltree-overview');
  await page.locator('.st-node').filter({ hasText: '깍두기' }).first().click();
  await wait(300);
  await shot('skilltree-picked');
  await page.locator('.st-learn').click();
  await wait(300);
  await shot('skilltree-learnt');
  await wait(900);
  await page.keyboard.press('Escape');
  await wait(400);
  await days(12);
  await wait(700);
  await shot('unlock-global');
}

if (scenario === 'tree') {
  await start({ tutorial: false });
  await click('다음');
  await click('다음');
  await click('시작하기');
  await wait(500);
  // A company half way up the tree, to see every state of a medallion at once.
  await page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    for (const id of ['p_kkakdugi', 'p_geotjeori', 'p_pa', 'p_chonggak', 'label', 'sliced', 'lowsalt', 'starter', 'coldchain', 'haccp', 'scouts', 'insight', 'watch', 'spy', 'creator', 'chef', 'idol']) g.done[id] = true;
    g.rp = 23;
    g.rpFrom = { coins: 140, labs: 46, reports: 22, spies: 61, news: 16, firsts: 11 };
    g.cash += 400;
    g.finance.capital += 400;
    s.notify();
  });
  await page.locator('#rp-chip').click();
  await wait(900);
  await shot('tree-mid');
  await page.locator('.st-node').filter({ hasText: '월드스타' }).first().hover();
  await wait(300);
  await shot('tree-hover-capstone');
  await page.locator('.st-node').filter({ hasText: '이중 스파이' }).first().click();
  await wait(300);
  await shot('tree-pick-double');
  await page.locator('.st-node').filter({ hasText: '불김치' }).first().click();
  await wait(300);
  await shot('tree-pick-ready');
  await page.setViewportSize({ width: 1366, height: 700 });
  await wait(500);
  await shot('tree-small-window');
  await page.setViewportSize({ width: 1920, height: 945 });
}

if (scenario === 'cards') {
  await start({ tutorial: false, difficulty: 2 });
  await click('다음');
  await click('다음');
  await click('시작하기');
  await wait(500);
  const fire = (kind) =>
    page.evaluate(async (kind) => {
      const { fireEvent } = await import('/src/sim/events.ts');
      const s = window.store;
      const card = fireEvent(s.game, kind);
      s.notify();
      return !!card;
    }, kind);
  await page.evaluate(async () => {
    const s = window.store;
    const g = s.game;
    const { countryIndex } = await import('/src/data/world.ts');
    const { applyAction } = await import('/src/sim/step.ts');
    g.cash += 3000;
    g.finance.capital += 3000;
    for (const iso of ['USA', 'JPN', 'DEU', 'IDN', 'BRA']) {
      const k = countryIndex.get(iso);
      g.countries[k].intel = { level: 2, day: 0, est: [...g.countries[k].prefs] };
      applyAction(g, { type: 'enter', country: k, mode: iso === 'BRA' ? 'importer' : 'branch' });
    }
    g.done.spy = true;
    g.done.watch = true;
    s.cards.length = 0;
    g.feed.length = 0;
    s.notify();
  });
  await days(40);
  await page.evaluate(() => {
    window.store.cards.length = 0;
    window.store.notify();
  });
  await fire('kdrama');
  await wait(700);
  await shot('event-good');
  await click('확인');
  await fire('quarantine');
  await wait(700);
  await shot('event-bad');
  await click('확인');
  await wait(300);
  await page.locator('.hq-dock button').filter({ hasText: '경쟁' }).click();
  await wait(700);
  await shot('rivals-spy');
  await page.locator('.spy-job').first().click();
  await wait(400);
  await shot('rivals-spy-sent');
  await page.locator('.office-nav button').filter({ hasText: '김치연구소' }).click();
  await wait(500);
  await shot('lab-page');
  await page.locator('.office-nav button').filter({ hasText: '회사 소식' }).click();
  await wait(500);
  await shot('news-page');
  await page.keyboard.press('Escape');
  await wait(300);
  await page.evaluate(() => {
    const s = window.store;
    s.cards.push({ type: 'moment', id: 'spy_ok', data: { rival: 1, points: 31, deep: 1 } }, { type: 'moment', id: 'spy_caught', country: 48, data: { rival: 1, fine: 12.4, war: 48, deep: 1 } });
    s.notify();
  });
  await wait(500);
  await shot('spy-ok');
  await click('확인');
  await wait(400);
  await shot('spy-caught');
  await click('확인');
  await wait(400);
  await shot('map-abroad');
}

if (scenario === 'unlocks') {
  await start({ tutorial: true });
  await click('다음');
  await click('다음');
  await click('시작하기');
  await wait(400);
  await click('확인');
  await wait(600);
  await shot('dock-locked');
  await page.mouse.click(1650, 300);
  await wait(500);
  await shot('market-sheet-locked');
  // Play the first year by the calendar, answering each card as it comes.
  const seen = [];
  for (let i = 0; i < 60; i++) {
    await days(5);
    await wait(120);
    const kind = await page.evaluate(() => window.store.cards[0]?.type ?? null);
    if (kind === 'unlock') {
      const feature = await page.evaluate(() => window.store.cards[0].feature);
      seen.push(feature);
      await wait(500);
      await shot(`unlock-${feature}`);
    }
    await page.evaluate(() => {
      const s = window.store;
      s.cards.length = 0;
      for (const d of [...s.game.desk]) s.dispatch({ type: 'answer', id: d.id, choice: 99 }) || s.game.desk.shift();
      s.notify();
    });
  }
  console.log('unlocked in order:', seen.join(', '));
  await wait(400);
  await shot('dock-open');
}

if (scenario === 'run') {
  // The real clock: lets the game run on its own frames for a minute and plays like a person would,
  // answering each card, harvesting, learning what the points allow and opening a market or two.
  await start({ tutorial: true, origin: [2, 1, 1], shots: false });
  await page.keyboard.press('3');
  const started = Date.now();
  let learnt = 0;
  let shots = 0;
  while (Date.now() - started < 70000) {
    await wait(350);
    // Whatever is asking for an answer goes first.
    const ok = page.locator('.moment-ok');
    if (await ok.count()) {
      await ok.first().click();
      continue;
    }
    const option = page.locator('.paper-option:not([disabled])');
    if (await option.count()) {
      await option.last().click();
      await wait(700);
      continue;
    }
    if (await page.locator('.report-modal').count()) {
      await page.getByRole('button', { name: '닫기', exact: true }).first().click();
      continue;
    }
    const state = await page.evaluate(() => {
      const s = window.store;
      const g = s.game;
      return { day: g.day, rp: g.rp, coins: g.coins.length, panel: s.panel, active: g.totals.active, status: g.status, screen: s.screen };
    });
    if (state.screen !== 'play') break;
    // A panel left open (the tree, after a card was answered on top of it) is closed like a player would.
    if (state.panel) {
      await page.keyboard.press('Escape');
      await wait(250);
      continue;
    }
    if (state.coins > 0 && !state.panel) await page.locator('.harvest').click();
    const ready = await page.locator('#rp-chip em').count();
    if (ready && !state.panel && learnt < 8) {
      await page.keyboard.press('k');
      await wait(450);
      const node = page.locator('.st-node.ready');
      if (await node.count()) {
        await node.first().click();
        await wait(150);
        if (shots++ === 0) await shot('run-tree-first');
        await page.locator('.st-learn').click();
        learnt++;
        await wait(500);
      }
      // A first product pops a card on top of the tree; it is answered on the next round.
      if (!(await page.locator('.moment-ok').count())) await page.keyboard.press('Escape');
      await wait(300);
    }
    // Now and then, an importer deal in a market we have not opened, the way a new player would try one.
    if (!state.panel && state.day > 30 && state.active < 4 && Math.random() < 0.25) {
      await page.evaluate(async () => {
        const { countryIndex } = await import('/src/data/world.ts');
        const s = window.store;
        for (const iso of ['JPN', 'USA', 'CHN', 'VNM']) {
          const k = countryIndex.get(iso);
          if (s.game.countries[k].mode === 'none' && s.dispatch({ type: 'enter', country: k, mode: 'importer' })) break;
        }
      });
    }
  }
  const end = await page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    return { day: g.day, rp: g.rp, earned: g.rpEarned, skills: Object.keys(g.done).length, active: g.totals.active, unlocked: Object.keys(g.unlocked), events: g.events.map((e) => e.kind), cash: Math.round(g.cash), panel: s.panel, cards: s.cards.length };
  });
  console.log('after a minute of real play:', JSON.stringify(end));
  await shot('run-map');
  // Save, reload and continue.
  await page.evaluate(() => window.store.save());
  await page.reload({ waitUntil: 'networkidle' });
  await wait(700);
  await shot('run-title-with-save');
  await click('이어하기');
  await wait(1500);
  const back = await page.evaluate(() => ({ day: window.store.game.day, rp: window.store.game.rp, coins: window.store.game.coins.length, version: window.store.game.version }));
  console.log('continued:', JSON.stringify(back));
  await shot('run-continued');
  // The country card, with whatever the tutorial has opened by now.
  await page.evaluate(() => {
    const s = window.store;
    s.cards.length = 0;
    s.panel = null;
    s.showCountry(s.game.startCountry);
  });
  await wait(900);
  await shot('run-home-card');
  await page.evaluate(() => window.store.openOffice('sales'));
  await wait(600);
  await shot('run-sales-page');
  await page.evaluate(() => window.store.openSkills());
  await wait(600);
  await shot('run-tree');
  await page.evaluate(() => window.store.setPanel(null));
  // The ending.
  await page.evaluate(() => {
    const g = window.store.game;
    g.status = 'ended';
    g.end = { won: true, reason: 'goal', day: 1180, stars: 3, score: 4200 };
  });
  await wait(2200);
  await shot('run-end');
}

if (scenario === 'smoke') {
  // Works against a production build: only what a player can click, no developer hooks.
  await start({ shots: false });
  await click('다음');
  await click('다음');
  await click('시작하기');
  await wait(500);
  await click('확인');
  await wait(1500);
  await shot('smoke-map');
  const before = await page.locator('#rp-chip b').innerText();
  await page.locator('.harvest').click();
  await wait(1200);
  const after = await page.locator('#rp-chip b').innerText();
  console.log(`research points ${before} -> ${after} after the harvest button`);
  await page.locator('#rp-chip').click();
  await wait(800);
  const nodes = await page.locator('.st-node').count();
  await page.locator('.st-node.ready').first().click();
  await wait(200);
  await page.locator('.st-learn').click();
  await wait(700);
  const learnt = await page.locator('.st-node.done').count();
  console.log(`skill tree: ${nodes} skills on the tree, ${learnt} learnt after one purchase`);
  await shot('smoke-tree');
  const home = await page.evaluate(() => document.body.innerText.includes('통일 한국') || document.title);
  console.log('page title:', await page.title(), '| dev hooks present:', await page.evaluate(() => typeof window.store !== 'undefined'), '|', home);
}

console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
await browser.close();
