// What the dock is made of where a map name shows through it: computed styles up the tree.
//   node dock-probe.mjs [url]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:5660/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
const click = (name) => page.getByRole('button', { name }).first().click();
await click('회사 세우기');
await page.waitForTimeout(400);
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await click('다음');
await page.waitForTimeout(600);
await page.locator('.su-card').nth(1).click();
for (let q = 0; q < 3; q++) {
  await page.waitForTimeout(500);
  await page.locator('.su-card').nth(0).click();
}
await page.waitForTimeout(500);
await click('회사 세우기');
await page.waitForTimeout(2000);
await click('다음');
await page.waitForTimeout(300);
await click('다음');
await page.waitForTimeout(300);
await click('시작하기');
await page.waitForTimeout(900);
await click('확인');
await page.waitForTimeout(4000);
const out = await page.evaluate(() => {
  const el = document.elementFromPoint(95, 895);
  const chain = [];
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const cs = getComputedStyle(e);
    chain.push(`${e.tagName.toLowerCase()}.${[...e.classList].join('.')} op=${cs.opacity} bg=${cs.backgroundImage !== 'none' ? cs.backgroundImage.slice(0, 80) : cs.backgroundColor} filter=${cs.filter} mix=${cs.mixBlendMode} z=${cs.zIndex}`);
  }
  const host = document.querySelector('.map-host');
  const hs = host && getComputedStyle(host);
  return { chain, mapHost: hs && `z=${hs.zIndex} pos=${hs.position}`, hud: getComputedStyle(document.querySelector('.hud')).zIndex, canvases: document.querySelectorAll('canvas').length };
});
console.log(JSON.stringify(out, null, 1));
await page.screenshot({ path: fileURLToPath(new URL('../../../shots/kimchi/ui/dock-probe.png', import.meta.url)), clip: { x: 0, y: 820, width: 660, height: 125 } });
await browser.close();
