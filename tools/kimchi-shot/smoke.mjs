// A quick run through the built game in a real browser: found a company, get to the map, open head
// office and the skill tree, save, come back from the title, and fail on any page error. For CI and
// before a deploy.
//   node smoke.mjs                serves kimchi-company/dist (build it first) with vite preview and runs against it
//   node smoke.mjs <url>          against a running server
// The browser is Chrome (CI) or Edge (this PC): set SMOKE_BROWSER=chrome|msedge to choose.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const PORT = 5662;
const given = process.argv.find((a) => a.startsWith('http'));
const url = given ?? `http://localhost:${PORT}/`;
const channel = process.env.SMOKE_BROWSER ?? (process.platform === 'win32' ? 'msedge' : 'chrome');

let server = null;
if (!given) {
  server = spawn(process.execPath, [join(repo, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', cwd: repo });
  const until = Date.now() + 30000;
  for (;;) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {
      // not up yet
    }
    if (Date.now() > until) throw new Error('vite preview did not start');
    await new Promise((r) => setTimeout(r, 300));
  }
}

const failures = [];
const step = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failures.push(name);
    console.log(`FAIL ${name}: ${String(err?.message ?? err).split('\n')[0]}`);
  }
};

const browser = await chromium.launch({ channel, headless: true, args: ['--ignore-gpu-blocklist', '--enable-webgl', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text()));

await step('title', async () => {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '회사 세우기' }).waitFor({ timeout: 20000 });
});
await step('found a company', async () => {
  await page.getByRole('button', { name: '회사 세우기' }).click();
  await page.locator('input[aria-label="회사 이름"]').fill('스모크');
  await page.getByRole('button', { name: '다음' }).click();
  for (let i = 0; i < 4; i++) {
    await page.locator('.su-card').first().click();
    await page.waitForTimeout(250);
  }
  await page.getByRole('button', { name: '회사 세우기' }).click();
  await page.locator('.hq-dock').waitFor({ timeout: 30000 });
});
await step('briefing', async () => {
  for (const name of ['다음', '다음', '시작하기']) await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: '확인' }).click();
  await page.waitForTimeout(600);
});
await step('time runs', async () => {
  const before = await page.locator('.cal b').textContent();
  await page.keyboard.press('3');
  await page.waitForFunction((d) => document.querySelector('.cal b')?.textContent !== d, before, { timeout: 15000 });
  await page.keyboard.press('Space');
});
await step('head office', async () => {
  await page.keyboard.press('e');
  await page.locator('.office').waitFor({ timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.locator('.office').waitFor({ state: 'detached', timeout: 5000 });
});
await step('skill tree', async () => {
  await page.keyboard.press('k');
  await page.locator('.skilltree').waitFor({ timeout: 15000 });
  await page.keyboard.press('Escape');
  await page.locator('.skilltree').waitFor({ state: 'detached', timeout: 5000 });
});
await step('save and continue', async () => {
  await page.locator('.menu-x').click();
  await page.getByRole('button', { name: '저장하고 제목으로' }).click();
  await page.getByRole('button', { name: /이어하기/ }).click();
  await page.locator('.hq-dock').waitFor({ timeout: 30000 });
});
await step('no page errors', async () => {
  if (errors.length) throw new Error(errors.slice(0, 3).join(' | '));
});

await browser.close();
server?.kill();
if (failures.length) {
  console.log(`\n${failures.length} step(s) failed`);
  process.exit(1);
}
console.log('\nsmoke test passed');
process.exit(0);
