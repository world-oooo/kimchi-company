// Bakes the playable world from public data:
//   public/map/earth.webp   NASA Blue Marble (July), brightened, with a painted sea and real clouds
//   public/map/lines.png    R coastlines, G borders, B where people live (from NASA Black Marble)
//   public/map/ids.bin      country index per pixel, run-length encoded
//   src/data/world.generated.json
//
// Sources: Natural Earth 1:50m via world-atlas (public domain), NASA imagery (public domain),
// World Bank Open Data (CC BY 4.0), OurAirports (public domain).
//
// Run with: npm run bake
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { feature, mesh, neighbors } from 'topojson-client';
import iso from 'i18n-iso-countries';
import { latToY, lonToX, MAP_H as H, MAP_W as W, rowToLat } from '../src/data/projection';

const CACHE = 'tools/.cache';
const TOP_LAT = 84;
const BOTTOM_LAT = -60;

// ---------------------------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------------------------
mkdirSync(CACHE, { recursive: true });
mkdirSync('public/map', { recursive: true });

async function cached(url: string, file: string): Promise<Buffer> {
  const path = `${CACHE}/${file}`;
  if (!existsSync(path)) {
    console.log('download', url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} for ${url}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(path);
}

type Row = { countryiso3code: string; date: string; value: number | null };
async function indicator(code: string): Promise<Map<string, number>> {
  const buf = await cached(
    `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&per_page=20000&date=2008:2024`,
    `wb-${code}.json`,
  );
  const rows: Row[] = JSON.parse(buf.toString())[1] ?? [];
  const best = new Map<string, { y: number; v: number }>();
  for (const r of rows) {
    if (r.value == null || !r.countryiso3code) continue;
    const y = Number(r.date);
    const prev = best.get(r.countryiso3code);
    if (!prev || y > prev.y) best.set(r.countryiso3code, { y, v: r.value });
  }
  return new Map([...best].map(([k, b]) => [k, b.v]));
}

const [popWb, gdpWb, urbanWb, healthWb, airWb, teuWb, rainWb] = await Promise.all(
  ['SP.POP.TOTL', 'NY.GDP.PCAP.CD', 'SP.URB.TOTL.IN.ZS', 'SH.XPD.CHEX.PC.CD', 'IS.AIR.PSGR', 'IS.SHP.GOOD.TU', 'AG.LND.PRCP.MM'].map(indicator),
);
const metaRows: { id: string; region: { value: string }; capitalCity: string; longitude: string; latitude: string }[] = JSON.parse(
  (await cached('https://api.worldbank.org/v2/country?format=json&per_page=400', 'wb-meta.json')).toString(),
)[1];
const metaById = new Map(metaRows.map((m) => [m.id, m]));

// Places the World Bank does not cover or covers only partly. Rounded public estimates.
const MANUAL: Record<string, { pop?: number; gdp?: number; urban?: number; health?: number; air?: number; teu?: number; rain?: number; region?: string; capital?: [number, number] }> = {
  TWN: { pop: 23_400_000, gdp: 33_000, urban: 80, health: 1900, air: 45e6, teu: 15e6, rain: 2400, region: 'East Asia & Pacific', capital: [121.56, 25.03] },
  ESH: { pop: 590_000, gdp: 2500, urban: 87, health: 80, air: 1e5, teu: 0, rain: 80, region: 'Middle East, North Africa, Afghanistan & Pakistan', capital: [-13.2, 27.15] },
  PRK: { gdp: 1200, health: 40, air: 2e5, teu: 0, urban: 63, rain: 1054 },
  GRL: { pop: 56_000, gdp: 55_000, urban: 87, health: 6000, air: 0, teu: 30_000, rain: 300, region: 'Europe & Central Asia', capital: [-51.72, 64.18] },
  XKX: { urban: 50, health: 250, air: 2e6, rain: 800 },
  PSE: { air: 0, teu: 0 },
};

// Mean annual temperature comes from latitude, corrected where ocean currents or altitude decide.
const TEMP_FIX: Record<string, number> = {
  GBR: 8, IRL: 8, FRA: 6, DEU: 6, NLD: 7, BEL: 7, DNK: 7, NOR: 8, SWE: 4, FIN: 2, ISL: 12, CHE: 2, AUT: 3, POL: 3,
  CZE: 4, ESP: 2, PRT: 3, ITA: 2, GRC: 2, MNG: -7, KAZ: -3, KGZ: -7, TJK: -6, AFG: -4, NPL: -4, BTN: -8, BOL: -8, PER: -6, CHL: -2, ETH: -5, ARG: 0, GRL: -14, CAN: -2, RUS: -1, USA: 1,
};
const REGION_KO: Record<string, string> = {
  'East Asia & Pacific': '동아시아·태평양',
  'Europe & Central Asia': '유럽·중앙아시아',
  'Latin America & Caribbean': '중남미',
  'Latin America & Caribbean ': '중남미',
  'Middle East, North Africa, Afghanistan & Pakistan': '중동·북아프리카',
  'Middle East & North Africa': '중동·북아프리카',
  'North America': '북미',
  'South Asia': '남아시아',
  'Sub-Saharan Africa': '사하라 이남 아프리카',
  'Sub-Saharan Africa ': '사하라 이남 아프리카',
};

// ---------------------------------------------------------------------------------------------
// Map features
// ---------------------------------------------------------------------------------------------
const topo = JSON.parse(readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8'));
const geoms: any[] = topo.objects.countries.geometries;
const toIso3 = (g: any): string | undefined => {
  const name: string = g.properties.name;
  if (name === 'Kosovo') return 'XKX';
  if (name === 'Somaliland') return 'SOM';
  if (name === 'N. Cyprus') return 'CYP';
  if (!g.id) return undefined;
  return iso.numericToAlpha3(g.id);
};

// Land that stays on the map but never takes part in the game.
const INERT = new Set([
  'Antarctica', 'Fr. S. Antarctic Lands', 'Heard I. and McDonald Is.', 'S. Geo. and the Is.', 'Indian Ocean Ter.', 'Br. Indian Ocean Ter.',
  'Ashmore and Cartier Is.', 'Siachen Glacier', 'Pitcairn Is.', 'Saint Helena', 'Niue', 'Norfolk Island', 'Falkland Is.', 'Wallis and Futuna Is.',
  'Cook Is.', 'Fr. Polynesia', 'Tonga', 'Samoa', 'American Samoa', 'Kiribati', 'Marshall Is.', 'Micronesia', 'N. Mariana Is.', 'Guam', 'Palau',
  'Nauru', 'Seychelles', 'Cabo Verde', 'Maldives', 'Bermuda', 'St. Pierre and Miquelon', 'Faeroe Is.',
]);
const KEEP_SMALL = new Set(['GRL', 'ISL']);
// Merges where the nearest big neighbour would be the wrong answer.
const FORCE_MERGE: Record<string, string> = { 'Hong Kong': 'CHN', Macao: 'CHN', Malta: 'ITA', Bahrain: 'SAU', Singapore: 'MYS', 'New Caledonia': 'VUT' };

type Part = { geom: any; index: number; iso3?: string; name: string; polys: number[][][][]; px: number; cx: number; cy: number };
const parts: Part[] = geoms.map((g, index) => {
  const f = feature(topo, g) as any;
  const polys: number[][][][] = f.geometry == null ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return { geom: g, index, iso3: toIso3(g), name: g.properties.name, polys, px: 0, cx: 0, cy: 0 };
});

// Rasterise each feature into a temporary index map, using even-odd scanlines per polygon.
const raw = new Uint16Array(W * H); // feature index + 1
let prevOffset = 0;
function fillPolygon(rings: number[][][], value: number) {
  const rows = new Map<number, number[]>();
  for (const ring of rings) {
    // Stitched arcs jump from +180 to -180. Keep longitude continuous and wrap x when painting.
    let offset = 0;
    const unwrapped = ring.map(([lon, lat], i) => {
      if (i > 0) {
        const step = lon + offset - (ring[i - 1][0] + prevOffset);
        if (step > 180) offset -= 360;
        else if (step < -180) offset += 360;
      }
      prevOffset = offset;
      return [lon + offset, lat];
    });
    for (let i = 0; i < unwrapped.length - 1; i++) {
      const x0 = lonToX(unwrapped[i][0]);
      const y0 = latToY(unwrapped[i][1]);
      const x1 = lonToX(unwrapped[i + 1][0]);
      const y1 = latToY(unwrapped[i + 1][1]);
      if (y0 === y1) continue;
      const top = Math.min(y0, y1);
      const bottom = Math.max(y0, y1);
      const start = Math.max(0, Math.ceil(top - 0.5));
      const end = Math.min(H - 1, Math.ceil(bottom - 0.5) - 1);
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
      for (let x = a; x <= b; x++) raw[y * W + ((x % W) + W) % W] = value;
    }
  }
}
// Antarctica rings the pole, which scanlines cannot fill, and it sits below the crop anyway.
for (const p of parts) if (p.name !== 'Antarctica') for (const poly of p.polys) fillPolygon(poly, p.index + 1);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const v = raw[y * W + x];
    if (!v) continue;
    const p = parts[v - 1];
    p.px++;
    p.cx += x;
    p.cy += y;
  }
}
for (const p of parts) {
  if (p.px) {
    p.cx /= p.px;
    p.cy /= p.px;
  }
}

// ---------------------------------------------------------------------------------------------
// Group features into playable countries. Tiny places join their nearest big neighbour, because
// a country nobody can see or click is worse than a slightly coarser world.
// ---------------------------------------------------------------------------------------------
const MIN_PX = 16;
const MIN_POP = 300_000;
const popOf = (iso3?: string) => (iso3 ? (MANUAL[iso3]?.pop ?? popWb.get(iso3) ?? 0) : 0);

const groupOfPart = new Map<number, string>(); // feature index -> iso3 of its country
const kept = new Map<string, Part[]>();
for (const p of parts) {
  if (INERT.has(p.name) || !p.iso3) continue;
  const big = p.px >= MIN_PX && popOf(p.iso3) >= MIN_POP;
  if (big || KEEP_SMALL.has(p.iso3) || p.name === 'Somaliland' || p.name === 'N. Cyprus') {
    if (!kept.has(p.iso3)) kept.set(p.iso3, []);
    kept.get(p.iso3)!.push(p);
    groupOfPart.set(p.index, p.iso3);
  }
}
const merged: string[] = [];
const inertCount: string[] = [];
for (const p of parts) {
  if (groupOfPart.has(p.index) || INERT.has(p.name)) continue;
  const forced = FORCE_MERGE[p.name];
  if (forced) {
    groupOfPart.set(p.index, forced);
    kept.get(forced)!.push(p);
    merged.push(`${p.name}→${forced}`);
    continue;
  }
  if (!p.px) {
    inertCount.push(p.name);
    continue;
  }
  let bestIso: string | undefined;
  let bestD = Infinity;
  for (const [code, list] of kept) {
    for (const q of list) {
      const d = Math.hypot(q.cx - p.cx, q.cy - p.cy);
      if (d < bestD) {
        bestD = d;
        bestIso = code;
      }
    }
  }
  if (bestIso && bestD < 420) {
    groupOfPart.set(p.index, bestIso);
    kept.get(bestIso)!.push(p);
    merged.push(`${p.name}→${bestIso}`);
  } else {
    inertCount.push(p.name);
  }
}
console.log('merged:', merged.join(', '));
console.log('inert:', [...INERT].filter((n) => parts.some((p) => p.name === n && p.px)).concat(inertCount).join(', '));

// ---------------------------------------------------------------------------------------------
// Country records
// ---------------------------------------------------------------------------------------------
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const koNames = new Intl.DisplayNames(['ko'], { type: 'region' });
const enNames = new Intl.DisplayNames(['en'], { type: 'region' });
const NAME_FIX: Record<string, string> = { XKX: '코소보', COD: '콩고민주공화국', COG: '콩고공화국', CZE: '체코', TLS: '동티모르' };
const codes = [...kept.keys()].sort((a, b) => {
  const nameOf = (c: string) => NAME_FIX[c] ?? (iso.alpha3ToAlpha2(c) ? koNames.of(iso.alpha3ToAlpha2(c)!)! : c);
  return nameOf(a).localeCompare(nameOf(b), 'ko');
});
if (codes.length > 250) throw new Error('too many countries for an 8 bit id map');
const indexOfCode = new Map(codes.map((c, i) => [c, i]));

// Final id map: 0 ocean, 255 inert land, otherwise country index + 1.
const ids = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) {
  const v = raw[i];
  if (!v) continue;
  const code = groupOfPart.get(v - 1);
  ids[i] = code ? indexOfCode.get(code)! + 1 : 255;
}

// Per-country scans: area, weighted latitude, bbox, coast pixels.
type Scan = { area: number; latSum: number; absLatSum: number; x0: number; y0: number; x1: number; y1: number; coast: number[] };
const scans: Scan[] = codes.map(() => ({ area: 0, latSum: 0, absLatSum: 0, x0: W, y0: H, x1: 0, y1: 0, coast: [] }));
for (let y = 0; y < H; y++) {
  const lat = rowToLat(y);
  for (let x = 0; x < W; x++) {
    const id = ids[y * W + x];
    if (!id || id === 255) continue;
    const s = scans[id - 1];
    s.area++;
    s.latSum += lat;
    s.absLatSum += Math.abs(lat);
    if (x < s.x0) s.x0 = x;
    if (x > s.x1) s.x1 = x;
    if (y < s.y0) s.y0 = y;
    if (y > s.y1) s.y1 = y;
    const oceanNear =
      (x > 0 && ids[y * W + x - 1] === 0) || (x < W - 1 && ids[y * W + x + 1] === 0) || (y > 0 && ids[(y - 1) * W + x] === 0) || (y < H - 1 && ids[(y + 1) * W + x] === 0);
    if (oceanNear) s.coast.push(y * W + x);
  }
}

// Bounds that ignore far-flung specks (French Guiana, Hawaii), used as the reach of the infection front.
const histX = codes.map(() => new Uint32Array(W));
const histY = codes.map(() => new Uint32Array(H));
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const id = ids[y * W + x];
    if (!id || id === 255) continue;
    histX[id - 1][x]++;
    histY[id - 1][y]++;
  }
}
function percentile(hist: Uint32Array, total: number, q: number): number {
  let sum = 0;
  for (let i = 0; i < hist.length; i++) {
    sum += hist[i];
    if (sum >= total * q) return i;
  }
  return hist.length - 1;
}

// Interior anchors for labels, from a chamfer distance transform on a half-size grid.
const w2 = W >> 1;
const h2 = H >> 1;
const dist = new Float32Array(w2 * h2);
const idAt2 = (x: number, y: number) => ids[Math.min(H - 1, y * 2) * W + Math.min(W - 1, x * 2)];
for (let y = 0; y < h2; y++) {
  for (let x = 0; x < w2; x++) {
    const v = idAt2(x, y);
    const edge = x === 0 || y === 0 || x === w2 - 1 || y === h2 - 1 || idAt2(x - 1, y) !== v || idAt2(x + 1, y) !== v || idAt2(x, y - 1) !== v || idAt2(x, y + 1) !== v;
    dist[y * w2 + x] = edge ? 0 : 1e9;
  }
}
for (let y = 1; y < h2 - 1; y++) {
  for (let x = 1; x < w2 - 1; x++) {
    const i = y * w2 + x;
    dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - w2] + 1, dist[i - w2 - 1] + 1.414, dist[i - w2 + 1] + 1.414);
  }
}
for (let y = h2 - 2; y > 0; y--) {
  for (let x = w2 - 2; x > 0; x--) {
    const i = y * w2 + x;
    dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + w2] + 1, dist[i + w2 + 1] + 1.414, dist[i + w2 - 1] + 1.414);
  }
}
const anchors = codes.map(() => ({ x: 0, y: 0, r: -1 }));
for (let y = 0; y < h2; y++) {
  for (let x = 0; x < w2; x++) {
    const id = idAt2(x, y);
    if (!id || id === 255) continue;
    const d = dist[y * w2 + x];
    const a = anchors[id - 1];
    if (d > a.r) {
      a.x = x * 2;
      a.y = y * 2;
      a.r = d * 2;
    }
  }
}

// Land neighbours from the shared arcs in the topology.
const adj = neighbors(geoms);
const neighborSets = codes.map(() => new Set<number>());
geoms.forEach((_, i) => {
  const a = groupOfPart.get(i);
  if (!a) return;
  for (const j of adj[i]) {
    const b = groupOfPart.get(j);
    if (b && b !== a) neighborSets[indexOfCode.get(a)!].add(indexOfCode.get(b)!);
  }
});

// Airports.
const airportsCsv = (await cached('https://davidmegginson.github.io/ourairports-data/airports.csv', 'airports.csv')).toString();
function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
type Airport = { lon: number; lat: number; large: boolean; scheduled: boolean };
const airportsByGroup = new Map<string, Airport[]>();
const iso2ToGroup = new Map<string, string>();
for (const p of parts) {
  const code = groupOfPart.get(p.index);
  if (!p.iso3 || !code) continue;
  const a2 = iso.alpha3ToAlpha2(p.iso3);
  if (a2) iso2ToGroup.set(a2, code);
}
iso2ToGroup.set('XK', 'XKX');
for (const line of airportsCsv.split('\n').slice(1)) {
  if (!line) continue;
  const c = parseCsvLine(line);
  const type = c[2];
  if (type !== 'large_airport' && type !== 'medium_airport') continue;
  const group = iso2ToGroup.get(c[8]);
  if (!group) continue;
  const lat = Number(c[4]);
  const lon = Number(c[5]);
  if (lat > TOP_LAT || lat < BOTTOM_LAT) continue;
  if (!airportsByGroup.has(group)) airportsByGroup.set(group, []);
  airportsByGroup.get(group)!.push({ lon, lat, large: type === 'large_airport', scheduled: c[11] === 'yes' });
}

// Real sea hubs in big countries; everyone else gets the coast nearest their capital.
const PORT_SEEDS: Record<string, [number, number][]> = {
  USA: [[-74, 40.6], [-118.2, 33.7], [-95, 29.4], [-122.4, 47.6]],
  CAN: [[-123.1, 49.2], [-63.6, 44.6]],
  RUS: [[30.2, 59.9], [131.9, 43.1]],
  CHN: [[121.8, 31.2], [113.8, 22.4], [121.6, 38.9]],
  BRA: [[-46.3, -24], [-48.5, -1.4]],
  AUS: [[151.2, -33.9], [115.8, -32.1], [145, -38]],
  IND: [[72.8, 18.9], [80.3, 13.1]],
  JPN: [[139.8, 35.5], [135.2, 34.6]],
  IDN: [[106.8, -6.1], [112.7, -7.2]],
  MEX: [[-96.1, 19.2], [-104.3, 19.1]],
  ZAF: [[18.4, -33.9], [31, -29.9]],
  ARG: [[-58.4, -34.6]],
  EGY: [[29.9, 31.2], [32.5, 29.9]],
  SAU: [[39.2, 21.5], [50.1, 26.4]],
  GBR: [[1.3, 51.9]],
  FRA: [[0.1, 49.5], [5.4, 43.3]],
  ESP: [[2.2, 41.4], [-6.3, 36.5]],
  NOR: [[5.3, 60.4]],
  GRL: [[-51.7, 64.2]],
};

// How many airports and harbours the largest countries show. Everyone else gets at most one.
const BIG_NETWORK: Record<string, [number, number]> = {
  USA: [3, 3], CHN: [3, 2], RUS: [2, 2], BRA: [2, 2], CAN: [2, 2], IND: [2, 2], AUS: [2, 2], IDN: [1, 2], JPN: [1, 1], MEX: [1, 1],
};
const AIRPORT_MIN_PAX = 1.3e7;
const PORT_MIN_TEU = 2.6e6;

const fix = (v: number, n = 4) => Number(v.toFixed(n));
const uv = (x: number, y: number): [number, number] => [fix(x / W, 5), fix(y / H, 5)];

// Medians by region fill the gaps left by missing statistics.
const median = (xs: number[]) => {
  const s = xs.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};
const regionMedian = (region: string, m: Map<string, number>) => {
  const vals: number[] = [];
  for (const row of metaRows) if (row.region?.value === region && m.has(row.id)) vals.push(m.get(row.id)!);
  return median(vals);
};

const warnings: string[] = [];
type Stats = { pop: number; gdp: number; urban: number; health: number; air: number; teu: number; rain: number; region: string; capital: [number, number] };
function rawStats(code: string): Stats {
  const list = kept.get(code)!;
  const meta = metaById.get(code);
  const man = MANUAL[code] ?? {};
  const region = man.region ?? meta?.region?.value ?? 'Europe & Central Asia';
  const stat = (m: Map<string, number>, key: keyof typeof man, what: string): number => {
    const v = (man[key] as number | undefined) ?? m.get(code);
    if (v != null) return v;
    if (key === 'air' || key === 'teu') return NaN;
    warnings.push(`${code} ${what} from region median`);
    return regionMedian(region, m);
  };
  const pop = (man.pop ?? popWb.get(code)) as number | undefined;
  if (!pop) throw new Error(`no population for ${code}`);
  let totalPop = pop;
  let gdpSum = stat(gdpWb, 'gdp', 'gdp') * pop;
  let air = stat(airWb, 'air', 'air');
  let teu = stat(teuWb, 'teu', 'teu');
  // Tiny merged places add their people, their money and especially their hub traffic.
  for (const p of list) {
    if (p.iso3 === code || !p.iso3) continue;
    const extra = popWb.get(p.iso3) ?? 0;
    totalPop += extra;
    gdpSum += extra * (gdpWb.get(p.iso3) ?? gdpSum / totalPop);
    air = (Number.isNaN(air) ? 0 : air) + (airWb.get(p.iso3) ?? 0);
    teu = (Number.isNaN(teu) ? 0 : teu) + (teuWb.get(p.iso3) ?? 0);
  }
  const capital: [number, number] = man.capital ?? (meta?.longitude ? [Number(meta.longitude), Number(meta.latitude)] : [(list[0].cx / W) * 360 - 180, 0]);
  return {
    pop: totalPop,
    gdp: gdpSum / totalPop,
    urban: stat(urbanWb, 'urban', 'urban'),
    health: stat(healthWb, 'health', 'health'),
    air,
    teu,
    rain: stat(rainWb, 'rain', 'rain'),
    region,
    capital,
  };
}

const stats = codes.map(rawStats);
const totalWeight = stats.reduce((sum, s) => sum + Math.sqrt(s.pop * s.gdp), 0);

const countries = codes.map((code, i) => {
  const s = stats[i];
  const scan = scans[i];
  const a2 = iso.alpha3ToAlpha2(code);
  const name = NAME_FIX[code] ?? (a2 ? koNames.of(a2)! : code);
  const nameEn = code === 'XKX' ? 'Kosovo' : a2 ? enNames.of(a2)! : code;
  const meanAbsLat = scan.area ? scan.absLatSum / scan.area : 30;
  const tempC = 27.5 - 0.0095 * meanAbsLat * meanAbsLat + (TEMP_FIX[code] ?? 0);

  // Airports: start from the capital's nearest big airport, then keep airports far from those picked.
  const pax = Number.isNaN(s.air) ? 0 : s.air;
  const isIsland = neighborSets[i].size === 0;
  const noAir = code === 'GRL' || code === 'PSE' || (pax < AIRPORT_MIN_PAX && !(isIsland && pax > 3e5));
  const listed = noAir ? [] : (airportsByGroup.get(code) ?? []);
  const all = listed.some((a) => a.scheduled) ? listed.filter((a) => a.scheduled) : listed;
  const pool = all.some((a) => a.large) ? all.filter((a) => a.large) : all;
  const wanted = BIG_NETWORK[code]?.[0] ?? 1;
  const chosen: Airport[] = [];
  const degDist = (a: { lon: number; lat: number }, b: { lon: number; lat: number }) => Math.hypot(a.lon - b.lon, a.lat - b.lat);
  const capitalPoint = { lon: s.capital[0], lat: s.capital[1] };
  if (pool.length) {
    chosen.push(pool.reduce((best, a) => (degDist(a, capitalPoint) < degDist(best, capitalPoint) ? a : best)));
    while (chosen.length < wanted) {
      let far: Airport | undefined;
      let farD = 6;
      for (const a of pool) {
        const d = Math.min(...chosen.map((c) => degDist(a, c)));
        if (d > farD) {
          farD = d;
          far = a;
        }
      }
      if (!far) break;
      chosen.push(far);
    }
  }
  const airports = chosen.map((a) => uv(lonToX(a.lon), latToY(a.lat)));
  const air = airports.length ? clamp01((Math.log10(Math.max(pax, 3e5)) - 5.4) / 3) * 0.85 + 0.15 : 0;

  // Ports: snap the seed points to this country's own coast.
  const coast = scan.coast;
  const hasCoast = coast.length >= 2;
  const teu = Number.isNaN(s.teu) ? 0 : s.teu;
  // Island nations always keep a harbour, because otherwise nothing could ever reach them.
  const wantsPort = hasCoast && code !== 'PSE' && (teu >= PORT_MIN_TEU || isIsland);
  const seeds = (PORT_SEEDS[code] ?? [s.capital]).slice(0, BIG_NETWORK[code]?.[1] ?? 1);
  const ports: [number, number][] = [];
  if (wantsPort) {
    for (const [lon, lat] of seeds) {
      const sx = lonToX(lon);
      const sy = latToY(lat);
      let best = -1;
      let bestD = Infinity;
      for (const idx of coast) {
        const px = idx % W;
        const py = (idx - px) / W;
        const d = (px - sx) * (px - sx) + (py - sy) * (py - sy);
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
      const px = best % W;
      ports.push(uv(px, (best - px) / W));
    }
  }
  const sea = ports.length ? (teu > 0 ? clamp01((Math.log10(Math.max(teu, 2e4)) - 4.3) / 3.2) * 0.85 + 0.15 : 0.12) : 0;

  return {
    id: code,
    iso2: a2 ?? '',
    name,
    nameEn,
    region: REGION_KO[s.region] ?? '기타',
    pop: Math.round(s.pop),
    gdp: Math.round(s.gdp),
    rich: fix(clamp01((Math.log10(Math.max(s.gdp, 100)) - 3.25) / 1.3), 3),
    urban: fix(clamp01(s.urban / 100), 3),
    hot: fix(clamp01((tempC - 19) / 7), 3),
    cold: fix(clamp01((7 - tempC) / 13), 3),
    humid: fix(clamp01((s.rain - 800) / 1000), 3),
    arid: fix(clamp01((600 - s.rain) / 450), 3),
    health: fix(clamp01((Math.log10(Math.max(s.health, 20)) - 1.5) / 2.1), 3),
    lab: fix(Math.sqrt(s.pop * s.gdp) / totalWeight, 5),
    air: fix(air, 3),
    sea: fix(sea, 3),
    airports,
    ports,
    neighbors: [...neighborSets[i]].sort((a, b) => a - b),
    near: [] as number[],
    bbox: [fix(scan.x0 / W, 5), fix(scan.y0 / H, 5), fix((scan.x1 + 1) / W, 5), fix((scan.y1 + 1) / H, 5)],
    core: [
      fix(percentile(histX[i], scan.area, 0.02) / W, 5),
      fix(percentile(histY[i], scan.area, 0.02) / H, 5),
      fix((percentile(histX[i], scan.area, 0.98) + 1) / W, 5),
      fix((percentile(histY[i], scan.area, 0.98) + 1) / H, 5),
    ],
    label: [fix(anchors[i].x / W, 5), fix(anchors[i].y / H, 5), fix(anchors[i].r, 1)],
    area: scan.area,
    tempC: fix(tempC, 1),
    rain: Math.round(s.rain),
  };
});

// Nearby countries that birds and rodents can reach across open water.
const centers = countries.map((c) => ({ x: c.label[0] * W, y: c.label[1] * H }));
countries.forEach((c, i) => {
  const order = countries
    .map((_, j) => j)
    .filter((j) => j !== i && !c.neighbors.includes(j))
    .sort((a, b) => Math.hypot(centers[a].x - centers[i].x, centers[a].y - centers[i].y) - Math.hypot(centers[b].x - centers[i].x, centers[b].y - centers[i].y));
  c.near = order.slice(0, 6);
});

if (warnings.length) console.log('filled from medians:', warnings.join('; '));
const totalPop = countries.reduce((s, c) => s + c.pop, 0);
console.log(`countries ${countries.length}, population ${(totalPop / 1e9).toFixed(2)}B, map ${W}x${H}`);
console.log('no airport:', countries.filter((c) => !c.airports.length).map((c) => c.name).join(', '));
console.log('no port:', countries.filter((c) => !c.ports.length).length);

writeFileSync('src/data/world.generated.json', JSON.stringify({ width: W, height: H, countries }));

// ---------------------------------------------------------------------------------------------
// ids.bin: [u16 width][u16 height] then ([u8 value][varint run])*
// ---------------------------------------------------------------------------------------------
const rle: number[] = [W & 255, W >> 8, H & 255, H >> 8];
for (let i = 0; i < ids.length; ) {
  const v = ids[i];
  let run = 1;
  while (i + run < ids.length && ids[i + run] === v) run++;
  rle.push(v);
  let n = run;
  while (n >= 128) {
    rle.push((n & 127) | 128);
    n >>= 7;
  }
  rle.push(n);
  i += run;
}
writeFileSync('public/map/ids.bin', Uint8Array.from(rle));
console.log('ids.bin', rle.length);

// ---------------------------------------------------------------------------------------------
// Daylight Earth. Land is the July satellite photo with more colour. The sea is painted, because
// real oceans are nearly black from orbit, and carries real cloud streaks from NASA.
// ---------------------------------------------------------------------------------------------
type Raw = { data: Buffer; w: number; h: number; c: number };
async function decode(buf: Buffer, grey = false): Promise<Raw> {
  const img = grey ? sharp(buf, { limitInputPixels: false }).greyscale() : sharp(buf, { limitInputPixels: false }).removeAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, c: info.channels };
}
function sample(img: Raw, lon: number, lat: number, k: number): number {
  const sx = ((lon + 180) / 360) * img.w - 0.5;
  const sy = ((90 - lat) / 180) * img.h - 0.5;
  const x0 = Math.floor(sx);
  const y0 = Math.max(0, Math.min(img.h - 1, Math.floor(sy)));
  const y1 = Math.min(img.h - 1, y0 + 1);
  const fx = sx - x0;
  const fy = Math.max(0, Math.min(1, sy - y0));
  const xa = ((x0 % img.w) + img.w) % img.w;
  const xb = (xa + 1) % img.w;
  const a = img.data[(y0 * img.w + xa) * img.c + k] * (1 - fx) + img.data[(y0 * img.w + xb) * img.c + k] * fx;
  const b = img.data[(y1 * img.w + xa) * img.c + k] * (1 - fx) + img.data[(y1 * img.w + xb) * img.c + k] * fx;
  return (a * (1 - fy) + b * fy) / 255;
}
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// A little value noise so the painted sea has some movement in it.
const NOISE = 256;
const noiseTable = new Float32Array(NOISE * NOISE);
{
  // mulberry32: an LCG's correlated neighbours show up as a checkerboard here.
  let state = 12345;
  for (let i = 0; i < noiseTable.length; i++) {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    noiseTable[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}
function fbm2(x: number, y: number): number {
  return vnoise(x, y) * 0.5 + vnoise(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + vnoise(x * 4.3 + 2.7, y * 4.3 + 8.1) * 0.2;
}
function vnoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const at = (a: number, b: number) => noiseTable[(((b & 255) * NOISE) + (a & 255))];
  return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
}

const photo = await decode(await cached('https://eoimages.gsfc.nasa.gov/images/imagerecords/73000/73751/world.topo.bathy.200407.3x5400x2700.jpg', 'blue-marble-july.jpg'));
const clouds = await decode(await cached('https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_2048.jpg', 'clouds.jpg'), true);

const landMask = Buffer.alloc(W * H);
for (let i = 0; i < W * H; i++) landMask[i] = ids[i] ? 255 : 0;
const landSoft = await sharp(landMask, { raw: { width: W, height: H, channels: 1 } }).blur(0.8).greyscale().raw().toBuffer();
const shelf = await sharp(landMask, { raw: { width: W, height: H, channels: 1 } }).blur(22).greyscale().raw().toBuffer();

const earth = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) {
  const rawLat = rowToLat(y);
  const lat = rawLat > 90 ? 180 - rawLat : Math.max(rawLat, -89.9);
  for (let x = 0; x < W; x++) {
    const lon = ((x + 0.5) / W) * 360 - 180;
    const i = y * W + x;

    // Land: lifted and saturated towards the colours of a bright atlas.
    let lr = sample(photo, lon, lat, 0);
    let lg = sample(photo, lon, lat, 1);
    let lb = sample(photo, lon, lat, 2);
    const lum = 0.3 * lr + 0.55 * lg + 0.15 * lb;
    const lift = Math.pow(lum, 0.72) / Math.max(lum, 0.01);
    const sat = 1.08;
    lr = (lum + (lr - lum) * sat) * lift * 1.1;
    lg = (lum + (lg - lum) * sat) * lift * 1.04;
    lb = (lum + (lb - lum) * sat) * lift * 0.92;
    // Temperate forests lean olive rather than emerald; the tropics stay deep green.
    const olive = smooth(26, 52, Math.abs(lat)) * clamp01((lg - lr) * 6);
    lr += (lg - lr) * 0.72 * olive;
    lb += (lg - lb) * 0.2 * olive;

    // Sea: depth from the photo's own bathymetry, mapped onto a clear turquoise ramp.
    const sea = 0.3 * sample(photo, lon, lat, 0) + 0.55 * sample(photo, lon, lat, 1) + 0.15 * sample(photo, lon, lat, 2);
    const depth = smooth(0.02, 0.2, sea);
    const swirl = vnoise(x / 170 + vnoise(y / 260, x / 300) * 2.6, y / 110) * 0.55 + vnoise(x / 48, y / 38) * 0.3 + vnoise(x / 15, y / 13) * 0.15;
    const near = shelf[i] / 255;
    const glow = smooth(0.02, 0.62, near);
    let sr = 0.1 + 0.07 * depth + 0.075 * swirl + 0.11 * glow;
    let sg = 0.285 + 0.11 * depth + 0.1 * swirl + 0.17 * glow;
    let sb = 0.385 + 0.085 * depth + 0.1 * swirl + 0.12 * glow;

    // Clouds lie over the sea only, as streaks.
    const cloudRaw = sample(clouds, lon, Math.min(lat, 89), 0);
    const streak = smooth(0.32, 0.86, cloudRaw) * (0.5 + 0.5 * fbm2(x / 44, y / 16));
    const cloud = streak * 0.78 * (1 - smooth(0.3, 0.9, near) * 0.65);
    sr += (0.86 - sr) * cloud;
    sg += (0.93 - sg) * cloud;
    sb += (0.96 - sb) * cloud;

    // Polar ice along the top edge, its lower rim torn by noise like a real ice shelf.
    const rim = rawLat + (fbm2(x / 150, y / 90) - 0.5) * 11 + (fbm2(x / 34, y / 28) - 0.5) * 4;
    const ice = smooth(83, 84.6, rim);
    if (ice > 0) {
      const shade = 0.8 + 0.2 * fbm2(x / 70, y / 50);
      sr += (shade - sr) * ice;
      sg += (shade + 0.015 - sg) * ice;
      sb += (shade + 0.03 - sb) * ice;
    }

    // Inland water is nearly black in the photo. Paint lakes the same colour as the sea.
    const lake = (1 - smooth(0.05, 0.14, lum)) * smooth(-0.01, 0.03, sample(photo, lon, lat, 2) - sample(photo, lon, lat, 0));
    if (lake > 0) {
      lr += (0.14 - lr) * lake;
      lg += (0.42 - lg) * lake;
      lb += (0.58 - lb) * lake;
    }

    const k = landSoft[i] / 255;
    earth[i * 3] = Math.round(clamp01(sr * (1 - k) + lr * k) * 255);
    earth[i * 3 + 1] = Math.round(clamp01(sg * (1 - k) + lg * k) * 255);
    earth[i * 3 + 2] = Math.round(clamp01(sb * (1 - k) + lb * k) * 255);
  }
}
await sharp(earth, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 84, effort: 5 }).toFile('public/map/earth.webp');

// Where people live, taken from the night lights and softened. The red spreads through these first.
const night = await decode(await cached('https://eoimages.gsfc.nasa.gov/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg', 'black-marble.jpg'), true);
const densityRaw = Buffer.alloc(W * H);
for (let y = 0; y < H; y++) {
  const rawLat = rowToLat(y);
  if (rawLat > 90 || rawLat < -89) continue;
  for (let x = 0; x < W; x++) {
    const lon = ((x + 0.5) / W) * 360 - 180;
    densityRaw[y * W + x] = Math.round(smooth(0.2, 0.75, sample(night, lon, rawLat, 0)) * 255);
  }
}
const density = await sharp(densityRaw, { raw: { width: W, height: H, channels: 1 } }).blur(5).normalise().greyscale().raw().toBuffer();

// ---------------------------------------------------------------------------------------------
// Line art. Vector strokes rendered with anti-aliasing so borders stay clean when zoomed.
// ---------------------------------------------------------------------------------------------
function pathOf(lines: number[][][]): string {
  let d = '';
  for (const line of lines) {
    let open = false;
    for (let i = 0; i < line.length; i++) {
      const [lon, lat] = line[i];
      const next = line[i + 1];
      // Antarctica is not on this map, so its coast must not be drawn either.
      if (lat < BOTTOM_LAT) {
        open = false;
        continue;
      }
      // Natural Earth cuts polygons along the antimeridian; those cuts are not real coast.
      const onCut = next && ((Math.abs(lon) > 179.95 && Math.abs(next[0]) > 179.95) || Math.abs(next[0] - lon) > 180);
      const cmd = open ? 'L' : 'M';
      d += `${cmd}${lonToX(lon).toFixed(1)} ${latToY(lat).toFixed(1)}`;
      open = !onCut;
    }
  }
  return d;
}
const group = (g: any) => groupOfPart.get(geoms.indexOf(g)) ?? `inert-${g.properties.name}`;
const coastLines = (mesh(topo, topo.objects.countries, (a: any, b: any) => a === b && a.properties.name !== 'Antarctica') as any).coordinates as number[][][];
const borderLines = (mesh(topo, topo.objects.countries, (a: any, b: any) => a !== b && group(a) !== group(b)) as any).coordinates as number[][][];

async function strokeToGray(lines: number[][][], width: number): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="black"/><path d="${pathOf(lines)}" fill="none" stroke="white" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  return sharp(Buffer.from(svg), { limitInputPixels: false }).greyscale().raw().toBuffer();
}
const coastGray = await strokeToGray(coastLines, 1.6);
const borderGray = await strokeToGray(borderLines, 1.5);
const lineRgb = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) {
  lineRgb[i * 3] = coastGray[i];
  lineRgb[i * 3 + 1] = borderGray[i];
  lineRgb[i * 3 + 2] = density[i];
}
await sharp(lineRgb, { raw: { width: W, height: H, channels: 3 } }).png({ compressionLevel: 9, palette: false }).toFile('public/map/lines.png');

// A false-colour id map to eyeball the grouping.
const debug = Buffer.alloc(W * H * 3);
const hue = (id: number) => [(id * 67) % 200 + 55, (id * 131) % 200 + 55, (id * 197) % 200 + 55];
for (let i = 0; i < W * H; i++) {
  const id = ids[i];
  if (!id) continue;
  const [r, g, b] = id === 255 ? [90, 90, 90] : hue(id);
  debug[i * 3] = r;
  debug[i * 3 + 1] = g;
  debug[i * 3 + 2] = b;
}
await sharp(debug, { raw: { width: W, height: H, channels: 3 } }).resize(1600).png().toFile(`${CACHE}/debug-ids.png`);
console.log('done');
