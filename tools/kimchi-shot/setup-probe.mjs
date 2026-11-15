// The founder's questions on a given screen: measures what scrolls on the last step and shoots it.
//   node setup-probe.mjs [WxH] [label]
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const [vw, vh] = (process.argv[2] ?? '390x844').split('x').map(Number);
const label = process.argv[3] ?? 'setup-probe';
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] });
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: vw <= 700, hasTouch: vw <= 700 });
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
await page.getByRole('button', { name: '회사 세우기' }).first().click();
await page.waitForTimeout(600);
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await page.getByRole('button', { name: '다음' }).first().click();
await page.waitForTimeout(700);
for (let q = 0; q < 4; q++) {
  await page.locator('.su-card').nth(q % 3).click();
  await page.waitForTimeout(700);
}
const m = await page.evaluate(() => {
  const el = (s) => document.querySelector(s);
  const r = (s) => {
    const e = el(s);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { top: Math.round(b.top), h: Math.round(b.height), scrollTop: e.scrollTop, scrollH: e.scrollHeight, clientH: e.clientHeight };
  };
  const kids = [...el('.setup-screen').children].map((k) => {
    const b = k.getBoundingClientRect();
    const cs = getComputedStyle(k);
    return `${k.tagName}.${k.className} top=${Math.round(b.top)} bottom=${Math.round(b.bottom)} pos=${cs.position} mt=${cs.marginTop} mb=${cs.marginBottom}`;
  });
  return { screen: r('.setup-screen'), back: r('.setup-screen .back'), dots: r('.su-dots'), body: r('.su-body'), html: document.scrollingElement.scrollTop, kids };
});
console.log(JSON.stringify(m));
await page.screenshot({ path: join(out, `${label}-summary.png`) });
await browser.close();
