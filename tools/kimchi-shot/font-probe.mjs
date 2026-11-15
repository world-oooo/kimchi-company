// Which face the title and the setup heading really use in a version.   node font-probe.mjs <url>
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 } });
await page.goto(process.argv[2], { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
console.log(JSON.stringify(await page.evaluate(async () => {
  await document.fonts.ready;
  const h = document.querySelector('.title h1, h1');
  const cs = h && getComputedStyle(h);
  const faces = [...document.fonts].filter((f) => /Black Han|Noto Serif|IBM Plex|Pretendard/i.test(f.family));
  const fam = {};
  for (const f of faces) fam[`${f.family} ${f.weight}`] = (fam[`${f.family} ${f.weight}`] ?? '') + f.status[0];
  return { text: h?.textContent.trim().slice(0, 12), family: cs?.fontFamily, weight: cs?.fontWeight, check: document.fonts.check(`80px ${cs?.fontFamily}`), faces: Object.fromEntries(Object.entries(fam).map(([k, v]) => [k, v.length + ':' + [...new Set(v)].join('')])) };
}), null, 1));
await browser.close();
