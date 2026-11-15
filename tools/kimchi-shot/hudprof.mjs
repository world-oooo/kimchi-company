// CPU profile of 30 screen redraws with a market card open (dev server, CPU slowed 4 times).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5660/';
const sheet = process.argv[3] !== 'nosheet';
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await page.goto(url);
await page.evaluate((raw) => { localStorage.clear(); localStorage.setItem('kimchi-company/save/v5', raw); }, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2500);
await page.evaluate(async (sheet) => {
  const s = window.__store;
  s.setPanel(null); s.cards.length = 0; s.game.desk.length = 0; s.game.reportQueue.length = 0; s.paused = true;
  if (sheet) s.selected = s.game.countries.findIndex((c, i) => c.mode === 'branch' && i !== s.game.startCountry);
  s.notify();
  for (let i = 0; i < 30; i++) { s.notify(); await new Promise((r) => setTimeout(r, 20)); }
}, sheet);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
await cdp.send('Profiler.start');
await page.evaluate(async () => { const s = window.__store; for (let i = 0; i < 40; i++) { s.notify(); await new Promise((r) => setTimeout(r, 30)); } });
const { profile } = await cdp.send('Profiler.stop');
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const incl = new Map(); const self = new Map();
profile.samples.forEach((id, i) => {
  const dt = (profile.timeDeltas[i] ?? 0) / 1000;
  const n = byId.get(id); const f0 = n.callFrame;
  const k0 = `${f0.functionName || '(anon)'} ${f0.url.split('/').pop().split('?')[0]}`;
  self.set(k0, (self.get(k0) ?? 0) + dt);
  const seen = new Set();
  for (let x = id; x !== undefined; x = parent.get(x)) { const f = byId.get(x).callFrame; const k = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}`; if (seen.has(k)) continue; seen.add(k); incl.set(k, (incl.get(k) ?? 0) + dt); }
});
const ours = [...incl.entries()].filter(([k]) => /\.(tsx|ts)$/.test(k) && !/^\(anon\)/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 30);
console.log('--- our functions, inclusive ms over 40 redraws');
for (const [k, v] of ours) console.log(v.toFixed(1).padStart(8), k);
console.log('--- self');
for (const [k, v] of [...self.entries()].filter(([k]) => !k.startsWith('(idle)') && !k.startsWith('(program)')).sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(v.toFixed(1).padStart(8), k);
await browser.close();
