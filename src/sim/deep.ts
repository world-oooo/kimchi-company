// Points the tree has no more use for. Once four skills of a branch are learnt, its deep research opens:
// a level at a time, for ever, each a few points dearer than the last and a little less use (DEEP).
// Points can also be turned into money, by licensing out what the laboratory knows, or into brand, by
// publishing it; and the chief executive can leave a standing order for what happens to points beyond a
// reserve at the end of each month.
import { BRANCHES, SKILLS } from '../data/skills';
import { DEEP, RP_TRADE } from './constants';
import { deepEffect } from './effects';
import { pay } from './finance';
import { refreshAll } from './market';
import { learntIn, skillCost, skillOpen } from './skills';
import type { GameState, RpAuto } from './types';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export const deepLevel = (s: GameState, branch: string) => s.deep?.[branch] ?? 0;
export const deepOpen = (s: GameState, branch: string) => learntIn(s, branch) >= DEEP.opens;
export const deepCost = (s: GameState, branch: string) => DEEP.base + DEEP.step * deepLevel(s, branch);
/** What the next level would give, on top of what the track gives now. */
export const deepNext = (s: GameState, branch: string) => (DEEP.max[branch] ?? 0) * Math.pow(DEEP.keep, deepLevel(s, branch)) * (1 - DEEP.keep);
export { deepEffect };

/** Why a level cannot be bought now, or null when it can. */
export function deepBlock(s: GameState, branch: string): string | null {
  if (!(branch in DEEP.max)) return '없는 갈래예요';
  if (!deepOpen(s, branch)) return `이 갈래 스킬을 ${DEEP.opens}개 배우면 열려요 (${learntIn(s, branch)}/${DEEP.opens})`;
  const cost = deepCost(s, branch);
  if (cost > s.rp) return `연구 포인트가 ${cost - s.rp} 모자라요`;
  return null;
}

export function deepen(s: GameState, branch: string): boolean {
  if (s.status !== 'playing' || deepBlock(s, branch)) return false;
  s.rp -= deepCost(s, branch);
  (s.deep ??= {})[branch] = deepLevel(s, branch) + 1;
  refreshAll(s);
  return true;
}

/** Last month's sales, 억. */
const lastRevenue = (s: GameState) => s.finance.ledgers[s.finance.ledgers.length - 1]?.revenue ?? 0;

/** What one lot of points fetches licensed out, 억. */
export const licenceValue = (s: GameState) => RP_TRADE.lot * Math.max(RP_TRADE.cashMin, RP_TRADE.cashShare * lastRevenue(s));

/** One lot of points turned into money (a licence) or brand (published research). */
export function convertRp(s: GameState, to: 'cash' | 'brand'): boolean {
  if (s.status !== 'playing' || s.rp < RP_TRADE.lot) return false;
  const value = licenceValue(s);
  s.rp -= RP_TRADE.lot;
  // A licence fee is income outside the kimchi business, so it goes under the other non-operating line.
  if (to === 'cash') pay(s, 'extra', -value);
  else for (const c of s.countries) if (c.mode !== 'none') c.brand = clamp01(c.brand + RP_TRADE.brand * (1 - c.brand));
  refreshAll(s);
  return true;
}

/** Points the monthly order leaves alone: enough for the dearest skill open now, so the order never
 *  stands between the company and its tree, and never less than the reserve. */
export function rpReserve(s: GameState): number {
  let dearest = 0;
  for (const x of SKILLS) if (skillOpen(s, x.id) && (x.fee ?? 0) <= s.cash) dearest = Math.max(dearest, skillCost(s, x.id));
  return Math.max(RP_TRADE.reserve, dearest);
}

/** The open track whose next level costs least. */
const cheapestTrack = (s: GameState) =>
  BRANCHES.filter((b) => deepOpen(s, b.id))
    .map((b) => b.id)
    .sort((a, b) => deepCost(s, a) - deepCost(s, b))[0];

export function setRpAuto(s: GameState, mode: RpAuto): boolean {
  if (mode !== 'keep' && mode !== 'deep' && mode !== 'cash') return false;
  s.rpAuto = mode;
  return true;
}

/** Month end: points beyond the reserve go where the standing order says. */
export function stepRpAuto(s: GameState) {
  const mode = s.rpAuto ?? 'keep';
  if (mode === 'keep') return;
  const keep = rpReserve(s);
  let levels = 0;
  let money = 0;
  for (let guard = 0; guard < 60; guard++) {
    if (mode === 'deep') {
      const b = cheapestTrack(s);
      if (!b || s.rp - deepCost(s, b) < keep || !deepen(s, b)) break;
      levels++;
    } else {
      if (s.rp - RP_TRADE.lot < keep) break;
      const v = licenceValue(s);
      if (!convertRp(s, 'cash')) break;
      money += v;
    }
  }
  if (levels) s.feed.push({ t: 'toast', text: `남는 연구 포인트로 심화 연구 ${levels}단계를 올렸어요`, tone: 'info' });
  if (money) s.feed.push({ t: 'toast', text: `남는 연구 포인트로 기술 수출 계약을 맺어 ${money >= 100 ? Math.round(money) : money.toFixed(1)}억을 받았어요`, tone: 'good' });
}
