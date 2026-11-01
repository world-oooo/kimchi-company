import { marketOf } from '../data/markets';
import { COUNTRIES, MAP_ASPECT, WORLD } from '../data/world';
import { CORP, CROSS, RIVAL, LOYALTY, CASH, FOUNDING, GOV, MARKET, SITES, SPREAD } from './constants';
import { pushNews } from './news';
import { chance, pick, random } from './rng';
import { envFactor } from './stats';
import { FLAG, SITE, type GameState, type ModKind } from './types';

export const MARKETS = COUNTRIES.map((c) => marketOf(c.id));

export function modifier(s: GameState, kind: ModKind, country: number): number {
  let mul = 1;
  for (const m of s.mods) if (m.kind === kind && (m.country === -1 || m.country === country)) mul *= m.mul;
  return mul;
}

/** Puts the kimchi into a country, sets where its red front grows from, and pays the new-country bubble. */
export function enterMarket(s: GameState, k: number, u: number, v: number, opts: { silent?: boolean; count?: number } = {}) {
  const c = s.countries[k];
  const def = COUNTRIES[k];
  const count = Math.min(c.h, opts.count ?? 1);
  if (count <= 0) return false;
  const firstTime = c.firstDay < 0;
  c.h -= count;
  c.i += count;
  c.newI += count;
  if (firstTime) {
    c.firstDay = s.day;
    c.seedU = u;
    c.seedV = v;
    // The farthest corner of the country's main body, in screen-proportional units.
    const [x0, y0, x1, y1] = def.core;
    let far = 0.004;
    for (const cx of [x0, x1]) {
      for (const cy of [y0, y1]) {
        const dx = (cx - u) * MAP_ASPECT;
        const dy = cy - v;
        far = Math.max(far, Math.hypot(dx, dy));
      }
    }
    c.seedR = far;
    if (!opts.silent) {
      s.feed.push({ t: 'entered', country: k });
      if (random(s) < CASH.redChance) spawnBubble(s, 'red', k, CASH.redValue + s.stats.cashRed + (random(s) < 0.5 ? 1 : 0));
    }
  }
  return true;
}

/** A random point well inside a country, using the largest circle that fits inside it. */
export function pointIn(s: GameState, k: number): [number, number] {
  const [u, v, r] = COUNTRIES[k].label;
  const angle = random(s) * Math.PI * 2;
  const dist = Math.sqrt(random(s)) * Math.max(0, r - 2);
  return [u + (Math.cos(angle) * dist) / WORLD.width, v + (Math.sin(angle) * dist) / WORLD.height];
}

export function spawnBubble(s: GameState, kind: 'orange' | 'red' | 'blue', k: number, value: number) {
  if (s.bubbles.length >= CASH.maxBubbles && kind !== 'red') return;
  const [u, v] = pointIn(s, k);
  s.bubbles.push({ id: s.nextId++, kind, country: k, u, v, born: s.day, expires: s.day + CASH.bubbleLife, value });
}

export function refreshTotals(s: GameState) {
  const t = s.totals;
  t.h = t.i = t.d = t.c = t.touched = t.active = t.conquered = t.newI = t.newD = 0;
  for (const c of s.countries) {
    t.h += c.h;
    t.i += c.i;
    t.d += c.d;
    t.c += c.c;
    t.newI += c.newI;
    t.newD += c.newD;
    if (c.firstDay >= 0) t.touched++;
    if (c.i > 0) t.active++;
    if (c.flags & FLAG.CONQUERED) t.conquered++;
  }
}

/** Growth, converted and treatment inside each country. */
export function stepInternal(s: GameState) {
  const st = s.stats;
  const baseRate = SPREAD.base + SPREAD.perBuzz * Math.max(0, st.buzz);
  const loyaltyBase = st.addict > 0 ? LOYALTY.scale * Math.pow(st.addict, LOYALTY.power) : 0;
  const sinceRelease = s.rivalDeployed ? s.day - s.rivalDeployDay : 0;
  const treatRamp = s.rivalDeployed ? Math.min(1, sinceRelease / 20) * (1 + sinceRelease / RIVAL.treatAccelDays) : 0;

  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    c.newI = 0;
    c.newD = 0;
    const def = COUNTRIES[k];
    if (c.i <= 0) continue;
    const conquered = (c.flags & FLAG.CONQUERED) !== 0;

    let gov = 1;
    if (c.flags & FLAG.CAMPAIGN) gov *= GOV.campaignSpread;
    if (c.flags & FLAG.MARTIAL) gov *= GOV.martialSpread;
    if (conquered) gov = GOV.conqueredSpread;

    let rate = baseRate * envFactor(st, def) * gov * modifier(s, 'spread', k);
    rate *= MARKET.rateBase + MARKET.rateFit * c.fit;
    // Until the company ships there itself, only a few importers and Asian grocers carry it.
    if (c.sent === null && k !== s.startCountry) rate *= MARKET.importersOnly;
    if (c.sites & SITE.CORP) rate *= CORP.spread;
    if (c.sites & SITE.FACTORY) rate *= SITES.factorySpread;
    if (k === s.startCountry) rate *= FOUNDING.homeSpread;
    else rate *= 1 - MARKET.compDrag * MARKETS[k].comp;

    const alive = c.h + c.i + c.c;
    const loyalFrac = c.d / def.pop;
    const growth = c.i * rate * (alive > 0 ? c.h / alive : 0);
    const sweep = c.h * SPREAD.mopLoyal * Math.pow(loyalFrac, SPREAD.mopPower);
    const customers = Math.min(c.h, growth + sweep);
    c.h -= customers;
    c.i += customers;
    c.newI = customers;

    const shield = 1 - LOYALTY.healthShield * def.health * (conquered ? 0 : 1);
    const inspected = c.flags & FLAG.INSPECTION ? LOYALTY.inspectionShield : 1;
    const fondness = MARKET.loyalBase + MARKET.loyalFit * c.fit;
    const converted = Math.min(c.i, c.i * loyaltyBase * shield * inspected * fondness);
    c.i -= converted;
    c.d += converted;
    c.newD = converted;

    if (s.rivalDeployed && !conquered) {
      const treat = Math.min(c.i, c.i * (RIVAL.treatBase + RIVAL.treatHealth * def.health) * treatRamp);
      c.i -= treat;
      c.c += treat;
      const jab = Math.min(c.h, c.h * RIVAL.vaccinate * treatRamp);
      c.h -= jab;
      c.c += jab;
    }

    // Round the last few people away so a country can actually reach zero.
    if (c.h < SPREAD.dust) {
      c.d += c.h;
      c.h = 0;
    }
    if (c.i < SPREAD.dust) {
      c.d += c.i;
      c.i = 0;
    }
  }

  // Vaccination also reaches people in countries the kimchi has not touched.
  if (s.rivalDeployed) {
    for (let k = 0; k < s.countries.length; k++) {
      const c = s.countries[k];
      if (c.i > 0 || c.h <= 0 || c.flags & FLAG.CONQUERED) continue;
      const jab = Math.min(c.h, c.h * RIVAL.vaccinate * treatRamp);
      c.h -= jab;
      c.c += jab;
    }
  } else if (s.totals.c > 0) {
    // The rival has pulled out. People who left drift back and can be sold to again. Without this,
    // anyone who ever switched would make the game unwinnable however it went from there.
    s.countries.forEach((c, k) => {
      if (c.c <= 0) return;
      // They come back faster where everyone around them already eats ours.
      const rate = RIVAL.returnRate * (1 + RIVAL.returnLoyal * (c.d / COUNTRIES[k].pop));
      const back = c.c < COUNTRIES[k].pop * RIVAL.returnAll ? c.c : c.c * rate;
      c.c -= back;
      c.h += back;
    });
  }
}

/** Overland walking, and birds or rodents hopping to nearby coasts. */
export function stepBorders(s: GameState) {
  const st = s.stats;
  const landRate = CROSS.landBase + CROSS.landTrait * st.land;
  const hopRate = CROSS.hopBase + CROSS.hopTrait * st.hop;
  for (let k = 0; k < s.countries.length; k++) {
    const a = s.countries[k];
    if (a.i < 1) continue;
    const def = COUNTRIES[k];
    const frac = Math.pow(a.i / def.pop, CROSS.fracPower);
    const aClosed = (a.flags & FLAG.BORDER) !== 0;
    for (const n of def.neighbors) {
      const b = s.countries[n];
      if (b.i > 0 || b.h <= 0) continue;
      const closed = aClosed || (b.flags & FLAG.BORDER) !== 0;
      const p = landRate * frac * (closed ? CROSS.closedBorder : 1);
      if (chance(s, p)) {
        const [u, v] = borderPoint(n, k);
        enterMarket(s, n, u, v);
        announceCrossing(s, n, k, 'land');
      }
    }
    for (const n of def.near) {
      const b = s.countries[n];
      if (b.i > 0 || b.h <= 0) continue;
      if (chance(s, hopRate * frac)) {
        const [u, v] = pointIn(s, n);
        enterMarket(s, n, u, v);
        announceCrossing(s, n, k, 'hop');
      }
    }
  }

  // Once the whole world is talking, people order it from abroad and no closed harbour stops them all.
  if (s.fear > 0.1 && s.totals.i > 0) {
    for (let k = 0; k < s.countries.length; k++) {
      const c = s.countries[k];
      if (c.i > 0 || c.h <= 0) continue;
      if (chance(s, CROSS.refugees * s.fear)) {
        const [u, v] = pointIn(s, k);
        enterMarket(s, k, u, v, { count: 2 });
        if (c.firstDay === s.day) pushNews(s, `${COUNTRIES[k].name}까지 소문 도착. 직구로 김치를 사 먹는 사람들 등장`, 1, k);
      }
    }
  }
}

/** Where a walker from `from` first enters `to`: the near side of its main body. */
function borderPoint(to: number, from: number): [number, number] {
  const [x0, y0, x1, y1] = COUNTRIES[to].core;
  const [fu, fv] = COUNTRIES[from].label;
  const [tu, tv] = COUNTRIES[to].label;
  const nearU = Math.max(x0, Math.min(x1, fu));
  const nearV = Math.max(y0, Math.min(y1, fv));
  return [nearU * 0.7 + tu * 0.3, nearV * 0.7 + tv * 0.3];
}

const CROSS_NEWS: Record<'land' | 'hop' | 'air' | 'sea', string[]> = {
  land: ['국경 시장에 낯선 빨간 반찬 등장', '이웃 나라에서 넘어온 트럭에 김치 상자', '국경 마을 식당 메뉴판에 김치 추가'],
  hop: ['여행객 가방에서 김치 발견', '해안 마을 잔치에 처음 보는 빨간 반찬', '유학생이 보낸 소포가 동네 화제'],
  air: ['공항 면세점에 김치 입점', '기내식에서 맛본 승객들 "어디서 사나요"', '출장자들이 사 온 김치로 사무실 소동'],
  sea: ['항구 식료품점에 김치 컨테이너 도착', '선원들이 나눠 준 김치에 항구 마을 술렁', '냉장선 하역 현장에 마늘 향'],
};

export function announceCrossing(s: GameState, k: number, _from: number, how: 'land' | 'hop' | 'air' | 'sea') {
  if (s.countries[k].firstDay !== s.day) return;
  const line = pick(s, CROSS_NEWS[how]);
  pushNews(s, s.detected ? `${s.name} 김치, ${COUNTRIES[k].name} 진출` : `${COUNTRIES[k].name} ${line}`, 1, k);
}
