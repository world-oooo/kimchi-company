// Every screen of the game, the same way on any version, for before/after comparisons: the title and its
// sheets, founding a company, the map and its panels, the skill tree, all head office rooms, a country,
// a card, papers, a tutorial start and a lost game, at PC size and at phone size. Steps a version does
// not have are skipped, and log.json says on which screens the thing asked for was really there.
//   node compare-all.mjs <url> <label>     ->  shots/kimchi/compare/<label>/{pc,phone}-<screen>.png
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const label = process.argv[3] ?? 'now';
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'compare', label);
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const log = {};

async function run(kind, opts, screens) {
  const page = await browser.newPage(opts);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const store = (fn, arg) => page.evaluate(fn, arg).catch((e) => errors.push(`step: ${e.message.split('\n')[0]}`));
  const press = (t) => page.evaluate((x) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(x))?.click(), t);
  const back = () => page.evaluate(() => document.querySelector('.sheet-back')?.click());
  const shot = async (name, probe, wait = 1100) => {
    if (!screens.includes(name)) return;
    await page.waitForTimeout(wait);
    // Korean fonts come in many small files: a cold dev server can still be sending them, and a shot
    // in the fallback face would look like a design change.
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(out, `${kind}-${name}.png`) });
    log[`${kind}-${name}`] = probe ? await page.evaluate((sel) => !!document.querySelector(sel), probe) : true;
  };
  const calm = () =>
    store(() => {
      const s = window.store;
      s.cards.length = 0;
      s.game.desk.length = 0;
      s.paused = true;
      s.notify();
    });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
    localStorage.setItem('kimchi-company/shelf/v1', JSON.stringify([{ id: 'x1', kind: 'company', name: '예전 회사', day: 300, at: Date.now() - 7200e3 }]));
    localStorage.setItem('kimchi-company/profile/v4', JSON.stringify({ best: { wins: 1, stars: 2, bestDay: 1500, score: 900 }, tipsSeen: [], played: 3, losses: 2, history: [] }));
  }, save);
  await page.reload({ waitUntil: 'networkidle' });
  await shot('title', '.title-menu', 1800);
  await press('사업 기록');
  await shot('records', '.records', 900);
  await back();
  await page.waitForTimeout(500);
  await press('설정');
  await shot('settings', '.sheet', 900);
  await back();
  await page.waitForTimeout(500);
  await press('저장 불러오기');
  await shot('shelf', '.shelf-list', 900);
  await back();
  await page.waitForTimeout(500);

  // Founding a company: the name, the heat, the last page.
  await store(() => window.store.newGameFlow());
  await page.waitForTimeout(600);
  await page.locator('input[aria-label="회사 이름"]').fill('김치').catch(() => errors.push('no name box'));
  await shot('setup-name', 'input[aria-label="회사 이름"]', 700);
  await press('다음');
  await shot('setup-heat', null, 900);
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => document.querySelector('.su-card')?.click());
    await page.waitForTimeout(450);
  }
  await shot('setup-last', null, 900);

  // The saved company on the map.
  await store(() => window.store.quitToTitle());
  await page.waitForTimeout(500);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await store(() => window.store.continueGame());
  await page.waitForFunction(() => window.store.screen === 'play', null, { timeout: 30000 }).catch(() => errors.push('no play screen'));
  await page.waitForTimeout(1500);
  await calm();
  await shot('map', null, 2200);
  await page.evaluate(() => document.querySelector('.news-more')?.click());
  await shot('news', '.news-drop', 800);
  await page.evaluate(() => document.querySelector('.news-more')?.click());
  await page.waitForTimeout(300);
  await page.keyboard.press('f');
  await shot('find', '.find', 800);
  // Esc is the menu key on the bare map: press it only to close the find box.
  if (await page.evaluate(() => !!document.querySelector('.find'))) await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await page.evaluate(() => document.querySelector('.lens-buttons button:nth-child(2)')?.click());
  await shot('lens', '.lens-legend', 1300);
  await store(() => window.store.setLens?.('share'));
  await store(() => window.store.openSkills());
  await shot('tree', '.st-node', 1800);
  await page.evaluate(() => document.querySelector('.st-node')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await shot('tree-pick', null, 1100);
  await store(() => window.store.setPanel(null));
  for (const tab of ['home', 'global', 'sales', 'ops', 'people', 'finance', 'stock', 'rivals', 'news']) {
    await store((t) => window.store.openOffice(t), tab);
    await shot(`office-${tab}`, tab === 'news' ? '.trends-box' : null, 1300);
  }
  await store(() => window.store.setPanel(null));
  await store(() => window.store.showCountry(5));
  await shot('country', null, 1400);
  // Closed the way a second click on the same country closes it, in every version.
  await store(() => {
    const s = window.store;
    if (s.selected >= 0) s.clickCountry(s.selected);
  });
  await calm();
  await store(() => {
    const s = window.store;
    s.cards.push({ type: 'unlock', feature: 'finance' });
    s.notify();
  });
  await shot('card', null, 1300);
  await store(() => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.push({ id: 81000, kind: 'wage', day: s.game.day, data: { demand: 6 } });
    s.notify();
  });
  await shot('paper', null, 1300);
  await store(() => {
    const s = window.store;
    s.game.desk.length = 0;
    s.game.desk.push({ id: 71000, kind: 'termsheet', day: s.game.day, data: { round: 'A', investor: '한강벤처스', amount: 30, pre: 200, seat: 0, haggled: 0 } });
    s.notify();
  });
  await shot('paper-terms', '.paper-option .odds, .paper-body .term', 1300);
  await calm();
  await store(() => window.store.setPanel('settings'));
  await shot('menu', null, 900);
  await store(() => window.store.setPanel(null));

  // A tutorial company (the quarter's goals), then a lost game.
  if (screens.includes('tutorial') || screens.includes('end')) {
    await store(() => window.store.quitToTitle());
    await page.waitForTimeout(500);
    await store(async () => {
      const s = window.store;
      s.newGameFlow();
      s.setSetup({ name: '새김치', tutorial: true });
      await s.foundCompany();
    });
    await page.waitForFunction(() => window.store.screen === 'play', null, { timeout: 30000 }).catch(() => errors.push('no tutorial play'));
    await page.waitForTimeout(1800);
    await calm();
    await shot('tutorial', '.goals', 1500);
    await store(() => {
      const s = window.store;
      s.paused = false;
      s.game.cash = -5000;
      if (s.game.finance) s.game.finance.brokeDays = 999;
      s.setSpeed(3);
    });
    await page.waitForFunction(() => window.store.screen === 'end', null, { timeout: 25000 }).catch(() => errors.push('no end screen'));
    await shot('end', '.end-why', 1500);
  }
  await page.close();
  console.log(kind, label, errors.length ? errors.slice(0, 6) : 'no errors');
}

const PC = ['title', 'records', 'settings', 'shelf', 'setup-name', 'setup-heat', 'setup-last', 'map', 'news', 'find', 'lens', 'tree', 'tree-pick', 'office-home', 'office-global', 'office-sales', 'office-ops', 'office-people', 'office-finance', 'office-stock', 'office-rivals', 'office-news', 'country', 'card', 'paper', 'paper-terms', 'menu', 'tutorial', 'end'];
const PHONE = ['title', 'setup-heat', 'map', 'news', 'tree', 'office-home', 'country', 'card', 'paper'];
await run('pc', { viewport: { width: 1920, height: 945 } }, PC);
await run('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, PHONE);
writeFileSync(join(out, 'log.json'), JSON.stringify(log, null, 1));
await browser.close();
