// Why the HUD might not show on a build: walks the first minutes of a new company and reports the
// HUD's computed visibility.   node live-debug.mjs [url]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'https://kimchi-company.vercel.app/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const logs = [];
page.on('pageerror', (e) => logs.push('pageerror ' + e.message));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && logs.push(m.type() + ' ' + m.text()));
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const click = (name) => page.getByRole('button', { name }).first().click();
await click('회사 세우기');
await page.waitForTimeout(500);
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await click('다음');
await page.waitForTimeout(700);
await page.locator('.su-card').nth(1).click();
for (let q = 0; q < 3; q++) {
  await page.waitForTimeout(600);
  await page.locator('.su-card').nth(0).click();
}
await page.waitForTimeout(600);
await click('회사 세우기');
await page.waitForTimeout(2200);
const probe = (tag) =>
  page.evaluate((tag) => {
    const q = (s) => document.querySelector(s);
    const info = (s) => {
      const el = q(s);
      if (!el) return `${s}: none`;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return `${s}: op=${cs.opacity} vis=${cs.visibility} disp=${cs.display} anim=${cs.animationName}/${cs.animationPlayState} rect=${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}x${Math.round(r.height)} anims=${el.getAnimations().map((a) => a.playState + ':' + a.currentTime?.toFixed?.(0)).join(',')}`;
    };
    return [tag, info('.hud'), info('.news-bar'), info('.time-box'), info('.world-strip'), info('.card-layer'), 'cards=' + document.querySelectorAll('.moment').length].join('\n  ');
  }, tag);
console.log(await probe('brief shown'));
await click('다음');
await page.waitForTimeout(400);
await click('다음');
await page.waitForTimeout(400);
await click('시작하기');
await page.waitForTimeout(1200);
console.log(await probe('unlock shown'));
await click('확인');
await page.waitForTimeout(4000);
console.log(await probe('4 s after the unlock card'));
await page.screenshot({ path: fileURLToPath(new URL('../../../shots/kimchi/ui/live-03-debug.png', import.meta.url)) });
console.log(logs.length ? logs.slice(0, 10).join('\n') : 'no errors or warnings');
await browser.close();
