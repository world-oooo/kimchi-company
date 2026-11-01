// The market side of the company: finding out what a country wants, sending it the right kimchi,
// and putting down roots there with laboratories, factories and local companies.
import { KIMCHI, KIMCHIS } from '../data/kimchis';
import { REGION_NAMES } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { CORP, INFORMANT, MARKET, RATING_LINES, RATINGS, SITES } from './constants';
import { pushNews } from './news';
import { chance, random, range } from './rng';
import { enterMarket, MARKETS, pointIn } from './spread';
import { freeLab, labSpeed, rivalFraction } from './stats';
import { wrapDistance } from './transit';
import { FLAG, SITE, type Corp, type GameState, type KimchiId, type SiteKind, type TraitDef } from './types';

// ---------------------------------------------------------------------------------------------
// How well a kimchi suits a market
// ---------------------------------------------------------------------------------------------
export function hasProduct(s: GameState, id: KimchiId): boolean {
  return id === s.kimchi || !!s.traits[`p_${id}`];
}

/** Days this kimchi keeps on the way to the shop. Worth more with every technique that slows the fermentation clock. */
export function shelfDays(s: GameState, id: KimchiId): number {
  let days = KIMCHI[id].shelf;
  if (s.traits.coldchain) days *= 1.3;
  if (s.traits.starter) days *= 1.6;
  if (s.traits.ambient) days *= 2.5;
  return days;
}

const shippingDays = (from: number, to: number) => (from === to ? 0 : MARKET.travelBase + wrapDistance(COUNTRIES[from].label as unknown as [number, number], COUNTRIES[to].label as unknown as [number, number]) * MARKET.travelPerWorld);

export const readyFactories = (s: GameState) => s.sites.filter((x) => x.kind === 'factory' && x.readyOn <= s.day).map((x) => x.country);

/** The factory closest to a market, which is where its kimchi ships from. */
export function nearestFactory(s: GameState, k: number): number {
  let best = s.startCountry;
  let bestDays = shippingDays(best, k);
  for (const f of readyFactories(s)) {
    const days = shippingDays(f, k);
    if (days < bestDays) {
      best = f;
      bestDays = days;
    }
  }
  return best;
}

export const travelDays = (s: GameState, k: number) => shippingDays(nearestFactory(s, k), k);

export function fitOf(s: GameState, k: number, id: KimchiId): number {
  const p = KIMCHI[id];
  const m = MARKETS[k];
  const c = s.countries[k];
  const def = COUNTRIES[k];
  const spice = 1 - Math.min(1, Math.abs(p.spice - c.spice) * 1.4);
  const sour = 1 - Math.min(1, Math.abs(p.sour - c.sour) * 1.2);
  const price = 1 - Math.min(1, Math.abs(p.price - def.rich));
  // Squared, because a market does not half like a food. Close is fine, far off nobody buys twice.
  let fit = (MARKET.spiceWeight * spice + MARKET.sourWeight * sour + MARKET.priceWeight * price) ** 2;
  if (m.halal && !s.traits.halal) fit *= MARKET.halalPenalty;
  if (p.jeotgal && !s.traits.plant) fit *= 1 - MARKET.plantPenalty * m.plant;
  if (m.strictLabel && !s.traits.label) fit *= MARKET.labelPenalty;
  fit *= freshness(s, k, id);
  if (p.cool) fit += 0.1 * def.hot;
  if (s.sites.some((x) => x.kind === 'lab' && x.readyOn <= s.day && MARKETS[x.country].region === m.region)) fit += MARKET.labBonus;
  if (s.traits.sliced && (m.region === 'westeu' || m.region === 'northam' || m.region === 'oceania')) fit += 0.08;
  if (s.traits.lowsalt && def.rich > 0.7) fit += 0.06;
  if (s.traits.carrot && (m.region === 'westeu' || m.region === 'easteu')) fit += 0.12;
  if (s.traits.coriander && (m.region === 'latam' || m.region === 'seasia')) fit += 0.12;
  if (s.traits.spread && (m.region === 'westeu' || m.region === 'northam')) fit += 0.1;
  return Math.max(0.05, Math.min(1, fit));
}

export function freshness(s: GameState, k: number, id: KimchiId): number {
  const travel = travelDays(s, k);
  return travel <= 0 ? 1 : Math.max(MARKET.freshFloor, Math.min(1, shelfDays(s, id) / travel));
}

export const onSale = (s: GameState, k: number): KimchiId => s.countries[k].sent ?? s.kimchi;

export function refreshFit(s: GameState) {
  for (let k = 0; k < s.countries.length; k++) s.countries[k].fit = fitOf(s, k, onSale(s, k));
}

export interface ProductFit {
  id: KimchiId;
  fit: number;
  owned: boolean;
  developing: boolean;
}

/** Every kimchi for this market, best first. Used by the report and by the bot. */
export function rankProducts(s: GameState, k: number): ProductFit[] {
  return KIMCHIS.map((p) => ({ id: p.id, fit: fitOf(s, k, p.id), owned: hasProduct(s, p.id), developing: s.devs.some((d) => d.trait === `p_${p.id}`) })).sort((a, b) => b.fit - a.fit);
}

// ---------------------------------------------------------------------------------------------
// How risky a market is to put money into
// ---------------------------------------------------------------------------------------------
/** 0 is safe, 1 is reckless. Income, local competition and whether the place is at war or under sanctions. */
export function marketRisk(k: number): number {
  const m = MARKETS[k];
  return Math.min(1, 0.5 * (1 - COUNTRIES[k].rich) + 0.3 * m.comp + (m.unstable ? 0.4 : 0));
}

export const riskRating = (k: number) => {
  const risk = marketRisk(k);
  return risk < 0.3 ? 3 : risk < 0.5 ? 2 : risk < 0.7 ? 1 : 0;
};

// ---------------------------------------------------------------------------------------------
// Informants: send one, wait, read the report
// ---------------------------------------------------------------------------------------------
export const informantLimit = (s: GameState) => INFORMANT.baseSlots + s.stats.informants;
export const informantCost = (s: GameState) => INFORMANT.cost + INFORMANT.costStep * s.informants.length;
export const informantIn = (s: GameState, k: number) => s.informants.find((a) => a.country === k);

export function canSendInformant(s: GameState, k: number): boolean {
  if (s.status !== 'playing' || k < 0 || informantIn(s, k)) return false;
  // Head office knows its own market.
  if (k === s.startCountry) return false;
  return s.informants.length < informantLimit(s) && informantCost(s) <= s.cash;
}

export function sendInformant(s: GameState, k: number): boolean {
  if (!canSendInformant(s, k)) return false;
  const [hu, hv] = COUNTRIES[s.startCountry].label;
  const [u, v] = COUNTRIES[k].label;
  const travel = Math.ceil(INFORMANT.travelMin + Math.hypot(u - hu, (v - hv) * 0.62) * INFORMANT.travelPerWorld);
  const research = range(s, INFORMANT.researchMin, INFORMANT.researchMax) * Math.max(0.3, 1 - s.stats.reportSpeed);
  s.cash -= informantCost(s);
  s.informants.push({ id: s.nextId++, country: k, depart: s.day, arrive: s.day + travel, reportOn: s.day + travel + Math.round(research) });
  return true;
}

export function recallInformant(s: GameState, k: number): boolean {
  const i = s.informants.findIndex((a) => a.country === k);
  if (i < 0) return false;
  s.informants.splice(i, 1);
  return true;
}

export function stepInformants(s: GameState) {
  for (let i = s.informants.length - 1; i >= 0; i--) {
    const a = s.informants[i];
    if (s.day === a.arrive) s.feed.push({ t: 'informantArrived', country: a.country });
    if (s.day < a.reportOn) continue;
    s.informants.splice(i, 1);
    s.countries[a.country].report = s.day;
    s.reportQueue.push(a.country);
    s.feed.push({ t: 'report', country: a.country });
  }
}

// ---------------------------------------------------------------------------------------------
// Sending kimchi
// ---------------------------------------------------------------------------------------------
export const shipCost = (s: GameState, k: number) => (s.countries[k].firstDay >= 0 && s.countries[k].sent ? MARKET.shipAgain : MARKET.shipFirst);

/** Head office decides for its own market; elsewhere it takes a report to know what to send. */
export const knowsMarket = (s: GameState, k: number) => k === s.startCountry || s.countries[k].report >= 0;

export function importBlocked(s: GameState, k: number): boolean {
  const c = s.countries[k];
  if (c.sites & SITE.FACTORY) return false;
  const air = COUNTRIES[k].airports.length > 0 && !(c.flags & FLAG.AIRPORT);
  const sea = COUNTRIES[k].ports.length > 0 && !(c.flags & FLAG.PORT);
  const land = COUNTRIES[k].neighbors.length > 0 && !(c.flags & FLAG.BORDER);
  return !air && !sea && !land;
}

export function canShip(s: GameState, k: number, id: KimchiId): boolean {
  if (s.status !== 'playing' || !knowsMarket(s, k) || !hasProduct(s, id)) return false;
  if (importBlocked(s, k) || s.shipments.some((x) => x.country === k)) return false;
  if (s.countries[k].sent === id || (s.countries[k].sent === null && id === s.kimchi && s.countries[k].firstDay >= 0)) return false;
  return shipCost(s, k) <= s.cash;
}

export function ship(s: GameState, k: number, id: KimchiId): boolean {
  if (!canShip(s, k, id)) return false;
  const from = nearestFactory(s, k);
  const days = Math.max(1, Math.ceil(shippingDays(from, k)));
  s.cash -= shipCost(s, k);
  s.shipments.push({ id: s.nextId++, country: k, product: id, from, depart: s.day, arrive: s.day + days });
  addVisibleCargo(s, from, k, days);
  return true;
}

/** Puts a real ship or plane on the map for the shipment, when the route has one. */
function addVisibleCargo(s: GameState, from: number, to: number, days: number) {
  const a = COUNTRIES[from];
  const b = COUNTRIES[to];
  const bySea = a.ports.length > 0 && b.ports.length > 0;
  const byAir = a.airports.length > 0 && b.airports.length > 0;
  if (!bySea && !byAir) return;
  const kind = bySea ? 'sea' : 'air';
  const pointsA = bySea ? a.ports : a.airports;
  const pointsB = bySea ? b.ports : b.airports;
  s.transits.push({ id: s.nextId++, kind, from, to, fromPt: Math.floor(random(s) * pointsA.length), toPt: Math.floor(random(s) * pointsB.length), depart: s.day, arrive: s.day + days, customers: false });
}

export function stepShipments(s: GameState) {
  for (let i = s.shipments.length - 1; i >= 0; i--) {
    const sh = s.shipments[i];
    if (s.day < sh.arrive) continue;
    s.shipments.splice(i, 1);
    arrive(s, sh.country, sh.product);
  }
}

function arrive(s: GameState, k: number, id: KimchiId) {
  const c = s.countries[k];
  const name = COUNTRIES[k].name;
  const region = MARKETS[k].region;
  const opened = c.firstDay < 0;
  c.sent = id;
  // Distributors in the same region take the same product until head office knows better.
  for (let n = 0; n < s.countries.length; n++) {
    if (n !== k && MARKETS[n].region === region && s.countries[n].report < 0 && n !== s.startCountry) s.countries[n].sent = id;
  }
  refreshFit(s);
  if (c.i <= 0 && c.h > 0) {
    const [u, v] = pointIn(s, k);
    enterMarket(s, k, u, v, { count: MARKET.openCustomers });
  }
  pushNews(s, opened ? `${s.name}, ${name}에 ${KIMCHI[id].name} 첫 물량 도착` : `${name} 매장 진열대, ${s.name} ${KIMCHI[id].name}으로 교체`, 1, k);
  s.feed.push({ t: 'shipment', country: k, product: id, opened });
}

export const regionName = (k: number) => REGION_NAMES[MARKETS[k].region];

// ---------------------------------------------------------------------------------------------
// Laboratories and factories
// ---------------------------------------------------------------------------------------------
export const hasSite = (s: GameState, kind: SiteKind, k: number) => s.sites.some((x) => x.kind === kind && x.country === k);
const siteCount = (s: GameState, kind: SiteKind) => s.sites.filter((x) => x.kind === kind && x.country !== s.startCountry).length + (kind === 'lab' && hasSite(s, 'lab', s.startCountry) ? 1 : 0);

export function siteCost(s: GameState, kind: SiteKind, k: number): number {
  const rich = COUNTRIES[k].rich;
  return kind === 'factory' ? Math.round(SITES.factoryBase + SITES.factoryRich * rich + SITES.factoryStep * siteCount(s, kind)) : Math.round(SITES.labBase + SITES.labRich * rich + SITES.labStep * siteCount(s, kind));
}

export function canBuild(s: GameState, kind: SiteKind, k: number): boolean {
  if (s.status !== 'playing' || k < 0 || hasSite(s, kind, k)) return false;
  if (kind === 'factory' && !knowsMarket(s, k)) return false;
  return siteCost(s, kind, k) <= s.cash;
}

export function build(s: GameState, kind: SiteKind, k: number): boolean {
  if (!canBuild(s, kind, k)) return false;
  s.cash -= siteCost(s, kind, k);
  s.sites.push({ kind, country: k, readyOn: s.day + (kind === 'factory' ? SITES.factoryDays : SITES.labDays) });
  return true;
}

export function stepSites(s: GameState) {
  for (const site of s.sites) {
    if (site.readyOn !== s.day) continue;
    const c = s.countries[site.country];
    c.sites |= site.kind === 'lab' ? SITE.LAB : SITE.FACTORY;
    refreshFit(s);
    const name = COUNTRIES[site.country].name;
    pushNews(s, site.kind === 'lab' ? `${s.name}, ${name}에 김치 연구소 개소` : `${s.name}, ${name} 김치 공장 준공`, 1, site.country);
    s.feed.push({ t: 'built', kind: site.kind, country: site.country });
    if (site.kind === 'factory' && !s.worldFirst.factory) {
      s.worldFirst.factory = s.day;
      s.feed.push({ t: 'moment', id: 'factory_open', country: site.country });
    }
  }
}

/** Starts laboratory work on the fastest free bench. The caller has already charged for it. */
export function startDev(s: GameState, t: TraitDef) {
  const lab = freeLab(s)!;
  s.devs.push({ trait: t.id, lab, start: s.day, done: s.day + Math.ceil(t.rd! / labSpeed(lab)) });
}

// ---------------------------------------------------------------------------------------------
// Local companies
// ---------------------------------------------------------------------------------------------
export const corpIn = (s: GameState, k: number) => s.corps.find((x) => x.country === k);
export const corpName = (s: GameState, k: number) => `${s.name} ${COUNTRIES[k].name}`;

export function corpCost(k: number): number {
  const def = COUNTRIES[k];
  return Math.round(CORP.baseCost + CORP.richCost * def.rich + CORP.popCost * Math.log10(1 + def.pop / 1e6));
}

export function canFound(s: GameState, k: number): boolean {
  if (s.status !== 'playing' || k < 0 || corpIn(s, k) || k === s.startCountry) return false;
  return s.countries[k].report >= 0 && corpCost(k) <= s.cash;
}

export function found(s: GameState, k: number): boolean {
  if (!canFound(s, k)) return false;
  s.cash -= corpCost(k);
  const c = s.countries[k];
  c.sites |= SITE.CORP;
  s.corps.push({ country: k, founded: s.day, price: CORP.ipoPrice, history: [CORP.ipoPrice], peak: CORP.ipoPrice, stake: 1, mood: 0, rating: 2, dangerDays: 0, nextDeal: s.day + CORP.supportGap, newsDay: s.day });
  if (c.i <= 0 && c.h > 0) {
    const [u, v] = pointIn(s, k);
    enterMarket(s, k, u, v, { count: MARKET.openCustomers });
  }
  pushNews(s, `${corpName(s, k)} 설립. 현지 증시에 상장해요`, 1, k);
  s.feed.push({ t: 'corpFounded', country: k });
  if (s.corps.length === 1) s.feed.push({ t: 'moment', id: 'corp_open', country: k });
  return true;
}

const corpShare = (s: GameState, k: number) => {
  const c = s.countries[k];
  return Math.min(1, (c.i + 1.6 * c.d) / COUNTRIES[k].pop);
};

/** How the local business is really going, 0..1. Everything the analysts look at. */
export function corpScore(s: GameState, corp: Corp): number {
  const k = corp.country;
  const c = s.countries[k];
  const pop = COUNTRIES[k].pop;
  const momentum = Math.min(1, ((c.newI + c.newD) / pop) * 300);
  const threat = s.rivalDeployed ? 1 : s.rivalStarted ? Math.min(1, rivalFraction(s)) ** 2 : 0;
  const regulated = Math.min(1, c.panic);
  // Regulars keep buying whatever the regulators and the rival do, so a market they hold is a safe one.
  const held = Math.min(1, c.d / pop);
  const score = 0.28 + 0.36 * c.fit + 0.14 * momentum + 0.22 * Math.sqrt(corpShare(s, k)) + 0.2 * held - (0.24 * regulated + 0.22 * threat) * (1 - held) - 0.14 * marketRisk(k) + corp.mood;
  return Math.max(0, Math.min(1, score));
}

export const ratingOf = (score: number) => {
  let r = 0;
  for (const line of RATING_LINES) if (score >= line) r++;
  return r;
};

/** The biggest thing dragging a local company down, in the CEO's words. */
export function corpWorry(s: GameState, corp: Corp): string {
  const c = s.countries[corp.country];
  const held = c.d / COUNTRIES[corp.country].pop;
  if (held > 0.5) return '단골이 시장을 받치고 있어요';
  if (s.rivalDeployed) return '대항마가 매대를 차지했어요';
  if (c.fit < 0.35) return '보내는 김치가 입맛에 안 맞아요';
  if (c.panic > 0.5) return '규제가 심해지고 있어요';
  if (marketRisk(corp.country) > 0.6) return '나라 사정이 불안해요';
  if (corpShare(s, corp.country) < 0.05) return '아직 매출이 작아요';
  return '시장 분위기가 좋아요';
}

/** What 10% of the company would fetch today, in 억. Worth little until it actually sells kimchi. */
export function stakeValue(s: GameState, corp: Corp): number {
  const size = 1 + 1.5 * Math.sqrt(COUNTRIES[corp.country].pop / 1e8);
  return Math.max(1, Math.round((corp.price / 10000) * size * 1.5 * (0.25 + 1.5 * corpShare(s, corp.country))));
}

export const supportCost = (s: GameState, corp: Corp) => Math.max(3, stakeValue(s, corp));
export const canSupport = (s: GameState, corp: Corp) => s.day >= corp.nextDeal && supportCost(s, corp) <= s.cash;
export const canSellStake = (s: GameState, corp: Corp) => s.day >= corp.nextDeal && corp.stake > CORP.sellFloor + 0.001;

export function support(s: GameState, k: number): boolean {
  const corp = corpIn(s, k);
  if (!corp || !canSupport(s, corp)) return false;
  s.cash -= supportCost(s, corp);
  corp.mood += CORP.supportMood;
  corp.dangerDays = 0;
  corp.nextDeal = s.day + CORP.supportGap;
  pushNews(s, `${s.name}, ${corpName(s, k)}에 증자 지원`, 0, k);
  return true;
}

export function sellStake(s: GameState, k: number): boolean {
  const corp = corpIn(s, k);
  if (!corp || !canSellStake(s, corp)) return false;
  const value = stakeValue(s, corp);
  s.cash += value;
  s.cashEarned += value;
  corp.stake = Math.round((corp.stake - CORP.sellStep) * 100) / 100;
  corp.price *= CORP.sellHit;
  corp.nextDeal = s.day + CORP.sellGap;
  pushNews(s, `${s.name}, ${corpName(s, k)} 지분 10% 매각. ${value}억 확보`, 0, k);
  return true;
}

export function closeCorp(s: GameState, k: number) {
  const i = s.corps.findIndex((x) => x.country === k);
  if (i < 0) return;
  s.corps.splice(i, 1);
  s.countries[k].sites &= ~SITE.CORP;
}

export function stepCorps(s: GameState) {
  let payout = 0;
  for (const corp of s.corps) {
    const k = corp.country;
    const score = corpScore(s, corp);
    const target = CORP.ipoPrice * (0.4 + 1.8 * score) * (1 + 1.2 * Math.sqrt(corpShare(s, k)));
    corp.price += (target - corp.price) * CORP.drift;
    corp.price *= 1 + (random(s) - 0.5) * CORP.noise;
    // Now and then a stock jumps for no reason anyone can explain afterwards.
    if (chance(s, 0.012)) corp.price *= random(s) < 0.5 ? range(s, 0.82, 0.93) : range(s, 1.08, 1.2);
    corp.price = Math.max(100, corp.price);
    if (corp.price > corp.peak) corp.peak = corp.price;
    corp.mood *= 1 - CORP.moodDecay;
    if (s.day % 4 === 0) {
      corp.history.push(corp.price);
      if (corp.history.length > 90) corp.history.shift();
    }

    const rating = ratingOf(score);
    if (rating !== corp.rating) {
      const up = rating > corp.rating;
      corp.rating = rating;
      if (s.day - corp.newsDay >= CORP.newsGap) {
        corp.newsDay = s.day;
        pushNews(s, up ? `증권가 "${corpName(s, k)} ${RATINGS[rating]}" 평가 상향` : `증권가 "${corpName(s, k)} ${RATINGS[rating]}" 평가 하향. ${corpWorry(s, corp)}`, rating === 0 ? 2 : 1, k);
        s.feed.push({ t: 'rating', country: k, label: RATINGS[rating], up });
      }
    }
    corp.dangerDays = corp.rating === 0 ? corp.dangerDays + 1 : 0;
    if (corp.dangerDays >= CORP.dangerDays && !s.decision) {
      corp.dangerDays = 0;
      s.decision = 'corp_crisis';
      s.decisionCountry = k;
    }

    if (s.day % CORP.dividendEvery === 0) {
      const size = Math.sqrt(COUNTRIES[k].pop / 1e8) * (0.5 + COUNTRIES[k].rich);
      payout += CORP.dividend * corp.stake * size * corpShare(s, k) * (0.4 + 0.3 * corp.rating);
    }
  }
  if (payout >= 0.5) {
    const amount = Math.max(1, Math.round(payout));
    s.cash += amount;
    s.cashEarned += amount;
    s.feed.push({ t: 'corpDividend', amount });
  }
}
