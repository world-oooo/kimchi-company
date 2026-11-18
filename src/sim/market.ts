// One country as a market: what its people like, how far our shelves reach, what a kilo earns, and
// how far that lets us grow. Everything the player decides about a country ends up in these numbers.
import { KIMCHI, KIMCHI_INDEX, KIMCHIS } from '../data/kimchis';
import { LEANS, marketOf, REGION_NAMES, tariffOf } from '../data/markets';
import { COUNTRIES, WORLD, MAP_ASPECT } from '../data/world';
import { pick, random } from './rng';
import { AD, CHANNEL_FIT, CHANNELS, DEMAND, DIFFICULTY, ENTRY, EXEC_EFFECT, OFFENSE, PACE, PRICE, RIVAL, SHIPPING, SITES } from './constants';
import { boost, deepEffect } from './effects';
import { offensePrice, offenseShelf, offenseTaste } from './offensive';
import { materialIndex, seasonDemand } from './production';
import type { ChannelId, CountryState, GameState, KimchiId } from './types';

export const MARKETS = COUNTRIES.map((c) => marketOf(c.id));

const INCOME = COUNTRIES.map((c) => Math.max(0, Math.min(1, (Math.log10(Math.max(300, c.gdp)) - 2.9) / 2)));
/** 0 is the poorest country in the data, 1 is about Switzerland. */
export const income = (k: number) => INCOME[k];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export const regionName = (k: number) => REGION_NAMES[MARKETS[k].region];
export const hasDone = (s: GameState, id: string) => !!s.done[id];
export const hasProduct = (s: GameState, id: KimchiId) => id === 'baechu' || !!s.done[`p_${id}`];

// ---------------------------------------------------------------------------------------------
// Taste
// ---------------------------------------------------------------------------------------------
/** Each game shakes the tables up a little, so a report is always worth reading. */
export function rollPrefs(s: GameState, k: number, regionLoves: Record<string, KimchiId[]>): number[] {
  const m = MARKETS[k];
  const def = COUNTRIES[k];
  const lean = LEANS[def.id];
  const prefs = KIMCHIS.map((p) => {
    const spice = 1 - Math.min(1, Math.abs(p.spice - m.spice) * 1.5);
    const sour = 1 - Math.min(1, Math.abs(p.sour - m.sour) * 1.3);
    let v = 0.12 + 0.34 * spice + 0.14 * sour;
    if (p.cool) v += 0.1 * def.hot;
    return v;
  });
  const set = (id: KimchiId, v: number) => {
    prefs[KIMCHI_INDEX[id]] = v;
  };
  for (const id of regionLoves[m.region]) prefs[KIMCHI_INDEX[id]] += 0.14;
  for (let i = 0; i < prefs.length; i++) prefs[i] += (random(s) - 0.5) * 0.14;

  // One game in four the market has moved on from what everyone assumed.
  const loves = [...(lean?.love ?? [])];
  if (!loves.length || random(s) < 0.25) loves[0] = pick(s, KIMCHIS).id;
  loves.forEach((id, i) => set(id, (i === 0 ? 0.86 : 0.68) + random(s) * 0.14));
  for (const id of lean?.hate ?? []) if (!loves.includes(id)) set(id, 0.06 + random(s) * 0.14);
  return prefs.map(clamp01);
}

export function shelfDays(s: GameState, id: KimchiId): number {
  let days = KIMCHI[id].shelf;
  if (s.done.coldchain) days *= 1.25;
  if (s.done.starter) days *= 1.6;
  if (s.done.ambient) days *= 2.5;
  return days;
}

export function wrapDistance(a: readonly number[], b: readonly number[]): number {
  let dx = Math.abs(a[0] - b[0]);
  if (dx > 0.5) dx = 1 - dx;
  return Math.hypot(dx, (a[1] - b[1]) * 0.45);
}

/** Distances between countries never change, so each pair is worked out once. */
const DISTANCES = new Float64Array(COUNTRIES.length * COUNTRIES.length).fill(-1);
export const worldDistance = (from: number, to: number) => {
  if (from === to) return 0;
  const i = from * COUNTRIES.length + to;
  if (DISTANCES[i] < 0) DISTANCES[i] = wrapDistance(COUNTRIES[from].label, COUNTRIES[to].label);
  return DISTANCES[i];
};
export const shippingDays = (from: number, to: number) => (from === to ? 0 : SHIPPING.base + worldDistance(from, to) * SHIPPING.perWorld);

export const readyFactories = (s: GameState) => s.sites.filter((x) => x.kind === 'factory' && x.readyOn <= s.day);

export function nearestFactory(s: GameState, k: number): number {
  let best = s.startCountry;
  let bestDays = shippingDays(best, k);
  // The same walk as readyFactories(), without building a new list on every call.
  for (const f of s.sites) {
    if (f.kind !== 'factory' || f.readyOn > s.day) continue;
    const days = shippingDays(f.country, k);
    if (days < bestDays) {
      best = f.country;
      bestDays = days;
    }
  }
  return best;
}

export function freshness(s: GameState, k: number, id: KimchiId): number {
  // A cold store in every port takes a fifth off the days at sea.
  // How much a voyage takes out of it depends on the cold chain the difficulty gives (DIFFICULTY.voyage).
  const days = shippingDays(nearestFactory(s, k), k) * (s.done.fresh ? 0.8 : 1) * DIFFICULTY[s.difficulty].voyage;
  return days <= 0 ? 1 : Math.max(SHIPPING.freshFloor, Math.min(1, shelfDays(s, id) / days));
}

/** How much people here would really like this kimchi from us, today. */
export function tasteScore(s: GameState, k: number, id: KimchiId): number {
  const m = MARKETS[k];
  const c = s.countries[k];
  let v = c.prefs[KIMCHI_INDEX[id]];
  if (KIMCHI[id].jeotgal && !s.done.plant) v *= 1 - 0.5 * m.plant;
  v *= freshness(s, k, id);
  if (s.sites.some((x) => x.kind === 'lab' && x.readyOn <= s.day && MARKETS[x.country].region === m.region)) v += SITES.labBonus;
  const west = m.region === 'westeu' || m.region === 'northam' || m.region === 'oceania';
  if (s.done.sliced && west) v += 0.06;
  if (s.done.chef && west) v += 0.03;
  if (s.done.glocal) v += 0.03;
  if (s.done.lowsalt && income(k) > 0.75) v += 0.04;
  if (s.done.carrot && (m.region === 'westeu' || m.region === 'easteu')) v += 0.08;
  if (s.done.coriander && (m.region === 'latam' || m.region === 'seasia')) v += 0.08;
  // Deep research in the kimchi branch, and a rival's lookalike on the shelf next to ours.
  v += deepEffect(s, 'kimchi') - offenseTaste(s, k);
  return clamp01(v);
}

/** The best thing on the shelf, with a little credit for choice. */
export function appealOf(s: GameState, k: number): number {
  const line = s.countries[k].lineup;
  if (!line.length) return 0;
  const scores = line.map((id) => tasteScore(s, k, id));
  const best = Math.max(...scores);
  const choice = scores.filter((v) => v >= best - 0.15).length - 1;
  return clamp01(best + (s.done.k_master ? 0.05 : 0.025) * choice);
}

export function priceFit(s: GameState, k: number): number {
  const c = s.countries[k];
  const ideal = income(k) * 1.6 + c.thrift * 0.5;
  // A chef's name on the jar makes a premium price easier to swallow.
  const steep = s.done.chef && c.tier === 2 && c.tier > ideal ? 0.2 : 0.3;
  return Math.max(0.3, 1 - steep * Math.abs(c.tier - ideal));
}

// ---------------------------------------------------------------------------------------------
// Reach
// ---------------------------------------------------------------------------------------------
export const certMissing = (s: GameState, k: number) => {
  const m = MARKETS[k];
  return { halal: m.halal && !s.done.halal, label: m.strictLabel && !s.done.label };
};

/** A channel's main stream here: one of the shops that carry most of the market's kimchi. */
export const mainChannel = (k: number, id: ChannelId) => MARKETS[k].main.includes(id);

/** Share of the market a listing in this channel reaches: further where it is a main channel. */
export const channelReach = (k: number, id: ChannelId) => CHANNELS[id].coverage * (mainChannel(k, id) ? CHANNEL_FIT.main : CHANNEL_FIT.other);

export function coverageOf(s: GameState, k: number): number {
  const c = s.countries[k];
  if (c.mode === 'none') return 0;
  if (c.banUntil > s.day && !hasFactory(s, k)) return 0;
  // How far an importer's own trucks reach depends on how hard the rivals hold the shelves (the difficulty).
  let v = ENTRY.coverage[c.mode] * (c.mode === 'importer' ? DIFFICULTY[s.difficulty].reach : 1);
  if (c.mode === 'jv' || c.mode === 'branch') for (const id of c.channels) v += channelReach(k, id);
  // A licensee has its own trucks and sells in its own shops, but the rules apply to it as well.
  const missing = certMissing(s, k);
  if (missing.halal) v *= 0.45;
  if (missing.label) v *= 0.72;
  if (s.done.ambient && income(k) < 0.45) v *= 1.2;
  if (c.mode === 'jv' || c.mode === 'branch') v *= boost(s, 'sales', EXEC_EFFECT.coverage);
  // Deep research in localisation, a rival buying up the shelves, and the better shelf the sales leader gets.
  v *= (1 + deepEffect(s, 'local')) * offenseShelf(s, k) * (s.race?.rank === 1 ? OFFENSE.leader : 1);
  return Math.min(0.9, v);
}

export const hasFactory = (s: GameState, k: number) => s.sites.some((x) => x.kind === 'factory' && x.country === k && x.readyOn <= s.day);

// ---------------------------------------------------------------------------------------------
// Competition and how far the market can go
// ---------------------------------------------------------------------------------------------
/** How strong the named rivals are together in a region, 0..1. */
export function regionRival(s: GameState, region: string): number {
  let v = 0;
  for (const r of s.rivals) if (!r.acquired) v += r.presence[region] ?? 0;
  return Math.min(1, v);
}

export function rivalStrength(s: GameState, k: number): number {
  return s.countries[k].comp * RIVAL.compWeight + regionRival(s, MARKETS[k].region) * RIVAL.globalWeight;
}

/** Share of kimchi buyers who would pick us over the others, 0..1 (attraction model). */
export function shareOf(s: GameState, k: number): number {
  const c = s.countries[k];
  const u = c.appeal * (0.45 + c.brand) * priceFit(s, k);
  const r = rivalStrength(s, k);
  return u + r > 0 ? u / (u + r) : 0;
}

export function modMul(s: GameState, k: number): number {
  let mul = 1;
  for (const m of s.mods) if (m.country === -1 || m.country === k) mul *= m.mul;
  return mul;
}

/** People who could end up buying from us with things as they are right now. */
export function potentialOf(s: GameState, k: number): number {
  const c = s.countries[k];
  const pop = COUNTRIES[k].pop;
  if (c.coverage <= 0 || c.appeal <= 0) return 0;
  const m = pop * DEMAND.ceiling * MARKETS[k].packaged * Math.pow(c.appeal, DEMAND.tasteCurve) * Math.pow(c.coverage, 0.75) * shareOf(s, k) * priceFit(s, k) * modMul(s, k);
  return Math.min(pop * 0.92, m);
}

export function refreshMarket(s: GameState, k: number) {
  const c = s.countries[k];
  c.appeal = appealOf(s, k);
  c.coverage = coverageOf(s, k);
  c.potential = potentialOf(s, k);
}

export function refreshAll(s: GameState) {
  for (let k = 0; k < s.countries.length; k++) refreshMarket(s, k);
}

// ---------------------------------------------------------------------------------------------
// Distance (Ghemawat's CAGE). What makes a market expensive to learn and to run.
// ---------------------------------------------------------------------------------------------
export interface Cage {
  culture: number;
  admin: number;
  geo: number;
  econ: number;
  total: number;
}

export function cageOf(s: GameState, k: number): Cage {
  const home = s.startCountry;
  const same = MARKETS[k].region === MARKETS[home].region;
  const culture = k === home ? 0 : same ? 0.25 : MARKETS[k].region === 'seasia' || MARKETS[home].region === 'seasia' ? 0.55 : 0.85;
  const admin = Math.min(1, tariffOf(COUNTRIES[k].id) * 2.5 + (MARKETS[k].strictLabel ? 0.25 : 0) + (MARKETS[k].unstable ? 0.5 : 0));
  const geo = Math.min(1, worldDistance(home, k) * 1.9);
  const econ = Math.abs(income(home) - income(k));
  const raw = culture * 0.4 + admin * 0.2 + geo * 0.2 + econ * 0.2;
  return { culture, admin, geo, econ, total: raw * (1 - experienceCredit(s, k)) };
}

/** Experience in a region makes the next country in it cheaper to learn (the Uppsala model's whole point). */
export const experienceCredit = (s: GameState, k: number) => Math.min(0.6, ((s.experience[MARKETS[k].region] ?? 0) * PACE) / 2600);

export function marketRisk(k: number): number {
  const m = MARKETS[k];
  return Math.min(1, 0.5 * (1 - income(k)) + 0.3 * m.comp + (m.unstable ? 0.4 : 0));
}

// ---------------------------------------------------------------------------------------------
// What a kilo earns
// ---------------------------------------------------------------------------------------------
/** The kimchi actually moving off the shelf, weighted heavily toward what people like. */
export function mix(s: GameState, k: number): { id: KimchiId; share: number }[] {
  const line = s.countries[k].lineup;
  const w = line.map((id) => Math.pow(tasteScore(s, k, id), 4) + 0.001);
  const total = w.reduce((a, b) => a + b, 0);
  return line.map((id, i) => ({ id, share: w[i] / total }));
}

export function shelfPrice(s: GameState, k: number): number {
  const base = lerp(PRICE.shelfLow, PRICE.shelfHigh, income(k)) * PRICE.tierMul[s.countries[k].tier];
  let v = 0;
  for (const { id, share } of mix(s, k)) v += share * (0.7 + 0.6 * KIMCHI[id].price);
  return base * v;
}

export function tradeRate(c: CountryState): number {
  if (c.mode !== 'jv' && c.mode !== 'branch') return 0;
  let weight = 0;
  let spend = 0;
  for (const id of c.channels) {
    weight += CHANNELS[id].coverage;
    spend += CHANNELS[id].coverage * CHANNELS[id].trade;
  }
  return weight > 0 ? spend / weight : 0;
}

/** What the importer keeps of the wholesale price: less where importers are eager (순한맛), more where
 *  the rivals squeeze them (불맛). */
export const importerMargin = (s: GameState) => PRICE.importerMargin * DIFFICULTY[s.difficulty].importerMargin;

/**
 * Share of the wholesale price we give up to the competition in a market: the more of its kimchi buyers
 * the rivals hold, the more we discount to keep our place on the shelf, and a rival's price offensive
 * there takes more. This is where the rivals reach the whole company: with the plants full, a market
 * lost to them still costs money on every kilo sold.
 */
export function pricePressure(s: GameState, k: number): number {
  const c = s.countries[k];
  const all = c.i + c.d + c.c;
  const rivals = all > 0 ? c.c / all : 0;
  return 1 - (1 - PRICE.rivalry * rivals) * offensePrice(s, k);
}

/** Won per kilo the company receives before trade spend. */
export function netPrice(s: GameState, k: number): number {
  const c = s.countries[k];
  const wholesale = shelfPrice(s, k) * (1 - PRICE.retailMargin) * (1 - pricePressure(s, k));
  if (c.mode === 'importer') return wholesale * (1 - importerMargin(s));
  if (c.mode === 'license') return wholesale * PRICE.licensedRoyalty;
  return wholesale;
}

/** Raw material and packaging for a kilo of this country's mix, made at this factory. Labour is on the payroll. */
export function materialCost(s: GameState, factory: number, k: number): number {
  let material = 0;
  for (const { id, share } of mix(s, k)) material += share * KIMCHI[id].material;
  if (!s.countries[k].lineup.length) material = 1;
  const cut = (s.done.cutting ? 0.88 : 1) * (1 - deepEffect(s, 'tech'));
  return PRICE.material * material * cut * materialIndex(s, factory) + PRICE.packaging;
}

export function unitCost(s: GameState, factory: number, k: number): { cogs: number; freight: number; tariff: number } {
  const cogs = materialCost(s, factory, k);
  if (factory === k) return { cogs, freight: 0, tariff: 0 };
  const freight = (PRICE.freightBase + PRICE.freightWorld * worldDistance(factory, k)) * s.freightIndex * DIFFICULTY[s.difficulty].freight * (s.done.coldchain ? 0.9 : 1) * (s.done.fresh ? 0.88 : 1);
  const duty = s.countries[k].mode === 'importer' ? 0 : tariffOf(COUNTRIES[k].id) * DIFFICULTY[s.difficulty].tariff * (cogs + freight);
  return { cogs, freight, tariff: duty };
}

export function consumption(k: number): number {
  const home = MARKETS[k].region === 'eastasia' ? DEMAND.homeBoost : 1;
  return lerp(DEMAND.incomeLow, DEMAND.incomeHigh, income(k)) * home;
}

export function demandKg(s: GameState, k: number): number {
  const c = s.countries[k];
  return (((c.i * DEMAND.customerKg + c.d * DEMAND.regularKg) * consumption(k)) / 360) * seasonDemand(s, k);
}

export const adScale = (k: number) => AD.half * Math.sqrt(COUNTRIES[k].pop / 1e7) * (0.4 + income(k));

/** Puts the front on the map the first time anything sells here. */
export function openMarket(s: GameState, k: number) {
  const c = s.countries[k];
  if (c.firstDay >= 0) return;
  c.firstDay = s.day;
  const [u, v, r] = COUNTRIES[k].label;
  const angle = random(s) * Math.PI * 2;
  const dist = Math.sqrt(random(s)) * Math.max(0, r - 2);
  c.seedU = u + (Math.cos(angle) * dist) / WORLD.width;
  c.seedV = v + (Math.sin(angle) * dist) / WORLD.height;
  const [x0, y0, x1, y1] = COUNTRIES[k].core;
  let far = 0.004;
  for (const cx of [x0, x1]) for (const cy of [y0, y1]) far = Math.max(far, Math.hypot((cx - c.seedU) * MAP_ASPECT, cy - c.seedV));
  c.seedR = far;
  s.feed.push({ t: 'entered', country: k });
}
