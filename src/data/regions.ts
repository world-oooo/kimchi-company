// The map's states and provinces (baked by tools/bake-regions.ts from Natural Earth), and how a
// country's buyers are shared out among them for the map. The business still runs country by country;
// the map only shows where in a country the kimchi has got to. It fills from the region we came in by,
// the big cities first, and every region is coloured by its own mix of our buyers and the competition's.

export interface RegionDef {
  /** Index into COUNTRIES. */
  country: number;
  name: string;
  nameEn: string;
  /** Share of the country's people, 0..1. A country's regions add up to 1. */
  share: number;
  /** Centre on the map, 0..1. */
  u: number;
  v: number;
  pixels: number;
}

export interface RegionTable {
  regions: RegionDef[];
  /** Region indices (0-based; the map's region id is index + 1) of each country, most populous first. */
  byCountry: number[][];
}

/** Reads public/map/regions.json. */
export function parseRegions(json: { regions: (string | number)[][] }, countries: number): RegionTable {
  const regions = json.regions.map(([country, name, nameEn, share, u, v, pixels]) => ({ country: Number(country), name: String(name), nameEn: String(nameEn), share: Number(share), u: Number(u), v: Number(v), pixels: Number(pixels) }));
  const byCountry: number[][] = Array.from({ length: countries }, () => []);
  regions.forEach((r, i) => byCountry[r.country]?.push(i));
  for (const list of byCountry) list.sort((a, b) => regions[b].share - regions[a].share);
  return { regions, byCountry };
}

/** Reads public/map/regions.bin into two bytes per pixel (low, high), the layout an RG8 texture wants. */
export function decodeRegionIds(data: Uint8Array): { width: number; height: number; count: number; ids: Uint8Array } {
  const width = data[0] | (data[1] << 8);
  const height = data[2] | (data[3] << 8);
  const count = data[4] | (data[5] << 8);
  const ids = new Uint8Array(width * height * 2);
  let o = 0;
  for (let i = 6; i < data.length; ) {
    const lo = data[i];
    const hi = data[i + 1];
    i += 2;
    let run = 0;
    let shift = 0;
    for (;;) {
      const b = data[i++];
      run += (b & 127) * 2 ** shift;
      if (b < 128) break;
      shift += 7;
    }
    if (lo || hi) {
      for (let p = o; p < o + run; p++) {
        ids[p * 2] = lo;
        ids[p * 2 + 1] = hi;
      }
    }
    o += run;
  }
  return { width, height, count, ids };
}

/** One country's market as the map needs it. */
export interface CountryMix {
  /** Our occasional buyers and regulars, and the competition's buyers. */
  i: number;
  d: number;
  c: number;
  /** Where the market began, on the map. */
  seedU: number;
  seedV: number;
}

/** What each region holds, as shares of its own people (indexed by region index). */
export interface RegionShares {
  ours: Float32Array;
  loyal: Float32Array;
  rival: Float32Array;
}

/** Most of a region's people who will ever buy from us. */
const CEILING = 0.92;
/** How gradually the front moves: the width of the band between untouched and settled regions. */
const SPREAD = 0.32;

const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const jitter = (r: number) => {
  const s = Math.sin(r * 12.9898 + 4.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Distance on the map between two points, the map's width wrapping round. */
function apart(au: number, av: number, bu: number, bv: number, aspect: number): number {
  const du = Math.abs(au - bu);
  return Math.hypot(Math.min(du, 1 - du) * aspect, av - bv);
}

/** Entry regions already worked out, per table and country, while the market's starting point stays put. */
const entries = new WeakMap<RegionTable, Map<number, { u: number; v: number; aspect: number; r: number }>>();

/**
 * The region a market began in: a populous, crowded one, the nearer where it began the likelier. A
 * company comes in through a capital or a port city (Seoul, Tokyo, São Paulo), not through the empty
 * middle of a country; where it began only tips the choice between big cities far apart.
 */
export function entryRegion(t: RegionTable, k: number, seedU: number, seedV: number, aspect: number): number {
  let known = entries.get(t);
  if (!known) entries.set(t, (known = new Map()));
  const hit = known.get(k);
  if (hit && hit.u === seedU && hit.v === seedV && hit.aspect === aspect) return hit.r;
  const r = findEntry(t, k, seedU, seedV, aspect);
  known.set(k, { u: seedU, v: seedV, aspect, r });
  return r;
}

function findEntry(t: RegionTable, k: number, seedU: number, seedV: number, aspect: number): number {
  const list = t.byCountry[k];
  if (!list.length) return -1;
  let far = 0;
  for (const r of list) far = Math.max(far, apart(seedU, seedV, t.regions[r].u, t.regions[r].v, aspect));
  const reach = Math.max(0.004, far * 0.9);
  let best = list[0];
  let bestV = -1;
  for (const r of list) {
    const { share, pixels } = t.regions[r];
    const crowded = share * Math.sqrt(share / Math.max(1, pixels));
    const v = crowded * Math.exp(-apart(seedU, seedV, t.regions[r].u, t.regions[r].v, aspect) / reach);
    if (v > bestV) {
      bestV = v;
      best = r;
    }
  }
  return best;
}

/**
 * Shares one country's buyers out among its regions, as shares of each region's people. Regions near
 * where we came in, and the populous ones, fill first; a region far away stays untouched until the
 * market is well along. The competition is everywhere, thinner where we are strong. The shares add up
 * to the country's own numbers: sum(region share of people × our share) = our buyers / population.
 */
export function shareOut(t: RegionTable, k: number, c: CountryMix, pop: number, aspect: number, out: RegionShares) {
  const list = t.byCountry[k];
  if (!list.length) return;
  const ours = c.i + c.d;
  const x = pop > 0 ? Math.min(CEILING, ours / pop) : 0;
  if (list.length === 1) {
    const r = list[0];
    out.ours[r] = x;
    out.loyal[r] = Math.min(x, pop > 0 ? c.d / pop : 0);
    out.rival[r] = Math.min(1 - x, pop > 0 ? c.c / pop : 0);
    return;
  }

  // The order the regions take to kimchi: near the way in, and big, first.
  const entry = entryRegion(t, k, c.seedU, c.seedV, aspect);
  const e = t.regions[entry];
  let far = 1e-6;
  for (const r of list) far = Math.max(far, apart(e.u, e.v, t.regions[r].u, t.regions[r].v, aspect));
  const order = new Float32Array(list.length);
  list.forEach((r, j) => {
    // list is sorted most populous first, so j is the region's rank by people.
    const rank = list.length > 1 ? j / (list.length - 1) : 0;
    order[j] = r === entry ? 0 : 0.55 * (apart(e.u, e.v, t.regions[r].u, t.regions[r].v, aspect) / far) + 0.35 * rank + 0.1 * jitter(r);
  });

  // How far the front has got: the level that gives the country's own share of buyers.
  const filled = (level: number) => {
    let sum = 0;
    for (let j = 0; j < list.length; j++) sum += t.regions[list[j]].share * CEILING * smooth((level - order[j]) / SPREAD);
    return sum;
  };
  // Halving 24 times pins the level to a ten-millionth, far finer than a pixel of colour.
  let lo = -SPREAD;
  let hi = 1 + SPREAD;
  if (x <= 0) hi = lo;
  else
    for (let n = 0; n < 24; n++) {
      const mid = (lo + hi) / 2;
      if (filled(mid) < x) lo = mid;
      else hi = mid;
    }
  const level = hi;

  // Ours, the regulars among them (the regions reached first have had longest to grow them), and the rivals.
  let loyalBase = 0;
  let rivalBase = 0;
  for (let j = 0; j < list.length; j++) {
    const r = list[j];
    const q = x > 0 ? CEILING * smooth((level - order[j]) / SPREAD) : 0;
    out.ours[r] = q;
    const age = smooth((level - order[j]) / (SPREAD * 2));
    out.loyal[r] = q * age;
    out.rival[r] = 1 - 0.55 * (q / CEILING);
    loyalBase += t.regions[r].share * q * age;
    rivalBase += t.regions[r].share * out.rival[r];
  }
  const loyalScale = loyalBase > 0 && pop > 0 ? c.d / pop / loyalBase : 0;
  const rivalScale = rivalBase > 0 && pop > 0 ? c.c / pop / rivalBase : 0;
  for (const r of list) {
    out.loyal[r] = Math.min(out.ours[r], out.loyal[r] * loyalScale);
    out.rival[r] = Math.min(1 - out.ours[r], out.rival[r] * rivalScale);
  }
}
