// Freezes the new UI animations part-way through and screenshots them, to check how they look.
//   node motion.mjs [url]   (dev server: uses window.__store)
// Frames land in ../../shots/kimchi/motion-*.png.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const out = join(here, '..', '..', '..', 'shots', 'kimchi');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(url);
await page.waitForTimeout(400);
// Title screen, frozen part-way through its entrance.
const freeze = (ms) =>
  page.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = ms;
    }
  }, ms);
const thaw = () =>
  page.evaluate(() => {
    for (const a of document.getAnimations()) {
      // Endless ones (the flowing dashes, a pulse) cannot be finished: just let them run again.
      try {
        a.finish();
      } catch {
        a.play();
      }
    }
  });
const shot = (name) => page.screenshot({ path: join(out, `motion-${name}.png`) });

await page.reload();
await page.waitForTimeout(30);
await freeze(520);
await shot('01-title-entrance');
await thaw();

await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const s = window.__store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.game.reportQueue.length = 0;
  s.paused = true;
  s.notify();
});
await page.waitForTimeout(600);
await thaw();

// The dock under the pointer.
const dock = await page.locator('.hq-dock').boundingBox();
await page.mouse.move(dock.x + dock.width * 0.42, dock.y + dock.height / 2);
await page.waitForTimeout(350);
await page.screenshot({ path: join(out, 'motion-02-dock-magnify.png'), clip: { x: 0, y: dock.y - 70, width: dock.x + dock.width + 40, height: dock.height + 90 } });

// Head office grows out of its dock button.
await page.locator('.hq-dock [data-tab="global"]').click();
await page.waitForTimeout(16);
await freeze(110);
await shot('03-office-launch-early');
await freeze(230);
await shot('04-office-launch-mid');
await thaw();
await page.waitForTimeout(300);
// Switching department: the highlight glides, the boxes rise.
await page.locator('.office-nav > button', { hasText: '재무실' }).click();
await page.waitForTimeout(16);
await freeze(160);
await shot('05-office-tab-switch');
await thaw();
await page.waitForTimeout(300);
// Closing shrinks it back into the dock.
await page.keyboard.press('Escape');
await page.waitForTimeout(16);
await freeze(170);
await shot('06-office-close');
await thaw();
await page.waitForTimeout(500);

// The skill tree ripples out ring by ring.
await page.locator('.hq-dock [data-tab="rnd"]').click();
await page.waitForTimeout(16);
await freeze(330);
await shot('07-skilltree-ripple');
await thaw();
await page.waitForTimeout(300);
await page.keyboard.press('Escape');
await page.waitForTimeout(600);

// A card springs up.
await page.evaluate(() => {
  const s = window.__store;
  s.cards.push({ type: 'moment', id: 'listed', data: { offer: 21000, close: 30500, raised: 900, demand: 640 } });
  s.notify();
});
await page.waitForTimeout(16);
await freeze(200);
await shot('08-card-spring');
await thaw();
await page.waitForTimeout(200);
await page.evaluate(() => window.__store.dismissCard());
await page.waitForTimeout(500);

// A department unlock folds into its dock button.
await page.evaluate(() => {
  const s = window.__store;
  s.cards.push({ type: 'unlock', feature: 'rivals' });
  s.notify();
});
await page.waitForTimeout(700);
await thaw();
await page.evaluate(() => window.__store.dismissCard());
await page.waitForTimeout(16);
await freeze(300);
await shot('09-unlock-to-dock');
await thaw();
await page.waitForTimeout(600);

// The country card slides in, and a toast.
await page.evaluate(() => {
  const s = window.__store;
  const k = s.game.countries.findIndex((c, i) => c.mode === 'branch' && i !== s.game.startCountry);
  s.showCountry(k);
  s.toast('미국 판매법인이 대형마트에 입점했어요', 'good');
});
await page.waitForTimeout(16);
await freeze(200);
await shot('10-sheet-and-toast');
await thaw();

console.log(errors.length ? `errors:\n${errors.join('\n')}` : 'no page errors');
await browser.close();
