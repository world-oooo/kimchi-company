// The same company at several window sizes: the map with its HUD, head office, and a market sheet.
// Reports text that spills out of its box. Needs the dev server.   node sizes.mjs [save]
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? 'mid';
const url = 'http://localhost:5660/';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', `${name}.json`), 'utf8');
const SIZES = [
  [1366, 768],
  [1280, 720],
  [390, 844],
];
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
for (const [w, h] of SIZES) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 500, hasTouch: w < 500 });
  await page.goto(url);
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
  }, save);
  await page.reload();
  await page.getByRole('button', { name: '이어하기' }).click();
  await page.waitForTimeout(1500);
  for (let i = 0; i < 12; i++) {
    const more = await page.evaluate(() => {
      const live = (sel) => [...document.querySelectorAll(sel)].filter((x) => !x.closest('.leaving'));
      const ok = live('.moment-ok')[0];
      if (ok) return ok.click() ?? true;
      const options = live('.docsheet .paper-option:not(:disabled)');
      if (options.length) return options[options.length - 1].click() ?? true;
      const report = live('.report-actions .btn.ghost');
      if (report.length) return report[report.length - 1].click() ?? true;
      return false;
    });
    if (!more) break;
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  // Text cut off or spilling: elements whose content is wider than the box, and boxes past the window edge.
  const spill = () =>
    page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) continue;
        const text = (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) ? el.textContent.trim().slice(0, 24) : '';
        if (text && el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') out.push(`잘림: "${text}" (${el.className || el.tagName})`);
        if (text && (r.right > innerWidth + 1 || r.left < -1)) out.push(`화면 밖: "${text}" (${el.className || el.tagName})`);
      }
      return [...new Set(out)].slice(0, 12);
    });
  await page.screenshot({ path: join(out, `size-${w}-map.png`) });
  const mapIssues = await spill();
  await page.keyboard.press('e');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(out, `size-${w}-office.png`) });
  const officeIssues = await spill();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  console.log(`\n${w}×${h}: 지도 ${mapIssues.length}건, 본사 ${officeIssues.length}건`);
  for (const x of [...mapIssues.map((t) => `지도 ${t}`), ...officeIssues.map((t) => `본사 ${t}`)]) console.log('  ', x);
  await page.close();
}
await browser.close();
