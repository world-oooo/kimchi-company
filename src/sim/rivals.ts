// Five named competitors. They grow at home, chase the regions where we grow, cut prices, and can be
// bought once we are big enough. Their customers are part of each country's c (competitor customers).
import { RIVAL_DEFS } from '../data/rivals';
import { REGION_NAMES } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { DEMAND, DIFFICULTY, EQUITY, GOAL, PACE, RACE, RIVAL, SPY, YEAR } from './constants';
import { invest, trailing } from './finance';
import { consumption, MARKETS, openMarket, refreshAll, rivalStrength, shelfPrice } from './market';
import { makeSite } from './ops';
import { pushNews } from './news';
import { chance, pick, random } from './rng';
import { pushDoc } from './desk';
import type { GameState, RaceState, Rival } from './types';
import { grouped, josa } from '../data/korean';
import { scenarioOf } from './scenarios';

const REGIONS = Object.keys(REGION_NAMES);

export function newRivals(s: GameState): Rival[] {
  const home = MARKETS[s.startCountry].region;
  return RIVAL_DEFS.map((d, i) => {
    const presence: Record<string, number> = {};
    for (const r of REGIONS) presence[r] = 0;
    for (const [r, v] of Object.entries(d.presence)) presence[r === 'home' ? home : r] += v;
    const region = d.region === 'home' ? home : d.region;
    return { id: i, name: d.name, region, style: d.style, presence, shares: d.shares, value: d.revenue * 1.2, revenue: d.revenue, acquired: false, focus: region, guard: 0, secrets: Math.round((SPY.vaultLow + (SPY.vaultHigh - SPY.vaultLow) * Math.max(0, Math.min(1, (Math.log10(Math.max(100, d.revenue)) - 2.5) / 1.5))) * SPY.vaultStart) };
  });
}

/** Our share of the kimchi buyers in a region: what the rivals are chasing. */
function ourShareIn(s: GameState, region: string): number {
  let ours = 0;
  let all = 0;
  for (let k = 0; k < s.countries.length; k++) {
    if (MARKETS[k].region !== region) continue;
    const c = s.countries[k];
    ours += c.i + c.d;
    all += c.i + c.d + c.c;
  }
  return all > 0 ? ours / all : 0;
}

/** Customers a rival has in one country: its part of everyone buying from the competition. */
export function rivalCustomers(s: GameState, r: Rival, k: number): number {
  if (r.acquired) return 0;
  const c = s.countries[k];
  const mine = (r.presence[MARKETS[k].region] ?? 0) * RIVAL.globalWeight;
  const all = rivalStrength(s, k);
  return all > 0 ? (c.c * mine) / all : 0;
}

/** The kimchi side of a rival's yearly revenue, 억, on top of the rest of its food business. */
export function kimchiRevenue(s: GameState, r: Rival): number {
  let v = 0;
  for (let k = 0; k < s.countries.length; k++) {
    if (!(r.presence[MARKETS[k].region] > 0)) continue;
    const n = rivalCustomers(s, r, k);
    if (n <= 0) continue;
    v += (n * DEMAND.customerKg * 1.6 * consumption(k) * shelfPrice(s, k) * 0.62) / 1e8;
  }
  return v;
}

// ---------------------------------------------------------------------------------------------
// The race for first place
// ---------------------------------------------------------------------------------------------
/** Our kimchi sales at the pace of the last three months, 억 a year: what the sales board shows for us. */
export function ourPace(s: GameState): number {
  const months = Math.min(3, s.finance.ledgers.length);
  return months > 0 ? (trailing(s, months).revenue * 12) / months : 0;
}

export interface RaceRow {
  /** -1 is us. */
  id: number;
  name: string;
  /** Kimchi sales, 억 a year. */
  pace: number;
}

/** Every kimchi maker still in business, best seller first. */
export function raceBoard(s: GameState): RaceRow[] {
  const rows: RaceRow[] = [{ id: -1, name: s.name, pace: ourPace(s) }];
  for (const r of s.rivals) if (!r.acquired) rows.push({ id: r.id, name: r.name, pace: kimchiRevenue(s, r) });
  return rows.sort((a, b) => b.pace - a.pace);
}

/** Our sales against the best-selling rival's: above 1 we lead. */
export function raceRatio(s: GameState, board = raceBoard(s)): number {
  const top = board.find((x) => x.id >= 0);
  const ours = board.find((x) => x.id < 0)!.pace;
  if (!top || top.pace <= 0) return ours > 0 ? 9 : 1;
  return ours / top.pace;
}

/** How far along the game is, 0..1: the mean of the three goals, each counted up to full. */
export function raceProgress(s: GameState): number {
  const t = s.totals;
  const parts = [trailing(s).revenue / GOAL.revenue, t.active / GOAL.countries, (t.i + t.d) / GOAL.customers];
  return parts.reduce((a, x) => a + Math.min(1, Math.max(0, x)), 0) / parts.length;
}

/**
 * The lead the rivals put up with: about level through the middle of the game, swinging either way as
 * their offensives come and go, and a little ours near the goal.
 */
export function raceTarget(s: GameState): number {
  const x = Math.max(0, Math.min(1, (raceProgress(s) - RACE.lateFrom) / (RACE.lateTo - RACE.lateFrom)));
  const late = x * x * (3 - 2 * x);
  const swing = RACE.wave * (1 - RACE.waveLate * late) * Math.sin((2 * Math.PI * s.day) / RACE.wavePeriod + (s.race?.phase ?? 0));
  return (RACE.even[s.difficulty] + RACE.lateLead[s.difficulty] * late) * (1 + swing);
}

/** The race as it stands, set up for a game saved before there was one. */
export const raceOf = (s: GameState): RaceState => (s.race ??= { rank: 0, firsts: 0, losses: 0, since: -1, first: -1, push: 1, phase: 0, bias: 0 });

/** How far we are from the lead the rivals put up with, as a log: above 0 we are further ahead. */
export function raceGap(s: GameState, board = raceBoard(s)): number {
  return Math.log(Math.max(0.01, raceRatio(s, board)) / raceTarget(s));
}

/** How hard the rivals push this month: above 1 while we are further ahead than they put up with. */
export function racePush(s: GameState, board = raceBoard(s)): number {
  const v = Math.exp(RACE.push * raceGap(s, board) + (s.race?.bias ?? 0));
  return Math.max(RACE.low, Math.min(RACE.high, v));
}

/**
 * Monthly: where we stand on the sales board. A place changes only once the gap passes the margin;
 * taking or losing first place makes the news and a note on screen, other places just the news.
 */
export function stepRace(s: GameState, board = raceBoard(s)) {
  const race = raceOf(s);
  // The first months are too early to call: the company has barely sold anything.
  if (s.day < 90 || board.length < 2) return;
  const ours = board.find((x) => x.id < 0)!.pace;
  const rivals = board.filter((x) => x.id >= 0);
  // Rivals we have not clearly passed, and rivals clearly ahead: the place moves only outside that band.
  const best = 1 + rivals.filter((x) => ours <= x.pace * (1 + RACE.margin)).length;
  const worst = 1 + rivals.filter((x) => x.pace > ours * (1 + RACE.margin)).length;
  const was = race.rank;
  if (was === 0) {
    race.rank = worst;
    return;
  }
  const now = best < was ? best : worst > was ? worst : was;
  if (now === was) return;
  race.rank = now;
  const top = rivals[0];
  if (now === 1) {
    race.firsts++;
    race.since = s.day;
    if (race.first < 0) race.first = s.day;
    // The rival we passed for the top: the best seller among the others.
    pushNews(s, `${s.name}, ${top.name} 제치고 김치 매출 1위`, 2);
    s.feed.push({ t: 'toast', text: `김치 매출 1위에 올랐어요. ${josa(top.name, '을', '를')} 제쳤어요`, tone: 'good' });
  } else if (was === 1) {
    race.losses++;
    race.since = s.day;
    pushNews(s, `${top.name}, ${s.name}에게서 김치 매출 1위 되찾아`, 2);
    s.feed.push({ t: 'toast', text: `${top.name}에 김치 매출 1위를 내줬어요`, tone: 'bad' });
  } else if (now < was) {
    pushNews(s, `${s.name}, 김치 매출 ${now}위로 올라서`, 1);
  } else {
    pushNews(s, `${s.name}, 김치 매출 ${now}위로 밀려`, 1);
  }
}

/** Monthly: each rival grows where it lives and goes after the regions we are winning. */
export function stepRivals(s: GameState) {
  const share: Record<string, number> = {};
  for (const r of REGIONS) share[r] = ourShareIn(s, r);
  // Kimchi gets more popular every year, and so does the business of selling it.
  const trend = 1 + Math.min(1.5, ((s.day / YEAR) * PACE) / 12);
  // How hard they push in the race for first place: harder the further we lead (see RACE).
  const board = raceBoard(s);
  const race = raceOf(s);
  // A gap that lasts makes them answer harder month by month, and the grudge fades when it closes.
  if (s.day >= RACE.settle) race.bias = Math.max(-RACE.biasMax, Math.min(RACE.biasMax, race.bias * RACE.leak + RACE.integral * raceGap(s, board)));
  const push = racePush(s, board);
  race.push = push;
  // How hard they are to live with: the difficulty, a patent that slows everyone, and analysts who see them coming.
  const pace = (s.custom?.pace ?? DIFFICULTY[s.difficulty].rival) * scenarioOf(s).rival * (s.done.patent ? 0.85 : 1) * push;
  const chase = RIVAL.chase * (s.done.watch ? 0.75 : 1);
  for (const r of s.rivals) {
    if (r.acquired) continue;
    // A new target every year or so: the region where we have the most to take.
    if (s.day % YEAR === 0 || !r.focus) {
      const ranked = REGIONS.map((g) => ({ g, v: share[g] * (r.style === 'global' ? 1 : g === r.region ? 2 : 0.4) + random(s) * 0.05 })).sort((a, b) => b.v - a.v);
      r.focus = ranked[0].v > 0.02 ? ranked[0].g : r.region;
    }
    for (const g of REGIONS) {
      let grow = RIVAL.spread * trend;
      if (g === r.region) grow += RIVAL.home * trend;
      if (g === r.focus) grow += RIVAL.home * 0.8 * trend;
      grow += chase * share[g] * (r.style === 'value' && g !== r.region ? 0.3 : 1);
      if (r.style === 'incumbent' && g !== r.region) grow *= 0.35;
      r.presence[g] = Math.min(RIVAL.cap, r.presence[g] + grow * pace);
    }
    r.revenue = r.revenue * 0.9 + (RIVAL_DEFS[r.id].revenue + kimchiRevenue(s, r)) * 0.1;
    const multiple = r.style === 'global' ? 1.6 : r.style === 'incumbent' ? 1.1 : 0.7;
    r.value = r.revenue * multiple * (0.92 + random(s) * 0.16) * (s.equity.index / Math.max(0.5, s.equity.indexAvg));
  }

  // Now and then one of them makes a move that makes the news: more often while we lead.
  if (!chance(s, RACE.move * Math.max(RACE.moveLow, Math.min(RACE.moveHigh, push)))) return;
  const live = s.rivals.filter((r) => !r.acquired);
  if (!live.length) return;
  const r = pick(s, live);
  const roll = random(s);
  if (roll < 0.35) {
    r.presence[r.focus] = Math.min(RIVAL.cap, r.presence[r.focus] + 0.03);
    pushNews(s, `${r.name}, ${REGION_NAMES[r.focus as keyof typeof REGION_NAMES]} 시장에 새 김치 출시`, 1);
  } else if (roll < 0.6) {
    // A price war where we are strong in its own region.
    const targets = s.countries.map((c, k) => ({ c, k })).filter((x) => MARKETS[x.k].region === r.focus && x.c.mode !== 'none' && x.c.i + x.c.d > 20000);
    if (!targets.length || s.desk.some((d) => d.kind === 'pricewar')) return;
    const t = targets.reduce((a, b) => (b.c.i + b.c.d > a.c.i + a.c.d ? b : a));
    s.mods.push({ country: t.k, mul: priceWarMul(s), until: s.day + RIVAL.priceWarDays });
    pushNews(s, `${r.name}, ${COUNTRIES[t.k].name}에서 김치값 대폭 인하`, 2, t.k);
    pushDoc(s, 'pricewar', { country: t.k, rival: r.id });
  } else if (roll < 0.8) {
    const g = pick(s, REGIONS);
    r.presence[g] = Math.min(RIVAL.cap, r.presence[g] + 0.05);
    pushNews(s, `${r.name}, ${REGION_NAMES[g as keyof typeof REGION_NAMES]} 현지 김치 공장 인수`, 1);
  } else {
    pushNews(s, `${r.name}, ${pick(s, ['김치 브랜드 새 단장', '해외 사업 확대 발표', '실적 호조로 주가 강세', '김치 연구소 설립'])}`, 0);
  }
}

/** What a rival's price cut does to our sales. Analysts who saw it coming halve the damage. */
export const priceWarMul = (s: GameState) => (s.done.watch ? 1 - (1 - RIVAL.priceWar) / 2 : RIVAL.priceWar);

// ---------------------------------------------------------------------------------------------
// Buying a rival
// ---------------------------------------------------------------------------------------------
/** The premium over market value its shareholders want. A team that courts them first pays less. */
export const rivalPremium = (s: GameState) => (s.done.raider ? 1.12 : RIVAL.premium);
export const rivalPrice = (s: GameState, r: Rival) => r.value * rivalPremium(s);

/** Our share of the home market together with the rival's: the antitrust office looks at this. */
export function homeShareWith(s: GameState, r: Rival): number {
  const k = s.startCountry;
  const c = s.countries[k];
  const all = c.i + c.d + c.c;
  return all > 0 ? (c.i + c.d + rivalCustomers(s, r, k)) / all : 0;
}

export function canBuyRival(s: GameState, id: number): boolean {
  const r = s.rivals[id];
  if (!r || r.acquired || s.status !== 'playing') return false;
  return rivalPrice(s, r) <= s.cash && s.equity.confidence >= EQUITY.approve;
}

export function buyRival(s: GameState, id: number): boolean {
  if (!canBuyRival(s, id)) return false;
  const r = s.rivals[id];
  const price = rivalPrice(s, r);
  if (r.style === 'incumbent' && homeShareWith(s, r) > RIVAL.antitrust) {
    pushNews(s, `공정거래위원회, ${s.name}의 ${r.name} 인수 불허. 국내 시장 독과점 우려`, 2);
    s.feed.push({ t: 'toast', text: '공정위가 기업결합을 막았어요. 본국 점유율이 너무 높아요', tone: 'bad' });
    return true;
  }
  // Half the customers come over, the other half drift off to whoever is left.
  for (let k = 0; k < s.countries.length; k++) {
    const n = rivalCustomers(s, r, k);
    if (n <= 0) continue;
    const c = s.countries[k];
    const keep = n * 0.5;
    c.c -= n;
    c.i += keep;
    c.h += n - keep;
    if (c.mode === 'none' && keep > 1000) {
      c.mode = 'importer';
      c.modeDay = s.day;
      if (!c.lineup.length) c.lineup = ['baechu'];
      openMarket(s, k);
    }
  }
  // Its biggest plant: in its home region's largest market where we have none yet.
  const ks = COUNTRIES.map((_, k) => k).filter((k) => MARKETS[k].region === r.region && !s.sites.some((x) => x.kind === 'factory' && x.country === k));
  const where = ks.length ? ks.reduce((a, b) => (COUNTRIES[b].pop > COUNTRIES[a].pop ? b : a)) : r.id === 0 ? s.startCountry : ks[0];
  const tons = Math.round(Math.max(RIVAL.factoryLow, Math.min(RIVAL.factoryHigh, r.revenue / 60)));
  const plant = Math.min(price * 0.4, tons * 10);
  invest(s, price);
  s.finance.goodwill += price - plant;
  const target = where ?? s.startCountry;
  const existing = s.sites.find((x) => x.kind === 'factory' && x.country === target);
  if (existing) {
    existing.cap += tons;
    existing.value += plant;
  } else s.sites.push(makeSite('factory', target, s.day, tons, plant));
  const c = s.countries[target];
  if (c.mode === 'none' || c.mode === 'importer' || c.mode === 'license') {
    c.mode = 'branch';
    c.modeDay = s.day - 360;
    if (!c.channels.length) c.channels = ['grocer', 'mart'];
    if (!c.lineup.length) c.lineup = ['baechu'];
    openMarket(s, target);
  }
  for (const g of REGIONS) r.presence[g] = 0;
  r.acquired = true;
  // Our shares it held are now held by a company we own: they vote with us, and any raid it ran is over.
  for (const h of s.equity.holders) {
    if (h.kind !== 'rival' || h.rival !== r.id) continue;
    h.kind = 'ally';
    h.rival = -1;
    for (const d of s.equity.board) if (d.holder === h.id) d.kind = 'inside';
    if (s.equity.raid?.holder === h.id) s.equity.raid = null;
  }
  s.equity.sentiment += 0.04;
  refreshAll(s);
  pushNews(s, `${s.name}, ${r.name} 인수. ${grouped(Math.round(price))}억 규모`, 2);
  s.feed.push({ t: 'moment', id: 'rival_bought', data: { rival: r.id, price: Math.round(price) } });
  return true;
}

/** A rival's share price, won. */
export const rivalSharePrice = (r: Rival) => (r.value * 10000) / r.shares;
export const rivalReady = (s: GameState) => s.rivals.filter((r) => !r.acquired);

