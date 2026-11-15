// Before and after side by side, one sheet per screen, from the shots ui-look.mjs saved.
//   node ui-compare.mjs <before label> <after label> [names...]
// Writes shots/kimchi/ui/compare-<name>.png (each half scaled to 960 px wide, labelled 전 / 후).
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// sharp lives in the game's own dev dependencies.
const require = createRequire(join(here, '..', '..', 'package.json'));
const sharp = require('sharp');

const dir = join(here, '..', '..', '..', 'shots', 'kimchi', 'ui');
const [before = 'before', after = 'final', ...only] = process.argv.slice(2);
const files = readdirSync(dir);
const find = (label, name) => files.find((f) => f.startsWith(`${label}-`) && f.replace(/^.+?-\d\d-/, '').replace(/\.png$/, '') === name);
const names = only.length ? only : files.filter((f) => f.startsWith(`${before}-`)).map((f) => f.replace(/^.+?-\d\d-/, '').replace(/\.png$/, ''));

const W = 960;
// A small tag in the corner, scaled down for the strips cropped from the HUD.
const label = (text, color, h) => {
  const k = Math.min(1, h / 360);
  const [w, t] = [Math.round(84 * k) + 20, Math.round(34 * k) + 10];
  return Buffer.from(
    `<svg width="${w}" height="${t}" xmlns="http://www.w3.org/2000/svg"><rect rx="${Math.round(t / 4)}" width="${w}" height="${t}" fill="${color}" fill-opacity="0.92"/><text x="${w / 2}" y="${t * 0.7}" font-family="Malgun Gothic, sans-serif" font-size="${Math.round(t * 0.55)}" font-weight="700" fill="#fff" text-anchor="middle">${text}</text></svg>`,
  );
};

for (const name of names) {
  const a = find(before, name);
  const b = find(after, name);
  if (!a || !b) continue;
  const [ia, ib] = await Promise.all([a, b].map((f) => sharp(join(dir, f)).resize({ width: W }).png().toBuffer({ resolveWithObject: true })));
  const h = Math.max(ia.info.height, ib.info.height);
  const out = join(dir, `compare-${name}.png`);
  await sharp({ create: { width: W * 2 + 12, height: h, channels: 3, background: '#111' } })
    .composite([
      { input: ia.data, left: 0, top: 0 },
      { input: ib.data, left: W + 12, top: 0 },
      { input: label('전', '#555', h), left: 8, top: 8 },
      { input: label('후', '#c8102e', h), left: W + 20, top: 8 },
    ])
    .png()
    .toFile(out);
  console.log('compare', out, existsSync(out));
}
