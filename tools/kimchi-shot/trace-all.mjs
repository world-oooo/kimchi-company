// Every thread's work while the map runs at 3x (CPU slowed 4 times, the bot answering cards), summed
// by event name, to see where one build spends more than another: main thread, raster or GPU.
//   node trace-all.mjs <url> <label>
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5672/';
const label = process.argv[3] ?? 'run';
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
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.keyboard.press('3');
await page.waitForTimeout(500);

const events = [];
cdp.on('Tracing.dataCollected', (e) => events.push(...e.value));
const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,cc,gpu,viz,blink,toplevel', transferMode: 'ReportEvents' });
await page.evaluate(
  () =>
    new Promise((res) => {
      const clear = setInterval(() => {
        const ok = document.querySelector('.card-layer:not(.leaving) .moment-ok');
        if (ok) ok.click();
        const options = document.querySelectorAll('.docsheet .paper-option:not(:disabled)');
        if (options.length) options[options.length - 1].click();
      }, 250);
      setTimeout(() => {
        clearInterval(clear);
        res();
      }, 6000);
    }),
);
await cdp.send('Tracing.end');
await done;

const names = {};
for (const e of events) if (e.name === 'thread_name') names[`${e.pid}:${e.tid}`] = e.args.name;
const sums = {};
for (const e of events) {
  if (e.ph !== 'X' || !e.dur) continue;
  const thread = (names[`${e.pid}:${e.tid}`] ?? 'other').replace(/\d+$/, '');
  const key = `${thread} | ${e.name}`;
  sums[key] = (sums[key] ?? 0) + e.dur / 1000;
}
const perThread = {};
for (const [k, v] of Object.entries(sums)) {
  const t = k.split(' | ')[0];
  perThread[t] = (perThread[t] ?? 0) + v;
}
console.log(`== ${label}`);
console.log('top events (ms over 6 s, nested events counted inside their parents too):');
for (const [k, v] of Object.entries(sums)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 28))
  console.log(String(Math.round(v)).padStart(7), k);
await browser.close();
