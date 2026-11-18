// Rivals' offensives. Now and then a rival goes after one of our markets: one where we have taken a lot
// from it, where it is strong itself, the nearer its home the likelier (OFFENSE). The trade hears of it
// before it starts, so there is time to answer, and every answer costs something different: money to
// hold the line, research points to take it to court, a strike in the rival's own home region that keeps
// it quiet for a year, or nothing. The kind of attack follows the kind of company: the home incumbent
// buys up the shelves, the global group outspends and copies, the cheap importer cuts prices.
import { REGION_NAMES, type RegionId } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { DIFFICULTY, OFFENSE, RIVAL } from './constants';
import { pay } from './finance';
import { MARKETS, refreshMarket } from './market';
import { pushNews } from './news';
import { chance, random, weighted } from './rng';
import type { CounterKind, GameState, Offensive, OffenseKind, Rival, RivalStyle } from './types';

export const OFFENSE_NAME: Record<OffenseKind, string> = { price: '가격 공세', shelf: '매대 선점', copycat: '미투 제품', blitz: '광고 공세' };

/** What each answer is called against each kind of attack. */
export const COUNTER_NAME: Record<OffenseKind, Record<CounterKind, string>> = {
  price: { defend: '가격 맞대응', patent: '덤핑 제소', strike: '본거지 역공', ignore: '그냥 둔다' },
  shelf: { defend: '매대 지키기', patent: '불공정거래 신고', strike: '본거지 역공', ignore: '그냥 둔다' },
  copycat: { defend: '원조 마케팅', patent: '레시피 특허 소송', strike: '본거지 역공', ignore: '그냥 둔다' },
  blitz: { defend: '맞광고', patent: '허위광고 제소', strike: '본거지 역공', ignore: '그냥 둔다' },
};

/** The kinds of attack each kind of company likes, with weights. */
const STYLE_KINDS: Record<RivalStyle, [OffenseKind, number][]> = {
  incumbent: [
    ['shelf', 0.5],
    ['blitz', 0.3],
    ['price', 0.2],
  ],
  global: [
    ['blitz', 0.35],
    ['copycat', 0.35],
    ['price', 0.3],
  ],
  value: [
    ['price', 0.7],
    ['copycat', 0.3],
  ],
};

export const offensivesOf = (s: GameState): Offensive[] => (s.offensives ??= []);
/** Heard of and not over yet. */
export const liveOffensives = (s: GameState) => offensivesOf(s).filter((o) => o.end > s.day);
const running = (s: GameState, o: Offensive) => o.start <= s.day && o.end > s.day && o.power > 0;
const regionOf = (k: number) => MARKETS[k].region;

// ---------------------------------------------------------------------------------------------
// What a running offensive does (read by the market every day)
// ---------------------------------------------------------------------------------------------
/** What a price cut does at full power: analysts who saw it coming halve it (the 'watch' skill). */
export const priceHit = (s: GameState) => OFFENSE.price * (s.done.watch ? 0.5 : 1);
/** What a lookalike does at full power: a recipe patent halves it. */
export const copyHit = (s: GameState) => OFFENSE.copycat * (s.done.patent ? 0.5 : 1);

/** Share of our price left in a market under the price cuts aimed at it: to stay on the shelf we match them. */
export function offensePrice(s: GameState, k: number): number {
  let v = 1;
  for (const o of s.offensives ?? []) if (o.kind === 'price' && o.country === k && running(s, o)) v *= 1 - priceHit(s) * o.power;
  return v;
}

/** Share of our shelves left in a market under the rivals' slotting deals. */
export function offenseShelf(s: GameState, k: number): number {
  let v = 1;
  for (const o of s.offensives ?? []) if (o.kind === 'shelf' && o.country === k && running(s, o)) v *= 1 - OFFENSE.shelf * o.power;
  return v;
}

/** Taste points a lookalike takes off our kimchi anywhere in its region. */
export function offenseTaste(s: GameState, k: number): number {
  let v = 0;
  for (const o of s.offensives ?? []) if (o.kind === 'copycat' && running(s, o) && regionOf(o.country) === regionOf(k)) v += copyHit(s) * o.power;
  return v;
}

/** The markets an offensive reaches. */
const reach = (s: GameState, o: Offensive) => (o.kind === 'copycat' ? s.countries.flatMap((c, k) => (c.mode !== 'none' && regionOf(k) === regionOf(o.country) ? [k] : [])) : [o.country]);

/** A month of our sales in the markets it reaches, 억: what the answers are priced on. */
const stake = (s: GameState, o: Offensive) => reach(s, o).reduce((sum, k) => sum + s.countries[k].last.revenue, 0);

// ---------------------------------------------------------------------------------------------
// Answers
// ---------------------------------------------------------------------------------------------
export const defendCost = (s: GameState, o: Offensive) => Math.max(OFFENSE.defendMin, stake(s, o) * OFFENSE.defendShare);
export const strikeCost = (s: GameState, o: Offensive) => Math.max(OFFENSE.strikeMin, stake(s, o) * OFFENSE.strikeShare);
/** Research points for a case in court: dearer for every case still remembered. */
export const patentCost = (s: GameState) => OFFENSE.patentBase + OFFENSE.patentStep * offensivesOf(s).filter((o) => o.counter === 'patent').length;
/** We sell somewhere in the rival's home region, so there is somewhere to hit back. */
export const canReachHome = (s: GameState, r: Rival) => s.countries.some((c, k) => c.mode !== 'none' && regionOf(k) === r.region);

/** Why this answer cannot be given, or null when it can. */
export function counterBlock(s: GameState, o: Offensive, how: CounterKind): string | null {
  if (o.counter) return '이미 대응했어요';
  if (o.end <= s.day) return '이미 끝난 공세예요';
  const short = (cost: number) => (cost > s.cash ? `현금이 ${(cost - s.cash).toFixed(1)}억 모자라요` : null);
  switch (how) {
    case 'defend':
      return short(defendCost(s, o));
    case 'patent': {
      const cost = patentCost(s);
      return cost > s.rp ? `연구 포인트가 ${cost - s.rp} 모자라요` : null;
    }
    case 'strike': {
      const r = s.rivals[o.rival];
      if (!r || !canReachHome(s, r)) return `${REGION_NAMES[r?.region as RegionId] ?? '그 권역'}에 우리 매장이 없어 역공할 곳이 없어요`;
      return short(strikeCost(s, o));
    }
    case 'ignore':
      return null;
  }
}

export function counter(s: GameState, id: number, how: CounterKind): boolean {
  const o = offensivesOf(s).find((x) => x.id === id);
  if (!o || s.status !== 'playing' || counterBlock(s, o, how)) return false;
  const r = s.rivals[o.rival];
  const where = COUNTRIES[o.country].name;
  if (how === 'defend') {
    pay(s, 'marketing', defendCost(s, o));
    o.power *= OFFENSE.defendLeft;
  } else if (how === 'patent') {
    s.rp -= patentCost(s);
    o.power = 0;
    pushNews(s, `법원, ${r.name}의 ${where} ${OFFENSE_NAME[o.kind]}에 제동. ${s.name} 손 들어줘`, 2, o.country);
  } else if (how === 'strike') {
    pay(s, 'marketing', strikeCost(s, o));
    o.power *= OFFENSE.strikeLeft;
    r.presence[r.region] = Math.max(0, (r.presence[r.region] ?? 0) - OFFENSE.strikeHit);
    r.truce = s.day + OFFENSE.truce;
    pushNews(s, `${s.name}, ${r.name} 안방 ${REGION_NAMES[r.region as RegionId]}에서 반격. ${r.name} 공세 숨 고르기`, 2);
  }
  o.counter = how;
  for (const k of reach(s, o)) refreshMarket(s, k);
  return true;
}

// ---------------------------------------------------------------------------------------------
// Monthly: a rival may announce one. Daily: they start, run and end.
// ---------------------------------------------------------------------------------------------
function pickKind(s: GameState, r: Rival): OffenseKind {
  const list = STYLE_KINDS[r.style];
  const i = weighted(
    s,
    list.map(([, w]) => w),
  );
  return list[Math.max(0, i)][0];
}

/** Monthly, after the rivals have grown: perhaps an offensive, more likely the further we lead (`push`). */
export function planOffensive(s: GameState, push: number) {
  if (s.day < OFFENSE.from || s.status !== 'playing') return;
  const live = liveOffensives(s);
  if (live.length >= OFFENSE.most) return;
  const pace = s.custom?.pace ?? DIFFICULTY[s.difficulty].rival;
  if (!chance(s, OFFENSE.chance * pace * Math.max(OFFENSE.pushLow, Math.min(OFFENSE.pushHigh, push)))) return;
  // Every rival and market it could go after: what we have there to take, its own strength there, and home turf.
  const pairs: { r: Rival; k: number }[] = [];
  const weights: number[] = [];
  for (const r of s.rivals) {
    if (r.acquired || (r.truce ?? 0) > s.day || live.some((o) => o.rival === r.id)) continue;
    for (let k = 0; k < s.countries.length; k++) {
      const c = s.countries[k];
      const people = c.i + c.d;
      if (c.mode === 'none' || people < OFFENSE.minPeople || live.some((o) => o.country === k)) continue;
      const g = regionOf(k);
      const strength = r.presence[g] ?? 0;
      if (strength < OFFENSE.minPresence) continue;
      pairs.push({ r, k });
      weights.push(Math.sqrt(people) * strength * (g === r.region ? 2 : g === r.focus ? 1.4 : 1));
    }
  }
  const i = weighted(s, weights);
  if (i < 0) return;
  const { r, k } = pairs[i];
  const kind = pickKind(s, r);
  const lead = OFFENSE.lead + (s.done.watch ? OFFENSE.leadWatch : 0) + (s.spies.some((x) => x.rival === r.id) ? OFFENSE.leadSpy : 0);
  const o: Offensive = { id: s.nextId++, rival: r.id, kind, country: k, seen: s.day, start: s.day + lead, end: s.day + lead + OFFENSE.days[kind], power: 1, lost: 0 };
  offensivesOf(s).push(o);
  pushNews(s, `업계 소식: ${r.name}, ${COUNTRIES[k].name}에서 ${OFFENSE_NAME[kind]} 준비 중`, 2, k);
  s.feed.push({ t: 'offensive', id: o.id });
}

/** Our sales an offensive takes in a day, 억, roughly: for the note when it is over. */
function dayLoss(s: GameState, o: Offensive): number {
  let v = 0;
  for (const k of reach(s, o)) {
    const day = s.countries[k].last.revenue / 30;
    if (o.kind === 'price') v += day * priceHit(s) * o.power;
    else if (o.kind === 'shelf') v += day * (1 - Math.pow(1 - OFFENSE.shelf * o.power, 0.75));
    else if (o.kind === 'copycat') v += day * Math.min(0.5, 3 * copyHit(s) * o.power);
    else v += day * OFFENSE.blitz * o.power * 0.5;
  }
  return v;
}

export function stepOffensives(s: GameState) {
  const list = s.offensives;
  if (!list?.length) return;
  for (const o of list) {
    const r = s.rivals[o.rival];
    // A rival we have bought calls its offensive off.
    if (r?.acquired && o.end > s.day) {
      o.end = s.day;
      o.power = 0;
    }
    if (s.day === o.start && o.power > 0) {
      pushNews(s, `${r.name}, ${COUNTRIES[o.country].name}에서 ${OFFENSE_NAME[o.kind]} 시작`, o.counter ? 1 : 2, o.country);
      s.feed.push({ t: 'offensive', id: o.id });
    }
    if (running(s, o)) {
      // The noise of a rival's campaign wears our brand down day by day while it runs.
      if (o.kind === 'blitz') {
        const c = s.countries[o.country];
        c.brand *= 1 - (OFFENSE.blitz * o.power) / OFFENSE.days.blitz;
      }
      o.lost += dayLoss(s, o);
    }
    if (s.day === o.end) {
      // What was not answered stays answered for the rival: some of our customers keep buying from it.
      const share = OFFENSE.defect[o.kind] * o.power;
      let moved = 0;
      for (const k of reach(s, o)) {
        const c = s.countries[k];
        const fromI = c.i * share;
        const fromD = c.d * share * 0.5;
        c.i -= fromI;
        c.d -= fromD;
        c.c += fromI + fromD;
        moved += fromI + fromD;
        refreshMarket(s, k);
      }
      if (moved > 0) o.defected = moved;
      s.feed.push({ t: 'offensive', id: o.id });
    }
  }
  s.offensives = list.filter((o) => o.end + OFFENSE.keep > s.day);
}

/** We opened markets in a region: a big rival may follow us in (Knickerbocker's follow-the-leader). */
export function followLeader(s: GameState, region: string, weight = 1) {
  const live = s.rivals.filter((r) => !r.acquired);
  if (!live.length || !chance(s, Math.min(1, OFFENSE.follow * weight))) return;
  const r = live[Math.max(0, weighted(s, live.map((x) => x.revenue * (0.5 + random(s)))))];
  r.presence[region] = Math.min(RIVAL.cap, (r.presence[region] ?? 0) + OFFENSE.followGain * weight);
  pushNews(s, `${r.name}도 ${REGION_NAMES[region as RegionId]} 진출 검토. "${s.name} 가는 곳에 우리도 간다"`, 1);
}
