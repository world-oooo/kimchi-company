// Plays the competition as a player would, in the real game: a company the balance bot ran to day 420 is
// continued, time runs at the fastest speed, and every offensive a rival announces on its own is met the
// way a player meets it: its note beside the map is pressed, the competition room opens on it, and an
// answer button is pressed there. The executives' drafts are signed and papers get their last answer, so
// the company keeps growing without a player making those calls. Measures what the player saw: offensives
// heard of, notes, answers, first place changing hands, and the price the competition takes.
//   npx tsx tools/kimchi-sweep/late-save.ts 420 node_modules/.perf/compete-mid.json   (once)
//   node compete-play.mjs [seconds] [outdir]     against the dev server (npm run dev)
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const seconds = Number(process.argv[2] ?? 150);
const out = process.argv[3] ?? join(process.cwd(), '..', '..', '..', 'shots', 'kimchi', 'compete-play');
mkdirSync(out, { recursive: true });
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'compete-mid.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) });

await page.goto('http://localhost:5660/', { waitUntil: 'domcontentloaded' });
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: '이어하기' }).click();
await page.locator('.hq-dock').waitFor({ timeout: 60000 });
await page.waitForTimeout(800);

const state = () =>
  page.evaluate(() => {
    const s = window.store;
    const g = s.game;
    const all = g.countries.reduce((a, c) => a + c.last.revenue, 0);
    // The price the competition takes, weighted by where we sell (PRICE.rivalry times the rivals' share of buyers).
    const squeeze = all > 0 ? g.countries.reduce((a, c) => a + (c.last.revenue * 0.25 * c.c) / Math.max(1, c.i + c.d + c.c), 0) / all : 0;
    return {
      day: g.day,
      status: g.status,
      rank: g.race?.rank ?? 0,
      firsts: g.race?.firsts ?? 0,
      losses: g.race?.losses ?? 0,
      desk: g.desk.length,
      cards: s.cards.length,
      reading: s.reading !== null || g.reportQueue.length > 0,
      panel: s.panel,
      offensives: (g.offensives ?? []).map((o) => ({ id: o.id, kind: o.kind, rival: g.rivals[o.rival]?.name, country: o.country, seen: o.seen, start: o.start, end: o.end, counter: o.counter ?? null, power: o.power, lost: o.lost, defected: o.defected ?? 0 })),
      notes: s.notes.map((n) => n.kind),
      treasury: g.treasury?.log.length ?? 0,
      deep: Object.values(g.deep ?? {}).reduce((a, b) => a + b, 0),
      squeeze,
      active: g.totals.active,
    };
  });

const start = await state();
const seen = new Map();
const answered = [];
const noteSeen = new Set();
let lastRank = start.rank;
const ranks = [start.rank];
const t0 = Date.now();
await page.evaluate(() => window.store.setSpeed(3));
while ((Date.now() - t0) / 1000 < seconds) {
  const st = await state();
  if (st.status !== 'playing') break;
  for (const o of st.offensives) if (!seen.has(o.id)) seen.set(o.id, { ...o, heardDay: st.day });
  if (st.rank !== lastRank) {
    ranks.push(st.rank);
    lastRank = st.rank;
  }
  for (const k of st.notes) if (k === 'offensive') noteSeen.add(k);
  // Whatever stops the clock that is not about the competition: drafts signed, papers given their last
  // answer, cards and reports closed.
  if (st.desk) {
    const options = page.locator('.paper-option');
    const n = await options.count();
    if (n) await options.nth(n - 1).click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);
    continue;
  }
  if (st.cards || st.reading) {
    await page.evaluate(() => {
      const s = window.store;
      while (s.cards.length) s.dismissCard();
      if (s.reading !== null || s.game.reportQueue.length) s.closeReport();
    });
    continue;
  }
  await page.evaluate(() => {
    const s = window.store;
    for (const p of [...s.game.inbox]) s.dispatch({ type: 'approve', id: p.id });
  });
  // An offensive not answered yet: the player presses its note and answers on the competition page.
  const open = st.offensives.find((o) => !o.counter && o.end > st.day);
  if (open) {
    const note = page.locator('.note', { hasText: open.rival }).filter({ hasText: '공세' }).first();
    if (await note.count()) {
      await note.locator('.note-open').click({ timeout: 3000 }).catch(() => {});
      await page.locator('.offensives').waitFor({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(300);
      if (answered.length === 0) await shot('01-offensive-picked');
      // The court if the points are there, else holding the line, else the strike, else letting it be.
      const card = page.locator('.off-card.picked');
      let pressed = null;
      for (const cls of ['off-patent', 'off-defend', 'off-strike', 'off-ignore']) {
        const b = card.locator(`.short-fix.${cls}`);
        if ((await b.count()) && (await b.isEnabled())) {
          await b.click({ timeout: 3000 });
          pressed = cls.slice(4);
          break;
        }
      }
      await page.waitForTimeout(300);
      const after = (await state()).offensives.find((o) => o.id === open.id);
      answered.push({ id: open.id, kind: open.kind, rival: open.rival, pressed, counter: after?.counter ?? null, day: st.day, start: open.start });
      if (answered.length === 1) await shot('02-offensive-answered');
      await page.evaluate(() => window.store.setPanel(null));
      await page.waitForTimeout(200);
      await page.evaluate(() => window.store.setSpeed(3));
    }
  }
  await page.evaluate(() => {
    if (!window.store.timeRunning && !window.store.paused) window.store.setSpeed(3);
  });
  await page.waitForTimeout(400);
}
const end = await state();
await page.evaluate(() => window.store.openOffice('rivals'));
await page.waitForTimeout(700);
await shot('03-competition-room');
await page.evaluate(() => window.store.setPanel(null));
await page.waitForTimeout(400);
await shot('04-map-notes');

const offensives = [...seen.values()];
const heard = offensives.filter((o) => o.seen >= start.day);
const finalOf = new Map(end.offensives.map((o) => [o.id, o]));
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok, detail });
check('Rivals announced offensives on their own while time ran', heard.length >= 2, `${heard.length} in ${end.day - start.day} days`);
check('Every offensive was heard of before it started', heard.every((o) => o.start - o.seen >= 24), heard.map((o) => o.start - o.seen).join(','));
check('Offensives reached the notes beside the map', noteSeen.size > 0);
check('The player answered offensives on the competition page', answered.length >= 1 && answered.every((a) => a.counter === a.pressed), JSON.stringify(answered.slice(0, 4)));
check('First place changed hands while time ran, or we were never first', end.firsts + end.losses > start.firsts + start.losses || ranks.every((r) => r !== 1), `${start.firsts + start.losses} → ${end.firsts + end.losses}, ranks ${ranks.join('→')}`);
check('No page errors', errors.length === 0, errors.join(' | '));

console.log(
  JSON.stringify(
    {
      days: `${start.day} → ${end.day}`,
      countries: `${start.active} → ${end.active}`,
      rank: `${start.rank} → ${end.rank}`,
      leadChanges: `${start.firsts + start.losses} → ${end.firsts + end.losses}`,
      ranks: ranks.join('→'),
      offensivesHeard: heard.length,
      kinds: heard.map((o) => `${o.rival} ${o.kind}`),
      answered: answered.map((a) => `${a.rival} ${a.kind}: ${a.pressed}`),
      lost: heard.map((o) => Math.round((finalOf.get(o.id)?.lost ?? o.lost) * 10) / 10),
      defected: heard.map((o) => Math.round(finalOf.get(o.id)?.defected ?? o.defected)),
      priceTaken: `${(start.squeeze * 100).toFixed(1)}% → ${(end.squeeze * 100).toFixed(1)}%`,
      treasuryMoves: end.treasury,
      deepLevels: end.deep,
    },
    null,
    1,
  ),
);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`pictures: ${out}`);
await browser.close();
process.exit(results.every((r) => r.ok) ? 0 : 1);
