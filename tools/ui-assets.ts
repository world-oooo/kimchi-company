// npm run ui-assets: turns the Higgsfield generations in assets-src/ui/ into the interface pieces in
// public/images/ui/. Pieces drawn on flat magenta lose the magenta (alpha from how magenta a pixel
// is, then the magenta is taken back out of the edge colours), are cropped to what is drawn, and
// frames and buttons are made exactly symmetric by mirroring their top-left quarter. Textures are
// made to tile by blending them with themselves shifted half a tile. Everything leaves as webp.
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = 'assets-src/ui';
const OUT = 'public/images/ui';
/** Steps on the way that the game does not load (the lacquer the grain comes from, the whole ticker). */
const CUT = 'assets-src/ui/cut';
mkdirSync(OUT, { recursive: true });
mkdirSync(CUT, { recursive: true });

interface Raw {
  data: Buffer;
  w: number;
  h: number;
}

async function load(file: string): Promise<Raw> {
  const { data, info } = await sharp(join(SRC, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** The background colour: the median of the pixels along the image's edge. */
function edgeColour(img: Raw): [number, number, number] {
  const samples: number[][] = [[], [], []];
  const take = (x: number, y: number) => {
    for (let c = 0; c < 3; c++) samples[c].push(img.data[(y * img.w + x) * 4 + c]);
  };
  for (let x = 0; x < img.w; x += 7) {
    take(x, 2);
    take(x, img.h - 3);
  }
  for (let y = 0; y < img.h; y += 7) {
    take(2, y);
    take(img.w - 3, y);
  }
  return samples.map((s) => s.sort((a, b) => a - b)[s.length >> 1]) as [number, number, number];
}

/** Magenta out: a pixel's "magenta-ness" is min(R, B) - G. Below 70 it is solid (kimchi red has a
 *  little blue); near the background's own value it is gone, and in between the background colour
 *  (measured on the image's edge: the model's magenta is never exactly #FF00FF) is unmixed from it. */
function keyMagenta(img: Raw): Raw {
  const out = Buffer.from(img.data);
  const K = edgeColour(img);
  const full = Math.min(K[0], K[2]) - K[1] - 18;
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const m = Math.min(r, b) - g;
    let a = m <= 70 ? 1 : m >= full ? 0 : 1 - (m - 70) / (full - 70);
    if (a <= 0.02) {
      out[i + 3] = 0;
      out[i] = out[i + 1] = out[i + 2] = 0;
      continue;
    }
    if (a < 1) {
      // C = a*F + (1 - a)*K  =>  F = (C - (1 - a)*K) / a
      out[i] = Math.max(0, Math.min(255, Math.round((r - (1 - a) * K[0]) / a)));
      out[i + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - a) * K[1]) / a)));
      out[i + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - a) * K[2]) / a)));
      // What is left of a pink cast on dark edges goes too.
      const spill = Math.min(out[i], out[i + 2]) - out[i + 1];
      if (spill > 40) {
        out[i] -= Math.round((spill - 40) * 0.6);
        out[i + 2] -= Math.round((spill - 40) * 0.6);
      }
    }
    out[i + 3] = Math.round(a * 255);
  }
  return { data: out, w: img.w, h: img.h };
}

/** The smallest box around everything not transparent. */
function bbox(img: Raw, min = 110): { x: number; y: number; w: number; h: number } {
  let x0 = img.w;
  let y0 = img.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.data[(y * img.w + x) * 4 + 3] > min) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function crop(img: Raw, box: { x: number; y: number; w: number; h: number }): Raw {
  const out = Buffer.alloc(box.w * box.h * 4);
  for (let y = 0; y < box.h; y++) img.data.copy(out, y * box.w * 4, ((box.y + y) * img.w + box.x) * 4, ((box.y + y) * img.w + box.x + box.w) * 4);
  return { data: out, w: box.w, h: box.h };
}

/** Mirrors the top-left quarter into the other three, so a frame or a button is exactly symmetric. */
function mirror4(img: Raw, vertical = true): Raw {
  const w = img.w % 2 ? img.w - 1 : img.w;
  const h = img.h % 2 ? img.h - 1 : img.h;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = x < w / 2 ? x : w - 1 - x;
      const sy = !vertical || y < h / 2 ? y : h - 1 - y;
      img.data.copy(out, (y * w + x) * 4, (sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4);
    }
  return { data: out, w, h };
}

/** Left half mirrored onto the right only (a button lit from above keeps its top and bottom). */
const mirrorLR = (img: Raw) => mirror4(img, false);

/** Blends a texture with itself shifted half a tile, so its edges meet: the middle is the original,
 *  the borders are the shifted copy, which is continuous across the tile's edge. */
function makeTileable(img: Raw): Raw {
  const { w, h } = img;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = Math.min(x, w - 1 - x) / (w / 2);
      const dy = Math.min(y, h - 1 - y) / (h / 2);
      const t = Math.min(1, Math.min(dx, dy) * 2.2);
      const sx = (x + w / 2) % w;
      const sy = (y + h / 2) % h;
      const a = (y * w + x) * 4;
      const b = (sy * w + sx) * 4;
      for (let c = 0; c < 3; c++) out[a + c] = Math.round(img.data[a + c] * t + img.data[b + c] * (1 - t));
      out[a + 3] = 255;
    }
  return { data: out, w, h };
}

async function save(img: Raw, name: string, width?: number, quality = 88, dir = OUT) {
  let s = sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } });
  if (width && img.w > width) s = s.resize({ width });
  const info = await s.webp({ quality, alphaQuality: 95, effort: 6 }).toFile(join(dir, `${name}.webp`));
  console.log(`${name}.webp ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)} KB`);
}

const has = (f: string) => existsSync(join(SRC, f));

// ---------------------------------------------------------------------------------------------
if (has('tree-sky.png')) {
  const img = await load('tree-sky.png');
  await save(img, 'tree-sky', 2400, 80);
}
if (has('lacquer.png')) await save(makeTileable(await load('lacquer.png')), 'lacquer', 512, 82, CUT);
if (has('hanji.png')) await save(makeTileable(await load('hanji.png')), 'hanji', 512, 82);
for (const [file, name, width] of [
  ['node-ring.png', 'node-ring', 256],
  ['cap-ring.png', 'cap-ring', 320],
] as const) {
  if (!has(file)) continue;
  const k = keyMagenta(await load(file));
  await save(mirrorLR(crop(k, bbox(k))), name, width);
}
if (has('frame.png')) {
  const k = keyMagenta(await load('frame.png'));
  await save(mirror4(crop(k, bbox(k))), 'frame', 512);
}
for (const [file, name] of [
  ['btn-red.png', 'btn-red'],
  ['btn-navy.png', 'btn-navy'],
  ['btn-wine.png', 'btn-wine'],
  ['ticker.png', 'ticker'],
] as const) {
  if (!has(file)) continue;
  const k = keyMagenta(await load(file));
  await save(file === 'ticker.png' ? crop(k, bbox(k)) : mirrorLR(crop(k, bbox(k))), name, 1400, 88, file === 'ticker.png' ? CUT : OUT);
}

// ---------------------------------------------------------------------------------------------
// Pieces made from the pieces above.
const done = (name: string, dir = OUT) => existsSync(join(dir, `${name}.webp`));

/** A ring for a node that is not open yet: the same brass, dulled and darkened, baked so the tree
 *  needs no filter at run time. */
async function dim(name: string, out: string) {
  if (!done(name)) return;
  const info = await sharp(join(OUT, `${name}.webp`))
    .modulate({ saturation: 0.25, brightness: 0.55 })
    .webp({ quality: 88, alphaQuality: 95, effort: 6 })
    .toFile(join(OUT, `${out}.webp`));
  console.log(`${out}.webp ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)} KB`);
}
await dim('node-ring', 'node-ring-dim');
await dim('cap-ring', 'cap-ring-dim');

/** The lacquer's grain alone, as light and dark specks on transparency, to lay over any panel colour. */
if (done('lacquer', CUT)) {
  // Softened first: the grain should read as a brushed surface, not as specks.
  const { data, info } = await sharp(join(CUT, 'lacquer.webp')).resize(256, 256).blur(0.8).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const lum = new Float32Array(info.width * info.height);
  let mean = 0;
  for (let i = 0; i < lum.length; i++) {
    lum[i] = 0.3 * data[i * 4] + 0.55 * data[i * 4 + 1] + 0.15 * data[i * 4 + 2];
    mean += lum[i];
  }
  mean /= lum.length;
  const out = Buffer.alloc(lum.length * 4);
  for (let i = 0; i < lum.length; i++) {
    const d = lum[i] - mean;
    const v = d > 0 ? 255 : 0;
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
    out[i * 4 + 3] = Math.min(34, Math.round(Math.abs(d) * 4));
  }
  const res = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 85, alphaQuality: 90 }).toFile(join(OUT, 'grain.webp'));
  console.log(`grain.webp ${res.width}x${res.height} ${(res.size / 1024).toFixed(0)} KB`);
}

/** The news ticker in two parts: the plaque (with its rivets at both ends) and the folded ribbon tail. */
if (done('ticker', CUT)) {
  const meta = await sharp(join(CUT, 'ticker.webp')).metadata();
  const w = meta.width!;
  const h = meta.height!;
  const plaque = await sharp(join(CUT, 'ticker.webp')).extract({ left: 186, top: 0, width: w - 186, height: h }).webp({ quality: 88, alphaQuality: 95 }).toFile(join(OUT, 'ticker-plaque.webp'));
  console.log(`ticker-plaque.webp ${plaque.width}x${plaque.height}`);
  const ribbon = await sharp(join(CUT, 'ticker.webp')).extract({ left: 0, top: 0, width: 92, height: h }).webp({ quality: 88, alphaQuality: 95 }).toFile(join(OUT, 'ticker-ribbon.webp'));
  console.log(`ticker-ribbon.webp ${ribbon.width}x${ribbon.height}`);
}
