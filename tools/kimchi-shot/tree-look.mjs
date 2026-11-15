// Looks at the skill tree's layout: screenshots at a few window sizes, zoomed in and dragged, and a
// list of every name plate, medallion and branch title that overlaps another.
//   node tree-look.mjs [url]
// Needs the dev server (window.store). Screenshots land in ../../shots/kimchi/tree-look-*.png.
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

let n = 0;
const shot = async (name) => {
  const file = join(out, `tree-look-${String(++n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('shot', file);
};
const wait = (ms) => page.waitForTimeout(ms);
const click = (text) => page.getByRole('button', { name: text, exact: false }).first().click();

await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await wait(600);
await click('회사 세우기');
await wait(300);
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await click('다음');
await wait(500);
await page.locator('.su-card').nth(1).click();
await wait(450);
for (let q = 0; q < 3; q++) {
  await page.locator('.su-card').nth(0).click();
  await wait(450);
}
await page.locator('.su-tutorial input').uncheck();
await click('회사 세우기');
await wait(1800);
await click('다음');
await click('다음');
await click('시작하기');
await wait(500);
// A company that has just started: nothing learnt yet.
await page.evaluate(() => {
  window.store.game.rp = 14;
  window.store.notify();
});
await page.locator('#rp-chip').click();
await wait(1600);
await shot('fresh');
await page.keyboard.press('Escape');
await wait(600);
// Half way up the tree, so every state of a medallion shows at once.
await page.evaluate(() => {
  const s = window.store;
  const g = s.game;
  for (const id of ['p_kkakdugi', 'p_geotjeori', 'p_pa', 'p_chonggak', 'label', 'sliced', 'lowsalt', 'starter', 'coldchain', 'haccp', 'scouts', 'insight', 'watch', 'spy', 'creator', 'chef', 'idol', 'p_gat', 'cutting', 'automation']) g.done[id] = true;
  g.rp = 23;
  g.rpFrom = { coins: 140, labs: 46, reports: 22, spies: 61, news: 16, firsts: 11 };
  g.cash += 400;
  g.finance.capital += 400;
  s.notify();
});

/** Every pair of things on the tree that overlap, by name. A node's own parts may touch each other. */
const overlaps = () =>
  page.evaluate(() => {
    const items = [];
    const add = (el, owner, kind) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Medallions are round: use the square inside the circle so diagonal neighbours do not count.
      const shrink = kind === 'disc' ? r.width * 0.15 : 0;
      items.push({ owner, kind, x0: r.left + shrink, y0: r.top + shrink, x1: r.right - shrink, y1: r.bottom - shrink });
    };
    for (const node of document.querySelectorAll('.st-node')) {
      const name = node.querySelector('.st-label')?.textContent ?? '?';
      add(node.querySelector('.st-disc'), name, 'disc');
      add(node.querySelector('.st-label'), name, 'label');
      add(node.querySelector('.st-cost'), name, 'cost');
    }
    for (const t of document.querySelectorAll('.st-branch')) add(t, t.querySelector('.st-branch-name')?.textContent ?? '?', 'title');
    add(document.querySelector('.st-root-disc'), '배추김치', 'disc');
    add(document.querySelector('.st-root b'), '배추김치', 'label');
    const hits = [];
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        if (a.owner === b.owner) continue;
        const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (w > 1 && h > 1) hits.push(`${a.owner}(${a.kind}) × ${b.owner}(${b.kind}) ${Math.round(w)}×${Math.round(h)}`);
      }
    const disc = document.querySelector('.st-node .st-disc').getBoundingClientRect();
    const label = document.querySelector('.st-node .st-label');
    return { hits, medallion: Math.round(disc.width), label: getComputedStyle(label).fontSize, labelOnScreen: Math.round(label.getBoundingClientRect().height) };
  });

const report = async (tag) => {
  const o = await overlaps();
  console.log(`${tag}: medallion ${o.medallion}px on screen, label plate ${o.labelOnScreen}px tall (font ${o.label} on the stage), ${o.hits.length} overlaps`);
  for (const h of o.hits) console.log('   ', h);
};

await page.locator('#rp-chip').click();
await wait(1600);
await shot('1920');
await report('1920×945');

await page.locator('.st-node').filter({ hasText: '이중 스파이' }).first().click();
await wait(300);
await shot('1920-picked');

// Zoom toward the right of the tree with the wheel, then drag it about.
const wrap = await page.locator('.st-wrap').boundingBox();
await page.mouse.move(wrap.x + wrap.width * 0.72, wrap.y + wrap.height * 0.4);
for (let i = 0; i < 4; i++) {
  await page.mouse.wheel(0, -240);
  await wait(60);
}
await wait(1100);
await shot('zoomed');
await page.mouse.move(wrap.x + wrap.width * 0.5, wrap.y + wrap.height * 0.5);
await page.mouse.down();
await page.mouse.move(wrap.x + wrap.width * 0.25, wrap.y + wrap.height * 0.6, { steps: 8 });
await page.mouse.up();
await wait(400);
await shot('dragged');
// "전체 보기" brings the whole tree back.
await page.locator('.st-fit').click();
await wait(1200);
await shot('fit-again');

for (const [w, h] of [
  [1600, 900],
  [1366, 700],
]) {
  await page.setViewportSize({ width: w, height: h });
  await wait(700);
  await shot(String(w));
  await report(`${w}×${h}`);
}

// Picking a skill from the card's list glides the camera to it.
await page.setViewportSize({ width: 1920, height: 945 });
await wait(500);
await page.locator('.st-back').click().catch(() => {});
await wait(300);
const ready = page.locator('.st-ready button').first();
if (await ready.count()) {
  await ready.click();
  await wait(1200);
  await shot('focus-from-list');
}

// What a machine without a graphics card gets (engine.ts adds .lite there).
await page.locator('.st-fit').click();
await page.evaluate(() => document.documentElement.classList.add('lite'));
await wait(1300);
await shot('lite');

if (errors.length) console.log('errors:', errors.slice(0, 8));
await browser.close();
