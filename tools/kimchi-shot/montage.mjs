// Several screenshots side by side in one image, each with its file name under it, for looking at a
// whole run at once.   node montage.mjs <out.png> <a.png> <b.png> ...
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { chromium } from 'playwright-core';

const [out, ...files] = process.argv.slice(2);
const cells = files
  .map((f) => `<figure><img src="data:image/png;base64,${readFileSync(f).toString('base64')}"><figcaption>${basename(f)}</figcaption></figure>`)
  .join('');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 400, height: 300 }, deviceScaleFactor: 1 });
await page.setContent(
  `<style>body{margin:0;background:#222;display:flex;gap:8px;padding:8px;width:max-content}figure{margin:0}img{display:block}figcaption{font:12px sans-serif;color:#ddd;padding-top:4px}</style>${cells}`,
);
await page.waitForLoadState('load');
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('montage', out);
