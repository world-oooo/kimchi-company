// CPU profile of the slow moments of 김치 주식회사, headless, with the CPU slowed 4 times.
//   node profile.mjs <url> [scenario...]   scenarios: tree, office, global, map
// Build the game with `vite build --minify false` first so the function names survive.
// Prints the functions that took the most time of their own in each scenario.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5673/';
const wanted = process.argv.slice(3).length ? process.argv.slice(3) : ['tree', 'office', 'global', 'map'];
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
await page.keyboard.press('Space');

const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 100 });

async function profiled(name, act) {
  await cdp.send('Profiler.start');
  await act();
  const { profile } = await cdp.send('Profiler.stop');
  // Self time per function, from the samples.
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  const dts = profile.timeDeltas;
  profile.samples.forEach((id, i) => {
    const n = byId.get(id);
    const f = n.callFrame;
    const key = `${f.functionName || '(anonymous)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + (dts[i] ?? 0) / 1000);
  });
  const total = [...self.values()].reduce((a, b) => a + b, 0);
  const top = [...self.entries()]
    .filter(([k]) => !k.startsWith('(idle)') && !k.startsWith('(program)'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 22)
    .map(([k, ms]) => `${ms.toFixed(1).padStart(7)}ms  ${k}`);
  console.log(`\n=== ${name}: ${total.toFixed(0)}ms sampled, busy ${(total - (self.get('(idle) :0') ?? 0)).toFixed(0)}ms`);
  for (const line of top) console.log(line);
}

if (wanted.includes('tree')) {
  await profiled('skill tree open', async () => {
    await page.keyboard.press('k');
    await page.waitForTimeout(1500);
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
}
if (wanted.includes('office')) {
  await profiled('office open', async () => {
    await page.keyboard.press('e');
    await page.waitForTimeout(1500);
  });
}
if (wanted.includes('global')) {
  if (!wanted.includes('office')) {
    await page.keyboard.press('e');
    await page.waitForTimeout(800);
  }
  await profiled('office global tab', async () => {
    await page.getByRole('button', { name: '해외사업본부' }).first().click();
    await page.waitForTimeout(1500);
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
}
if (wanted.includes('map')) {
  await page.keyboard.press('3');
  await profiled('map at 3x for 6 s', async () => {
    const until = Date.now() + 6000;
    while (Date.now() < until) {
      await clear();
      await page.waitForTimeout(250);
    }
  });
}
await browser.close();
