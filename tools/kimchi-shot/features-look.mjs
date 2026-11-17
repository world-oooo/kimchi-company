// Pictures of everything added on 11-16: the title's quick start, the founding page's detailed settings
// and the way each difficulty favours, the market card's research hints and research kinds, the report's
// verdict, delegation in the chief executive's room, a goal lighting up its button, the settings, the
// plant opening note, and the market card at phone width. Fails on any page error.
//   node features-look.mjs [outdir]     against the dev server (npm run dev)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? join(process.cwd(), '..', '..', '..', 'shots', 'kimchi', 'features');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const errors = [];
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });

async function fresh(width = 1600, height = 900) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  return page;
}
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });

// 1. Title at a laptop's height: the quick start fits.
{
  const page = await fresh(1366, 768);
  await page.getByRole('button', { name: /바로 시작/ }).waitFor({ timeout: 20000 });
  await shot(page, '01-title');
  const box = await page.getByRole('button', { name: /바로 시작/ }).boundingBox();
  check('Title: 바로 시작 fits on a 1366x768 screen', !!box && box.y + box.height <= 768, JSON.stringify(box));
  await page.getByRole('button', { name: /바로 시작/ }).click();
  await page.locator('.hq-dock').waitFor({ timeout: 30000 });
  const g = await page.evaluate(() => ({ d: window.store.game.difficulty, t: window.store.game.tutorial, name: window.store.game.name, custom: !!window.store.game.custom }));
  check('Quick start founds a 보통맛 company with the tutorial, no detailed settings', g.d === 1 && g.t === true && !g.custom && g.name.length > 0, JSON.stringify(g));
  await page.close();
}

// 2. Founding: the difficulty page with its favoured way, and the detailed settings opened.
{
  const page = await fresh();
  await page.getByRole('button', { name: '회사 세우기' }).click();
  await page.locator('input[aria-label="회사 이름"]').fill('세부설정');
  await page.getByRole('button', { name: '다음' }).click();
  await page.locator('.su-strategy').first().waitFor({ timeout: 10000 });
  await shot(page, '02-heat');
  check('Each difficulty card says its favoured way', (await page.locator('.su-strategy').count()) === 3);
  await page.locator('.su-card').nth(2).click();
  for (let i = 0; i < 3; i++) {
    await page.locator('.su-card').first().click();
    await page.waitForTimeout(250);
  }
  await page.locator('.su-custom button.link', { hasText: '바꾸기' }).click();
  await page.locator('.su-sliders input[aria-label="창업자금"]').fill('250');
  await page.locator('.su-sliders .seg button', { hasText: '2곳' }).click();
  await page.waitForTimeout(300);
  await shot(page, '03-custom');
  const custom = await page.evaluate(() => window.store.setup.custom);
  check('Detailed settings are taken', !!custom && custom.cash === 250 && custom.rivals === 2, JSON.stringify(custom));
  check('An easier pick is said to leave the difficulty achievements', (await page.locator('.su-custom-note b').count()) === 1);
  await page.getByRole('button', { name: '회사 세우기' }).click();
  await page.locator('.hq-dock').waitFor({ timeout: 30000 });
  const g = await page.evaluate(() => ({ cap: window.store.game.finance.capital, rivals: window.store.game.rivals.length, d: window.store.game.difficulty }));
  check('The company is founded on them', g.cap === 250 && g.rivals === 2 && g.d === 2, JSON.stringify(g));
  await page.close();
}

// 3. In a game: market cards, the report, delegation, a goal, the settings, a plant opening.
{
  const page = await fresh();
  await page.evaluate(async () => {
    const { store, countryIndex } = window;
    store.setSetup({ name: '기능점검', tutorial: true });
    await store.foundCompany();
    store.cards = [];
    const g = store.game;
    g.cash += 3000;
    g.finance.capital += 3000;
    // Every room open, a report on the US and Japan, an importer in Japan, a company in the US.
    for (const f of ['skills', 'global', 'sales', 'ops', 'people', 'finance', 'rivals', 'stock']) g.unlocked[f] = 0;
    for (const iso of ['USA', 'JPN']) {
      const c = g.countries[countryIndex.get(iso)];
      c.intel = { level: 1, day: 0, est: c.prefs.map((v, i) => Math.max(0, Math.min(1, v + (i % 3 === 0 ? 0.1 : -0.05)))) };
    }
    store.dispatch({ type: 'enter', country: countryIndex.get('JPN'), mode: 'importer' });
    store.dispatch({ type: 'enter', country: countryIndex.get('USA'), mode: 'branch' });
    g.done.p_kkakdugi = true;
    g.done.p_pa = true;
    store.cards = [];
    store.notify();
  });
  await page.locator('.hq-dock').waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.store.showCountry(window.countryIndex.get('USA')));
  await page.waitForTimeout(900);
  await shot(page, '04-usa-top');
  await page.locator('.market-sheet .ms-channels').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, '05-usa-selling');
  check('The shelf advice is on the card', (await page.locator('.market-sheet .ms-advice').count()) === 1);
  check('Main channels are marked from the report', (await page.locator('.market-sheet .ms-chan.main').count()) >= 1);
  check('Each channel says how far it reaches', (await page.locator('.market-sheet .ms-chan small', { hasText: '매장 도달 +' }).count()) === 5);
  await page.evaluate(() => window.store.showCountry(window.countryIndex.get('JPN')));
  await page.waitForTimeout(900);
  await page.locator('.market-sheet .ms-later').scrollIntoViewIfNeeded().catch(() => {});
  await shot(page, '06-japan-importer');
  check('An importer market shows the choices that open with a company', (await page.locator('.market-sheet .ms-later').count()) === 1);
  await page.evaluate(() => window.store.showCountry(window.countryIndex.get('DEU')));
  await page.waitForTimeout(900);
  await page.locator('.market-sheet .ms-research').scrollIntoViewIfNeeded();
  await shot(page, '07-research-kinds');
  check('Research buttons say how accurate each kind is', (await page.locator('.market-sheet .ms-acc').count()) === 3);
  await page.evaluate(() => window.store.openReport(window.countryIndex.get('USA')));
  await page.locator('.report-verdict').waitFor({ timeout: 5000 });
  await page.waitForTimeout(900);
  await shot(page, '08-report-verdict');
  await page.evaluate(() => window.store.closeReport());
  await page.waitForTimeout(400);

  // Delegation: an executive, a budget, two drafts (one routine, one only the chief executive signs).
  await page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    const c = g.people.candidates.find((x) => x.role === 'global');
    s.dispatch({ type: 'hire', candidate: c.id });
    const usa = window.countryIndex.get('USA');
    g.inbox.push({ id: g.nextId++, role: 'global', day: g.day, expires: g.day + 30, title: '독일 문헌 조사', body: '독일 소비자가 어떤 김치를 좋아하는지 알아 오겠습니다.', effect: '19일 뒤 보고서', cost: 1, action: { type: 'informant', country: window.countryIndex.get('DEU'), level: 1 } });
    g.inbox.push({ id: g.nextId++, role: 'global', day: g.day, expires: g.day + 30, title: '미국 공장 건설', body: '현지에서 만들면 운임과 관세가 사라져요.', effect: '108일 뒤 가동', cost: 60, action: { type: 'build', kind: 'factory', country: usa } });
    s.openOffice('home');
  });
  await page.locator('.delegation').waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  await shot(page, '09-ceo-tray');
  check('Papers say why they wait for the chief executive', (await page.locator('.paper-seal.ceo').count()) >= 1);
  await page.locator('.delegation .seg button', { hasText: '월 5억' }).first().click();
  await page.locator('.delegation').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, '10-delegation');
  // A day later the routine draft is signed alone, the plant stays on the desk.
  await page.evaluate(() => {
    const s = window.store;
    s.setPanel(null);
  });
  await page.keyboard.press('1');
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => ({ inbox: window.store.game.inbox.map((p) => p.title), log: (window.store.game.delegation?.log ?? []).map((x) => x.title), notes: window.store.notes.map((n) => n.kind) }));
  check('The routine draft is signed by the executive, the plant waits', after.log.includes('독일 문헌 조사') && after.inbox.includes('미국 공장 건설'), JSON.stringify(after));
  await page.keyboard.press('Space');
  await shot(page, '11-delegated-note');

  // A goal pressed: the map goes to the market and the button lights up.
  await page.evaluate(() => {
    const s = window.store;
    s.game.goals = ['coins', 'skill'];
    // The goals lie where a country card opens: close it first.
    s.selected = -1;
    window.engine.setSelected(-1);
    s.notify();
  });
  await page.waitForTimeout(400);
  await page.locator('.goals .goal').first().click();
  await page.waitForTimeout(900);
  await shot(page, '12-goal-guide');
  check('A goal lights up the button where it is done', (await page.locator('.guide-pulse').count()) === 1);

  // Settings: what time does while a country card is open.
  await page.evaluate(() => window.store.setPanel('settings'));
  await page.waitForTimeout(600);
  await shot(page, '13-settings');
  check('Settings offer the country card time', (await page.getByText('나라 카드를 보는 동안').count()) >= 1);
  await page.evaluate(() => window.store.setPanel(null));

  // A plant opens: the note says what it does.
  await page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    const usa = window.countryIndex.get('USA');
    g.countries[usa].last.kg = 60000;
    s.dispatch({ type: 'build', kind: 'factory', country: usa });
    const site = g.sites.find((x) => x.kind === 'factory' && x.country === usa);
    site.readyOn = g.day + 1;
    s.notify();
  });
  await page.evaluate(() => {
    const s = window.store;
    s.selected = -1;
    window.engine.setSelected(-1);
    window.engine.focusCountry(window.countryIndex.get('USA'), 1.6);
    s.notify();
  });
  await page.keyboard.press('1');
  await page.waitForTimeout(1600);
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  await shot(page, '14-plant-open');
  const review = await page.evaluate(() => window.store.notes.find((n) => n.kind === 'review'));
  check('A plant opening leaves a note with what it does', !!review && review.lines.some((l) => l.includes('운임·관세')), review ? review.lines.join(' / ') : 'none');
  await page.close();
}

// 4. The market card on a phone.
{
  const page = await fresh(390, 844);
  await page.evaluate(async () => {
    const { store, countryIndex } = window;
    store.setSetup({ name: '폰', tutorial: false });
    await store.foundCompany();
    store.cards = [];
    const g = store.game;
    g.cash += 1000;
    const c = g.countries[countryIndex.get('USA')];
    c.intel = { level: 2, day: 0, est: [...c.prefs] };
    store.dispatch({ type: 'enter', country: countryIndex.get('USA'), mode: 'branch' });
    store.cards = [];
    store.showCountry(countryIndex.get('USA'));
  });
  await page.waitForTimeout(1500);
  await shot(page, '15-phone-card');
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check('No sideways scroll at phone width', !over);
  await page.close();
}

check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`pictures: ${out}`);
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
