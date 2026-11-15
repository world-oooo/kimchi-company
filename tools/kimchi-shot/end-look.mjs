// The result screen at the end of a game: loads a late save, lets the bot-free company run to the goal
// with the dev hooks, and photographs the end. Needs the dev server.   node end-look.mjs [save] [url]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'late';
const url = process.argv[3] ?? 'http://localhost:5660/';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', `${name}.json`), 'utf8');

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1500);
// Run the company forward a few months, then end the game with the goal met and show the result.
const day = await page.evaluate(() => {
  const s = window.store;
  for (let i = 0; i < 120 && s.game.status === 'playing'; i++) {
    window.__stepDay(s.game);
    s.game.reportQueue.length = 0;
  }
  // A company nobody runs does not reach the goal on its own: call the game won here to see the screen.
  if (s.game.status === 'playing') {
    s.game.status = 'ended';
    s.game.end = { won: true, reason: 'goal', day: s.game.day, stars: 3, score: 1234 };
  }
  s.finishGame();
  s.notify();
  return { day: s.game.day, status: s.game.status, end: s.game.end, race: s.game.race };
});
console.log(JSON.stringify(day));
await page.waitForTimeout(1500);
await page.screenshot({ path: join(out, `end-${name}.png`) });
console.log('shot', join(out, `end-${name}.png`));
const text = await page.evaluate(() => document.querySelector('.end-race')?.textContent ?? '(no race line)');
console.log(text);
if (errors.length) console.log('errors:', errors.slice(0, 5));
await browser.close();
