import raw from './world.generated.json';

export interface CountryDef {
  id: string;
  iso2: string;
  name: string;
  nameEn: string;
  region: string;
  pop: number;
  gdp: number;
  /** All of these are 0..1, baked from public statistics in tools/bake-world.ts */
  rich: number;
  urban: number;
  hot: number;
  cold: number;
  humid: number;
  arid: number;
  health: number;
  /** Share of the world's research capacity. Sums to 1. */
  lab: number;
  air: number;
  sea: number;
  airports: [number, number][];
  ports: [number, number][];
  neighbors: number[];
  near: number[];
  bbox: [number, number, number, number];
  /** Like bbox, without far-flung specks. */
  core: [number, number, number, number];
  label: [number, number, number];
  area: number;
  tempC: number;
  rain: number;
}

export const WORLD = raw as unknown as { width: number; height: number; countries: CountryDef[] };
export const COUNTRIES: CountryDef[] = WORLD.countries;
export const COUNTRY_COUNT = COUNTRIES.length;
export const TOTAL_POP = COUNTRIES.reduce((sum, c) => sum + c.pop, 0);
export const MAP_ASPECT = WORLD.width / WORLD.height;

export const countryIndex = new Map(COUNTRIES.map((c, i) => [c.id, i]));
