// A shortage on screen, start to finish: the note beside the map, its jump to the plant (the production
// room's 품절 점검 with the plant's row picked out), an answer pressed, and the jump to the market card.
//   node supply-look.mjs [outdir]     against the dev server (npm run dev); pictures go to outdir
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const out = process.argv[2] ?? join(process.cwd(), '..', '..', '..', 'shots', 'kimchi', 'supply');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });

await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.evaluate(async () => {
  const { store } = window;
  store.setSetup({ name: '품절점검', tutorial: false });
  await store.foundCompany();
  store.cards = [];
  // Home asks for far more than the plant makes: a capacity shortage on the way.
  const g = store.game;
  const site = g.sites[0];
  g.countries[g.startCountry].i *= (site.cap * 1000 * 2.2) / Math.max(1, site.flow);
  // Held there: customers leaving an empty shelf would otherwise shrink the rush below the line.
  window.__pinned = g.countries[g.startCountry].i;
  window.__pinnedD = g.countries[g.startCountry].d;
  store.notify();
});
await page.locator('.hq-dock').waitFor({ timeout: 30000 });
await page.keyboard.press('3');
// Papers on the desk stop the clock: answer each with its last choice, which never costs money.
const until = Date.now() + 90000;
while (!(await page.locator('.note .note-jumps').count())) {
  if (Date.now() > until) throw new Error('no shortage note');
  await page.evaluate(() => {
    const s = window.store;
    const home = s.game.countries[s.game.startCountry];
    home.i = Math.max(home.i, window.__pinned);
    home.d = Math.max(home.d, window.__pinnedD);
    const doc = s.game.desk[0];
    if (doc) for (let c = 4; c >= 0; c--) if (s.dispatch({ type: 'answer', id: doc.id, choice: c })) break;
    if (s.cards.length) s.cards = [];
    s.notify();
  });
  await page.waitForTimeout(400);
}
await page.keyboard.press('Space');
await page.waitForTimeout(400);
await shot('1-note');
const noteText = await page.locator('.note:has(.note-jumps)').innerText();
check('A shortage note appears with its cause', /품절/.test(noteText) && /원인/.test(noteText), noteText.replace(/\s+/g, ' ').slice(0, 120));

await page.locator('.note-jumps button', { hasText: '공장' }).click();
await page.locator('.shortages').waitFor({ timeout: 10000 });
await page.waitForTimeout(900);
await shot('2-ops');
check('The plant jump opens the production room on the case', (await page.locator('.short-card.picked').count()) === 1);
check('The plant row is picked out', (await page.locator('.tbl tr.picked').count()) === 1);
const cause = await page.locator('.short-card.picked .short-cause').innerText();
// Whatever the cause turned out to be, the answers offered are the ones for that cause.
const fits = { 생산능력: /증설|공장 짓기|생산 계획 100%|먼저|값/, 재고: /재고 목표|생산 계획/, 출하: /통관|채우기|공장 짓기/ };
const fix = page.locator('.short-card.picked .short-fix:not([disabled])').first();
const fixLabel = await fix.innerText();
const pattern = Object.entries(fits).find(([name]) => cause.includes(name))?.[1];
check('The answers offered fit the diagnosis', !!pattern && pattern.test(fixLabel), `${cause} → ${fixLabel.replace(/\s+/g, ' ')}`);
await page.evaluate(() => {
  const g = window.store.game;
  g.cash += 500;
  g.finance.capital += 500;
  window.store.notify();
});
await page.waitForTimeout(200);
await fix.click();
await page.waitForTimeout(500);
const result = await page.locator('.short-card.picked .short-steps li:last-child').innerText();
check('The case records the answer', !/아직 손쓴/.test(result) && /뒤|전/.test(result), `${fixLabel.replace(/\s+/g, ' ')} → ${result.replace(/\s+/g, ' ')}`);
await shot('3-fixed');

await page.keyboard.press('Escape');
await page.waitForTimeout(600);
await page.locator('.note-jumps button', { hasText: '시장' }).click();
await page.locator('.ms-supply').waitFor({ timeout: 10000 });
await page.waitForTimeout(700);
await shot('4-market');
check('The market jump opens the card with the shelf box', (await page.locator('.market-sheet .ms-supply').count()) === 1);

check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`pictures: ${out}`);
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
