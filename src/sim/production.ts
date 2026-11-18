// Making, storing and shipping kimchi. Factories make to a plan, the cold store holds it while it
// ripens, sales take the oldest first, and what goes sour is written off. Raw material follows the
// Korean cabbage year: dear in late summer, cheap once autumn cabbage comes in.
import { KIMCHI } from '../data/kimchis';
import { COUNTRIES } from '../data/world';
import { EXEC_EFFECT, PRICE, QUALITY, RAW, SEASON, SITES, STORE } from './constants';
import { deepEffect, relief, skillFor } from './effects';
import { book, buyOnCredit, pay } from './finance';
import { demandKg, hasFactory, MARKETS, mix, netPrice, readyFactories, shippingDays, tradeRate, unitCost } from './market';

export { readyFactories };
import { chance, random } from './rng';
import { pushDoc } from './desk';
import type { GameState, Site } from './types';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** A value from a table of twelve months, eased between the middles of the months. */
export function seasonal(table: readonly number[], day: number): number {
  const t = ((((day % 360) + 360) % 360) / 30 - 0.5 + 12) % 12;
  const i = Math.floor(t);
  const f = t - i;
  return table[i] + (table[(i + 1) % 12] - table[i]) * f;
}

// ---------------------------------------------------------------------------------------------
// Demand and raw material prices
// ---------------------------------------------------------------------------------------------
/** How much more or less than usual people buy this time of year, here. */
export function seasonDemand(s: GameState, k: number): number {
  let v = seasonal(MARKETS[k].region === 'eastasia' ? SEASON.eastasia : SEASON.other, s.day);
  if (k === s.startCountry) v += SEASON.cabbage * Math.max(0, s.ops.rawHome * (1 + s.ops.shock) - 1.2);
  return v * (1 + s.ops.wobble);
}

const homeRegion = (s: GameState) => MARKETS[s.startCountry].region;

/** Raw material price index a factory pays, contract and spot blended. 1 is a normal year. */
export function materialIndex(s: GameState, factory: number): number {
  const o = s.ops;
  const home = MARKETS[factory].region === homeRegion(s);
  const spot = home ? o.rawHome * (1 + o.shock) : o.rawWorld * (1 + o.shock * 0.3);
  const contract = home ? o.contractPrice : RAW.contractPremium;
  return o.contract * contract + (1 - o.contract) * spot;
}

export const contractPriceFor = () => (RAW.homeMonths.reduce((a, b) => a + b, 0) / 12) * RAW.contractPremium;

export function stepRaw(s: GameState) {
  const o = s.ops;
  o.rawHome += (seasonal(RAW.homeMonths, s.day) - o.rawHome) * RAW.revert + (random(s) - 0.5) * RAW.noise;
  o.rawHome = Math.max(0.5, o.rawHome);
  const world = 1 + RAW.worldSeason * Math.sin((s.day / 360) * Math.PI * 2);
  o.rawWorld += (world - o.rawWorld) * RAW.revert + (random(s) - 0.5) * RAW.noise;
  o.rawWorld = Math.max(0.5, o.rawWorld);
  o.shock *= 1 - RAW.shockDecay;
  o.wobble += -o.wobble * 0.08 + (random(s) - 0.5) * SEASON.wobble * 0.3;
  o.wobble = Math.max(-0.12, Math.min(0.12, o.wobble));
  // Contracts are signed for the year in January, before planting.
  if (s.day % 360 === 0) {
    o.contractPrice = contractPriceFor();
    if (o.contractNext >= 0) {
      o.contract = o.contractNext;
      o.contractNext = -1;
    }
  }
}

export function setContract(s: GameState, share: number): boolean {
  if (!(share >= 0 && share <= RAW.maxContract + 1e-9)) return false;
  // Only in January can the share change at once; later it waits for next year's contracts.
  if (s.day % 360 < 30) {
    s.ops.contract = share;
    s.ops.contractNext = -1;
  } else s.ops.contractNext = share;
  return true;
}

export function setTarget(s: GameState, days: number): boolean {
  if (!STORE.targets.includes(days)) return false;
  s.ops.target = days;
  return true;
}

// ---------------------------------------------------------------------------------------------
// The cold store
// ---------------------------------------------------------------------------------------------
export const storeLife = (s: GameState) => Math.min(STORE.maxAge - 1, Math.round(STORE.life * (s.done.ambient ? STORE.ambient : s.done.starter ? STORE.starter : 1)));
/** Kilos in a site's cold store. A plain loop: this runs a few hundred times a simulated day, and
 *  `reduce` with a callback made it a third of the whole simulation. Same order of addition, same sum. */
export const stockKg = (site: Site) => {
  const st = site.stock;
  let kg = 0;
  for (let a = 0; a < st.length; a++) kg += st[a];
  return kg;
};
export const stockDays = (_s: GameState, site: Site) => stockKg(site) / Math.max(1, site.flow);
/** Share of the line in use, judged by what the market asks of the plant. */
export const utilization = (site: Site) => (site.cap > 0 ? Math.min(1.5, site.flow / (site.cap * 1000)) : 0);

/** Average material factor of everything on sale, weighted by demand. Plain cabbage kimchi is 1. */
function avgMaterial(s: GameState): number {
  let w = 0;
  let v = 0;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.mode === 'none' || c.mode === 'license' || !c.lineup.length) continue;
    const kg = demandKg(s, k);
    if (kg <= 0) continue;
    let m = 0;
    for (const { id, share } of mix(s, k)) m += share * KIMCHI[id].material;
    v += kg * m;
    w += kg;
  }
  return w > 0 ? v / w : 1;
}

/** 억 per kilo to make kimchi at this factory today: raw material and packaging. */
export function makeCost(s: GameState, factory: number, material = avgMaterial(s)): number {
  const cut = (s.done.cutting ? 0.88 : 1) * (1 - deepEffect(s, 'tech'));
  return (PRICE.material * material * cut * materialIndex(s, factory) + PRICE.packaging) / 1e8;
}

/** Kilos the plant makes today. On the automatic plan the head of production forecasts demand. */
export function planOutput(s: GameState, site: Site): number {
  if (site.kind !== 'factory' || site.readyOn > s.day) return 0;
  const capKg = site.cap * 1000;
  if (typeof site.plan === 'number') return capKg * clamp01(site.plan);
  const spread = 0.2 * (1 - skillFor(s, 'ops', 'info')) + 0.03;
  const forecast = site.flow * (1 + (random(s) - 0.5) * 2 * spread);
  const want = forecast + (forecast * s.ops.target - stockKg(site)) / 5;
  return Math.max(0, Math.min(capKg, want));
}

export function setOutput(s: GameState, k: number, plan: 'auto' | number): boolean {
  const site = s.sites.find((x) => x.kind === 'factory' && x.country === k);
  if (!site) return false;
  if (plan !== 'auto' && !(plan >= 0 && plan <= 1)) return false;
  site.plan = plan;
  return true;
}

export function stepProduction(s: GameState) {
  const strike = s.people.strikeUntil > s.day;
  let material = -1;
  for (const site of s.sites) {
    if (site.kind !== 'factory') continue;
    site.made = 0;
    if (site.readyOn > s.day) continue;
    if (strike && site.country === s.startCountry) continue;
    const kg = planOutput(s, site);
    if (kg <= 0) continue;
    if (material < 0) material = avgMaterial(s);
    const value = kg * makeCost(s, site.country, material);
    site.stock[0] += kg;
    site.stockValue += value;
    buyOnCredit(s, value);
    site.made = kg;
    s.ops.madeMonth += kg;
  }
}

/** Takes kilos out of the store, oldest first. Returns what they cost to make, in 억. */
function takeStock(site: Site, kg: number): number {
  const have = stockKg(site);
  if (have <= 0 || kg <= 0) return 0;
  const take = Math.min(kg, have);
  const cost = (site.stockValue * take) / have;
  let left = take;
  for (let a = site.stock.length - 1; a >= 0 && left > 0; a--) {
    const v = Math.min(site.stock[a], left);
    site.stock[a] -= v;
    left -= v;
  }
  site.stockValue -= cost;
  if (stockKg(site) < 1e-6) {
    site.stock.fill(0);
  }
  return cost;
}

/** Everything ages a day. What passes the store life goes in the bin, at cost. */
export function stepAging(s: GameState) {
  const life = storeLife(s);
  for (const site of s.sites) {
    if (site.kind !== 'factory' || !site.stock.length) continue;
    const st = site.stock;
    for (let a = st.length - 1; a > 0; a--) st[a] = st[a - 1];
    st[0] = 0;
    let gone = 0;
    for (let a = life; a < st.length; a++) {
      gone += st[a];
      st[a] = 0;
    }
    const have = stockKg(site) + gone;
    if (gone > 0 && have > 0) {
      const cost = (site.stockValue * gone) / have;
      site.stockValue -= cost;
      book(s, 'writeoff', cost);
      s.ops.wasteMonth += gone;
    }
    // Rounding dust left on an empty store is written off too, so the books stay exact.
    if (stockKg(site) <= 1e-6 && site.stockValue !== 0) {
      book(s, 'writeoff', site.stockValue);
      site.stockValue = 0;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Selling
// ---------------------------------------------------------------------------------------------
const order: number[] = [];

/** Takes up to `need` kilos for market k from the plants in `sources`, nearest first. */
function ship(s: GameState, k: number, sources: Site[], need: number, wanted: Map<Site, number>) {
  let sold = 0;
  let cogs = 0;
  let freight = 0;
  let tariff = 0;
  for (const src of sources) {
    if (need <= 0) break;
    const take = Math.min(stockKg(src), need);
    if (take <= 0) continue;
    need -= take;
    sold += take;
    wanted.set(src, (wanted.get(src) ?? 0) + take);
    cogs += takeStock(src, take);
    const u = unitCost(s, src.country, k);
    freight += take * u.freight;
    tariff += take * u.tariff;
    if (src.country !== k && chance(s, Math.min(0.06, take / 400000))) addCargo(s, src.country, k);
  }
  return { sold, cogs, freight, tariff };
}

/** Books a day's sale in market k: the money in, and trade spend, material, freight and tariffs out. */
function bookSale(s: GameState, k: number, got: ReturnType<typeof ship>, tradeCut: number) {
  const c = s.countries[k];
  const gross = (got.sold * netPrice(s, k)) / 1e8;
  const fx = !s.finance.hedged && k !== s.startCountry ? s.fx[MARKETS[k].region] : 1;
  const trade = gross * tradeRate(c) * tradeCut;
  pay(s, 'trade', trade);
  book(s, 'material', got.cogs);
  pay(s, 'freight', got.freight / 1e8);
  pay(s, 'tariff', got.tariff / 1e8);
  if (fx !== 1) pay(s, 'fxLoss', gross * (1 - fx));
  addSale(s, k, gross, gross * fx - trade - got.cogs - (got.freight + got.tariff) / 1e8, got.sold);
}

export function stepSales(s: GameState) {
  const factories = readyFactories(s);
  const wanted = new Map<Site, number>();
  for (const x of factories) wanted.set(x, 0);
  order.length = 0;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.mode !== 'none' && (c.i > 0 || c.d > 0)) order.push(k);
    else if (c.gap) c.gap = 0;
  }
  // Which markets have a plant of their own, and how much each wants today: neither changes while
  // selling, so each is worked out once rather than inside the sort and again in the loop.
  const own = order.map((k) => hasFactory(s, k));
  const demand = order.map((k) => demandKg(s, k));
  const first = order.map((k, i) => !own[i] && !!s.countries[k].priority);
  // A market with its own factory is served from it first, then the markets the chief executive put
  // first, and everyone else shares what is left in proportion, so a shortage thins every shelf
  // instead of emptying the far ones completely.
  const rank = order.map((_, i) => i).sort((a, b) => (own[b] ? 2 : first[b] ? 1 : 0) - (own[a] ? 2 : first[a] ? 1 : 0));
  let ration = -1;
  const tradeCut = relief(s, 'sales', EXEC_EFFECT.trade);
  const sold = order.map(() => 0);

  for (const r of rank) {
    const k = order[r];
    const c = s.countries[k];
    const want = demand[r];
    if (want <= 0) {
      c.gap = 0;
      continue;
    }
    if (c.mode === 'license') {
      // The licensee makes and sells it. We only collect.
      const rev = (want * netPrice(s, k)) / 1e8;
      addSale(s, k, rev, rev, want);
      c.fill = 1;
      c.gap = 0;
      continue;
    }
    const banned = c.banUntil > s.day;
    const local = own[r];
    if (!local && !first[r] && ration < 0) {
      let left = 0;
      for (const x of factories) left += stockKg(x);
      let asked = 0;
      for (let i = 0; i < order.length; i++) if (!own[i] && !first[i] && s.countries[order[i]].mode !== 'license') asked += demand[i];
      ration = asked > 0 ? Math.min(1, left / asked) : 1;
    }
    const sources = factories.filter((x) => (local ? x.country === k : !banned)).sort((a, b) => shippingDays(a.country, k) - shippingDays(b.country, k));
    const got = ship(s, k, sources, local || first[r] ? want : want * ration, wanted);
    sold[r] = got.sold;
    // What could not be filled still counts as demand on the nearest plant, so its plan catches up.
    if (sources.length && want > got.sold) wanted.set(sources[0], (wanted.get(sources[0]) ?? 0) + (want - got.sold));
    c.fill = want > 0 ? got.sold / want : 1;
    c.gap = Math.max(0, want - got.sold);
    if (got.sold > 0) bookSale(s, k, got, tradeCut);
  }
  // Markets with their own plant that were told to top up take what the other plants have left.
  for (const r of rank) {
    const k = order[r];
    const c = s.countries[k];
    if (!own[r] || !c.topUp || c.mode === 'license' || c.banUntil > s.day || demand[r] - sold[r] <= 0) continue;
    const others = factories.filter((x) => x.country !== k).sort((a, b) => shippingDays(a.country, k) - shippingDays(b.country, k));
    const got = ship(s, k, others, demand[r] - sold[r], wanted);
    // What is still missing goes on the nearest other plant's orders, so its plan makes room for it.
    if (others.length && demand[r] - sold[r] - got.sold > 0) wanted.set(others[0], (wanted.get(others[0]) ?? 0) + demand[r] - sold[r] - got.sold);
    if (got.sold <= 0) continue;
    sold[r] += got.sold;
    c.fill = sold[r] / demand[r];
    c.gap = Math.max(0, demand[r] - sold[r]);
    bookSale(s, k, got, tradeCut);
  }
  for (const [site, kg] of wanted) {
    site.asked = kg;
    site.flow += (kg - site.flow) / STORE.flowDays;
  }
}

function addSale(s: GameState, k: number, revenue: number, profit: number, kg: number) {
  const c = s.countries[k];
  c.now.revenue += revenue;
  c.now.profit += profit;
  c.now.kg += kg;
  s.finance.now.revenue += revenue;
  s.finance.receivable += revenue;
}

function addCargo(s: GameState, from: number, to: number) {
  if (s.transits.length >= 24) return;
  const a = COUNTRIES[from];
  const b = COUNTRIES[to];
  const bySea = a.ports.length > 0 && b.ports.length > 0;
  if (!bySea && !(a.airports.length > 0 && b.airports.length > 0)) return;
  const pa = bySea ? a.ports : a.airports;
  const pb = bySea ? b.ports : b.airports;
  const days = Math.max(1, Math.ceil(shippingDays(from, to)));
  s.transits.push({ id: s.nextId++, kind: bySea ? 'sea' : 'air', from, to, fromPt: Math.floor(random(s) * pa.length), toPt: Math.floor(random(s) * pb.length), depart: s.day, arrive: s.day + days, customers: false });
}

export function stepTransits(s: GameState) {
  s.transits = s.transits.filter((t) => t.arrive > s.day);
}

// ---------------------------------------------------------------------------------------------
// Food safety
// ---------------------------------------------------------------------------------------------
/** Once a month each running plant may have a problem. Busy, unhappy, badly run plants have more. */
export function stepQuality(s: GameState) {
  if (s.day - s.ops.lastIncident < QUALITY.cooldown) return;
  const plants = readyFactories(s);
  if (!plants.length) return;
  // More plants mean more chances, but a bigger company also has a quality team: it grows with the square root.
  const hot = plants.filter((x) => utilization(x) > QUALITY.hotAt).length / plants.length;
  const p = QUALITY.monthly * (1 + Math.sqrt(plants.length - 1) * 0.5) * (1 + hot * (QUALITY.hot - 1)) * (1.6 - s.people.morale) * relief(s, 'ops', EXEC_EFFECT.incident, 'risk') * (s.done.haccp ? QUALITY.haccp : 1);
  if (!chance(s, p)) return;
  const site = plants[Math.floor(random(s) * plants.length)];
  pushDoc(s, 'incident', { factory: site.country, type: Math.floor(random(s) * 3) });
  s.ops.incidents++;
  s.ops.lastIncident = s.day;
}

/** Month end bookkeeping for the waste rate. */
export function closeOpsMonth(s: GameState) {
  const o = s.ops;
  o.wasteLast = o.madeMonth > 0 ? o.wasteMonth / o.madeMonth : 0;
  o.madeMonth = 0;
  o.wasteMonth = 0;
}

/** Pays the plants' running costs: upkeep and utilities, roughly in step with output. */
export function stepPlantCosts(s: GameState) {
  for (const site of s.sites) {
    if (site.kind !== 'factory' || site.readyOn > s.day) continue;
    pay(s, 'factoryCost', (site.value * SITES.upkeep) / 30 + (site.made * 60) / 1e8);
  }
}

export const tonsMade = (s: GameState) => readyFactories(s).reduce((sum, x) => sum + x.made, 0) / 1000;
export const totalStock = (s: GameState) => s.sites.reduce((sum, x) => sum + (x.kind === 'factory' ? stockKg(x) : 0), 0);
