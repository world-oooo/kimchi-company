// A phone in the hand: pinch, drag and tap on the map, long-press for tooltips, the size of what a
// thumb has to hit and of the text it has to read.   node touch-test.mjs [WxH]
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const [vw, vh] = (process.argv[2] ?? '390x844').split('x').map(Number);
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const context = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await page.goto('http://localhost:5660/');
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(1800);
await page.evaluate(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.paused = true;
  s.notify();
});
await page.waitForTimeout(500);
const cam = () => page.evaluate(() => ({ zoom: +window.__engine.zoom.toFixed(4), x: Math.round(window.__engine.x), y: Math.round(window.__engine.y) }));
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })) });
const results = {};

// Pinch out in the middle of the map.
const cx = vw / 2;
const cy = vh * 0.45;
results.before = await cam();
await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
for (let i = 1; i <= 10; i++) {
  await touch('touchMove', [[cx - 30 - i * 9, cy], [cx + 30 + i * 9, cy]]);
  await page.waitForTimeout(16);
}
await touch('touchEnd', []);
await page.waitForTimeout(700);
results.afterPinch = await cam();
// One finger drag.
await touch('touchStart', [[cx, cy]]);
for (let i = 1; i <= 10; i++) {
  await touch('touchMove', [[cx - i * 12, cy - i * 6]]);
  await page.waitForTimeout(16);
}
await touch('touchEnd', []);
await page.waitForTimeout(900);
results.afterDrag = await cam();
// Double tap: does it zoom (common on map apps)?
const z0 = (await cam()).zoom;
for (let k = 0; k < 2; k++) {
  await touch('touchStart', [[cx, cy]]);
  await touch('touchEnd', []);
  await page.waitForTimeout(90);
}
await page.waitForTimeout(700);
results.doubleTapZooms = (await cam()).zoom !== z0;
// A tap on land picks a country.
await page.evaluate(() => window.__engine.frameWorld());
await page.waitForTimeout(400);
await touch('touchStart', [[vw * 0.55, vh * 0.42]]);
await touch('touchEnd', []);
await page.waitForTimeout(900);
results.tapSelects = await page.evaluate(() => window.store.selected);
await page.screenshot({ path: join(out, 'touch-tap.png') });
await page.evaluate(() => {
  window.store.selected = -1;
  window.__engine.setSelected(-1);
  window.store.notify();
});
await page.waitForTimeout(500);

// Long-press on a counter and a dock button: does any explanation show up?
const longPress = async (selector) => {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) return 'missing';
  const p = [box.x + box.width / 2, box.y + box.height / 2];
  await touch('touchStart', [p]);
  await page.waitForTimeout(900);
  const shown = await page.evaluate(() => {
    const t = document.querySelector('.tooltip, [role="tooltip"]');
    return t ? t.textContent.slice(0, 80) : null;
  });
  await touch('touchEnd', []);
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ panel: window.store.panel, sel: window.store.selected }));
  if (after.panel) await page.evaluate(() => window.store.setPanel(null));
  await page.waitForTimeout(400);
  return { tooltip: shown, opened: after.panel };
};
results.longPressCash = await longPress('.ticker.cash');
results.longPressDockLocked = await longPress('.hq-dock button');
// A plain tap on a counter.
const tapBox = await page.locator('.ticker.stock').boundingBox();
await touch('touchStart', [[tapBox.x + 40, tapBox.y + 10]]);
await touch('touchEnd', []);
await page.waitForTimeout(600);
results.tapStockOpens = await page.evaluate(() => window.store.panel);
await page.evaluate(() => window.store.setPanel(null));
await page.waitForTimeout(500);

// What a thumb has to hit, and what the eye has to read, on the map screen.
const audit = () =>
  page.evaluate(() => {
    const visible = (e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < innerHeight;
    };
    const small = [];
    let buttons = 0;
    for (const b of document.querySelectorAll('button, [role="button"], a, input')) {
      if (!visible(b)) continue;
      buttons++;
      const r = b.getBoundingClientRect();
      if (r.width < 32 || r.height < 32) small.push(`${(b.getAttribute('aria-label') || b.textContent || b.className).trim().slice(0, 14)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    const sizes = {};
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const e = n.parentElement;
      if (!e || !visible(e)) continue;
      const px = Math.round(parseFloat(getComputedStyle(e).fontSize));
      sizes[px] = (sizes[px] || 0) + n.textContent.trim().length;
    }
    return { buttons, under32: small.length, small: small.slice(0, 25), textChars: sizes };
  });
results.mapScreen = await audit();
await page.evaluate(() => window.store.openOffice('home'));
await page.waitForTimeout(1200);
results.officeHome = await audit();
await page.evaluate(() => window.store.openOffice('global'));
await page.waitForTimeout(1000);
results.officeGlobal = await audit();
await page.evaluate(() => window.store.setPanel(null));
await page.waitForTimeout(500);

// The page itself: can a pinch on the HUD zoom the whole page (no user-scalable=no)?
results.viewportMeta = await page.evaluate(() => document.querySelector('meta[name=viewport]')?.content);
results.htmlTouchAction = await page.evaluate(() => getComputedStyle(document.documentElement).touchAction + ' / body ' + getComputedStyle(document.body).touchAction + ' / hud ' + getComputedStyle(document.querySelector('.hud')).touchAction);
// Text selection and the long-press callout on HUD text.
results.userSelect = await page.evaluate(() => getComputedStyle(document.querySelector('.hud')).userSelect + ' / callout ' + (getComputedStyle(document.querySelector('.hud')).webkitTouchCallout ?? 'n/a'));
writeFileSync(join(out, 'touch-test.json'), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
await browser.close();
