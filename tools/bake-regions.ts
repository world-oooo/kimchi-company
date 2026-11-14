// Bakes the map's states and provinces, so the map can colour our spread region by region instead of
// as scattered dots:
//   public/map/regions.bin   region id per map pixel (16-bit), run-length encoded
//   public/map/regions.json  per region: country, Korean and English name, share of the country's
//                            people, centre on the map, size in pixels
//   public/map/lines.png     alpha channel: the borders between regions inside a country (255 = none)
//
// Sources:
//   The borders: Natural Earth 1:10m Admin 1 – States, Provinces v5.1.1 (public domain), from the
//   official distribution that naturalearthdata.com links to, unzipped into tools/.cache/ne-admin1
//     https://naciscdn.org/naturalearth/10m/cultural/ne_10m_admin_1_states_provinces.zip
//   The people: the European Commission JRC's GHS-POP R2023A population grid for 2025 (© European
//   Union 2023, reuse authorised with the source acknowledged), baked onto the map's pixels by
//   `npm run people` into tools/.cache/people.bin.gz (see bake-people.ts for the citation)
// A region's share of its country's people is the people on its pixels; people on the coast's edge,
// where a pixel of the map is sea, count for the nearest region within a few pixels.
// It reads the baked ids.bin and lines.png, so run it after `npm run bake` and `npm run unify`:
//   npm run regions
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { latToY, lonToX, MAP_H as H, MAP_W as W, rowToLat } from '../src/data/projection';

const SOURCE = 'tools/.cache/ne-admin1/ne_10m_admin_1_states_provinces';
const PEOPLE = 'tools/.cache/people.bin.gz';
const IDS = 'public/map/ids.bin';
const LINES = 'public/map/lines.png';
const WORLD = 'src/data/world.generated.json';

interface Country {
  id: string;
  name: string;
  nameEn: string;
  pop: number;
}
const countries: Country[] = JSON.parse(readFileSync(WORLD, 'utf8')).countries;

// ---------------------------------------------------------------------------------------------
// The shapefile: polygons from .shp, names from .dbf (UTF-8, as its .cpg says)
// ---------------------------------------------------------------------------------------------
function readShapes(path: string): number[][][][] {
  const buf = readFileSync(path);
  const out: number[][][][] = [];
  let o = 100;
  while (o + 8 <= buf.length) {
    const bytes = buf.readInt32BE(o + 4) * 2;
    const c = o + 8;
    const type = buf.readInt32LE(c);
    const rings: number[][][] = [];
    // Polygon, PolygonZ and PolygonM all start with the same x and y layout.
    if (type === 5 || type === 15 || type === 25) {
      const parts = buf.readInt32LE(c + 36);
      const points = buf.readInt32LE(c + 40);
      const partsAt = c + 44;
      const pointsAt = partsAt + parts * 4;
      for (let p = 0; p < parts; p++) {
        const start = buf.readInt32LE(partsAt + p * 4);
        const end = p + 1 < parts ? buf.readInt32LE(partsAt + (p + 1) * 4) : points;
        const ring: number[][] = [];
        for (let i = start; i < end; i++) ring.push([buf.readDoubleLE(pointsAt + i * 16), buf.readDoubleLE(pointsAt + i * 16 + 8)]);
        rings.push(ring);
      }
    }
    out.push(rings);
    o = c + bytes;
  }
  return out;
}

function readTable(path: string, want: string[]): Record<string, string>[] {
  const buf = readFileSync(path);
  const count = buf.readUInt32LE(4);
  const headerLength = buf.readUInt16LE(8);
  const recordLength = buf.readUInt16LE(10);
  const fields: { name: string; length: number }[] = [];
  for (let o = 32; buf[o] !== 0x0d; o += 32) fields.push({ name: buf.toString('latin1', o, o + 11).replace(/\0[\s\S]*$/, ''), length: buf[o + 16] });
  const rows: Record<string, string>[] = [];
  for (let r = 0; r < count; r++) {
    let o = headerLength + r * recordLength + 1;
    const row: Record<string, string> = {};
    for (const f of fields) {
      if (want.includes(f.name)) row[f.name] = buf.toString('utf8', o, o + f.length).replace(/\0/g, '').trim();
      o += f.length;
    }
    rows.push(row);
  }
  return rows;
}

const shapes = readShapes(`${SOURCE}.shp`);
const table = readTable(`${SOURCE}.dbf`, ['name', 'name_ko', 'name_en', 'adm0_a3', 'type_en']);
if (shapes.length !== table.length) throw new Error(`${shapes.length} shapes but ${table.length} rows`);
console.log(`${shapes.length} states and provinces`);

// Natural Earth now and then splits one state over two records with the same names and type (Malawi's
// Chitipa, the Tashkent region): those become one region, under the first record.
const canon = new Uint16Array(shapes.length + 1);
const firstWith = new Map<string, number>();
table.forEach((row, r) => {
  const signature = `${row.adm0_a3}|${row.name}|${row.name_en}|${row.type_en}`;
  if (!firstWith.has(signature)) firstWith.set(signature, r + 1);
  canon[r + 1] = firstWith.get(signature)!;
});

// ---------------------------------------------------------------------------------------------
// The baked map: which country each pixel belongs to, and where people live
// ---------------------------------------------------------------------------------------------
function readIds(): Uint8Array {
  const data = readFileSync(IDS);
  const width = data[0] | (data[1] << 8);
  const height = data[2] | (data[3] << 8);
  if (width !== W || height !== H) throw new Error(`ids.bin is ${width}×${height}, the map is ${W}×${H}`);
  const out = new Uint8Array(W * H);
  let o = 0;
  let i = 4;
  while (i < data.length) {
    const value = data[i++];
    let run = 0;
    let shift = 0;
    for (;;) {
      const b = data[i++];
      run |= (b & 127) << shift;
      if (b < 128) break;
      shift += 7;
    }
    out.fill(value, o, o + run);
    o += run;
  }
  return out;
}
const ids = readIds();
const playable = (id: number) => id > 0 && id < 255;
const linesRgb = await sharp(LINES).removeAlpha().raw().toBuffer();

// ---------------------------------------------------------------------------------------------
// Rasterise every state into a temporary index map: even-odd scanlines, as bake-world does
// ---------------------------------------------------------------------------------------------
const raw = new Uint16Array(W * H); // record index + 1
function fillPolygon(rings: number[][][], value: number) {
  const rows = new Map<number, number[]>();
  for (const ring of rings) {
    // Rings that cross the antimeridian jump from +180 to -180: keep longitude continuous and wrap x.
    let offset = 0;
    const flat = ring.map(([lon, lat], i) => {
      if (i > 0) {
        const step = lon + offset - ring[i - 1][0] - offset;
        if (step > 180) offset -= 360;
        else if (step < -180) offset += 360;
      }
      return [lon + offset, lat];
    });
    for (let i = 0; i < flat.length - 1; i++) {
      const x0 = lonToX(flat[i][0]);
      const y0 = latToY(flat[i][1]);
      const x1 = lonToX(flat[i + 1][0]);
      const y1 = latToY(flat[i + 1][1]);
      if (y0 === y1) continue;
      const start = Math.max(0, Math.ceil(Math.min(y0, y1) - 0.5));
      const end = Math.min(H - 1, Math.ceil(Math.max(y0, y1) - 0.5) - 1);
      for (let y = start; y <= end; y++) {
        const t = (y + 0.5 - y0) / (y1 - y0);
        let list = rows.get(y);
        if (!list) rows.set(y, (list = []));
        list.push(x0 + t * (x1 - x0));
      }
    }
  }
  for (const [y, xs] of rows) {
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = Math.ceil(xs[i] - 0.5);
      const b = Math.ceil(xs[i + 1] - 0.5) - 1;
      for (let x = a; x <= b; x++) raw[y * W + (((x % W) + W) % W)] = value;
    }
  }
}
shapes.forEach((rings, r) => fillPolygon(rings, canon[r + 1]));

// ---------------------------------------------------------------------------------------------
// Each state belongs to the country most of its pixels fall in on our map. That follows the map's own
// merges (Hong Kong into China, North Korea into Korea) without a table of codes.
// ---------------------------------------------------------------------------------------------
const votes = new Map<number, Map<number, number>>();
for (let i = 0; i < W * H; i++) {
  const r = raw[i];
  if (!r || !playable(ids[i])) continue;
  let v = votes.get(r);
  if (!v) votes.set(r, (v = new Map()));
  v.set(ids[i], (v.get(ids[i]) ?? 0) + 1);
}
const countryOf = new Map<number, number>();
for (const [r, v] of votes) countryOf.set(r, [...v].sort((a, b) => b[1] - a[1])[0][0]);

// A pixel keeps its state only when the state belongs to the pixel's country.
const assign = new Uint16Array(W * H);
let queue = new Int32Array(W * H);
let head = 0;
let tail = 0;
for (let i = 0; i < W * H; i++) {
  const r = raw[i];
  if (r && playable(ids[i]) && countryOf.get(r) === ids[i]) {
    assign[i] = r;
    queue[tail++] = i;
  }
}
// The rest of each country's land goes to the nearest of its own states, flooding outward.
while (head < tail) {
  const p = queue[head++];
  const x = p % W;
  const y = (p - x) / W;
  const k = ids[p];
  const v = assign[p];
  const next = [y * W + ((x + 1) % W), y * W + ((x + W - 1) % W), y > 0 ? p - W : -1, y < H - 1 ? p + W : -1];
  for (const q of next) {
    if (q < 0 || assign[q] || ids[q] !== k) continue;
    assign[q] = v;
    queue[tail++] = q;
  }
}
queue = new Int32Array(0);

// Countries with no state of their own on the map are one region; specks the flood could not reach
// (islands cut off by sea) go to the country's state with the nearest centre.
const SYNTHETIC = shapes.length + 1;
const centre = new Map<number, { sx: number; cx: number; cy: number; n: number }>();
const angle = (x: number) => ((x + 0.5) / W) * Math.PI * 2;
for (let i = 0; i < W * H; i++) {
  const r = assign[i];
  if (!r) continue;
  const x = i % W;
  const y = (i - x) / W;
  let c = centre.get(r);
  if (!c) centre.set(r, (c = { sx: 0, cx: 0, cy: 0, n: 0 }));
  c.sx += Math.sin(angle(x));
  c.cx += Math.cos(angle(x));
  c.cy += y;
  c.n++;
}
const statesOf = new Map<number, number[]>();
for (const [r] of centre) {
  const k = countryOf.get(r)!;
  if (!statesOf.has(k)) statesOf.set(k, []);
  statesOf.get(k)!.push(r);
}
const centreXY = (r: number): [number, number] => {
  const c = centre.get(r)!;
  const a = Math.atan2(c.sx, c.cx);
  return [((((a / (Math.PI * 2)) * W - 0.5) % W) + W) % W, c.cy / c.n];
};
let strays = 0;
let whole = 0;
for (let i = 0; i < W * H; i++) {
  if (assign[i] || !playable(ids[i])) continue;
  const k = ids[i];
  const states = statesOf.get(k);
  if (!states) {
    // A whole-country region, numbered after the real states.
    assign[i] = SYNTHETIC + k;
    whole++;
    continue;
  }
  const x = i % W;
  const y = (i - x) / W;
  let best = states[0];
  let bestD = Infinity;
  for (const r of states) {
    const [cx, cy] = centreXY(r);
    const dx = Math.min(Math.abs(cx - x), W - Math.abs(cx - x));
    const d = dx * dx + (cy - y) * (cy - y);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  assign[i] = best;
  strays++;
}
console.log(`${strays} stray pixels joined their nearest state, ${whole} pixels in countries with no states`);

// ---------------------------------------------------------------------------------------------
// Number the regions 1..N, country by country, and measure each one
// ---------------------------------------------------------------------------------------------
interface Region {
  key: number;
  country: number; // index into world.generated.json
  name: string;
  nameEn: string;
  /** People, from the population grid. */
  weight: number;
  /** Land in true area (pixels shrink toward the poles), for a country the grid has no one in. */
  area: number;
  pixels: number;
  sx: number;
  cx: number;
  cy: number;
}
const byKey = new Map<number, Region>();
for (let i = 0; i < W * H; i++) {
  const key = assign[i];
  if (!key) continue;
  let r = byKey.get(key);
  if (!r) {
    const k = key > shapes.length ? key - SYNTHETIC : countryOf.get(key)!;
    const row = key > shapes.length ? null : table[key - 1];
    const fallback = countries[k - 1];
    byKey.set(
      key,
      (r = {
        key,
        country: k - 1,
        name: row ? row.name_ko || row.name || row.name_en : fallback.name,
        nameEn: row ? row.name_en || row.name : fallback.nameEn,
        weight: 0,
        area: 0,
        pixels: 0,
        sx: 0,
        cx: 0,
        cy: 0,
      }),
    );
  }
  const x = i % W;
  const y = (i - x) / W;
  r.area += Math.cos((rowToLat(y) * Math.PI) / 180);
  r.pixels++;
  r.sx += Math.sin(angle(x));
  r.cx += Math.cos(angle(x));
  r.cy += y;
}

// The people on each region's pixels. A coastal city often spills onto pixels the map draws as sea, so
// people on a pixel with no region count for the nearest region within a few pixels.
const people = new Float32Array(new Uint8Array(gunzipSync(readFileSync(PEOPLE))).buffer);
if (people.length !== W * H) throw new Error(`${PEOPLE} holds ${people.length} pixels, the map has ${W * H}`);
let onLand = 0;
let offshore = 0;
let nowhere = 0;
for (let i = 0; i < W * H; i++) {
  const v = people[i];
  if (!(v > 0)) continue;
  let key = assign[i];
  if (key) onLand += v;
  else {
    const x0 = i % W;
    const y0 = (i - x0) / W;
    for (let reach = 1; reach <= 4 && !key; reach++)
      for (let dy = -reach; dy <= reach && !key; dy++)
        for (let dx = -reach; dx <= reach && !key; dx++) {
          const y = y0 + dy;
          if (y < 0 || y >= H) continue;
          key = assign[y * W + (((x0 + dx) % W) + W) % W];
        }
    if (key) offshore += v;
    else {
      nowhere += v;
      continue;
    }
  }
  byKey.get(key)!.weight += v;
}
console.log(`${(onLand / 1e9).toFixed(3)} billion people in regions, ${(offshore / 1e6).toFixed(1)} million from the coast's edge, ${(nowhere / 1e6).toFixed(1)} million on no country`);

// A country the grid has no one in (a speck of an island) shares out by land.
const ofCountry = new Map<number, Region[]>();
for (const r of byKey.values()) {
  if (!ofCountry.has(r.country)) ofCountry.set(r.country, []);
  ofCountry.get(r.country)!.push(r);
}
for (const list of ofCountry.values()) {
  if (list.some((r) => r.weight > 0)) continue;
  for (const r of list) r.weight = r.area;
}
const regions = [...byKey.values()].sort((a, b) => a.country - b.country || b.weight - a.weight);
const idOf = new Map(regions.map((r, i) => [r.key, i + 1]));

// The same name twice in one country: tell them apart. Unified Korea has two 강원도, north and south. A
// city and the province round it often share a name (키예프, 코크): the city is called a city. And
// Natural Earth sometimes gives a group of small districts their old province's Korean name (Latvia's
// municipalities all read 발미에라): those keep their own local names instead, unless a district's own
// name is the one shown.
const rowOf = (r: Region) => (r.key <= shapes.length ? table[r.key - 1] : null);
const cityLike = (row: Record<string, string>) => /city/i.test(row.type_en) || /\bcity\b|^grad |^ciudad /i.test(row.name);
function repeats(): Region[][] {
  const groups = new Map<string, Region[]>();
  for (const r of regions) {
    const k = `${r.country}|${r.name}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return [...groups.values()].filter((list) => list.length > 1);
}
for (const list of repeats()) {
  if (list.every((r) => ['PRK', 'KOR'].includes(rowOf(r)?.adm0_a3 ?? ''))) {
    for (const r of list) r.name = `${r.name}(${rowOf(r)!.adm0_a3 === 'PRK' ? '북' : '남'})`;
    continue;
  }
  const cities = list.filter((r) => rowOf(r) && cityLike(rowOf(r)!));
  if (cities.length && cities.length < list.length) for (const r of cities) r.name = `${r.name} 시`;
}
for (const list of repeats()) {
  const owners = list.filter((r) => rowOf(r) && rowOf(r)!.name === rowOf(r)!.name_en);
  for (const r of list) if (rowOf(r) && (owners.length !== 1 || owners[0] !== r)) r.name = rowOf(r)!.name;
}
for (const list of repeats()) for (const r of list) r.name = `${r.name} (${rowOf(r)?.type_en || r.nameEn})`;
for (const list of repeats()) list.forEach((r, i) => (r.name = `${r.name} ${i + 1}`));

const totals = new Map<number, number>();
for (const r of regions) totals.set(r.country, (totals.get(r.country) ?? 0) + r.weight);
const fix = (v: number, n: number) => Number(v.toFixed(n));
const rows = regions.map((r) => {
  const a = Math.atan2(r.sx, r.cx);
  const u = ((((a / (Math.PI * 2)) * W - 0.5 + W) % W) + 0.5) / W;
  const v = (r.cy / r.pixels + 0.5) / H;
  return [r.country, r.name, r.nameEn, fix(r.weight / totals.get(r.country)!, 5), fix(u, 5), fix(v, 5), r.pixels];
});
writeFileSync(
  'public/map/regions.json',
  JSON.stringify({
    source: 'Borders: Natural Earth 1:10m Admin 1 – States, Provinces v5.1.1 (public domain), naciscdn.org. People: GHS-POP R2023A, epoch 2025 (Schiavina et al. 2023, European Commission, Joint Research Centre, doi:10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE; © European Union 2023).',
    fields: ['country', 'name', 'nameEn', 'share', 'u', 'v', 'pixels'],
    regions: rows,
  }),
);
const missing = countries.map((_, k) => k).filter((k) => !totals.has(k));
console.log(`${regions.length} regions in ${totals.size} countries${missing.length ? `; no land on the map: ${missing.map((k) => countries[k].id).join(', ')}` : ''}`);

// ---------------------------------------------------------------------------------------------
// regions.bin: width, height, count, then runs of (16-bit id, varint length)
// ---------------------------------------------------------------------------------------------
const ridAt = new Uint16Array(W * H);
for (let i = 0; i < W * H; i++) ridAt[i] = assign[i] ? idOf.get(assign[i])! : 0;
const bytes: number[] = [W & 255, W >> 8, H & 255, H >> 8, regions.length & 255, regions.length >> 8];
for (let i = 0; i < W * H; ) {
  const value = ridAt[i];
  let run = 1;
  while (i + run < W * H && ridAt[i + run] === value) run++;
  bytes.push(value & 255, value >> 8);
  let n = run;
  while (n >= 128) {
    bytes.push((n & 127) | 128);
    n >>>= 7;
  }
  bytes.push(n);
  i += run;
}
writeFileSync('public/map/regions.bin', Buffer.from(bytes));
console.log(`regions.bin ${(bytes.length / 1024).toFixed(0)} KB`);

// ---------------------------------------------------------------------------------------------
// Borders between regions of the same country, softened a little, into the alpha of lines.png.
// Stored as 255 minus the line so a browser that premultiplies alpha leaves the colour channels alone.
// ---------------------------------------------------------------------------------------------
const edge = Buffer.alloc(W * H);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const r = ridAt[i];
    if (!r) continue;
    const right = y * W + ((x + 1) % W);
    const down = y < H - 1 ? i + W : -1;
    if ((ridAt[right] && ridAt[right] !== r && ids[right] === ids[i]) || (down >= 0 && ridAt[down] && ridAt[down] !== r && ids[down] === ids[i])) edge[i] = 255;
  }
}
// Kept to one channel: without greyscale() sharp hands the blur back as three, and the lines land a third of the way along.
const blurred = await sharp(edge, { raw: { width: W, height: H, channels: 1 } }).blur(0.6).greyscale().raw().toBuffer({ resolveWithObject: true });
if (blurred.info.channels !== 1) throw new Error(`blur came back with ${blurred.info.channels} channels`);
const soft = blurred.data;
const rgba = Buffer.alloc(W * H * 4);
for (let i = 0; i < W * H; i++) {
  rgba[i * 4] = linesRgb[i * 3];
  rgba[i * 4 + 1] = linesRgb[i * 3 + 1];
  rgba[i * 4 + 2] = linesRgb[i * 3 + 2];
  rgba[i * 4 + 3] = 255 - Math.min(255, soft[i] * 1.7);
}
await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(LINES);
console.log('done');
