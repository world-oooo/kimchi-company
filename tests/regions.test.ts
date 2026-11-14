// The map's states and provinces (public/map/regions.*, baked by tools/bake-regions.ts) and how a
// country's buyers are shared out among them.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { latToY, lonToX, MAP_H, MAP_W } from '../src/data/projection';
import { decodeRegionIds, entryRegion, parseRegions, shareOut, type RegionShares } from '../src/data/regions';
import { COUNTRIES, COUNTRY_COUNT, countryIndex } from '../src/data/world';

const json = JSON.parse(readFileSync('public/map/regions.json', 'utf8'));
const table = parseRegions(json, COUNTRY_COUNT);
const map = decodeRegionIds(new Uint8Array(readFileSync('public/map/regions.bin')));
const ASPECT = MAP_W / MAP_H;
const k = (iso: string) => countryIndex.get(iso)!;
const fresh = (): RegionShares => {
  const n = table.regions.length;
  return { ours: new Float32Array(n), loyal: new Float32Array(n), rival: new Float32Array(n) };
};
/** The region under a longitude and latitude, by its name. */
const nameAt = (lon: number, lat: number) => {
  const p = Math.floor(latToY(lat)) * MAP_W + Math.floor(lonToX(lon));
  const id = map.ids[p * 2] | (map.ids[p * 2 + 1] << 8);
  return id ? table.regions[id - 1].name : '';
};

describe('regions', () => {
  it('cover every country, each sharing out all of its people, names told apart', () => {
    expect(json.source).toMatch(/Natural Earth/);
    expect(json.source).toMatch(/GHS-POP/);
    expect(table.regions.length).toBeGreaterThan(3000);
    let withRegions = 0;
    for (let c = 0; c < COUNTRY_COUNT; c++) {
      const list = table.byCountry[c];
      if (!list.length) continue;
      withRegions++;
      const sum = list.reduce((a, r) => a + table.regions[r].share, 0);
      expect(Math.abs(sum - 1), COUNTRIES[c].id).toBeLessThan(0.002);
      const names = new Set(list.map((r) => table.regions[r].name));
      expect(names.size, COUNTRIES[c].id).toBe(list.length);
      // Most populous first.
      for (let i = 1; i < list.length; i++) expect(table.regions[list[i - 1]].share).toBeGreaterThanOrEqual(table.regions[list[i]].share);
    }
    expect(withRegions).toBeGreaterThan(160);
  });

  it('put each state where it is on the map', () => {
    expect([map.width, map.height, map.count]).toEqual([MAP_W, MAP_H, table.regions.length]);
    expect(nameAt(126.98, 37.57)).toBe('서울특별시');
    expect(nameAt(-99, 31)).toBe('텍사스');
    expect(nameAt(139.69, 35.69)).toBe('도쿄도');
    expect(nameAt(-170, 0)).toBe('');
    // Every id on the map is a region.
    let max = 0;
    for (let p = 0; p < MAP_W * MAP_H; p++) max = Math.max(max, map.ids[p * 2] | (map.ids[p * 2 + 1] << 8));
    expect(max).toBe(table.regions.length);
  });

  it('have the people census tables give them, near enough (GHS-POP 2025)', () => {
    const share = (iso: string, name: string) => table.regions[table.byCountry[k(iso)].find((r) => table.regions[r].name === name)!].share;
    // Unified Korea is about 77 million: Gyeonggi 13.6 million, Seoul 9.4 million.
    expect(share('KOR', '경기도')).toBeGreaterThan(0.15);
    expect(share('KOR', '경기도')).toBeLessThan(0.21);
    expect(share('KOR', '서울특별시')).toBeGreaterThan(0.1);
    expect(share('KOR', '서울특별시')).toBeLessThan(0.14);
    expect(share('USA', '캘리포니아')).toBeGreaterThan(0.11);
    expect(share('USA', '캘리포니아')).toBeLessThan(0.13);
    expect(share('JPN', '도쿄도')).toBeGreaterThan(0.09);
    expect(share('JPN', '홋카이도')).toBeLessThan(0.05);
  });

  it('let a market in through a big, crowded city', () => {
    const entry = (iso: string) => {
      const [u, v] = COUNTRIES[k(iso)].label;
      return table.regions[entryRegion(table, k(iso), u, v, ASPECT)].name;
    };
    expect(entry('KOR')).toBe('서울특별시');
    expect(entry('JPN')).toBe('도쿄도');
    expect(entry('BRA')).toBe('상파울루');
    expect(entry('USA')).toBe('캘리포니아');
  });

  it('share a country out so the regions add back up to its own numbers', () => {
    const c = k('KOR');
    const pop = COUNTRIES[c].pop;
    const [u, v] = COUNTRIES[c].label;
    let before = fresh();
    for (const x of [0.001, 0.02, 0.1, 0.3, 0.6, 0.9]) {
      const out = fresh();
      const mix = { i: pop * x * 0.7, d: pop * x * 0.3, c: pop * 0.2 * (1 - x), seedU: u, seedV: v };
      shareOut(table, c, mix, pop, ASPECT, out);
      let ours = 0;
      let loyal = 0;
      let rival = 0;
      for (const r of table.byCountry[c]) {
        const s = table.regions[r].share;
        ours += s * out.ours[r];
        loyal += s * out.loyal[r];
        rival += s * out.rival[r];
        expect(out.loyal[r]).toBeLessThanOrEqual(out.ours[r] + 1e-6);
        expect(out.ours[r] + out.rival[r]).toBeLessThanOrEqual(1 + 1e-6);
        // More buyers never leave a region with fewer.
        expect(out.ours[r]).toBeGreaterThanOrEqual(before.ours[r] - 1e-6);
      }
      expect(ours).toBeCloseTo(x, 3);
      expect(loyal).toBeCloseTo(x * 0.3, 3);
      expect(rival).toBeCloseTo(0.2 * (1 - x), 2);
      before = out;
    }
  });

  it('fill from the way in: a young market sits in its first city', () => {
    const c = k('USA');
    const pop = COUNTRIES[c].pop;
    const [u, v] = COUNTRIES[c].label;
    const out = fresh();
    shareOut(table, c, { i: pop * 0.004, d: 0, c: 0, seedU: u, seedV: v }, pop, ASPECT, out);
    const top = [...table.byCountry[c]].sort((a, b) => out.ours[b] - out.ours[a]);
    expect(top[0]).toBe(entryRegion(table, c, u, v, ASPECT));
    // Far from the first city, no one has heard of us yet.
    const reached = top.filter((r) => out.ours[r] > 0.001).length;
    expect(reached).toBeLessThan(table.byCountry[c].length / 3);
  });
});
