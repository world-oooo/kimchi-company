// Industrial spies. Once the skill is learnt, a spy can be planted in a competitor to bring its
// secrets home as research points. A light job is safe and small; a deep job brings a lot and often
// goes wrong, and a spy who is caught costs a fine, the market's respect and sometimes a price war.
import { COUNTRIES } from '../data/world';
import { DIFFICULTY, RIVAL, SPY } from './constants';
import { pay } from './finance';
import { MARKETS } from './market';
import { pushNews } from './news';
import { chance, range } from './rng';
import { gainRp, has } from './skills';
import type { GameState, Rival, Spy } from './types';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** 0 for a 300억 company, 1 for a 10,000억 one. */
export const rivalSize = (r: Rival) => clamp((Math.log10(Math.max(100, r.revenue)) - 2.5) / 1.5, 0, 1);
/** The most a rival's vault holds. Bigger companies have more worth stealing. */
export const vaultMax = (r: Rival) => SPY.vaultLow + (SPY.vaultHigh - SPY.vaultLow) * rivalSize(r);

export const spySlots = (s: GameState) => (has(s, 'double') ? 2 : 1);

/** Where a rival keeps its secrets: the biggest country of its home region, or our own home for the old rival next door. */
export function rivalBase(s: GameState, r: Rival): number {
  if (r.region === MARKETS[s.startCountry].region && r.style === 'incumbent') return s.startCountry;
  let best = -1;
  for (let k = 0; k < COUNTRIES.length; k++) {
    if (MARKETS[k].region !== r.region || k === s.startCountry) continue;
    if (best < 0 || COUNTRIES[k].pop > COUNTRIES[best].pop) best = k;
  }
  return best < 0 ? s.startCountry : best;
}

export interface SpyTerms {
  cost: number;
  days: number;
  /** Comes home with the secrets. */
  chance: number;
  /** Is caught. Whatever is left over is a spy who comes home with nothing. */
  caught: number;
  low: number;
  high: number;
}

/** What a job against this rival would cost and bring today. The odds are the ones the player is shown. */
export function spyTerms(s: GameState, rival: number, deep: boolean): SpyTerms {
  const r = s.rivals[rival];
  const job = deep ? SPY.deep : SPY.light;
  const scale = SPY.sizeLow + (SPY.sizeHigh - SPY.sizeLow) * (r ? rivalSize(r) : 0);
  const haul = scale * (has(s, 'double') ? SPY.doubleHaul : 1);
  const odds = clamp(job.chance + DIFFICULTY[s.difficulty].spy + (has(s, 'security') ? SPY.security : 0) + (has(s, 'double') ? SPY.double : 0) - (r?.guard ?? 0) * SPY.guardWeight, 0.08, 0.95);
  // Nobody carries out more than the vault holds.
  const left = Math.floor(r?.secrets ?? 0);
  return { cost: Math.round(job.cost * scale * 10) / 10, days: job.days, chance: odds, caught: (1 - odds) * job.caught, low: Math.min(left, Math.round(job.rp[0] * haul)), high: Math.min(left, Math.round(job.rp[1] * haul)) };
}

/** Why a spy cannot be sent, or null when one can. */
export function spyBlock(s: GameState, rival: number, deep: boolean): string | null {
  const r = s.rivals[rival];
  if (!r || r.acquired) return '이미 우리 회사예요';
  if (!has(s, 'spy')) return '스킬 트리에서 산업 스파이를 배워야 해요';
  if (s.spies.some((x) => x.rival === rival)) return '이미 스파이가 들어가 있어요';
  if (s.spies.length >= spySlots(s)) return `스파이는 한 번에 ${spySlots(s)}명까지예요`;
  if (r.secrets < 3) return '빼 올 기밀이 아직 안 쌓였어요';
  if (spyTerms(s, rival, deep).cost > s.cash) return '공작금이 모자라요';
  return null;
}

export const canSpy = (s: GameState, rival: number, deep: boolean) => s.status === 'playing' && spyBlock(s, rival, deep) === null;

export function sendSpy(s: GameState, rival: number, deep: boolean): boolean {
  if (!canSpy(s, rival, deep)) return false;
  const t = spyTerms(s, rival, deep);
  pay(s, 'overhead', t.cost);
  const spy: Spy = { id: s.nextId++, rival, deep, start: s.day, done: s.day + t.days, cost: t.cost };
  s.spies.push(spy);
  return true;
}

function caught(s: GameState, r: Rival, spy: Spy) {
  const year = s.finance.ledgers.slice(-12).reduce((sum, l) => sum + l.revenue, 0);
  const fine = Math.round(range(s, SPY.fine[0], SPY.fine[1]) * (spy.deep ? 1.5 : 1) * (1 + Math.log10(1 + year / 300)) * 10) / 10;
  pay(s, 'extra', fine);
  s.equity.sentiment += SPY.mood;
  s.equity.confidence = clamp(s.equity.confidence + SPY.trust, 0, 100);
  s.equity.governance = Math.max(0, s.equity.governance - 0.05);
  r.guard = Math.min(1, r.guard + SPY.guardUp * 1.5);
  // An angry rival cuts prices where we sell the most in the region it is fighting for.
  let war = -1;
  if (chance(s, SPY.revenge)) {
    for (let k = 0; k < s.countries.length; k++) {
      const c = s.countries[k];
      if (c.mode === 'none' || MARKETS[k].region !== r.focus) continue;
      if (war < 0 || c.i + c.d > s.countries[war].i + s.countries[war].d) war = k;
    }
    if (war >= 0) s.mods.push({ country: war, mul: has(s, 'watch') ? 1 - (1 - RIVAL.priceWar) / 2 : RIVAL.priceWar, until: s.day + RIVAL.priceWarDays });
  }
  pushNews(s, `${r.name}, 산업 스파이 적발 발표. ${s.name} 직원으로 드러나`, 2);
  s.feed.push({ t: 'moment', id: 'spy_caught', country: war >= 0 ? war : undefined, data: { rival: r.id, fine, war, deep: spy.deep ? 1 : 0 } });
}

/** Daily: guards relax, and spies whose time is up come home with the goods or get caught. */
export function stepSpies(s: GameState) {
  for (const r of s.rivals) {
    if (r.acquired) continue;
    if (r.guard > 0) r.guard = Math.max(0, r.guard - SPY.guardDecay);
    // Their own laboratories keep working: the vault fills back up toward what a company that size holds.
    r.secrets += (vaultMax(r) - r.secrets) * SPY.refill;
  }
  for (let i = s.spies.length - 1; i >= 0; i--) {
    const spy = s.spies[i];
    const r = s.rivals[spy.rival];
    // The company was bought while the spy was inside: nothing left to steal.
    if (!r || r.acquired) {
      s.spies.splice(i, 1);
      continue;
    }
    if (s.day < spy.done) continue;
    s.spies.splice(i, 1);
    const t = spyTerms(s, spy.rival, spy.deep);
    if (chance(s, t.chance)) {
      const points = Math.round(range(s, t.low, t.high));
      r.secrets = Math.max(0, r.secrets - points);
      const got = gainRp(s, points, 'spies');
      r.guard = Math.min(1, r.guard + SPY.guardUp);
      s.feed.push({ t: 'moment', id: 'spy_ok', data: { rival: r.id, points: got, deep: spy.deep ? 1 : 0 } });
    } else if (chance(s, (spy.deep ? SPY.deep : SPY.light).caught)) caught(s, r, spy);
    else {
      // Nothing to show for it, and nobody the wiser.
      r.guard = Math.min(1, r.guard + SPY.guardUp * 0.5);
      s.feed.push({ t: 'toast', text: `${r.name}에 들어간 스파이가 빈손으로 돌아왔어요. 들키지는 않았어요`, tone: 'info' });
    }
  }
}
