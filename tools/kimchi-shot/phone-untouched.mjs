// At phone width the new PC-only pieces must not be on the page at all, and the title keeps its stacked
// menu.   node phone-untouched.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const title = await page.evaluate(() => ({ menuRow: !!document.querySelector('.menu-row'), items: [...document.querySelectorAll('.title-menu > *')].map((e) => e.className) }));
await page.screenshot({ path: join(out, 'phone-title.png') });
// A tutorial company, so the goals would show on a computer.
await page.evaluate(async () => {
  const s = window.store;
  s.setSetup({ name: '폰', tutorial: true });
  await s.foundCompany();
  s.cards.length = 0;
  s.notify();
});
await page.waitForTimeout(1500);
await page.keyboard.press('f');
await page.keyboard.press('l');
await page.waitForTimeout(500);
const play = await page.evaluate(() => ({
  goals: !!document.querySelector('.goals'),
  lens: !!document.querySelector('.lens-bar'),
  findButton: !!document.querySelector('.news-find'),
  findBox: !!document.querySelector('.find'),
  goalsOnPcWouldBe: window.store.game.tutorial,
}));
await page.screenshot({ path: join(out, 'phone-play.png') });
console.log(JSON.stringify({ title, play }, null, 1));
await browser.close();
