// The founding pages at laptop sizes: the last page (with 세부 설정 shut or open) must let the player
// reach and press 회사 세우기, by scrolling when it does not fit.
//   node setup-fit.mjs [url] [outdir]     against the dev server by default
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const url = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5660/';
const out = process.argv.find((a, i) => i > 1 && !a.startsWith('http')) ?? join(process.cwd(), '..', '..', '..', 'shots', 'kimchi', 'setup-fit');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] });
const results = [];
for (const [w, h] of [[1000, 531], [1280, 720], [1366, 768], [1600, 900], [1920, 1080]]) {
  for (const open of [false, true]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '회사 세우기' }).first().click();
    await page.locator('input[aria-label="회사 이름"]').fill('맞춤');
    await page.getByRole('button', { name: '다음' }).click();
    for (let i = 0; i < 4; i++) {
      await page.locator('.su-card').first().click();
      await page.waitForTimeout(300);
    }
    if (open) await page.locator('.su-custom button.link', { hasText: '바꾸기' }).click();
    await page.waitForTimeout(400);
    const found = page.locator('.su-actions .btn.primary');
    // Only what a player can do: the mouse wheel over the page (a script could scroll a clipped box too).
    await page.mouse.move(w / 2, h / 2);
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(80);
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(out, `${w}x${h}${open ? '-open' : ''}.png`) });
    const box = await found.boundingBox();
    const visible = !!box && box.y >= 0 && box.y + box.height <= h;
    let founded = false;
    if (visible) {
      await found.click({ noWaitAfter: true, trial: false, force: false, timeout: 3000 }).catch(() => {});
      founded = await page.locator('.hq-dock').waitFor({ timeout: 30000 }).then(() => true, () => false);
    }
    results.push({ size: `${w}x${h}`, open, visible, founded });
    await page.close();
  }
}
for (const r of results) console.log(`${r.visible && r.founded ? 'ok  ' : 'FAIL'} ${r.size}${r.open ? ' 세부 설정 열림' : ''}: 버튼 보임 ${r.visible}, 회사 세움 ${r.founded}`);
console.log(`pictures: ${out}`);
await browser.close();
process.exit(results.every((r) => r.visible && r.founded) ? 0 : 1);
