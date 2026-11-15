// The first time the skill tree opens in a session, on a CPU slowed 4 times: the worst frame, the
// long frames, and where the main thread spent its time.
//   node tree-cold.mjs <url> [preload]
// "preload" first asks the browser for the tree's serif glyphs, as the game could do while idle.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5672/';
const preload = process.argv[3] === 'preload';
const nogpu = process.argv.includes('nogpu');
// Any further argument is a style sheet added before the tree opens, to switch parts off.
const extraCss = process.argv.slice(3).filter((a) => a !== 'preload' && a !== 'nogpu').join(' ');
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const gpuArgs = nogpu ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'];
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: [...gpuArgs, '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const fonts = [];
page.on('request', (r) => {
  if (r.url().includes('.woff')) fonts.push(r.url().split('/').pop());
});
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
// A player spends a while on the map before opening the tree; the game fetches the tree's fonts meanwhile.
await page.waitForTimeout(6000);
for (let i = 0; i < 12; i++) {
  const more = await page.evaluate(() => {
    const live = (sel) => [...document.querySelectorAll(sel)].filter((x) => !x.closest('.leaving'));
    const ok = live('.moment-ok')[0];
    if (ok) return ok.click() ?? true;
    const options = live('.docsheet .paper-option:not(:disabled)');
    if (options.length) return options[options.length - 1].click() ?? true;
    const report = live('.report-actions .btn.ghost');
    if (report.length) return report[report.length - 1].click() ?? true;
    return false;
  });
  if (!more) break;
  await page.waitForTimeout(200);
}
await page.keyboard.press('Space');
await page.waitForTimeout(800);
if (preload) {
  await page.evaluate(async () => {
    const text = [...document.querySelectorAll('.dock-label')].map((x) => x.textContent).join('');
    await document.fonts.load('600 20px "Noto Serif KR"', `스킬트리배추김치${text}`);
  });
}
const before = fonts.length;
if (extraCss) await page.addStyleTag({ content: extraCss });

const cdp = await page.context().newCDPSession(page);
if (!nogpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.evaluate(() => {
  const w = window;
  w.__gaps = [];
  w.__long = [];
  let last = performance.now();
  const raf = (t) => {
    w.__gaps.push([t, t - last]);
    last = t;
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) w.__long.push([e.startTime, e.duration]);
  }).observe({ type: 'long-animation-frame' });
});

const NAMES = { FunctionCall: 'script', EvaluateScript: 'script', TimerFire: 'script', EventDispatch: 'script', FireAnimationFrame: 'script', RunMicrotasks: 'script', UpdateLayoutTree: 'style', Layout: 'layout', PrePaint: 'prepaint', Paint: 'paint', Layerize: 'layerize', Commit: 'commit', 'Decode Image': 'image decode', ParseHTML: 'parse', ResourceReceivedData: 'network' };
const events = [];
cdp.on('Tracing.dataCollected', (e) => events.push(...e.value));
const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.start', { categories: nogpu ? 'devtools.timeline,disabled-by-default-devtools.timeline,gpu,cc,viz,skia' : 'devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' });
const t0 = await page.evaluate(() => performance.now());
await page.keyboard.press('k');
await page.waitForTimeout(1500);
const t1 = await page.evaluate(() => performance.now());
await cdp.send('Tracing.end');
await done;
const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
const mine = events.filter((e) => main && e.pid === main.pid && e.tid === main.tid && e.ph === 'X').sort((a, b) => a.ts - b.ts);
const sums = {};
const stack = [];
for (const e of mine) {
  while (stack.length && stack[stack.length - 1] <= e.ts) stack.pop();
  const kind = NAMES[e.name];
  if (!kind || stack.length) continue;
  sums[kind] = (sums[kind] ?? 0) + e.dur / 1000;
  stack.push(e.ts + e.dur);
}
// The biggest single tasks, to see what the worst frame was made of.
const big = mine
  .filter((e) => NAMES[e.name] && e.dur > 20000)
  .map((e) => `${NAMES[e.name]} ${Math.round(e.dur / 1000)}ms`)
  .slice(0, 12);
// Inside the longest task: what it was made of (every event over 4 ms that it contains).
const longest = mine.filter((e) => NAMES[e.name]).sort((a, b) => b.dur - a.dur)[0];
if (longest) {
  const inner = mine.filter((e) => e !== longest && e.ts >= longest.ts && e.ts + e.dur <= longest.ts + longest.dur && e.dur > 4000);
  console.log(`longest task ${longest.name} ${Math.round(longest.dur / 1000)}ms:`, inner.map((e) => `${e.name}${e.args?.data?.functionName ? `(${e.args.data.functionName})` : ''} ${Math.round(e.dur / 1000)}`).join(', '));
}
const frames = await page.evaluate(([t0, t1]) => {
  const gaps = window.__gaps.filter(([t]) => t >= t0 && t <= t1).map(([, g]) => g);
  const long = window.__long.filter(([t]) => t >= t0 - 50 && t <= t1);
  return { worst: Math.round(Math.max(...gaps)), longFrames: long.length, longMs: Math.round(long.reduce((a, x) => a + x[1], 0)) };
}, [t0, t1]);
console.log(JSON.stringify({ preload, css: extraCss.slice(0, 60), ...frames, fontsFetched: fonts.length - before, mainThread: Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Math.round(v)])) }));
console.log('big tasks:', big.join(', '));
console.log('fonts fetched while opening:', fonts.slice(before).join(' '));
if (nogpu) {
  // The longest events on every thread, to see where a frame waits when nothing runs on the main thread.
  const threads = new Map(events.filter((e) => e.name === 'thread_name').map((e) => [`${e.pid}:${e.tid}`, e.args.name]));
  const top = events
    .filter((e) => e.ph === 'X' && e.dur > 30000)
    .sort((a, b) => b.dur - a.dur)
    .slice(0, 25)
    .map((e) => `${threads.get(`${e.pid}:${e.tid}`) ?? e.tid} ${e.name} ${Math.round(e.dur / 1000)}ms`);
  for (const line of top) console.log(line);
}
await browser.close();
