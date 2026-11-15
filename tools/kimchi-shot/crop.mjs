// Crops part of a screenshot, scaled up, to look at small things.   node crop.mjs <in.png> <out.png> x y w h [scale]
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [src, out, x, y, w, h, scale = '2'] = process.argv.slice(2);
const k = Number(scale);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: Number(w) * k, height: Number(h) * k }, deviceScaleFactor: 1 });
await page.setContent(
  `<style>body{margin:0;overflow:hidden}img{display:block;transform-origin:0 0;transform:scale(${k}) translate(${-x}px,${-y}px);image-rendering:pixelated}</style><img src="data:image/png;base64,${readFileSync(src).toString('base64')}">`,
);
await page.waitForLoadState('load');
await page.screenshot({ path: out });
await browser.close();
console.log('crop', out);
