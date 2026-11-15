// The screens a player sees after losing, and the records on the title.   node lose-look.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
await page.goto('http://localhost:5660/');
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1500);
await page.evaluate(() => {
  const s = window.store;
  const g = s.game;
  s.cards.length = 0;
  g.desk.length = 0;
  g.status = 'ended';
  g.end = { won: false, reason: 'bankrupt', day: g.day, stars: 0, score: 0 };
  s.notify();
});
await page.waitForTimeout(3600);
await page.screenshot({ path: join(out, 'lose-bankrupt.png') });
console.log('buttons', await page.evaluate(() => [...document.querySelectorAll('.end button')].map((b) => b.textContent.trim())));
console.log('text', await page.evaluate(() => document.querySelector('.end-sheet')?.innerText.replace(/\n+/g, ' / ').slice(0, 400)));
await page.getByRole('button', { name: /제목/ }).first().click().catch(() => {});
await page.waitForTimeout(1200);
await page.getByRole('button', { name: '사업 기록' }).click().catch(() => {});
await page.waitForTimeout(900);
await page.screenshot({ path: join(out, 'records.png') });
console.log('records', await page.evaluate(() => document.querySelector('.records')?.innerText.replace(/\n+/g, ' / ')));
await browser.close();
