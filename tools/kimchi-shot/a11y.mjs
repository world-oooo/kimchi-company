// Without a mouse, and with other eyes: can the game be started and played from the keyboard, where
// does Tab go, do cards take the focus, which buttons have no name, and how the map's colours look to
// colour-blind players.   node a11y.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const late = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const r = {};
const focused = () =>
  page.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return 'body';
    const cs = getComputedStyle(e);
    const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 ? 'outline' : cs.boxShadow !== 'none' ? 'shadow?' : 'NONE';
    const name = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || e.className).trim().replace(/\s+/g, ' ').slice(0, 18);
    return `${e.tagName.toLowerCase()}:${name}[${ring}]`;
  });
const tabs = async (n) => {
  const seq = [];
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    seq.push(await focused());
  }
  return seq;
};

// ------------------------------------------------------------ title and setup by keyboard only
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
r.titleTabs = await tabs(6);
// Start: Tab to the first menu button and press Enter.
await page.keyboard.press('Shift+Tab');
const keyTrail = [];
const pressUntil = async (label, key = 'Enter', max = 25) => {
  for (let i = 0; i < max; i++) {
    const f = await focused();
    if (f.includes(label)) {
      await page.keyboard.press(key);
      keyTrail.push(`${label} after ${i} tabs`);
      return true;
    }
    await page.keyboard.press('Tab');
  }
  keyTrail.push(`${label} NOT REACHED`);
  return false;
};
await page.evaluate(() => document.activeElement?.blur());
await pressUntil('회사 세우기');
await page.waitForTimeout(700);
r.nameFocusedOnOpen = await focused();
await page.keyboard.type('키보드');
await pressUntil('다음');
await page.waitForTimeout(800);
// Difficulty and three questions: each is a card to choose.
for (let step = 0; step < 4; step++) {
  const f0 = await focused();
  let ok = false;
  for (let i = 0; i < 20 && !ok; i++) {
    const isCard = await page.evaluate(() => document.activeElement?.classList.contains('su-card'));
    if (isCard) {
      await page.keyboard.press('Enter');
      ok = true;
      keyTrail.push(`setup step ${step} card after ${i} tabs (focus was ${f0})`);
    } else await page.keyboard.press('Tab');
  }
  if (!ok) keyTrail.push(`setup step ${step}: no card reachable`);
  await page.waitForTimeout(800);
}
await pressUntil('회사 세우기');
await page.waitForTimeout(2200);
r.briefFocus = await focused();
for (let i = 0; i < 3; i++) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
}
r.afterBriefFocus = await focused();
r.cardOpen = await page.evaluate(() => window.store.cards.map((c) => c.type));
await page.keyboard.press('Enter');
await page.waitForTimeout(1200);
r.onMap = await page.evaluate(() => ({ screen: window.store.screen, cards: window.store.cards.length, day: window.store.game?.day }));
r.keyTrail = keyTrail;

// ------------------------------------------------------------ in the game
r.mapTabs = await tabs(30);
// Shortcuts.
const st = () => page.evaluate(() => ({ paused: window.store.paused, speed: window.store.speed, panel: window.store.panel }));
await page.evaluate(() => document.activeElement?.blur());
r.keys = {};
await page.keyboard.press('Space');
r.keys.space = await st();
await page.keyboard.press('3');
r.keys.three = await st();
await page.keyboard.press('k');
await page.waitForTimeout(600);
r.keys.k = await st();
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
await page.keyboard.press('e');
await page.waitForTimeout(800);
r.keys.e = await st();
r.officeTabs = await tabs(12);
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
r.keys.escClosesOffice = await st();
// A card that stops the clock: does it take the focus and keep it?
await page.evaluate(() => {
  const s = window.store;
  s.cards.push({ type: 'moment', id: 'spy_ok', data: { rival: 1, points: 31, deep: 1 } });
  s.notify();
});
await page.waitForTimeout(900);
r.cardFocus = await focused();
r.cardTabs = await tabs(6);
// Buttons nobody can name.
r.unnamed = await page.evaluate(() =>
  [...document.querySelectorAll('button')]
    .filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim() || b.getAttribute('title')))
    .map((b) => b.className || b.parentElement?.className)
    .slice(0, 10),
);
r.liveRegions = await page.evaluate(() => [...document.querySelectorAll('[aria-live],[role=status],[role=alert]')].map((e) => `${e.className}:${e.getAttribute('aria-live') || e.getAttribute('role')}`));
r.mapKeyboard = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  return { tabindex: c?.getAttribute('tabindex'), role: c?.getAttribute('role'), label: c?.getAttribute('aria-label') };
});
r.reducedMotionRules = await page.evaluate(() => {
  let n = 0;
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) if (rule.conditionText?.includes('prefers-reduced-motion')) n++;
    } catch {}
  }
  return n;
});
await browser.close();

// ------------------------------------------------------------ colour-blind eyes on the map
const b2 = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const c2 = await b2.newContext({ viewport: { width: 1920, height: 945 }, deviceScaleFactor: 1 });
const p2 = await c2.newPage();
const cdp = await c2.newCDPSession(p2);
await p2.goto('http://localhost:5660/');
await p2.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, late);
await p2.reload({ waitUntil: 'networkidle' });
await p2.getByRole('button', { name: '이어하기' }).click();
await p2.waitForTimeout(1800);
await p2.evaluate(() => {
  const s = window.store;
  s.cards.length = 0;
  s.game.desk.length = 0;
  s.paused = true;
  s.notify();
  window.__engine.focusCountry(s.game.startCountry, 2.2);
});
await p2.waitForTimeout(1500);
const files = [];
for (const type of ['none', 'deuteranopia', 'protanopia', 'tritanopia', 'achromatopsia']) {
  await cdp.send('Emulation.setEmulatedVisionDeficiency', { type });
  await p2.waitForTimeout(500);
  const f = join(out, `vision-${type}.png`);
  await p2.screenshot({ path: f, clip: { x: 300, y: 120, width: 960, height: 560 } });
  files.push(f);
}
r.visionShots = files;
await b2.close();
writeFileSync(join(out, 'a11y.json'), JSON.stringify(r, null, 1));
console.log(JSON.stringify(r, null, 1));
