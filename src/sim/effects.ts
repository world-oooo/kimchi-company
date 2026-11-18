// How much an executive changes the numbers. Kept apart so every system can read it without import cycles.
import { DEEP, PEOPLE } from './constants';
import type { Exec, ExecRole, GameState, TraitId } from './types';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export const execOf = (s: GameState, role: ExecRole): Exec | undefined => s.people.execs.find((e) => e.role === role);

/** 0..1, and the chief executive's own cover when the seat is empty. */
export const skillOf = (s: GameState, role: ExecRole): number => execOf(s, role)?.skill ?? PEOPLE.vacant;
export const traitOf = (s: GameState, role: ExecRole): TraitId | undefined => execOf(s, role)?.trait;

export type Aspect = 'growth' | 'risk' | 'info' | 'cost';

/** Skill as it shows in one kind of work: a bold executive grows things and makes mistakes. */
export function skillFor(s: GameState, role: ExecRole, aspect: Aspect): number {
  let v = skillOf(s, role);
  const t = traitOf(s, role);
  if (t === 'star') v += 0.05;
  if (t === 'bold') v += aspect === 'growth' ? 0.08 : aspect === 'risk' || aspect === 'info' ? -0.08 : 0;
  if (t === 'careful') v += aspect === 'risk' ? 0.1 : aspect === 'growth' ? -0.05 : 0;
  if (t === 'analyst' && aspect === 'info') v += 0.15;
  return clamp01(v);
}

/** 1 with an average executive, 1 + spread with the best and 1 - spread with the worst. For things more of is good. */
export const boost = (s: GameState, role: ExecRole, spread: number, aspect: Aspect = 'growth') => 1 + spread * (skillFor(s, role, aspect) - 0.5) * 2;

/** The mirror image, for costs, days and errors. */
export const relief = (s: GameState, role: ExecRole, spread: number, aspect: Aspect = 'cost') => 1 - spread * (skillFor(s, role, aspect) - 0.5) * 2;

/** A networker gets better terms. */
export const dealOf = (s: GameState, role: ExecRole) => (traitOf(s, role) === 'networker' ? 0.85 : 1);

/** A frugal executive trims what the department spends. */
export const thriftOf = (s: GameState, role: ExecRole) => (traitOf(s, role) === 'frugal' ? 0.92 : 1);

/** What a branch's deep research gives now, as a fraction of its own measure (DEEP.max): taste points,
 *  raw material saved, running costs saved, rivals slowed, advertising strengthened, shelves gained. */
export function deepEffect(s: GameState, branch: string): number {
  const n = s.deep?.[branch] ?? 0;
  return n > 0 ? (DEEP.max[branch] ?? 0) * (1 - Math.pow(DEEP.keep, n)) : 0;
}
