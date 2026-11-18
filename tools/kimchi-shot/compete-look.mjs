// Pictures and checks of what 11-18 added: the regional distributor deal (overseas office and market card),
// the competition taking its share of the price (market card),
// the treasury running the cash (finance), deep research and spare points (laboratory), the rivals'
// offensives with their answers (competition), their notes beside the map, and the competition page at
// phone width. Fails on any page error or check.
//   node compete-look.mjs [outdir]     against the dev server (npm run dev)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? join(process.cwd(), '..', '..', '..', 'shots', 'kimchi', 'compete');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const errors = [];
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });

async function game(width = 1600, height = 900) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    const { store, countryIndex } = window;
    store.setSetup({ name: '경쟁점검', tutorial: false });
    await store.foundCompany();
    store.cards = [];
    const g = store.game;
    g.cash += 3000;
    g.finance.capital += 3000;
    g.day = 400;
    // No paper or news card from outside while the pictures are taken: they stop the clock and cover the page.
    g.nextDecisionDay = 99999;
    g.nextEventDay = 99999;
    store.paused = true;
    for (const f of ['skills', 'global', 'sales', 'ops', 'people', 'finance', 'rivals', 'stock']) g.unlocked[f] = 0;
    // A foothold abroad: an importer in Japan, a company in the United States with some buyers.
    const usa = countryIndex.get('USA');
    const jpn = countryIndex.get('JPN');
    for (const k of [usa, jpn]) {
      const c = g.countries[k];
      c.intel = { level: 2, day: 0, est: c.prefs.slice() };
    }
    store.dispatch({ type: 'enter', country: jpn, mode: 'importer' });
    store.dispatch({ type: 'enter', country: usa, mode: 'branch' });
    g.countries[usa].i = 300000;
    g.countries[usa].last = { revenue: 40, profit: 6, kg: 400000 };
    g.countries[jpn].last = { revenue: 12, profit: 2, kg: 120000 };
    // Four skills in three branches, so their deep research is open, and points to spend.
    for (const id of ['p_kkakdugi', 'p_baek', 'p_geotjeori', 'p_oisobagi', 'starter', 'coldchain', 'haccp', 'cutting', 'watch', 'patent', 'spy', 'security']) g.done[id] = true;
    g.rp = 160;
    store.cards = [];
    store.notify();
  });
  await page.locator('.hq-dock').waitFor({ timeout: 30000 });
  // The first export's moment card arrives a frame later, with the feed: put it away too.
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    window.store.cards = [];
    window.store.notes = [];
    window.store.game.desk = [];
    window.store.notify();
  });
  await page.waitForTimeout(300);
  return page;
}

// 1. The overseas office: one contract for the rest of a region.
{
  const page = await game();
  await page.evaluate(() => window.store.openOffice('global'));
  await page.locator('.region-deals').waitFor({ timeout: 10000 });
  await page.locator('.region-deals').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, '01-region-deals');
  check('Every region with countries has a row', (await page.locator('.region-deals li').count()) === 10);
  const before = await page.evaluate(() => window.store.game.countries.filter((c) => c.mode !== 'none').length);
  const row = page.locator('.region-deals li', { hasText: '서유럽' });
  await row.locator('button').click();
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => {
    const g = window.store.game;
    const k = window.countryIndex;
    return { active: g.countries.filter((c) => c.mode !== 'none').length, fra: g.countries[k.get('FRA')].mode, deu: g.countries[k.get('DEU')].mode };
  });
  check('서유럽 in one contract: every country there gets an importer', after.fra === 'importer' && after.deu === 'importer' && after.active - before >= 17, JSON.stringify({ before, ...after }));
  await shot(page, '02-region-signed');
  // The market card of a country we do not sell in offers the same for its region.
  await page.evaluate(() => {
    window.store.setPanel(null);
    window.store.showCountry(window.countryIndex.get('BRA'));
  });
  await page.waitForTimeout(900);
  const link = page.locator('.market-sheet .ms-link', { hasText: '총판' });
  await link.scrollIntoViewIfNeeded();
  await shot(page, '03-market-card-region');
  check('The market card offers the region at once', (await link.count()) === 1, await link.textContent().catch(() => ''));
  // A market where the rivals hold most buyers: the card shows what the competition takes off every kilo.
  await page.evaluate(() => {
    const g = window.store.game;
    const usa = window.countryIndex.get('USA');
    g.countries[usa].c = g.countries[usa].i * 3;
    window.store.showCountry(usa);
  });
  await page.waitForTimeout(900);
  const squeeze = page.locator('.market-sheet .ms-kilo li', { hasText: '경쟁 가격 압박' });
  await squeeze.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(300);
  await shot(page, '03b-price-pressure');
  check('The kilo breakdown shows the competition on price', (await squeeze.count()) === 1, await squeeze.textContent().catch(() => ''));
  await page.close();
}

// 2. The treasury: the band, then a cash squeeze it answers on its own.
{
  const page = await game();
  await page.evaluate(() => window.store.openOffice('finance'));
  await page.locator('.treasury').waitFor({ timeout: 10000 });
  await page.waitForTimeout(400);
  await shot(page, '04-treasury');
  check('The treasury runs on the middle setting by default', (await page.locator('.treasury .seg button.on').textContent()) === '균형');
  await page.evaluate(() => {
    const s = window.store;
    s.game.cash = 0.5;
    s.setPanel(null);
  });
  await page.keyboard.press('1');
  await page.waitForTimeout(1500);
  await page.keyboard.press('Space');
  const t = await page.evaluate(() => ({ cash: window.store.game.cash, log: window.store.game.treasury?.log.map((x) => x.text) ?? [], notes: window.store.notes.map((n) => n.kind) }));
  check('Below the floor the treasury borrows on its own and says so', t.log.length > 0 && t.cash > 1 && t.notes.includes('treasury'), JSON.stringify(t).slice(0, 300));
  await shot(page, '05-treasury-note');
  await page.evaluate(() => window.store.openOffice('finance'));
  await page.waitForTimeout(500);
  await shot(page, '06-treasury-log');
  await page.locator('.treasury .seg button', { hasText: '직접' }).click();
  check('The chief executive can take the cash back', (await page.evaluate(() => window.store.game.treasury?.policy)) === 'off');
  await page.close();
}

// 3. The laboratory: deep research, licences and the standing order.
{
  const page = await game();
  await page.evaluate(() => window.store.openOffice('rnd'));
  await page.locator('.deep').waitFor({ timeout: 10000 });
  await page.locator('.deep').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, '07-deep');
  check('Six tracks, three of them still locked', (await page.locator('.deep-rows li').count()) === 6 && (await page.locator('.deep-rows li.locked').count()) === 3);
  const rp0 = await page.evaluate(() => window.store.game.rp);
  await page.locator('.deep-rows li', { hasText: '공정' }).locator('button').click();
  await page.waitForTimeout(300);
  const lv = await page.evaluate(() => ({ tech: window.store.game.deep?.tech ?? 0, rp: window.store.game.rp }));
  check('A level of deep research is bought with points', lv.tech === 1 && lv.rp === rp0 - 18, JSON.stringify(lv));
  const cash0 = await page.evaluate(() => window.store.game.cash);
  await page.locator('.deep .short-fix', { hasText: '기술 수출' }).click();
  await page.waitForTimeout(300);
  const sold = await page.evaluate(() => ({ cash: window.store.game.cash, rp: window.store.game.rp }));
  check('Ten points licensed out bring money in', sold.cash > cash0 && sold.rp === lv.rp - 10, JSON.stringify({ cash0, ...sold }));
  await page.locator('.rp-auto .seg button', { hasText: '심화 연구' }).click();
  check('The standing order for spare points is taken', (await page.evaluate(() => window.store.game.rpAuto)) === 'deep');
  await shot(page, '08-deep-bought');
  await page.close();
}

// 4. The competition page: an offensive heard of, one running, the answers, and the notes.
for (const [w, h, tag] of [
  [1600, 900, ''],
  [390, 844, '-phone'],
]) {
  const page = await game(w, h);
  await page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    const usa = window.countryIndex.get('USA');
    const jpn = window.countryIndex.get('JPN');
    g.offensives = [
      { id: g.nextId++, rival: 1, kind: 'price', country: usa, seen: g.day, start: g.day + 24, end: g.day + 84, power: 1, lost: 0 },
      { id: g.nextId++, rival: 0, kind: 'copycat', country: jpn, seen: g.day - 40, start: g.day - 10, end: g.day + 80, power: 1, lost: 3.4 },
    ];
    for (const o of g.offensives) g.feed.push({ t: 'offensive', id: o.id });
    s.notify();
  });
  await page.waitForTimeout(500);
  if (!tag) {
    await shot(page, '09-offense-notes');
    check('Each offensive leaves a note beside the map', (await page.evaluate(() => window.store.notes.filter((n) => n.kind === 'offensive').length)) === 2);
    await page.locator('.note', { hasText: '공세 예고' }).locator('.note-open').click();
  } else {
    await page.evaluate(() => window.store.openOffice('rivals'));
  }
  await page.locator('.offensives').waitFor({ timeout: 10000 });
  await page.locator('.offensives').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await shot(page, `10-offensives${tag}`);
  check(`Two offensive cards with four answers each${tag}`, (await page.locator('.off-card').count()) === 2 && (await page.locator('.off-card .short-fix').count()) === 8);
  if (!tag) {
    const before = await page.evaluate(() => window.store.game.rp);
    await page.locator('.off-card.soon .short-fix', { hasText: '덤핑 제소' }).click();
    await page.waitForTimeout(300);
    const o = await page.evaluate(() => window.store.game.offensives.find((x) => x.kind === 'price'));
    const rp = await page.evaluate(() => window.store.game.rp);
    check('Taking the price cut to court with points calls it off', o.counter === 'patent' && o.power === 0 && rp < before, JSON.stringify({ before, rp, power: o.power }));
    await page.locator('.off-card.live .short-fix', { hasText: '본거지 역공' }).click();
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ truce: window.store.game.rivals[0].truce, day: window.store.game.day, power: window.store.game.offensives.find((x) => x.kind === 'copycat').power }));
    check('Striking back at home keeps the rival quiet for a year', r.truce - r.day === 360 && r.power < 1, JSON.stringify(r));
    await shot(page, '11-offensives-answered');
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(`No sideways scroll${tag}`, overflow <= 1, String(overflow));
  await page.close();
}

for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : `  ${r.detail}`}`);
if (errors.length) console.log('page errors:', errors);
console.log(`pictures: ${out}`);
await browser.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
