// Which part of the skill tree is slow to paint without a GPU? Opens the tree with pieces of its
// styling switched off and times the first frames.   node tree-exp.mjs <url> [nogpu|cpu]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5672/';
const mode = process.argv[3] ?? 'nogpu';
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
await page.waitForTimeout(1500);
if (mode === 'cpu') {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}

const VARIANTS = {
  'as is': '',
  'no launch': '.skilltree.launch { animation: none !important; }',
  'no ripple': '.skilltree .st-node, .skilltree .st-root, .skilltree .st-branch, .skilltree .st-lines { animation: none !important; }',
  'no entrance at all': '.skilltree, .skilltree * { animation: none !important; }',
  'flat medallions': '.st-disc, .st-root-disc, .st-frame { background: #123 !important; border-color: #c9a45c !important; } .st-disc::before { display: none !important; }',
  'as is again': '',
};

async function trial(css) {
  await page.waitForFunction(() => !document.querySelector('.skilltree'), null, { timeout: 5000 }).catch(() => {});
  const handle = css ? await page.addStyleTag({ content: css }) : null;
  const result = await page.evaluate(async () => {
    const gaps = [];
    let last = performance.now();
    let run = true;
    const raf = (t) => {
      gaps.push([t, t - last]);
      last = t;
      if (run) requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
    const t0 = performance.now();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));
    await new Promise((r) => setTimeout(r, 300));
    // A key press can be missed while the last panel is still closing: press again.
    if (!document.querySelector('.skilltree:not(.leaving)')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k' }));
    await new Promise((r) => setTimeout(r, 300));
    const opened = !!document.querySelector('.skilltree:not(.leaving)');
    await new Promise((r) => setTimeout(r, 1900));
    const first = gaps.find(([t]) => t > t0);
    const firstFrame = first ? Math.round(first[0] - t0) : -1;
    const after = gaps.filter(([t]) => t > t0 + 1000);
    run = false;
    const span = after.length ? (after[after.length - 1][0] - after[0][0]) / 1000 : 1;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    return { opened, firstFrame, worst: Math.round(Math.max(...gaps.filter(([t]) => t > t0).map(([, g]) => g))), idleFps: +(after.length / Math.max(0.1, span)).toFixed(1) };
  });
  if (handle) await handle.evaluate((el) => el.remove());
  await page.waitForTimeout(800);
  return result;
}

for (const [name, css] of Object.entries(VARIANTS)) {
  const a = await trial(css);
  const b = await trial(css);
  const c = await trial(css);
  console.log(JSON.stringify({ variant: name, opened: [a.opened, b.opened, c.opened], worst: [a.worst, b.worst, c.worst], idleFps: [a.idleFps, b.idleFps, c.idleFps] }));
}
await browser.close();
