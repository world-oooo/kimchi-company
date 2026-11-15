// Art pass 2 is for computer screens only. On each screen this records every element's computed style
// with src/ui/art.css on, switches that one stylesheet off in the page, records again and counts the
// elements that changed: at phone width it must be none (and no art image is fetched, no bezel drawn),
// at PC width the art must show.   node art-phone-off.mjs   (dev server on 5660)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const still = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

async function run(label, opts) {
  const page = await browser.newPage(opts);
  const errors = [];
  const art = new Set();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (r.url().includes('/images/ui/')) art.add(r.url().split('/').pop());
  });
  const store = (fn, arg) => page.evaluate(fn, arg);
  const screens = {};

  /** Elements whose computed style (or ::before / ::after) differs between art.css on and off. */
  async function check(name) {
    await page.addStyleTag({ content: still });
    await page.waitForTimeout(400);
    screens[name] = await page.evaluate(() => {
      const sheet = [...document.querySelectorAll('style')].find((s) => (s.dataset.viteDevId ?? '').endsWith('/src/ui/art.css'));
      if (!sheet) return { error: 'art.css not found' };
      const snap = () => {
        const map = new Map();
        const dump = (cs) => {
          let s = '';
          for (let i = 0; i < cs.length; i++) s += `${cs[i]}:${cs.getPropertyValue(cs[i])};`;
          return s;
        };
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('canvas')) continue;
          map.set(el, dump(getComputedStyle(el)) + '|B|' + dump(getComputedStyle(el, '::before')) + '|A|' + dump(getComputedStyle(el, '::after')));
        }
        return map;
      };
      const on = snap();
      sheet.disabled = true;
      const off = snap();
      sheet.disabled = false;
      const changed = [];
      for (const [el, v] of on) if (off.get(el) !== v) changed.push(`${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).join('.')}`);
      return { elements: on.size, changed: changed.length, sample: changed.slice(0, 4), bezels: document.querySelectorAll('.st-bezel').length };
    });
  }

  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate((raw) => {
    localStorage.clear();
    localStorage.setItem('kimchi-company/save/v5', raw);
  }, save);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await check('title');
  await store(() => window.store.continueGame());
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(1500);
  await store(() => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.length = 0;
    s.paused = true;
    s.profile.tipsSeen = [];
    s.notify();
  });
  await page.waitForTimeout(1200);
  await check('hud');
  await page.evaluate(() => document.querySelector('.news-more')?.click());
  await page.waitForTimeout(600);
  await check('news');
  await page.evaluate(() => document.querySelector('.news-more')?.click());
  await store(() => window.store.openSkills());
  await page.waitForTimeout(1600);
  await check('tree');
  await page.evaluate(() => document.querySelector('.st-node')?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await page.waitForTimeout(800);
  await check('tree-pick');
  await store(() => window.store.setPanel(null));
  for (const tab of ['home', 'global', 'people']) {
    await store((t) => window.store.openOffice(t), tab);
    await page.waitForTimeout(1200);
    await check(`office-${tab}`);
  }
  await store(() => window.store.setPanel(null));
  await store(() => {
    const s = window.store;
    s.cards.push({ type: 'unlock', feature: 'finance' });
    s.notify();
  });
  await page.waitForTimeout(1200);
  await check('card');
  await store(() => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.push({ id: 81000, kind: 'wage', day: s.game.day, data: { demand: 6 } });
    s.notify();
  });
  await page.waitForTimeout(1200);
  await check('paper');
  await store(() => {
    const s = window.store;
    s.game.desk.length = 0;
    s.setPanel('settings');
  });
  await page.waitForTimeout(900);
  await check('settings');
  await page.close();
  const changed = Object.values(screens).reduce((n, x) => n + (x.changed ?? 0), 0);
  console.log(`${label}: ${changed} elements change in ${Object.keys(screens).length} screens; art images fetched: ${art.size ? [...art].join(', ') : 'none'}; errors: ${errors.length}`);
  for (const [name, x] of Object.entries(screens)) console.log(`  ${name.padEnd(14)} ${x.error ?? `${String(x.changed).padStart(4)} of ${x.elements}, bezels ${x.bezels}${x.sample.length ? '  e.g. ' + x.sample.join(' ') : ''}`}`);
}

await run('PHONE 390x844', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await run('PC 1920x945', { viewport: { width: 1920, height: 945 } });
await browser.close();
