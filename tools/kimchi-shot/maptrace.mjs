// What makes the long frames while the map runs at 3x? Traces the main thread and samples the
// JavaScript at the same time, then adds up, for every task of 40 ms or more, which functions were
// on the stack (inclusive time). Build with `vite build --minify false` so names survive.
//   node maptrace.mjs <url> [seconds]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5673/';
const seconds = Number(process.argv[3] ?? 10);
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2500);
const clear = () =>
  page.evaluate(() => {
    const ok = document.querySelector('.moment-ok');
    if (ok) return ok.click();
    const options = document.querySelectorAll('.docsheet .paper-option:not(:disabled)');
    if (options.length) return options[options.length - 1].click();
    const report = document.querySelectorAll('.report-actions .btn.ghost');
    if (report.length) return report[report.length - 1].click();
  });
for (let i = 0; i < 10; i++) {
  await clear();
  await page.waitForTimeout(150);
}

const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
const events = [];
cdp.on('Tracing.dataCollected', (e) => events.push(...e.value));
const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.start', { categories: 'toplevel,devtools.timeline', transferMode: 'ReportEvents' });
await cdp.send('Profiler.start');
await page.keyboard.press('3');
const until = Date.now() + seconds * 1000;
let cards = 0;
while (Date.now() < until) {
  if (await page.evaluate(() => !!document.querySelector('.moment-back'))) cards++;
  await clear();
  await page.waitForTimeout(250);
}
const { profile } = await cdp.send('Profiler.stop');
await cdp.send('Tracing.end');
await done;

const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
const tasks = events.filter((e) => main && e.pid === main.pid && e.tid === main.tid && e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && e.dur >= Number(process.argv[4] ?? 40) * 1000);
const longNames = {}; for (const e of events) if (main && e.pid === main.pid && e.tid === main.tid && e.ph === 'X' && e.dur >= 16000) longNames[e.name] = (longNames[e.name] ?? 0) + 1;
console.log('long event names', JSON.stringify(longNames));
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
let t = profile.startTime;
const samples = profile.samples.map((id, i) => {
  t += profile.timeDeltas[i];
  return [t, id];
});
const inclusive = new Map();
let sampled = 0;
for (const task of tasks) {
  const inside = samples.filter(([ts]) => ts >= task.ts && ts <= task.ts + task.dur);
  for (let i = 0; i < inside.length; i++) {
    const dt = i + 1 < inside.length ? (inside[i + 1][0] - inside[i][0]) / 1000 : 0.2;
    sampled += dt;
    const seen = new Set();
    for (let id = inside[i][1]; id !== undefined; id = parent.get(id)) {
      const f = byId.get(id).callFrame;
      const name = f.functionName || '(anonymous)';
      if (name === '(root)' || seen.has(name)) continue;
      seen.add(name);
      inclusive.set(name, (inclusive.get(name) ?? 0) + dt);
    }
  }
}
console.log(`${tasks.length} tasks over the threshold in ${seconds}s (${Math.round(tasks.reduce((a, x) => a + x.dur, 0) / 1000)}ms), ${cards} card checks with a card up; ${Math.round(sampled)}ms of JS sampled inside them`);
console.log('task lengths (ms):', tasks.map((x) => Math.round(x.dur / 1000)).join(' '));
for (const [name, ms] of [...inclusive.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`${ms.toFixed(1).padStart(8)}ms  ${name}`);
await browser.close();
