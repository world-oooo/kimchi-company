// Pictures and checks of doing at once what took many presses: in the production office, several lines in
// one plant and 한번에 증설 (every plant that can take a job, busiest first, as far as the cash goes), and
// 좋아하는 김치로 한번에 바꾸기 on the market card and in the informant's report. The same at phone width.
// Fails on any page error or check.
//   node bulk-look.mjs [outdir]     against the dev server (npm run dev)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? join(process.cwd(), '..', '..', '..', 'shots', 'kimchi', 'bulk');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const errors = [];
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });
// The order of the kimchi in src/data/kimchis.ts, for the informant's estimates.
const KIMCHI_IDS = ['baechu', 'geotjeori', 'kkakdugi', 'chonggak', 'yeolmu', 'oisobagi', 'pa', 'gat', 'baek', 'dongchimi', 'mukeunji', 'cup', 'bul'];

/** A company on day 400 with sales companies and running plants in the United States and Germany,
 *  three kimchi developed, and nothing on the desk. */
async function game(width = 1600, height = 900) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    const { store, countryIndex } = window;
    store.setSetup({ name: '한번에점검', tutorial: false });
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
    for (const iso of ['USA', 'DEU']) {
      const k = countryIndex.get(iso);
      const c = g.countries[k];
      c.intel = { level: 2, day: 0, est: c.prefs.slice() };
      store.dispatch({ type: 'enter', country: k, mode: 'branch' });
      store.dispatch({ type: 'build', kind: 'factory', country: k });
    }
    // The plants are finished; the one at home is the busiest.
    for (const site of g.sites) {
      if (site.kind !== 'factory') continue;
      site.readyOn = g.day;
      site.flow = site.cap * 1000 * (site.country === g.startCountry ? 1.1 : 0.8);
    }
    for (const id of ['p_kkakdugi', 'p_baek']) g.done[id] = true;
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

/** What the informant says a market thinks of each kimchi; the rest are disliked. */
const believe = (page, iso, scores) =>
  page.evaluate(
    ([iso, scores, ids]) => {
      const g = window.store.game;
      const k = window.countryIndex.get(iso);
      g.countries[k].intel.est = ids.map((id) => scores[id] ?? 0.1);
      g.countries[k].lineup = ['baechu'];
      window.store.notify();
    },
    [iso, scores, KIMCHI_IDS],
  );

const lineupOf = (page, iso) => page.evaluate((iso) => window.store.game.countries[window.countryIndex.get(iso)].lineup, iso);

// 1. The production office: several lines in one plant, and a job in every plant at once.
{
  const page = await game();
  await page.evaluate(() => window.store.openOffice('ops'));
  const bulk = page.locator('.bulk-expand');
  await bulk.waitFor({ timeout: 10000 });
  await bulk.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, '01-ops-bulk');
  const button = bulk.locator('button.short-fix');
  const label = await button.textContent();
  check('The production office offers all three plants at once', label.includes('공장 3곳 한번에 증설'), label);
  check('A press puts in one line to begin with', (await bulk.locator('.expand-lines button.on').textContent()) === '1개');
  // Without the money the button says so and stays shut.
  const cash = await page.evaluate(() => {
    const g = window.store.game;
    const was = g.cash;
    g.cash = 0.5;
    window.store.notify();
    return was;
  });
  await page.waitForTimeout(200);
  check('Short of money, it says so and cannot be pressed', (await button.isDisabled()) && (await button.textContent()).includes('돈이 모자라요'), await button.textContent());
  await page.evaluate((was) => {
    window.store.game.cash = was;
    window.store.notify();
  }, cash);
  await page.waitForTimeout(200);
  // Two lines a press: each plant's own button and the bulk button grow with it.
  await bulk.locator('.expand-lines button', { hasText: '2개' }).click();
  await page.waitForTimeout(300);
  const own = page.locator('.tbl.big tbody tr', { hasText: '본사' }).locator('button.btn');
  const ownLabel = await own.textContent();
  check('With two lines the home plant offers +10t', ownLabel.includes('+10t'), ownLabel);
  const two = await button.textContent();
  check('With two lines the bulk button puts two in each plant', two.includes('+30t') && two.includes('60일'), two);
  await shot(page, '01b-ops-two-lines');
  await own.click();
  await page.waitForTimeout(400);
  const home = await page.evaluate(() => {
    const g = window.store.game;
    const site = g.sites.find((x) => x.kind === 'factory' && x.country === g.startCountry);
    return { adding: site.adding, days: site.addOn - g.day };
  });
  check('The home plant takes two lines in one job of 60 days', home.adding === 10 && home.days === 60, JSON.stringify(home));
  const rest = await button.textContent();
  check('The bulk button then covers the other two', rest.includes('공장 2곳 한번에 증설') && rest.includes('+20t'), rest);
  await button.click();
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => {
    const g = window.store.game;
    return { adding: g.sites.filter((x) => x.kind === 'factory').map((x) => x.adding ?? 0), toasts: window.store.toasts.map((t) => t.text) };
  });
  check('One press starts two lines in both', st.adding.length === 3 && st.adding.every((a) => a === 10), JSON.stringify(st));
  check('A toast says what was started', st.toasts.some((t) => t.includes('공장 2곳 증설 착수, 라인 2개씩') && t.includes('60일 뒤 하루 +20톤')), st.toasts.join(' | '));
  const rows = await page.locator('.tbl.big tbody tr', { hasText: '증설 중' }).count();
  check('Every plant row shows its lines going in', rows === 3, String(rows));
  const after = await button.textContent();
  check('Then nothing is left to start', (await button.isDisabled()) && after.includes('증설 중이거나 공사 중'), after);
  await shot(page, '02-ops-bulk-done');
  // The choice is still there when the office is opened again.
  await page.evaluate(() => window.store.setPanel(null));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.store.openOffice('ops'));
  await page.locator('.expand-lines').waitFor({ timeout: 10000 });
  check('The office remembers two lines', (await page.locator('.expand-lines button.on').textContent()) === '2개');
  await page.close();
}

// 2. The market card: the shelf this market likes, in one press.
{
  const page = await game();
  await believe(page, 'USA', { baechu: 0.3, kkakdugi: 0.8, baek: 0.6, gat: 0.9 });
  await page.evaluate(() => window.store.showCountry(window.countryIndex.get('USA')));
  await page.waitForTimeout(900);
  const fit = page.locator('.market-sheet .ms-fit');
  await fit.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, '03-market-fit');
  const text = (await fit.textContent()) ?? '';
  check('The market card offers the kimchi this market likes', text.includes('좋아하는 김치로 한번에 바꾸기') && text.includes('깍두기·백김치 올리기') && text.includes('배추김치 내리기') && text.includes('진열비'), text);
  await fit.click();
  await page.waitForTimeout(400);
  const line = await lineupOf(page, 'USA');
  check('One press turns the shelf (갓김치 is not ours, so it stays off)', JSON.stringify(line) === JSON.stringify(['kkakdugi', 'baek']), JSON.stringify(line));
  check('The button goes once the shelf is right', (await page.locator('.market-sheet .ms-fit').count()) === 0);
  const chips = await page.locator('.market-sheet .ms-chip.on').allTextContents();
  check('The chips show the new shelf', chips.length === 2 && chips.some((c) => c.includes('깍두기')) && chips.some((c) => c.includes('백김치')), chips.join(', '));
  await shot(page, '04-market-fit-done');

  // 3. The informant's report: the same, right where the taste is read.
  await believe(page, 'DEU', { baechu: 0.2, baek: 0.75 });
  await page.evaluate(() => {
    window.store.setPanel(null);
    window.store.openReport(window.countryIndex.get('DEU'));
  });
  const link = page.locator('.report-verdict .ms-link', { hasText: '좋아하는 김치로' });
  await link.waitFor({ timeout: 10000 });
  await link.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, '05-report-link');
  check('The report offers the same', (await link.textContent()).includes('진열비'), await link.textContent());
  await link.click();
  await page.waitForTimeout(400);
  check('The report link turns the shelf', JSON.stringify(await lineupOf(page, 'DEU')) === JSON.stringify(['baek']), JSON.stringify(await lineupOf(page, 'DEU')));
  check('The report then says the best one is on the shelf', (await page.locator('.report-verdict li', { hasText: '지금 매대에 있어요' }).count()) === 1);
  await shot(page, '06-report-done');
  await page.close();
}

// 4. Phone width: both buttons fit and the page does not scroll sideways.
{
  const page = await game(390, 844);
  await page.evaluate(() => window.store.openOffice('ops'));
  const bulk = page.locator('.bulk-expand button.short-fix');
  await bulk.waitFor({ timeout: 10000 });
  await bulk.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, '07-ops-bulk-phone');
  const fits = async (loc) => {
    const box = await loc.boundingBox();
    return !!box && box.x >= 0 && box.x + box.width <= 390 + 0.5;
  };
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('Phone: the line choice fits', await fits(page.locator('.expand-lines')));
  check('Phone: the bulk button fits', await fits(bulk));
  check('Phone: the office does not scroll sideways', (await wide()) <= 0, String(await wide()));
  await believe(page, 'USA', { baechu: 0.3, kkakdugi: 0.8, baek: 0.6 });
  await page.evaluate(() => {
    window.store.setPanel(null);
    window.store.showCountry(window.countryIndex.get('USA'));
  });
  await page.waitForTimeout(900);
  const fit = page.locator('.market-sheet .ms-fit');
  await fit.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, '08-market-fit-phone');
  check('Phone: the shelf button fits', await fits(fit));
  check('Phone: the market card does not scroll sideways', (await wide()) <= 0, String(await wide()));
  await page.close();
}

check('No page errors', errors.length === 0, errors.join(' | '));
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`pictures: ${out}`);
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
