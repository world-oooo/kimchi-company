// Records the computed style of every element (and its ::before and ::after) on many screens, so a CSS
// clean-up can be checked to change nothing.   node css-compare.mjs <out.json>   then   node css-compare.mjs --diff a.json b.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

/** Each section (the element, ::before, ::after) as property -> value. */
function parse(text) {
  const out = {};
  let section = '';
  for (const part of String(text).split(/(\|[BA]\|)/)) {
    if (part === '|B|' || part === '|A|') {
      section = part;
      continue;
    }
    for (const decl of part.split(';')) {
      const i = decl.indexOf(':');
      if (i > 0) out[section + decl.slice(0, i)] = decl.slice(i + 1);
    }
  }
  return out;
}
function same(x, y) {
  if (x === undefined || y === undefined) return false;
  const a = parse(x);
  const b = parse(y);
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

if (process.argv[2] === '--diff') {
  const a = JSON.parse(readFileSync(process.argv[3], 'utf8'));
  const b = JSON.parse(readFileSync(process.argv[4], 'utf8'));
  let diffs = 0;
  for (const state of Object.keys(a)) {
    if (!b[state]) {
      console.log(`missing state ${state}`);
      diffs++;
      continue;
    }
    const keys = new Set([...Object.keys(a[state]), ...Object.keys(b[state])]);
    let n = 0;
    for (const k of keys) {
      // Custom properties come out in no fixed order, so compare property by property.
      if (a[state][k] !== b[state][k] && !same(a[state][k], b[state][k])) {
        if (n < 4) console.log(`${state}  ${k}\n   before ${String(a[state][k]).slice(0, 300)}\n   after  ${String(b[state][k]).slice(0, 300)}`);
        n++;
      }
    }
    if (n) console.log(`${state}: ${n} elements differ`);
    diffs += n;
  }
  console.log(diffs ? `\n${diffs} differences` : `\nno differences in ${Object.keys(a).length} screens`);
  process.exit(diffs ? 1 : 0);
}

const here = dirname(fileURLToPath(import.meta.url));
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'mid.json'), 'utf8');
const out = process.argv[2] ?? join(here, '..', '..', '..', 'shots', 'kimchi', 'ui', 'css-styles.json');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const result = {};
const still = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

async function snap(name) {
  await page.addStyleTag({ content: still });
  await page.waitForTimeout(350);
  result[name] = await page.evaluate(() => {
    const map = {};
    const path = (el) => {
      const parts = [];
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        let i = 0;
        for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) i++;
        parts.unshift(`${e.tagName.toLowerCase()}${i ? ':' + i : ''}`);
      }
      return parts.join('>');
    };
    const dump = (cs) => {
      let s = '';
      for (let i = 0; i < cs.length; i++) {
        const p = cs[i];
        s += `${p}:${cs.getPropertyValue(p)};`;
      }
      return s;
    };
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('canvas')) continue;
      const key = path(el) + (el.className && typeof el.className === 'string' ? ` .${el.className.trim().split(/\s+/).join('.')}` : '');
      const before = getComputedStyle(el, '::before');
      const after = getComputedStyle(el, '::after');
      map[key] = dump(getComputedStyle(el)) + (before.content !== 'none' ? '|B|' + dump(before) : '') + (after.content !== 'none' ? '|A|' + dump(after) : '');
    }
    return map;
  });
}

const reset = async (withSave) => {
  await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
  await page.evaluate((raw) => {
    localStorage.clear();
    if (raw) localStorage.setItem('kimchi-company/save/v5', raw);
  }, withSave ? save : null);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
};
const play = async () => {
  await reset(true);
  await page.evaluate(() => window.store.continueGame());
  await page.waitForFunction(() => window.store.screen === 'play');
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.length = 0;
    s.paused = true;
    s.toasts.length = 0;
    s.notify();
  });
};
const store = (fn, arg) => page.evaluate(fn, arg);
/** Clicks a button by its text from inside the page (no waiting for animations to settle). */
const press = (text) =>
  page.evaluate((t) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === t || x.textContent.trim().startsWith(t));
    if (!b) throw new Error(`no button ${t}`);
    b.click();
  }, text);

// Title and its sheets.
await reset(false);
await snap('title-empty');
await reset(true);
await snap('title-saved');
for (const [name, label] of [['records', '사업 기록'], ['settings', '설정']]) {
  await press(label);
  await page.waitForTimeout(500);
  await snap(`title-${name}`);
  await store(() => document.querySelector('.sheet-back')?.click());
  await page.waitForTimeout(500);
}
await press('회사 세우기');
await page.waitForTimeout(500);
await snap('title-confirm');
await press('새 회사 세우기');
await page.waitForTimeout(400);
await snap('name');
await page.locator('input[aria-label="회사 이름"]').fill('비교');
await press('다음');
await page.waitForTimeout(500);
await snap('setup-0');
for (let i = 1; i <= 4; i++) {
  await store(() => document.querySelector('.su-card').click());
  await page.waitForTimeout(500);
  await snap(`setup-${i}`);
}

// The map.
await play();
await snap('play');
await store(() => window.store.setLens('taste'));
await snap('play-lens');
await store(() => window.store.setLens('share'));
await store(() => window.store.openFind());
await page.keyboard.type('미');
await page.waitForTimeout(300);
await snap('play-find');
await store(() => window.store.closeFind());
await store(() => window.store.showCountry(5));
await page.waitForTimeout(600);
await snap('play-sheet');
await store(() => {
  window.store.selected = -1;
  window.__engine.setSelected(-1);
  window.store.notify();
});

// Cards, papers, report.
const cards = [
  ['brief', { type: 'brief' }],
  ['unlock', { type: 'unlock', feature: 'finance' }],
  ['moment-export', { type: 'moment', id: 'first_export', country: 5 }],
  ['moment-cash', { type: 'moment', id: 'cash_short' }],
];
for (const [name, card] of cards) {
  await store((c) => {
    const s = window.store;
    s.cards.length = 0;
    s.cards.push(c);
    s.notify();
  }, card);
  await page.waitForTimeout(700);
  await snap(`card-${name}`);
}
await store(() => {
  const s = window.store;
  s.cards.length = 0;
  const ev = s.game.events[0];
  if (ev) s.cards.push({ type: 'event', card: ev });
  s.notify();
});
await page.waitForTimeout(700);
await snap('card-event');
for (const [kind, data] of [['wage', { demand: 6 }], ['termsheet', { round: 'B', investor: '한강벤처스', amount: 120, pre: 900, seat: 1, haggled: 0 }]]) {
  await store(([k, d]) => {
    const s = window.store;
    s.cards.length = 0;
    s.game.desk.length = 0;
    s.game.desk.push({ id: 60000 + k.length, kind: k, day: s.game.day, data: d });
    s.notify();
  }, [kind, data]);
  await page.waitForTimeout(700);
  await snap(`paper-${kind}`);
}
await store(() => {
  const s = window.store;
  s.game.desk.length = 0;
  const k = s.game.countries.findIndex((c, i) => i !== s.game.startCountry && c.intel);
  s.openReport(k);
});
await page.waitForTimeout(700);
await snap('report');
await store(() => window.store.closeReport());
await page.waitForTimeout(400);

// Head office, the tree, the menu.
for (const tab of ['home', 'global', 'sales', 'ops', 'rnd', 'people', 'finance', 'stock', 'rivals', 'news']) {
  await store((t) => window.store.openOffice(t), tab);
  await page.waitForTimeout(700);
  await snap(`office-${tab}`);
}
await store(() => window.store.setPanel(null));
await store(() => window.store.openSkills());
await page.waitForTimeout(900);
await snap('skills');
await store(() => window.store.setPanel('settings'));
await page.waitForTimeout(600);
await snap('menu');

// A new tutorial company: goals and the memo.
await reset(false);
await store(async () => {
  const s = window.store;
  s.setSetup({ name: '비교', tutorial: true });
  await s.foundCompany();
  s.cards.length = 0;
  s.paused = true;
  s.notify();
});
await page.waitForTimeout(1500);
await snap('play-new');

// The end, lost.
await store(() => {
  const s = window.store;
  s.paused = false;
  s.game.cash = -5000;
  s.game.finance.brokeDays = 999;
  s.setSpeed(3);
});
await page.waitForFunction(() => window.store.screen === 'end', null, { timeout: 20000 });
await page.waitForTimeout(1200);
await snap('end-lost');

writeFileSync(out, JSON.stringify(result));
console.log(`${Object.keys(result).length} screens, ${Object.values(result).reduce((a, m) => a + Object.keys(m).length, 0)} elements -> ${out}`);
await browser.close();
