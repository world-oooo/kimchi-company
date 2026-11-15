// The notes beside the map: a late save runs a few months so reports, spy results, results and news
// pile up, then a note is opened. Needs the dev server.   node notes-look.mjs [label] [url] [WxH]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? 'notes';
const url = process.argv[3] ?? 'http://localhost:5660/';
const [vw, vh] = (process.argv[4] ?? '1920x945').split('x').map(Number);
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
mkdirSync(out, { recursive: true });
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: vw < 700, hasTouch: vw < 700 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
let n = 0;
const shot = async (name, clip) => {
  const file = join(out, `${label}-${String(++n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file, clip });
  console.log('shot', file);
};
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1800);
// Run four months by hand, answering papers and stopping cards the cheapest way, as a player at 3x would.
const tally = await page.evaluate(async () => {
  const s = window.store;
  const counts = { stops: 0 };
  for (let d = 0; d < 120; d++) {
    window.__stepDay(s.game);
    s.notify();
    await new Promise((r) => requestAnimationFrame(r));
    if (s.cards.length || s.game.desk.length) counts.stops++;
    s.cards.length = 0;
    s.game.desk.length = 0;
  }
  s.paused = true;
  s.notify();
  return { ...counts, notes: s.notes.map((x) => `${x.kind}${x.kind === 'report' ? ':' + x.countries.length : x.kind === 'moments' ? ':' + x.moments.length : ''}`) };
});
console.log(JSON.stringify(tally));
await page.waitForTimeout(800);
await shot('map');
await shot('tray', { x: Math.max(0, vw - 560), y: 0, width: Math.min(560, vw), height: Math.min(vh, 760) });
// On a phone the notes are folded into one line: unfold them first.
if (await page.locator('.notes-toggle').count()) {
  await page.locator('.notes-toggle').click();
  await page.waitForTimeout(600);
  await shot('unfolded');
}
// Open the newest note.
await page.locator('.note-open').first().click();
await page.waitForTimeout(900);
await shot('opened');
console.log(errors.length ? `errors:\n${errors.slice(0, 6).join('\n')}` : 'no console errors');
await browser.close();
