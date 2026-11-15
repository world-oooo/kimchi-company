// The title menu at PC sizes with every item showing: nothing may overlap the note at the bottom.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const [w, h] of [[1366, 768], [1920, 945], [1280, 720]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
    localStorage.setItem('kimchi-company/shelf/v1', JSON.stringify([{ id: 'x1', kind: 'company', name: '예전회사', day: 300, at: Date.now() }]));
  }, save);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const fit = await page.evaluate(() => {
    const menu = document.querySelector('.title-menu').getBoundingClientRect();
    const note = document.querySelector('.title-note').getBoundingClientRect();
    const logo = document.querySelector('.logo').getBoundingClientRect();
    return { menuBottom: Math.round(menu.bottom), noteTop: Math.round(note.top), logoTop: Math.round(logo.top), overlap: menu.bottom > note.top };
  });
  console.log(w, h, JSON.stringify(fit));
  await page.screenshot({ path: join(out, `title-fit-${w}.png`) });
  await page.close();
}
await browser.close();
