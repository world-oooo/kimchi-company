// The map at 3x speed only, measured several times in one page so runs can be compared closely,
// CPU slowed 4 times like perf.mjs.   node perf3x.mjs <url> <label> [runs] [extra css]
// Prints the median and each run: frames per second, 95th percentile frame gap, frames over 50 ms.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5672/';
const label = process.argv[3] ?? 'run';
const runs = Number(process.argv[4] ?? 5);
const extraCss = process.argv[5] ?? '';
// cpu: the real GPU and a CPU slowed 4 times; nogpu: WebGL in software, CPU at full speed.
const mode = process.argv[6] ?? 'cpu';
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');

const gpuArgs = mode === 'nogpu' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'];
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: [...gpuArgs, '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(2500);
// Answer whatever is open, the way perf.mjs does.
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
  await page.waitForTimeout(300);
}
if (extraCss) await page.addStyleTag({ content: extraCss });
if (mode === 'cpu') {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}

const results = [];
for (let r = 0; r < runs; r++) {
  await page.keyboard.press('3');
  await page.waitForTimeout(600);
  const res = await page.evaluate(
    () =>
      new Promise((done) => {
        // Papers, reports and cards stop the clock; answer them the cheapest way, as perf.mjs does.
        const clear = setInterval(() => {
          const live = (sel) => [...document.querySelectorAll(sel)].filter((x) => !x.closest('.leaving'));
          const ok = live('.moment-ok')[0];
          if (ok) return ok.click();
          const options = live('.docsheet .paper-option:not(:disabled)');
          if (options.length) return options[options.length - 1].click();
          const report = live('.report-actions .btn.ghost');
          if (report.length) return report[report.length - 1].click();
        }, 250);
        const gaps = [];
        let last = performance.now();
        const start = last;
        const tick = (t) => {
          gaps.push(t - last);
          last = t;
          if (t - start < 6000) requestAnimationFrame(tick);
          else {
            clearInterval(clear);
            const sorted = [...gaps].sort((a, b) => a - b);
            done({ fps: (gaps.length / (t - start)) * 1000, p95: sorted[Math.floor(sorted.length * 0.95)], long: gaps.filter((g) => g > 50).length });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  results.push(res);
  // Clear anything that popped up so the next run measures the map again.
  await page.evaluate(() => {
    const ok = document.querySelector('.moment-ok');
    if (ok) ok.click();
    const options = document.querySelectorAll('.docsheet .paper-option:not(:disabled)');
    if (options.length) options[options.length - 1].click();
  });
  await page.waitForTimeout(400);
}
const median = (k) => [...results.map((x) => x[k])].sort((a, b) => a - b)[Math.floor(results.length / 2)];
console.log(JSON.stringify({ label, mode, fps: +median('fps').toFixed(1), p95: +median('p95').toFixed(1), long: median('long'), runs: results.map((x) => `${x.fps.toFixed(0)}/${x.p95.toFixed(0)}/${x.long}`).join(' ') }));
await browser.close();
