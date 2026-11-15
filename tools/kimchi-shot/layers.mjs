// How many compositing layers the page has while the skill tree opens, and how big they are.
//   node layers.mjs <url> [nogpu] [delay ms after opening]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] ?? 'http://localhost:5672/';
const nogpu = process.argv[3] === 'nogpu';
const delay = Number(process.argv[4] ?? 250);
const save = readFileSync(join(here, '..', '..', 'node_modules', '.perf', 'late.json'), 'utf8');
const gpuArgs = nogpu ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11'];
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: [...gpuArgs, '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await page.goto(url);
await page.evaluate((raw) => {
  localStorage.clear();
  localStorage.setItem('kimchi-company/save/v5', raw);
}, save);
await page.reload();
await page.getByRole('button', { name: '이어하기' }).click();
await page.waitForTimeout(4000);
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
await page.waitForTimeout(600);
const cdp = await page.context().newCDPSession(page);
await cdp.send('DOM.getDocument');
await cdp.send('LayerTree.enable');
let latest = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => {
  if (e.layers) latest = e.layers;
});
await page.keyboard.press('k');
await page.waitForTimeout(delay);
const layers = latest.filter((l) => l.drawsContent);
const area = layers.reduce((a, l) => a + l.width * l.height, 0);
console.log(`${layers.length} layers that draw, ${(area / 1e6).toFixed(2)} megapixels in all (screen is 1.44)`);
const big = [...layers].sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 12);
for (const l of big) {
  let what = '?';
  if (l.backendNodeId) {
    try {
      const { node } = await cdp.send('DOM.describeNode', { backendNodeId: l.backendNodeId });
      const cls = node.attributes ? node.attributes[node.attributes.indexOf('class') + 1] : '';
      what = `${node.nodeName.toLowerCase()}${cls ? `.${String(cls).split(' ').join('.')}` : ''}`;
    } catch {}
  }
  console.log(`  ${l.width}×${l.height}  ${what}`);
}
await browser.close();
