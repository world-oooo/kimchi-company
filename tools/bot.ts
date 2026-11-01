// A competent-but-not-perfect CEO used to measure balance. It collects pins at a human rate, buys
// distribution first, then market fit, and holds addictiveness back until most of the world is
// customers. Unless told to play plain, it also builds a laboratory, sends informants, ships what
// the reports ask for, and founds local companies where the numbers look good.
import { ALL_TRAITS, TRAITS } from '../src/data/traits';
import { COUNTRIES, countryIndex, TOTAL_POP } from '../src/data/world';
import { canRaise, DECISION } from '../src/sim/company';
import { canBuild, canFound, canSellStake, canSendInformant, corpCost, fitOf, informantCost, informantLimit, marketRisk, onSale, rankProducts, siteCost, travelDays } from '../src/sim/market';
import { newGame } from '../src/sim/init';
import { canEvolve, evolveCost, rivalFraction } from '../src/sim/stats';
import { applyAction, stepDay } from '../src/sim/step';
import type { GameState, TraitDef } from '../src/sim/types';

export interface BotOptions {
  seed: number;
  /** Share of pins a player notices and collects. */
  popRate?: number;
  /** Days between looks at the upgrade screen. */
  thinkEvery?: number;
  /** Head office, by ISO code. */
  start?: string;
  /** Only buy upgrades: no laboratory, informants, shipments or local companies. */
  plain?: boolean;
}

const SPREAD_ORDER = ['air1', 'sea1', 'air2', 'sea2', 'truck1', 'store1', 'stall1', 'scooter1', 'coldchain', 'travel1', 'store2', 'truck2', 'stall2', 'scooter2', 'travel2', 'kculture', 'streetfood'];
const RESIST_ORDER = ['cold1', 'heat1', 'taste1', 'cold2', 'heat2', 'taste2', 'env', 'secret1', 'secret2', 'secret3'];
const STEALTH_TASTES = ['shrimp', 'ricepaste', 'radish', 'salt', 'ginger', 'chili', 'chilis', 'garlic', 'sns', 'sauce', 'foodtruck'];
const DELAY = ['patent1', 'reshuffle1', 'patent2', 'reshuffle2', 'patent3', 'reshuffle3'];
const ADDICT_PATH = ['jars', 'probiotic', 'subscribe', 'stew', 'burger', 'daily', 'park', 'chips', 'nolife', 'banchan', 'ramen', 'globemedal', 'mukbang', 'fridge'];
const MAX_REPORTS = 22;
const LAB_ORDER = ['p_kkakdugi', 'p_baek', 'label', 'plant', 'sliced', 'p_geotjeori', 'starter', 'p_yeolmu', 'halal', 'p_pa', 'p_bul', 'lowsalt', 'p_dongchimi', 'p_chonggak', 'ambient', 'p_cup', 'carrot', 'coriander', 'p_mukeunji', 'p_gat', 'p_oisobagi', 'spread'];

function buyFirst(s: GameState, list: string[]): boolean {
  for (const id of list) {
    const t = TRAITS[id];
    if (!t || s.traits[id] || s.devs.some((d) => d.trait === id)) continue;
    // Save up for the next item in the list instead of spending on something later.
    if (canEvolve(s, t)) return applyAction(s, { type: 'evolve', trait: id });
    if (t.parents.length === 0 || t.parents.some((p) => s.traits[p])) return false;
  }
  return false;
}

/** Answers whatever is waiting. The company style pays for what it reads; plain takes the free way out. */
function answerDesk(s: GameState, plain: boolean) {
  if (s.decision) {
    const options = DECISION[s.decision].options;
    let choice = options.length - 1;
    if (!plain) {
      const paid = options.findIndex((o) => (o.cost?.(s) ?? 0) <= s.cash);
      if (paid >= 0) choice = paid;
    }
    applyAction(s, { type: 'decide', id: s.decision, choice });
  }
  while (s.reportQueue.length) {
    const k = s.reportQueue[0];
    const best = rankProducts(s, k).find((p) => p.owned);
    const now = s.countries[k].firstDay >= 0 ? fitOf(s, k, onSale(s, k)) : -1;
    if (!best || best.fit < now + 0.04 || !applyAction(s, { type: 'ship', country: k, product: best.id })) applyAction(s, { type: 'closeReport' });
  }
}

/** The biggest market nobody has looked at yet. */
function postInformants(s: GameState): boolean {
  if (s.informants.length >= informantLimit(s) || informantCost(s) > s.cash) return false;
  // A real CEO reads the big markets and lets regional distributors handle the rest.
  if (s.countries.filter((c) => c.report >= 0).length + s.informants.length >= MAX_REPORTS) return false;
  let best = -1;
  let bestPop = 0;
  COUNTRIES.forEach((c, k) => {
    if (s.countries[k].report >= 0 || !canSendInformant(s, k)) return;
    if (c.pop > bestPop) {
      bestPop = c.pop;
      best = k;
    }
  });
  return best >= 0 && applyAction(s, { type: 'informant', country: best });
}

/** Re-sends anything better when a new recipe has arrived. */
function refreshRange(s: GameState) {
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.report < 0 || s.shipments.some((x) => x.country === k)) continue;
    const best = rankProducts(s, k).find((p) => p.owned);
    if (best && best.fit > c.fit + 0.1 && applyAction(s, { type: 'ship', country: k, product: best.id })) return;
  }
}

function runCompany(s: GameState): boolean {
  const home = s.startCountry;
  // The first thing any exporter does is find out where to go.
  const known = s.countries.filter((c) => c.report >= 0).length + s.informants.length;
  if (known < 3 && postInformants(s)) return true;
  if (!s.sites.some((x) => x.kind === 'lab') && s.evolvedCount.route >= 1 && canBuild(s, 'lab', home)) return applyAction(s, { type: 'build', kind: 'lab', country: home });
  if (s.sites.some((x) => x.kind === 'lab' && x.readyOn <= s.day) && s.cash >= 6 && buyFirst(s, LAB_ORDER)) return true;
  if (postInformants(s)) return true;

  // Money to spare goes into local presence, biggest safe market first.
  if (s.cash >= 24) {
    let best = -1;
    let bestScore = 0;
    COUNTRIES.forEach((c, k) => {
      if (!canFound(s, k) || s.countries[k].i < c.pop * 0.02 || marketRisk(k) > 0.6) return;
      const score = c.pop * (0.5 + c.rich);
      if (score > bestScore) {
        bestScore = score;
        best = k;
      }
    });
    if (best >= 0 && s.corps.length < 8 && corpCost(best) <= s.cash - 4) return applyAction(s, { type: 'found', country: best });
  }
  if (s.cash >= 34 && s.sites.filter((x) => x.kind === 'factory').length < 4) {
    let best = -1;
    let bestScore = 0;
    COUNTRIES.forEach((c, k) => {
      if (!canBuild(s, 'factory', k) || travelDays(s, k) < 20) return;
      const score = c.pop * travelDays(s, k);
      if (score > bestScore) {
        bestScore = score;
        best = k;
      }
    });
    if (best >= 0 && siteCost(s, 'factory', best) <= s.cash - 6) return applyAction(s, { type: 'build', kind: 'factory', country: best });
  }
  refreshRange(s);
  return false;
}

function think(s: GameState, plain: boolean, turn: number) {
  const t = s.totals;
  const customersShare = (t.i + t.d) / TOTAL_POP;
  const touched = t.touched / COUNTRIES.length;
  const rival = rivalFraction(s);

  const lockInTime = customersShare > 0.8 && touched > 0.97;

  // The first look at the books goes to running the company, the rest to upgrades.
  if (!plain && turn === 0 && !lockInTime && runCompany(s)) return;

  // Slow the rival when it is getting close.
  if (rival > 0.35 && buyFirst(s, DELAY)) return;

  if (lockInTime || rival > 0.72) {
    if (buyFirst(s, ADDICT_PATH)) return;
    for (const trait of cheapestReachable(s)) if (applyAction(s, { type: 'evolve', trait: trait.id })) return;
    return;
  }

  // Build order: a little spread, then resistances as soon as the world opens up.
  const owned = s.evolvedCount.route;
  if (owned < 3 && buyFirst(s, SPREAD_ORDER)) return;
  if (t.touched > 4 && s.evolvedCount.biz < 3 && buyFirst(s, RESIST_ORDER)) return;
  if (owned < 7 && buyFirst(s, SPREAD_ORDER)) return;
  if (t.touched > 12 && s.evolvedCount.biz < 7 && buyFirst(s, RESIST_ORDER)) return;
  if (buyFirst(s, STEALTH_TASTES)) return;
  buyFirst(s, SPREAD_ORDER);
}

function cheapestReachable(s: GameState): TraitDef[] {
  return ALL_TRAITS.filter((t) => !t.rd && canEvolve(s, t) && (t.fx.addict ?? 0) >= 0).sort((a, b) => (b.fx.addict ?? 0) / Math.max(1, evolveCost(s, b)) - (a.fx.addict ?? 0) / Math.max(1, evolveCost(s, a)));
}

export interface BotResult {
  won: boolean;
  reason: string;
  day: number;
  stars: number;
  detectedDay: number;
  rivalStartDay: number;
  rivalAtEnd: number;
  allCustomersDay: number;
  firstLoyaltyDay: number;
  cashEarned: number;
  traits: number;
  loyalShare: number;
  price: number;
  reports: number;
  products: number;
  corps: number;
  factories: number;
  /** Population-weighted fit at the end. */
  fit: number;
  /** Who never became a regular, when the company lost. */
  left: string;
}

interface BotRun {
  s: GameState;
  allCustomersDay: number;
}

function runBot(o: BotOptions): BotRun {
  const popRate = o.popRate ?? 0.75;
  const thinkEvery = o.thinkEvery ?? 3;
  const startCountry = countryIndex.get(o.start ?? 'KOR')!;
  const s = newGame({ name: '봇', startCountry, seed: o.seed });
  const seen = new Set<number>();
  let allCustomersDay = -1;
  let guard = 0;
  // Bot randomness is kept outside the game's rng stream.
  let botRng = (o.seed ^ 0x9e3779b9) | 0;
  const r = () => {
    botRng = (botRng + 0x6d2b79f5) | 0;
    let x = botRng;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  while (s.status === 'playing' && guard++ < 6000) {
    stepDay(s);
    s.feed.length = 0;
    if (s.status !== 'playing') break;
    answerDesk(s, !!o.plain);
    for (const b of [...s.bubbles]) {
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      if (r() < popRate) applyAction(s, { type: 'pop', bubble: b.id });
    }
    if (s.day % thinkEvery === 0) {
      for (let i = 0; i < 3; i++) think(s, !!o.plain, i);
      if (!o.plain) {
        // Short of money for the next upgrade and the stock can take it.
        if (s.detected && s.cash < 6 && canRaise(s) && s.company.price > 4500) applyAction(s, { type: 'raise' });
        if (s.cash < 4) {
          const corp = s.corps.find((c) => c.rating >= 3 && canSellStake(s, c));
          if (corp) applyAction(s, { type: 'sellStake', country: corp.country });
        }
      }
    }
    if (allCustomersDay < 0 && (s.totals.i + s.totals.d + s.totals.c) / TOTAL_POP > 0.9) allCustomersDay = s.day;
  }
  return { s, allCustomersDay };
}

/** The final game state, for looking into one particular game. */
export const playBotState = (o: BotOptions): GameState => runBot(o).s;

export function playBot(o: BotOptions): BotResult {
  const { s, allCustomersDay } = runBot(o);
  let weighted = 0;
  COUNTRIES.forEach((c, k) => {
    weighted += c.pop * s.countries[k].fit;
  });
  return {
    won: s.end?.won ?? false,
    reason: s.end?.reason ?? 'timeout',
    day: s.day,
    stars: s.end?.stars ?? 0,
    detectedDay: s.detectedDay,
    rivalStartDay: s.rivalStartDay,
    rivalAtEnd: rivalFraction(s),
    allCustomersDay,
    firstLoyaltyDay: s.worldFirst.loyalty ?? -1,
    cashEarned: s.cashEarned,
    traits: Object.keys(s.traits).length,
    loyalShare: s.totals.d / TOTAL_POP,
    price: s.company.price,
    reports: s.countries.filter((c) => c.report >= 0).length,
    products: 1 + Object.values(TRAITS).filter((t) => t.product && s.traits[t.id]).length,
    corps: s.corps.length,
    factories: s.sites.filter((x) => x.kind === 'factory').length,
    fit: weighted / TOTAL_POP,
    left: s.end?.won ? '' : s.countries.map((c, k) => ({ n: COUNTRIES[k].name, h: c.h + c.c, f: c.firstDay })).filter((x) => x.h > 1).sort((a, b) => b.h - a.h).slice(0, 4).map((x) => `${x.n}:${Math.round(x.h / 1e4)}만${x.f < 0 ? '(미진출)' : ''}`).join(' '),
  };
}
