// The replay pieces at PC size: setup (scenarios, 아주 매운맛), today's challenge, a lost game's end screen
// with its reasons and result picture, and the records.   node replay-look.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const r = {};
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.screenshot({ path: join(out, 'replay-title.png') });

// Setup: name, difficulty, three answers, summary.
await page.getByRole('button', { name: '회사 세우기' }).click();
await page.locator('input[aria-label="회사 이름"]').fill('시험회사');
await page.getByRole('button', { name: '다음' }).click();
await page.waitForTimeout(700);
await page.screenshot({ path: join(out, 'replay-heat.png') });
for (let q = 0; q < 4; q++) {
  await page.locator('.su-card').nth(1).click();
  await page.waitForTimeout(500);
}
await page.waitForTimeout(500);
await page.getByRole('radio', { name: '일본 교두보' }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: join(out, 'replay-summary.png'), fullPage: true });
r.lockedRivals = await page.getByRole('radio', { name: /경쟁사의 공세/ }).isDisabled();
await page.getByRole('button', { name: '회사 세우기' }).click();
await page.waitForFunction(() => window.store.screen === 'play');
await page.waitForTimeout(1500);
r.bridgehead = await page.evaluate(() => {
  const g = window.store.game;
  const jpn = g.countries.findIndex((c, k) => k !== g.startCountry && c.mode !== 'none');
  return { scenario: g.scenario, abroad: jpn, cards: window.store.cards.map((c) => c.type + ':' + (c.id ?? c.feature ?? '')) };
});

// A lost game: run the company out of money.
await page.evaluate(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.game.cash = -5000;
  s.game.finance.brokeDays = 999;
  s.setSpeed(3);
});
await page.waitForFunction(() => window.store.screen === 'end', null, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(1500);
await page.screenshot({ path: join(out, 'replay-end-lost.png'), fullPage: true });
r.end = await page.evaluate(() => ({ screen: window.store.screen, why: document.querySelector('.end-why')?.innerText ?? null }));
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), page.getByRole('button', { name: '결과 이미지 저장' }).click()]);
if (dl) {
  const path = join(out, 'replay-card.png');
  await dl.saveAs(path);
  r.card = dl.suggestedFilename();
}

// Records.
await page.getByRole('button', { name: '제목으로' }).click();
await page.waitForTimeout(800);
await page.getByRole('button', { name: '사업 기록' }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: join(out, 'replay-records.png') });
r.records = await page.evaluate(() => document.querySelector('.records')?.innerText.slice(0, 300));
await page.keyboard.press('Escape');
await page.locator('.sheet-back').click({ position: { x: 5, y: 5 } }).catch(() => {});
await page.waitForTimeout(600);

// Today's challenge.
await page.getByRole('button', { name: /오늘의 도전/ }).click();
await page.waitForTimeout(500);
r.dailyConfirm = await page.evaluate(() => document.querySelector('.sheet.confirm h2')?.textContent ?? null);
if (r.dailyConfirm) await page.getByRole('button', { name: '새 회사 세우기' }).click();
await page.waitForTimeout(500);
await page.locator('input[aria-label="회사 이름"]').fill('도전회사');
await page.getByRole('button', { name: '다음' }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: join(out, 'replay-daily.png') });
await page.getByRole('button', { name: '도전하기' }).click();
await page.waitForFunction(() => window.store.screen === 'play');
await page.waitForTimeout(800);
r.daily = await page.evaluate(() => ({ daily: window.store.game.daily, scenario: window.store.game.scenario, tutorial: window.store.game.tutorial, origin: window.store.game.origin }));
r.errors = errors;
writeFileSync(join(out, 'replay-look.json'), JSON.stringify(r, null, 1));
console.log(JSON.stringify(r, null, 1));
await browser.close();
