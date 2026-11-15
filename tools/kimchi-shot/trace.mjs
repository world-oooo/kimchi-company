// Where the main thread spends a slow moment of 김치 주식회사: script, style, layout or paint.
//   node trace.mjs <url> [tree|office|global]...   (CPU slowed 4 times, real GPU, headless)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5672/';
const wanted = process.argv.slice(3).length ? process.argv.slice(3) : ['tree', 'office', 'global'];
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
for (let i = 0; i < 10; i++) {
  await page.evaluate(() => {
    const ok = document.querySelector('.moment-ok');
    if (ok) return ok.click();
    const options = document.querySelectorAll('.docsheet .paper-option:not(:disabled)');
    if (options.length) return options[options.length - 1].click();
    const report = document.querySelectorAll('.report-actions .btn.ghost');
    if (report.length) return report[report.length - 1].click();
  });
  await page.waitForTimeout(150);
}
await page.keyboard.press('Space');
await page.waitForTimeout(800);
// Warm up once so fonts and images are cached, like a player's second visit to each screen.
await page.keyboard.press('k');
await page.waitForTimeout(800);
await page.keyboard.press('Escape');
await page.keyboard.press('e');
await page.waitForTimeout(500);
await page.evaluate(() => [...document.querySelectorAll('.office-nav > button')].find((b) => b.textContent.includes('해외사업'))?.click());
await page.waitForTimeout(800);
await page.keyboard.press('Escape');
await page.waitForTimeout(800);

const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

const NAMES = {
  FunctionCall: 'script',
  EvaluateScript: 'script',
  TimerFire: 'script',
  EventDispatch: 'script',
  FireAnimationFrame: 'script',
  RunMicrotasks: 'script',
  UpdateLayoutTree: 'style',
  RecalculateStyles: 'style',
  Layout: 'layout',
  PrePaint: 'prepaint',
  Paint: 'paint',
  Layerize: 'layerize',
  Commit: 'commit',
  'Decode Image': 'image decode',
  GPUTask: 'gpu',
};

async function traced(name, act) {
  const events = [];
  cdp.on('Tracing.dataCollected', (e) => events.push(...e.value));
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' });
  await act();
  await cdp.send('Tracing.end');
  await done;
  cdp.removeAllListeners('Tracing.dataCollected');
  const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
  const mine = events.filter((e) => main && e.pid === main.pid && e.tid === main.tid && e.ph === 'X');
  // Only the outermost events of each kind, so nested script calls are not counted twice.
  const sums = {};
  const stack = [];
  for (const e of mine.sort((a, b) => a.ts - b.ts)) {
    while (stack.length && stack[stack.length - 1] <= e.ts) stack.pop();
    const kind = NAMES[e.name];
    if (!kind) continue;
    if (stack.length) continue;
    sums[kind] = (sums[kind] ?? 0) + e.dur / 1000;
    stack.push(e.ts + e.dur);
  }
  const total = Object.values(sums).reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ scenario: name, mainThreadMs: Math.round(total), ...Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Math.round(v)])) }));
}

if (wanted.includes('map3x')) {
  // Five seconds of the map at full speed: the HUD redraws every simulated day.
  await page.evaluate(() => {
    const s = window.__store ?? window.store;
    if (s) {
      s.paused = false;
      s.speed = 3;
      s.notify();
    }
  });
  await page.keyboard.press('3');
  await traced('map 3x (5 s)', async () => {
    await page.waitForTimeout(5000);
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
}
if (wanted.includes('tree')) {
  await traced('skill tree open', async () => {
    await page.keyboard.press('k');
    await page.waitForTimeout(1000);
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
}
if (wanted.includes('office')) {
  await traced('office open', async () => {
    await page.keyboard.press('e');
    await page.waitForTimeout(1000);
  });
}
if (wanted.includes('global')) {
  await traced('office global tab', async () => {
    await page.evaluate(() => [...document.querySelectorAll('.office-nav > button')].find((b) => b.textContent.includes('해외사업'))?.click());
    await page.waitForTimeout(1000);
  });
}
await browser.close();
