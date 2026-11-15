// The link preview picture: the title screen at 1200x630 without its menu.  node og-shot.mjs
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const here = dirname(fileURLToPath(import.meta.url));
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto('http://localhost:5660/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.addStyleTag({ content: '.title-menu, .title-note { display: none !important } .title-body * { animation: none !important; transition: none !important }' });
await page.waitForTimeout(2500);
await page.screenshot({ path: join(here, '..', '..', 'public', 'og.png') });
await browser.close();
