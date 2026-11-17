// At 3x, does a button on the market card stay put long enough to press? Watches the "공장 짓기" button
// of a country card while time runs: whether the element is replaced, how far it moves, whether the
// card is made inert under a paper or card, and whether real presses (down, a human pause, up) land.
//   node fast-click.mjs [speed] [ms]    against the dev server (npm run dev); ms is how long a press is held
import { chromium } from 'playwright-core';

const speed = process.argv[2] ?? '3';
const hold = Number(process.argv[3] ?? 140);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
const usa = await page.evaluate(async () => {
  const { store, countryIndex } = window;
  store.setSetup({ name: '빠른클릭', tutorial: false });
  await store.foundCompany();
  store.cards = [];
  const g = store.game;
  const k = countryIndex.get('USA');
  g.cash += 5000;
  g.finance.capital += 5000;
  const c = g.countries[k];
  c.intel = { level: 3, day: 0, est: [...c.prefs] };
  store.dispatch({ type: 'enter', country: k, mode: 'branch' });
  c.lineup = ['baechu'];
  store.showCountry(k);
  return k;
});
await page.locator('.hq-dock').waitFor({ timeout: 30000 });
await page.waitForTimeout(900);
const build = page.locator('.market-sheet .ms-card', { hasText: '공장 짓기' });
await build.waitFor({ timeout: 10000 });
await build.scrollIntoViewIfNeeded();
// The first company abroad comes with a card that stops the clock and keeps the keys: put it away first.
await page.evaluate(() => {
  window.store.cards = [];
  window.store.notify();
});
await page.waitForTimeout(300);
await page.keyboard.press(speed);
const set = await page.evaluate(() => window.store.speed);
if (String(set) !== speed) throw new Error(`speed is ${set}, not ${speed}`);

// Six seconds of watching: the element replaced, the button moving, the card made inert or disabled.
const watch = await page.evaluate(async () => {
  const pick = () => [...document.querySelectorAll('.market-sheet .ms-card')].find((b) => b.textContent.includes('공장'));
  let el = pick();
  let replaced = 0;
  let moved = 0;
  let inert = 0;
  let disabled = 0;
  let frames = 0;
  let stopped = 0;
  const why = {};
  let last = el?.getBoundingClientRect();
  const day0 = window.store.game.day;
  const t0 = performance.now();
  while (performance.now() - t0 < 6000) {
    await new Promise((r) => requestAnimationFrame(r));
    frames++;
    const st = window.store;
    if (!st.timeRunning) {
      stopped++;
      const key = st.cards.length ? `card:${st.cards[0].type}:${st.cards[0].id ?? ''}` : st.game.desk.length ? `paper:${st.game.desk[0].kind}` : st.pressing ? 'pressing' : st.sheetHolds ? 'sheet' : st.paused ? 'paused' : 'other';
      why[key] = (why[key] ?? 0) + 1;
    }
    const now = pick();
    if (now !== el) {
      replaced++;
      el = now;
    }
    if (!now) continue;
    const r = now.getBoundingClientRect();
    if (last && (Math.abs(r.top - last.top) > 2 || Math.abs(r.left - last.left) > 2)) moved++;
    last = r;
    if (now.closest('[inert]')) inert++;
    if (now.disabled) disabled++;
    // Papers and cards that stop the clock are answered so the run goes on.
    const s = window.store;
    if (s.cards.length) {
      s.cards = [];
      s.notify();
    }
  }
  return { frames, stopped, why, days: window.store.game.day - day0, replaced, moved, inert, disabled };
});
console.log(`while running at ${speed}x for 6 s:`, JSON.stringify(watch));

let built = false;
let presses = 0;
for (let i = 0; i < 8 && !built; i++) {
  presses++;
  const box = await build.boundingBox().catch(() => null);
  if (!box) break;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(hold);
  await page.mouse.up();
  await page.waitForTimeout(250);
  built = await page.evaluate((k) => window.store.game.sites.some((x) => x.kind === 'factory' && x.country === k), usa);
}
console.log(`real presses held ${hold} ms: built=${built} after ${presses} press(es)`);

// A press held on a button keeps the clock still: nothing new can come up under the finger.
const lab = page.locator('.market-sheet .ms-card', { hasText: '연구소 짓기' });
const lbox = await lab.boundingBox();
await page.mouse.move(lbox.x + lbox.width / 2, lbox.y + lbox.height / 2);
const before = await page.evaluate(() => window.store.game.day);
await page.mouse.down();
await page.waitForTimeout(1200);
const during = await page.evaluate(() => window.store.game.day);
await page.mouse.up();
await page.waitForTimeout(600);
const after = await page.evaluate(() => window.store.game.day);
console.log(`held 1.2 s at ${speed}x: day ${before} -> ${during} while held, ${after} after letting go`);
// A drag on the map is not a press on a button: time goes on.
const canvas = await page.locator('canvas').boundingBox();
await page.mouse.move(canvas.x + 300, canvas.y + 300);
const d0 = await page.evaluate(() => window.store.game.day);
await page.mouse.down();
await page.mouse.move(canvas.x + 420, canvas.y + 340, { steps: 20 });
await page.waitForTimeout(800);
await page.mouse.up();
const d1 = await page.evaluate(() => window.store.game.day);
console.log(`dragging the map 0.8 s: day ${d0} -> ${d1}`);
console.log('errors:', errors.length ? errors.slice(0, 3).join(' | ') : 'none');
await browser.close();
