// Papers with odds, number chips and term underlines; the glossary sheet.  node paper-look.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: /이어하기/ }).click();
await page.waitForFunction(() => window.store.screen === 'play');
await page.waitForTimeout(1000);
for (const [kind, data] of [['wage', { demand: 6 }], ['termsheet', { round: 'B', investor: '한강벤처스', amount: 120, pre: 900, seat: 1, haggled: 0 }]]) {
  await page.evaluate(([k, d]) => { const s = window.store; s.cards.length = 0; s.game.desk.length = 0; s.game.desk.push({ id: 70000 + k.length, kind: k, day: s.game.day, data: d }); s.notify(); }, [kind, data]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(out, `paper-${kind}.png`) });
}
// Hover a term in the paper body.
const term = page.locator('.paper-body .term').first();
if (await term.count()) { await term.hover(); await page.waitForTimeout(700); await page.screenshot({ path: join(out, 'paper-term-hover.png') }); }
await page.evaluate(() => { window.store.game.desk.length = 0; window.store.notify(); });
await page.waitForTimeout(500);
await page.evaluate(() => window.store.setPanel('settings'));
await page.waitForTimeout(700);
await page.getByRole('button', { name: '용어 사전' }).click();
await page.waitForTimeout(400);
await page.locator('.term-link').first().click();
await page.waitForTimeout(700);
await page.screenshot({ path: join(out, 'glossary.png') });
console.log(JSON.stringify({ errors, terms: await page.evaluate(() => document.querySelectorAll('.glossary > div').length) }));
await browser.close();
