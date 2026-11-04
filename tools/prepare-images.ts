// Turns Codex's PNG originals in assets-src/ into what the game ships in public/.
//   moments and specimens: resized WebP
//   icon sheets: each 4x3 cell becomes a white glyph with real transparency
// Run with: npm run images
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import sharp from 'sharp';

const SHEETS: Record<string, string[]> = {
  sheet1: ['cargoplane', 'containership', 'stall', 'scooter', 'store', 'truck', 'suitcase', 'coldbox', 'cart', 'micstar', 'coldroute', 'hotbox'],
  sheet2: ['anywhere', 'tasting', 'patent', 'reshuffle', 'hangari', 'steady', 'trend', 'factory', 'vacpack', 'flags', 'handshake', 'aging'],
  sheet3: ['lock', 'rewrite', 'mild', 'flame', '', 'salt', 'chili', 'shrimp', 'sample', 'garlic', 'ginger', 'chilis'],
  sheet4: ['wintercabbage', 'radish', 'ricebowl', 'giftbox', 'adstar', 'pricetag', 'jars', 'sauce', 'stew', 'friedrice', 'phoneheart', 'foodtruck'],
  sheet5: ['medal', 'chef', 'ramen', 'probiotic', 'subbox', 'burger', 'chips', 'tray', 'mukbang', 'fridge', 'banchan', 'daily'],
  sheet6: ['park', 'globemedal', 'heartkimchi', 'coins', 'jar', 'customer', 'loyal', 'gavel', 'inspect', 'conquer', 'stock', 'briefcase'],
  sheet7: ['hq', 'lab', 'corp', 'informant', 'report', 'crate', 'halal', 'vegan', 'lowsalt', 'label', 'warn', 'thumbup'],
  sheet8: ['bank', 'ledger', 'factorygear', 'warehouse', 'supermarket', 'cartbox', 'laptop', 'plate', 'contract', 'jv', 'exchange', 'taxslip'],
  sheet9: ['billboard', 'survey', 'magnify', 'tastetest', 'pricedown', 'pricecrown', 'customs', 'payroll', 'recall', 'dividend', 'cabbage', 'globe'],
  sheet10: ['boardtable', 'ballot', 'seal', 'holders', 'bell', 'invest', 'king', 'shield', 'activist', 'calendar', 'scale', 'hourglass'],
  sheet11: ['fist', 'wage', 'smile', 'headhunt', 'worker', 'exec', 'orgchart', 'option', 'bond', 'rating', 'buyback', 'vote'],
  sheet12: ['boxes', 'coldstore', 'farm', 'target', 'germ', 'microscope', 'forecast', 'pricewar', 'merger', 'candles', 'earnings', 'shift'],
};

mkdirSync('public/images/moments', { recursive: true });
mkdirSync('public/images/specimens', { recursive: true });
mkdirSync('public/images/panels', { recursive: true });
mkdirSync('public/images/thumbs', { recursive: true });
mkdirSync('public/icons', { recursive: true });

async function convertFolder(from: string, to: string, width: number, quality: number) {
  if (!existsSync(from)) return;
  for (const file of readdirSync(from)) {
    if (!file.endsWith('.png')) continue;
    const out = `${to}/${file.replace('.png', '.webp')}`;
    await sharp(`${from}/${file}`).resize({ width, withoutEnlargement: true }).webp({ quality, effort: 5 }).toFile(out);
  }
}

await convertFolder('assets-src/moments', 'public/images/moments', 1536, 80);
await convertFolder('assets-src/specimens', 'public/images/specimens', 720, 84);

// Specimens on their black backgrounds become cut-outs, so they can sit on a glowing red stage.
mkdirSync('public/images/cutouts', { recursive: true });
for (const file of readdirSync('assets-src/specimens')) {
  if (!file.endsWith('.png')) continue;
  const { data, info } = await sharp(`assets-src/specimens/${file}`).resize(720).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const peak = Math.max(r, g, b);
    // Only true black goes away. Dark shading inside the body has to stay solid.
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = Math.min(255, Math.max(0, (peak - 10) * 7));
  }
  await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 84, alphaQuality: 90, effort: 5 }).toFile(`public/images/cutouts/${file.replace('.png', '.webp')}`);
}
await convertFolder('assets-src/panels', 'public/images/panels', 1280, 76);
await convertFolder('assets-src/thumbs', 'public/images/thumbs', 360, 78);
mkdirSync('public/images/regions', { recursive: true });
await convertFolder('assets-src/regions', 'public/images/regions', 960, 76);

// Portrait sheets: 4 x 3 head-and-shoulders photos each, cut into squares numbered in reading order.
mkdirSync('public/images/faces', { recursive: true });
for (let sheet = 0; sheet < 3; sheet++) {
  const path = `assets-src/faces/faces${sheet + 1}.png`;
  if (!existsSync(path)) {
    console.log('missing', path);
    continue;
  }
  const meta = await sharp(path).metadata();
  const cellW = Math.floor(meta.width! / 4);
  const cellH = Math.floor(meta.height! / 3);
  const side = Math.min(cellW, cellH);
  for (let i = 0; i < 12; i++) {
    const left = (i % 4) * cellW + Math.floor((cellW - side) / 2);
    const top = Math.floor(i / 4) * cellH + Math.floor((cellH - side) / 2);
    await sharp(path).extract({ left, top, width: side, height: side }).resize(256, 256).webp({ quality: 82, effort: 5 }).toFile(`public/images/faces/${sheet * 12 + i}.webp`);
  }
  console.log('faces', sheet + 1);
}

for (const [sheet, names] of Object.entries(SHEETS)) {
  const path = `assets-src/icons/${sheet}.png`;
  if (!existsSync(path)) {
    console.log('missing', path);
    continue;
  }
  const { data, info } = await sharp(path).greyscale().raw().toBuffer({ resolveWithObject: true });
  const cellW = Math.floor(info.width / 4);
  const cellH = Math.floor(info.height / 3);
  for (let i = 0; i < names.length; i++) {
    // A blank name is a cell the game no longer uses.
    if (!names[i]) continue;
    const cx = (i % 4) * cellW;
    const cy = Math.floor(i / 4) * cellH;
    let x0 = cellW;
    let y0 = cellH;
    let x1 = 0;
    let y1 = 0;
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        if (data[(cy + y) * info.width + cx + x] > 110) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 <= x0) {
      console.log('empty cell', sheet, names[i]);
      continue;
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    // Luminance becomes alpha, so the glyph can be tinted any colour in CSS.
    const rgba = Buffer.alloc(w * h * 4, 255);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = data[(cy + y0 + y) * info.width + cx + x0 + x];
        rgba[(y * w + x) * 4 + 3] = Math.max(0, Math.min(255, Math.round(((v - 60) / 150) * 255)));
      }
    }
    await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
      .resize(116, 116, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .extend({ top: 6, bottom: 6, left: 6, right: 6, background: { r: 255, g: 255, b: 255, alpha: 0 } })
      .webp({ quality: 90, alphaQuality: 90, effort: 5 })
      .toFile(`public/icons/${names[i]}.webp`);
  }
  console.log('sliced', sheet);
}
console.log('done');
