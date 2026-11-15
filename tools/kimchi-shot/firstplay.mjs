// A new player's first minutes in real time: what pops up, what the secretary's memos say, how long
// nothing asks for anything, and how the company does. Two players:
//   passive  only closes what pops up (reads each for a few seconds)
//   tips     also does what each memo says, the way a first-timer would
// node firstplay.mjs <passive|tips> [seconds at 1x] [seconds at 2x] [WxH]
// Writes shots/kimchi/ui/first-<policy>-*.png and first-<policy>.json (a timeline).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const policy = process.argv[2] ?? 'passive';
const slow = Number(process.argv[3] ?? 60);
const fast = Number(process.argv[4] ?? 120);
const [vw, vh] = (process.argv[5] ?? '1920x945').split('x').map(Number);
const out = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, isMobile: vw <= 700, hasTouch: vw <= 700 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const wait = (ms) => page.waitForTimeout(ms);
const click = (name) => page.getByRole('button', { name, exact: false }).first().click();
let shots = 0;
const shot = async (name) => {
  const file = join(out, `first-${policy}-${String(++shots).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  return file;
};

// ------------------------------------------------------------ setup, timed as a reader would go
const t0 = Date.now();
const log = [];
const note = (what, extra = {}) => log.push({ t: Math.round((Date.now() - t0) / 100) / 10, what, ...extra });
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await wait(800);
note('title');
await click('회사 세우기');
await wait(600);
await page.locator('input[aria-label="회사 이름"]').fill('김치왕');
await click('다음');
await wait(700);
const setupText = [];
for (let step = 0; step < 4; step++) {
  setupText.push(await page.locator('.su-body').innerText().catch(() => ''));
  await page.locator('.su-card').nth(step === 0 ? 1 : 0).click();
  await wait(700);
}
setupText.push(await page.locator('.su-body').innerText().catch(() => ''));
note('setup done', { chars: setupText.join('').length });
await click('회사 세우기');
await wait(2200);
// The briefing: count its pages and words.
const brief = [];
for (let i = 0; i < 6; i++) {
  const text = await page.locator('.brief-card .moment-text').innerText().catch(() => '');
  if (!text) break;
  brief.push(text);
  const last = await page.getByRole('button', { name: '시작하기' }).count();
  await click(last ? '시작하기' : '다음');
  await wait(900);
}
note('briefing read', { pages: brief.length, chars: brief.join('').length });
await shot('start');

// ------------------------------------------------------------ the first minutes
const seen = { tips: [], cards: [], papers: [], toasts: [], notes: 0 };
let since = { card: 0, paper: 0, tip: 0, report: 0 };
let idle = 0;
let lastKey = '';
let speedSet = 1;
const state = () =>
  page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    const card = s.cards[0];
    return {
      day: g.day,
      cash: Math.round(g.cash),
      rp: g.rp,
      coins: g.coins.length,
      card: card ? (card.type === 'moment' ? `moment:${card.id}` : card.type === 'event' ? `event:${card.card.kind}` : card.type === 'unlock' ? `unlock:${card.feature}` : card.type) : null,
      paper: g.desk.length ? g.desk[0].kind : null,
      report: s.reading,
      panel: s.panel,
      paused: s.paused,
      tip: document.querySelector('.tip p')?.textContent ?? null,
      toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent),
      notes: s.notes.length,
      inbox: g.inbox.length,
      locked: document.querySelectorAll('.hq-dock button.locked').length,
      active: g.totals.active,
      customers: Math.round(g.totals.i + g.totals.d),
      status: g.status,
    };
  });
/** What the memo asks, done the way a first-timer would. */
const follow = async (tip) =>
  page.evaluate(async (tip) => {
    const s = window.store;
    const g = s.game;
    const { affordable } = await import('/src/sim/skills.ts');
    const done = [];
    if (tip.includes('동전')) {
      if (g.coins.length) {
        s.harvestAll();
        done.push('harvest');
      }
    }
    if (tip.includes('스킬') && affordable(g).length) {
      const id = affordable(g)[0];
      s.dispatch({ type: 'skill', id: typeof id === 'string' ? id : id.id });
      done.push(`skill`);
    }
    if (tip.includes('정보원')) {
      const k = g.countries.findIndex((c, i) => !c.intel && c.mode === 'none' && i !== g.startCountry && !g.informants.some((x) => x.country === i));
      if (k >= 0 && s.dispatch({ type: 'informant', country: k, level: 1 })) done.push(`informant ${k}`);
      const j = g.countries.findIndex((c, i) => c.mode === 'none' && i !== g.startCountry && i !== k);
      if (j >= 0 && s.dispatch({ type: 'enter', country: j, mode: 'importer' })) done.push(`importer ${j}`);
    }
    if (tip.includes('본부장을 영입')) {
      if (g.people.candidates.length && s.dispatch({ type: 'hire', candidate: 0 })) done.push('hire');
    }
    if (tip.includes('결재함')) {
      const p = g.inbox[0];
      if (p && s.dispatch({ type: 'approve', id: p.id })) done.push('approve');
    }
    if (tip.includes('증설')) {
      const k = g.countries.findIndex((c) => c.mode !== 'none' && c.mode !== 'license' && c.fill < 0.92);
      const site = g.sites.find((x) => x.kind === 'factory');
      if (site && s.dispatch({ type: 'expand', country: site.country })) done.push('expand');
      else if (k >= 0) done.push('expand failed');
    }
    if (tip.includes('연구소를 지으면')) {
      if (s.dispatch({ type: 'build', kind: 'lab', country: g.startCountry })) done.push('lab');
    }
    s.notify();
    return done;
  }, tip);

const total = slow + fast;
let shotAt = 0;
// Seconds on the map from here on.
const tMap = Date.now();
while ((Date.now() - tMap) / 1000 < total) {
  const now = (Date.now() - tMap) / 1000;
  const st = await state();
  if (st.status !== 'playing') {
    note('game over', { status: st.status });
    break;
  }
  if (speedSet === 1 && now > slow) {
    await page.evaluate(() => window.store.setSpeed(2));
    speedSet = 2;
    note('speed 2');
  }
  // What changed.
  const key = `${st.card}|${st.paper}|${st.tip}|${st.report}`;
  if (st.card && !seen.cards.includes(st.card)) seen.cards.push(st.card);
  if (st.paper && !seen.papers.includes(st.paper)) seen.papers.push(st.paper);
  if (st.tip && !seen.tips.includes(st.tip)) {
    seen.tips.push(st.tip);
    note('tip', { day: st.day, text: st.tip.slice(0, 60) });
  }
  for (const t of st.toasts) if (!seen.toasts.includes(t)) seen.toasts.push(t);
  if (key !== lastKey) {
    if (st.card) note('card', { day: st.day, card: st.card });
    if (st.paper) note('paper', { day: st.day, paper: st.paper });
    lastKey = key;
    since = { card: st.card ? now : 0, paper: st.paper ? now : 0, tip: st.tip ? now : 0, report: st.report !== null ? now : 0 };
    if ((st.card || st.paper) && shotAt < 8) {
      shotAt++;
      await shot(st.card ? st.card.replace(/[:]/g, '-') : `paper-${st.paper}`);
    }
  }
  // Read for a moment, then answer the way a first-timer would.
  let acted = false;
  if (st.card && now - since.card > 2.5) {
    await page.locator('.moment-ok').first().click({ timeout: 2000 }).catch(() => {});
    acted = true;
  } else if (st.paper && now - since.paper > 3.5) {
    const n = await page.locator('.paper-option:not([disabled])').count();
    if (n) await page.locator('.paper-option:not([disabled])').nth(n - 1).click({ timeout: 2000 }).catch(() => {});
    await wait(1200);
    acted = true;
  } else if (st.report !== null && now - since.report > 3) {
    await page.evaluate(() => window.store.closeReport());
    acted = true;
  } else if (st.tip && now - since.tip > 4) {
    if (policy === 'tips') {
      const done = await follow(st.tip);
      if (done.length) note('did', { day: st.day, done });
    }
    await page.locator('.tip-ok').click({ timeout: 2000 }).catch(() => {});
    acted = true;
  }
  if (st.paused && !st.card && !st.paper && st.report === null && !st.panel) {
    await page.evaluate(() => window.store.togglePause());
    note('unpaused', { day: st.day });
  }
  if (!acted && !st.card && !st.paper && !st.tip && st.report === null) idle += 0.5;
  if (Math.floor(now / 30) > Math.floor((now - 0.5) / 30)) {
    note('status', { day: st.day, cash: st.cash, rp: st.rp, coins: st.coins, active: st.active, customers: st.customers, notes: st.notes, inbox: st.inbox, locked: st.locked });
    await shot(`t${Math.round(now)}`);
  }
  await wait(500);
}
const end = await state();
note('end', end);
const summary = {
  policy,
  realSeconds: Math.round((Date.now() - t0) / 1000),
  idleSeconds: idle,
  briefingPages: brief.length,
  briefingChars: brief.join('').length,
  setupChars: setupText.join('').length,
  tips: seen.tips,
  cards: seen.cards,
  papers: seen.papers,
  toasts: seen.toasts.length,
  end,
  errors: errors.slice(0, 5),
};
writeFileSync(join(out, `first-${policy}.json`), JSON.stringify({ summary, log }, null, 1));
console.log(JSON.stringify(summary, null, 1));
await browser.close();
