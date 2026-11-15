// The windows that stop the game: a paper on the desk, an informant's report and a market sheet,
// photographed from a saved company. Needs the dev server.   node popups.mjs [save]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'mid';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', `${name}.json`), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5660/');
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1500);
const shotNow = async (n) => {
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(out, `popup-${n}.png`) });
  console.log('shot', n);
};
// Step the company until something of each kind turns up, then let the screen show it.
const until = (kind) =>
  page.evaluate((kind) => {
    const s = window.store;
    for (let i = 0; i < 400; i++) {
      window.__stepDay(s.game);
      if (kind === 'doc' && s.game.desk.length) break;
      if (kind === 'report' && s.game.reportQueue.length && !s.game.desk.length) break;
    }
    s.notify();
    return { day: s.game.day, desk: s.game.desk.map((d) => d.kind), reports: s.game.reportQueue.length };
  }, kind);
console.log(JSON.stringify(await until('doc')));
await shotNow('paper');
// Answer it the cheapest way and wait for a report.
await page.evaluate(() => {
  const options = [...document.querySelectorAll('.docsheet .paper-option:not(:disabled)')];
  options[options.length - 1]?.click();
});
await page.waitForTimeout(600);
await page.evaluate(() => {
  const s = window.store;
  s.game.desk.length = 0;
  s.cards.length = 0;
  s.notify();
});
// An informant to a big market, so a report is due.
await page.evaluate(() => {
  const s = window.store;
  const k = s.game.countries.findIndex((c, i) => !c.intel && c.mode === 'none' && i !== s.game.startCountry);
  s.dispatch({ type: 'informant', country: k, level: 1 });
});
console.log(JSON.stringify(await until('report')));
await shotNow('report');
console.log(errors.length ? errors.slice(0, 4) : 'no page errors');
await browser.close();
