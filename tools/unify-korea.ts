// The game starts on a unified Korean peninsula. This folds North Korea into the Korea entry of the
// baked world: one country in world.generated.json, one id on the map, and no border along the 38th
// parallel in lines.png. It edits the baked files in place and does nothing the second time.
//
// Run after `npm run bake`: npm run unify
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const WORLD = 'src/data/world.generated.json';
const IDS = 'public/map/ids.bin';
const LINES = 'public/map/lines.png';

interface C {
  id: string;
  iso2: string;
  name: string;
  nameEn: string;
  pop: number;
  gdp: number;
  rich: number;
  urban: number;
  hot: number;
  cold: number;
  humid: number;
  arid: number;
  health: number;
  lab: number;
  air: number;
  sea: number;
  airports: [number, number][];
  ports: [number, number][];
  neighbors: number[];
  near: number[];
  bbox: [number, number, number, number];
  core: [number, number, number, number];
  label: [number, number, number];
  area: number;
  tempC: number;
  rain: number;
}

const world = JSON.parse(readFileSync(WORLD, 'utf8')) as { width: number; height: number; countries: C[] };
const W = world.width;
const H = world.height;
const kor = world.countries.findIndex((c) => c.id === 'KOR');
const prk = world.countries.findIndex((c) => c.id === 'PRK');
if (kor < 0) throw new Error('no KOR in the world');
if (prk < 0) {
  console.log('already unified');
  process.exit(0);
}
if (kor > prk) throw new Error('expected KOR before PRK');

// ---------------------------------------------------------------------------------------------
// The id map
// ---------------------------------------------------------------------------------------------
function decode(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(W * H);
  let o = 0;
  let i = 4;
  while (i < data.length) {
    const value = data[i++];
    let run = 0;
    let shift = 0;
    while (true) {
      const b = data[i++];
      run |= (b & 127) << shift;
      if (b < 128) break;
      shift += 7;
    }
    out.fill(value, o, o + run);
    o += run;
  }
  if (o !== W * H) throw new Error(`id map is ${o} pixels, expected ${W * H}`);
  return out;
}

function encode(ids: Uint8Array): Uint8Array {
  const out: number[] = [W & 255, W >> 8, H & 255, H >> 8];
  let i = 0;
  while (i < ids.length) {
    const value = ids[i];
    let run = 1;
    while (i + run < ids.length && ids[i + run] === value) run++;
    out.push(value);
    let left = run;
    while (left >= 128) {
      out.push((left & 127) | 128);
      left >>= 7;
    }
    out.push(left);
    i += run;
  }
  return Uint8Array.from(out);
}

const raw = new Uint8Array(readFileSync(IDS));
if ((raw[0] | (raw[1] << 8)) !== W || (raw[2] | (raw[3] << 8)) !== H) throw new Error('id map size does not match the world');
const before = decode(raw);
const K = kor + 1;
const P = prk + 1;
const after = new Uint8Array(before.length);
for (let i = 0; i < before.length; i++) {
  const v = before[i];
  after[i] = v === P ? K : v > P && v < 255 ? v - 1 : v;
}

// ---------------------------------------------------------------------------------------------
// The border between the two, painted out of the green channel
// ---------------------------------------------------------------------------------------------
const a = world.countries[kor];
const b = world.countries[prk];
const bbox: [number, number, number, number] = [Math.min(a.bbox[0], b.bbox[0]), Math.min(a.bbox[1], b.bbox[1]), Math.max(a.bbox[2], b.bbox[2]), Math.max(a.bbox[3], b.bbox[3])];
const x0 = Math.max(0, Math.floor(bbox[0] * W) - 8);
const x1 = Math.min(W - 1, Math.ceil(bbox[2] * W) + 8);
const y0 = Math.max(0, Math.floor(bbox[1] * H) - 8);
const y1 = Math.min(H - 1, Math.ceil(bbox[3] * H) + 8);

const img = await sharp(LINES).raw().toBuffer({ resolveWithObject: true });
const ch = img.info.channels;
if (img.info.width !== W || img.info.height !== H) throw new Error('lines.png size does not match the world');
const px = img.data;
const REACH = 5;
let wiped = 0;
for (let y = y0; y <= y1; y++) {
  for (let x = x0; x <= x1; x++) {
    const o = (y * W + x) * ch + 1;
    if (px[o] === 0) continue;
    let south = false;
    let north = false;
    let other = false;
    for (let dy = -REACH; dy <= REACH && !other; dy++) {
      for (let dx = -REACH; dx <= REACH; dx++) {
        const yy = y + dy;
        const xx = x + dx;
        if (yy < 0 || yy >= H || xx < 0 || xx >= W) continue;
        const v = before[yy * W + xx];
        if (v === K) south = true;
        else if (v === P) north = true;
        else if (v > 0 && v < 255) other = true;
      }
    }
    // Only where the two Koreas meet, and never near a third country's border.
    if (south && north && !other) {
      px[o] = 0;
      wiped++;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The country itself
// ---------------------------------------------------------------------------------------------
const pop = a.pop + b.pop;
const mix = (key: 'gdp' | 'rich' | 'urban' | 'hot' | 'cold' | 'humid' | 'arid' | 'health' | 'tempC' | 'rain', digits = 3) => {
  const v = (a[key] * a.pop + b[key] * b.pop) / pop;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

// Head office and the name stay where Seoul is, now the middle of the country. The radius is how far
// that point is from the nearest coast or border on the merged map.
const best = { x: Math.round(a.label[0] * W), y: Math.round(a.label[1] * H), r: 40 };
for (let dy = -40; dy <= 40; dy++) {
  for (let dx = -40; dx <= 40; dx++) {
    const yy = best.y + dy;
    const xx = best.x + dx;
    if (yy < 0 || yy >= H || xx < 0 || xx >= W || after[yy * W + xx] === K) continue;
    best.r = Math.min(best.r, Math.hypot(dx, dy));
  }
}

const remap = (list: number[], self: number) => [...new Set(list.map((i) => (i === prk ? kor : i)).filter((i) => i !== self))].map((i) => (i > prk ? i - 1 : i));

const merged: C = {
  ...a,
  name: '통일 한국',
  nameEn: 'Unified Korea',
  pop,
  gdp: Math.round(mix('gdp', 0)),
  rich: mix('rich'),
  urban: mix('urban'),
  hot: mix('hot'),
  cold: mix('cold'),
  humid: mix('humid'),
  arid: mix('arid'),
  health: mix('health'),
  lab: Math.round((a.lab + b.lab) * 1e5) / 1e5,
  air: Math.max(a.air, b.air),
  sea: Math.max(a.sea, b.sea),
  airports: [...a.airports, ...b.airports],
  ports: [...a.ports, ...b.ports],
  neighbors: [...a.neighbors, ...b.neighbors],
  near: [...a.near, ...b.near],
  bbox,
  core: [Math.min(a.core[0], b.core[0]), Math.min(a.core[1], b.core[1]), Math.max(a.core[2], b.core[2]), Math.max(a.core[3], b.core[3])],
  label: [a.label[0], a.label[1], Math.round(Math.max(best.r, a.label[2] + 4) * 10) / 10],
  area: a.area + b.area,
  tempC: mix('tempC', 1),
  rain: Math.round(mix('rain', 0)),
};
world.countries[kor] = merged;
world.countries.splice(prk, 1);
world.countries.forEach((c, i) => {
  c.neighbors = remap(c.neighbors, i < prk ? i : i + 1);
  c.near = remap(c.near, i < prk ? i : i + 1).filter((n) => !c.neighbors.includes(n)).slice(0, 6);
});

writeFileSync(WORLD, JSON.stringify(world));
writeFileSync(IDS, encode(after));
await sharp(px, { raw: { width: W, height: H, channels: ch } }).png({ compressionLevel: 9 }).toFile(`${LINES}.tmp`);
writeFileSync(LINES, readFileSync(`${LINES}.tmp`));
const { unlinkSync } = await import('node:fs');
unlinkSync(`${LINES}.tmp`);

console.log(`unified: ${world.countries.length} countries, ${merged.name} ${Math.round(pop / 1e4).toLocaleString('ko-KR')}만 명, 1인 소득 $${merged.gdp}`);
console.log(`label ${merged.label.join(', ')} · border pixels cleared ${wiped} · neighbours ${merged.neighbors.map((i) => world.countries[i].id).join(', ')}`);
