// Research points: how they are earned (coins on the map, laboratories, reports, spies), and how the
// skill tree spends them. A skill is learnt the moment it is paid for.
import { SKILL, SKILLS } from '../data/skills';
import { COUNTRIES, WORLD } from '../data/world';
import { DIFFICULTY, EXEC_EFFECT, RESEARCH, SITES } from './constants';
import { boost, execOf, relief, thriftOf } from './effects';
import { pay } from './finance';
import { income, MARKETS, refreshAll } from './market';
import { pushNews } from './news';
import { random, weighted } from './rng';
import type { Coin, GameState, RpSource } from './types';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export const has = (s: GameState, id: string) => !!s.done[id];

// ---------------------------------------------------------------------------------------------
// Points
// ---------------------------------------------------------------------------------------------
/** Points arrive as fractions and are spent whole. Returns the whole points that landed just now. */
export function gainRp(s: GameState, amount: number, from: RpSource): number {
  if (!(amount > 0)) return 0;
  s.rpFrom[from] += amount * DIFFICULTY[s.difficulty].rp;
  s.rpFrac += amount * DIFFICULTY[s.difficulty].rp;
  const whole = Math.floor(s.rpFrac + 1e-9);
  if (whole <= 0) return 0;
  s.rpFrac -= whole;
  s.rp += whole;
  s.rpEarned += whole;
  s.feed.push({ t: 'rp', amount: whole });
  return whole;
}

export const labSpeed = (k: number) => SITES.labSpeedBase + SITES.labSpeedRich * income(k);

/** Points one laboratory makes in a month. */
export const labMonthly = (s: GameState, k: number) => RESEARCH.lab * labSpeed(k) * boost(s, 'rnd', EXEC_EFFECT.rndDays) * (has(s, 'labnet') ? 1.6 : 1);

/** Points a month from every laboratory that is open. */
export const labsMonthly = (s: GameState) => s.sites.reduce((sum, x) => sum + (x.kind === 'lab' && x.readyOn <= s.day ? labMonthly(s, x.country) : 0), 0);

/** Coins dropping a day at the size the company is now. */
export function coinRate(s: GameState): number {
  const t = s.totals;
  return RESEARCH.coinBase + RESEARCH.coinPerCountry * Math.sqrt(Math.max(1, t.active)) + RESEARCH.coinPerPeople * Math.log10(1 + (t.i + t.d) / 1e6);
}

/** What a coin is worth in the hand: customer data makes more of the same sales. */
export const coinWorth = (s: GameState, coin: Coin) => coin.value * (has(s, 'insight') && (coin.kind === 'sales' || coin.kind === 'milestone') ? 1.25 : 1);

// ---------------------------------------------------------------------------------------------
// Coins
// ---------------------------------------------------------------------------------------------
/** Puts a coin on the map inside a country. Sales coins pile up on the one already there. */
export function addCoin(s: GameState, country: number, value: number, kind: Coin['kind']): Coin {
  if (kind === 'sales') {
    const there = s.coins.find((c) => c.country === country && c.kind === 'sales');
    if (there) {
      there.value = Math.min(RESEARCH.stackCap, there.value + value);
      return there;
    }
  }
  // Anywhere within the circle that fits inside the country, so the coin never lands in the sea.
  const [u, v, r] = COUNTRIES[country].label;
  const angle = random(s) * Math.PI * 2;
  const reach = Math.max(2, r) * (0.25 + 0.5 * random(s));
  const coin: Coin = { id: s.nextId++, country, u: u + (Math.cos(angle) * reach) / WORLD.width, v: v + (Math.sin(angle) * reach) / WORLD.height, value, day: s.day, kind };
  s.coins.push(coin);
  return coin;
}

/** One more point of what the markets teach us, dropped where people are buying. */
function dropCoin(s: GameState): boolean {
  const open: number[] = [];
  const weights: number[] = [];
  const full = s.coins.length >= RESEARCH.maxCoins;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.mode === 'none' || c.i + c.d < 1) continue;
    const there = s.coins.find((x) => x.country === k && x.kind === 'sales');
    if (there ? there.value >= RESEARCH.stackCap : full) continue;
    open.push(k);
    weights.push(Math.sqrt(c.i + c.d));
  }
  const pick = weighted(s, weights);
  if (pick < 0) return false;
  addCoin(s, open[pick], 1, 'sales');
  return true;
}

/** Daily: sales drop coins, big markets drop bigger ones once, laboratories work, and coins get picked up. */
export function stepResearch(s: GameState) {
  s.coinAcc += coinRate(s);
  let guard = 0;
  while (s.coinAcc >= 1 && guard++ < 4) {
    s.coinAcc -= 1;
    // Nowhere left to put it: the point waits rather than piling up behind the scenes.
    if (!dropCoin(s)) {
      s.coinAcc = Math.min(s.coinAcc + 1, 1);
      break;
    }
  }
  if (s.day % 5 === 0) {
    for (let k = 0; k < s.countries.length; k++) {
      const c = s.countries[k];
      if (c.mode === 'none') continue;
      RESEARCH.milestones.forEach(([people, points], i) => {
        const key = `ms${k}_${i}`;
        if (s.warned[key] || c.i + c.d < people) return;
        s.warned[key] = true;
        addCoin(s, k, points, 'milestone');
      });
    }
  }
  const labs = labsMonthly(s);
  if (labs > 0) gainRp(s, labs / 30, 'labs');
  if (has(s, 'autoharvest') && s.coins.length) collectAll(s);
}

const coinSource = (coin: Coin): RpSource => (coin.kind === 'report' ? 'reports' : coin.kind === 'gift' ? 'firsts' : coin.kind === 'secret' ? 'spies' : 'coins');

export function collect(s: GameState, id: number): number {
  const i = s.coins.findIndex((c) => c.id === id);
  if (i < 0) return -1;
  const [coin] = s.coins.splice(i, 1);
  return gainRp(s, coinWorth(s, coin), coinSource(coin));
}

export function collectAll(s: GameState): number {
  if (!s.coins.length) return -1;
  let got = 0;
  for (const c of s.coins) got += gainRp(s, coinWorth(s, c), coinSource(c));
  s.coins = [];
  return got;
}

/** Points lying on the map, as they would land in the hand. */
export const coinsWaiting = (s: GameState) => s.coins.reduce((sum, c) => sum + coinWorth(s, c), 0) * DIFFICULTY[s.difficulty].rp;

// ---------------------------------------------------------------------------------------------
// The tree
// ---------------------------------------------------------------------------------------------
/** Skills already learnt in a branch. */
export const learntIn = (s: GameState, branch: string) => SKILLS.reduce((n, x) => n + (x.branch === branch && s.done[x.id] ? 1 : 0), 0);

/**
 * The price of a skill today. Every skill learnt makes the rest of its branch a point dearer, so a
 * company that goes deep down one branch pays more than one that spreads out. A good head of
 * research finds a cheaper way; an empty seat changes nothing.
 */
export function skillCost(s: GameState, id: string): number {
  const def = SKILL[id];
  if (!def) return 0;
  const mul = execOf(s, 'rnd') ? relief(s, 'rnd', RESEARCH.execCost) * thriftOf(s, 'rnd') : 1;
  return Math.max(1, Math.round((def.cost + RESEARCH.crowd * learntIn(s, def.branch)) * mul));
}

export const skillOpen = (s: GameState, id: string) => !!SKILL[id] && !s.done[id] && SKILL[id].needs.every((n) => s.done[n]);

/** Why a skill cannot be learnt right now, or null when it can. */
export function skillBlock(s: GameState, id: string): string | null {
  const def = SKILL[id];
  if (!def) return '없는 스킬이에요';
  if (s.done[id]) return '이미 배웠어요';
  const missing = def.needs.filter((n) => !s.done[n]);
  if (missing.length) return `먼저: ${missing.map((n) => SKILL[n].name).join(', ')}`;
  const cost = skillCost(s, id);
  if (cost > s.rp) return `연구 포인트가 ${cost - s.rp} 모자라요`;
  if ((def.fee ?? 0) > s.cash) return `계약금 ${def.fee}억이 모자라요`;
  return null;
}

export const canLearn = (s: GameState, id: string) => s.status === 'playing' && skillBlock(s, id) === null;

const BRAND_JUMP: Record<string, { regions: string[] | null; gain: number }> = {
  creator: { regions: null, gain: 0.03 },
  idol: { regions: ['eastasia', 'seasia', 'latam'], gain: 0.08 },
  actor: { regions: ['mena', 'southasia', 'easteu', 'seasia'], gain: 0.08 },
  ambassador: { regions: null, gain: 0.1 },
};

export function learn(s: GameState, id: string): boolean {
  if (!canLearn(s, id)) return false;
  const def = SKILL[id];
  s.rp -= skillCost(s, id);
  if (def.fee) pay(s, 'marketing', def.fee);
  s.done[id] = true;

  // A new face is known at once where we already sell, and a little where we do not yet.
  const jump = BRAND_JUMP[id];
  if (jump) {
    for (let k = 0; k < s.countries.length; k++) {
      if (jump.regions && !jump.regions.includes(MARKETS[k].region)) continue;
      const c = s.countries[k];
      c.brand = clamp01(c.brand + jump.gain * (c.mode === 'none' ? 0.4 : 1));
    }
  }

  s.feed.push({ t: 'skill', id });
  pushNews(s, def.fee ? `${s.name}, ${def.name} 체결` : def.product ? `${s.name}, 신제품 ${def.name} 출시 준비 끝` : `${s.name}, ${def.name} 도입`, 1);
  if (def.product && !s.warned.recipe) {
    s.warned.recipe = true;
    s.feed.push({ t: 'moment', id: 'new_recipe', country: s.startCountry, project: id });
  }
  refreshAll(s);
  return true;
}

/** Skills that could be learnt this minute, cheapest first. */
export const affordable = (s: GameState) => SKILLS.filter((x) => canLearn(s, x.id)).sort((a, b) => a.cost - b.cost);

export const branchProgress = (s: GameState, branch: string) => {
  const all = SKILLS.filter((x) => x.branch === branch);
  return { done: all.filter((x) => s.done[x.id]).length, total: all.length };
};
