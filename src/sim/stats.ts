import { COMBOS } from '../data/kimchis';
import { TRAITS } from '../data/traits';
import { COUNTRIES, type CountryDef } from '../data/world';
import { BASE_ENV, FOUNDING, RIVAL, SITES } from './constants';
import type { KimchiStats, EnvKey, Effects, GameState, TraitDef } from './types';

function apply(st: KimchiStats, fx: Effects, reqSum: { v: number }) {
  st.buzz += fx.buzz ?? 0;
  st.hype += fx.hype ?? 0;
  st.addict += fx.addict ?? 0;
  st.trend += fx.trend ?? 0;
  st.air += fx.air ?? 0;
  st.sea += fx.sea ?? 0;
  st.land += fx.land ?? 0;
  st.hop += fx.hop ?? 0;
  st.cashOrange += fx.cashOrange ?? 0;
  st.cashRed += fx.cashRed ?? 0;
  st.cashBlue += fx.cashBlue ?? 0;
  st.devolve += fx.devolve ?? 0;
  st.informants += fx.informants ?? 0;
  st.reportSpeed += fx.reportSpeed ?? 0;
  if (fx.research) st.researchMul *= 1 + fx.research;
  if (fx.rivalReq) reqSum.v += fx.rivalReq;
  if (fx.env) for (const key of Object.keys(fx.env) as EnvKey[]) st.env[key] += fx.env[key]!;
}

/** Recomputed whenever upgrades or lasting decisions change. */
export function computeStats(s: Pick<GameState, 'traits' | 'combos' | 'perks'>): KimchiStats {
  const st: KimchiStats = {
    buzz: 0,
    hype: 0,
    addict: 0,
    trend: 0,
    env: { ...BASE_ENV },
    air: 0,
    sea: 0,
    land: 0,
    hop: 0,
    researchMul: 1,
    rivalReqMul: 1,
    cashOrange: 0,
    cashRed: 0,
    cashBlue: 0,
    devolve: 2,
    informants: 0,
    reportSpeed: 0,
  };
  const req = { v: 0 };
  apply(st, FOUNDING.fx, req);
  for (const id of Object.keys(s.traits)) apply(st, TRAITS[id].fx, req);
  for (const c of s.combos) apply(st, COMBOS.find((x) => x.id === c)!.fx, req);
  for (const fx of s.perks) apply(st, fx, req);
  st.air = Math.max(0, st.air);
  st.sea = Math.max(0, st.sea);
  st.land = Math.max(0, st.land);
  st.hop = Math.max(0, st.hop);
  st.addict = Math.max(0, st.addict);
  st.trend = Math.max(0, st.trend);
  st.researchMul = Math.max(0.1, st.researchMul);
  st.rivalReqMul = 1 + req.v;
  for (const key of Object.keys(st.env) as EnvKey[]) st.env[key] = Math.max(0.02, st.env[key]);
  return st;
}

/** How well the kimchi does in a country's environment. 1 is neutral, 0.1 is nearly shut out. */
export function envFactor(st: KimchiStats, c: CountryDef): number {
  const wealth = st.env.poor + (st.env.rich - st.env.poor) * c.rich;
  const density = st.env.rural + (st.env.urban - st.env.rural) * c.urban;
  const wet = c.humid * st.env.humid + c.arid * st.env.arid + (1 - c.humid - c.arid);
  const temp = c.hot * st.env.hot + c.cold * st.env.cold + (1 - c.hot - c.cold);
  return wealth * density * wet * temp;
}

export const rivalRequired = (s: GameState) => RIVAL.required * s.stats.rivalReqMul;
export const rivalFraction = (s: GameState) => s.rival / rivalRequired(s);

// ---------------------------------------------------------------------------------------------
// Costs and availability, shared by the UI and the rules.
// ---------------------------------------------------------------------------------------------
export function evolveCost(s: GameState, t: TraitDef): number {
  // Laboratory work has its price set by the bench, not by how much else was bought.
  return t.rd ? t.cost : t.cost + s.evolvedCount[t.tab];
}

export function devolveCost(s: GameState, t: TraitDef): number {
  return s.stats.devolve + s.devolvedCount[t.tab];
}

export function isUnlocked(s: GameState, t: TraitDef): boolean {
  return t.parents.length === 0 || t.parents.some((p) => s.traits[p]);
}

export const labSpeed = (k: number) => SITES.labSpeedBase + SITES.labSpeedRich * COUNTRIES[k].rich;

/** The fastest laboratory with nothing on its bench, as an index into COUNTRIES. */
export function freeLab(s: GameState): number | null {
  let best: number | null = null;
  for (const site of s.sites) {
    if (site.kind !== 'lab' || site.readyOn > s.day) continue;
    if (s.devs.some((d) => d.lab === site.country)) continue;
    if (best === null || labSpeed(site.country) > labSpeed(best)) best = site.country;
  }
  return best;
}

export function canEvolve(s: GameState, t: TraitDef): boolean {
  if (s.status !== 'playing' || s.traits[t.id]) return false;
  if (t.rd && (s.devs.some((d) => d.trait === t.id) || freeLab(s) === null)) return false;
  return isUnlocked(s, t) && evolveCost(s, t) <= s.cash;
}

/** A trait cannot be removed while something depends on it and has no other parent. */
export function isHoldingChildren(s: GameState, t: TraitDef, children: string[]): boolean {
  return children.some((id) => s.traits[id] && !TRAITS[id].parents.some((p) => p !== t.id && s.traits[p]));
}
