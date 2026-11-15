// Today's challenge: everything about the start follows from the date, so everyone who plays it on the
// same day gets the same world, founder and starting conditions. Pure, for the tests.
import { SCENARIOS } from '../sim/scenarios';
import type { Difficulty, Origin, ScenarioId } from '../sim/types';

/** Today's date as the challenge knows it (the player's own calendar). */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Everything about today's challenge follows from the date, so everyone playing it gets the same start. */
export function dailyFor(date: string): { seed: number; origin: Origin; scenario: ScenarioId; difficulty: Difficulty } {
  let h = 2166136261;
  for (const ch of `kimchi-${date}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const pick = (n: number, salt: number) => ((h ^ Math.imul(salt, 2654435761)) >>> 0) % n;
  return { seed: h | 0, origin: { roots: pick(3, 1), money: pick(3, 2), plan: pick(3, 3) }, scenario: SCENARIOS[pick(SCENARIOS.length, 4)].id, difficulty: 1 };
}
