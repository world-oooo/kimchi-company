// Frame-time benchmark of 김치 주식회사 on a deliberately weak machine, headless (nothing opens on screen).
//   node perf.mjs <url> <label> [cpu|nogpu]
// cpu:   the real GPU, with the CPU slowed down 4 times through DevTools (a cheap laptop's processor).
// nogpu: WebGL in software (SwiftShader), like a PC whose graphics driver is blocked.
// It loads a late-game save made by the balance bot, then measures the map paused, the map at 3x
// speed, opening the skill tree, and head office. Prints one JSON line per scenario.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5672/';
const label = process.argv[3] ?? 'after';
const mode = process.argv[4] ?? 'cpu';
// An optional style sheet added once the game is running, to try switching parts off.
const extraCss = process.argv[5] ?? '';
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');

const gpuArgs = mode === 'nogpu' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'];
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: [...gpuArgs, '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2500);

// Frame gaps and long frames, recorded for the whole session.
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
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__long.push([e.startTime, e.duration, e.scripts.reduce((a, x) => a + x.duration, 0)]);
    }).observe({ type: 'long-animation-frame' });
  } catch {}
  // Papers, reports and cards stop the clock; answer them the cheapest way so time keeps running.
  w.__clear = () => {
    const live = (sel) => [...document.querySelectorAll(sel)].filter((x) => !x.closest('.leaving'));
    const ok = live('.moment-ok')[0];
    if (ok) return ok.click();
    const options = live('.docsheet .paper-option:not(:disabled)');
    if (options.length) return options[options.length - 1].click();
    const report = live('.report-actions .btn.ghost');
    if (report.length) return report[report.length - 1].click();
  };
});
const clearAll = async () => {
  for (let i = 0; i < 12; i++) {
    const again = await page.evaluate(() => [...document.querySelectorAll('.moment-back')].some((m) => !m.closest('.leaving')));
    if (!again) return;
    await page.evaluate(() => window.__clear());
    await page.waitForTimeout(150);
  }
};
await clearAll();
if (extraCss) await page.addStyleTag({ content: extraCss });

if (mode === 'cpu') {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}

const stats = (from, to) =>
  page.evaluate(
    ([from, to]) => {
      const gaps = window.__gaps.filter(([t]) => t >= from && t <= to).map(([, g]) => g);
      const long = window.__long.filter(([t]) => t >= from && t <= to);
      const sorted = [...gaps].sort((a, b) => a - b);
      const sec = (to - from) / 1000;
      return {
        fps: +(gaps.length / sec).toFixed(1),
        p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0),
        worst: Math.round(sorted[sorted.length - 1] ?? 0),
        stutters: gaps.filter((g) => g > 50).length,
        longFrames: long.length,
        longMs: Math.round(long.reduce((a, x) => a + x[1], 0)),
      };
    },
    [from, to],
  );
const now = () => page.evaluate(() => performance.now());
const report = (scenario, s) => console.log(JSON.stringify({ label, mode, scenario, ...s }));

// 1. The map with time paused.
await page.keyboard.press('Space');
await page.waitForTimeout(800);
let t0 = await now();
await page.waitForTimeout(5000);
report('map paused', await stats(t0, await now()));

// 2. The map at 3x speed, answering whatever stops the clock.
await page.keyboard.press('3');
t0 = await now();
const until = Date.now() + 8000;
while (Date.now() < until) {
  await page.evaluate(() => window.__clear());
  await page.waitForTimeout(250);
}
report('map 3x', await stats(t0, await now()));
await clearAll();

// 3. Opening the skill tree, and sitting in it.
await page.keyboard.press('Space');
await page.waitForTimeout(500);
t0 = await now();
await page.keyboard.press('k');
await page.waitForTimeout(1200);
const opened = await now();
report('skill tree open', await stats(t0, opened));
await page.waitForTimeout(3000);
report('skill tree idle', await stats(opened, await now()));
await page.keyboard.press('Escape');
await page.waitForTimeout(600);

// 4. Head office, then the overseas department with its table of every country.
t0 = await now();
await page.keyboard.press('e');
await page.waitForTimeout(1200);
report('office open', await stats(t0, await now()));
t0 = await now();
await page.getByRole('button', { name: '해외사업본부' }).first().click();
await page.waitForTimeout(1500);
report('office global tab', await stats(t0, await now()));

if (errors.length) console.log(JSON.stringify({ label, errors: errors.slice(0, 5) }));
await browser.close();
