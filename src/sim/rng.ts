import type { GameState } from './types';

/** mulberry32. The state lives in GameState so a saved game replays identically. */
export function random(s: GameState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function chance(s: GameState, p: number): boolean {
  return p > 0 && random(s) < p;
}

export function pick<T>(s: GameState, list: readonly T[]): T {
  return list[Math.floor(random(s) * list.length)];
}

export function range(s: GameState, a: number, b: number): number {
  return a + (b - a) * random(s);
}

/** Picks an index with probability proportional to its weight. Returns -1 if every weight is zero. */
export function weighted(s: GameState, weights: ArrayLike<number>): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  if (total <= 0) return -1;
  let r = random(s) * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0 && weights[i] > 0) return i;
  }
  for (let i = weights.length - 1; i >= 0; i--) if (weights[i] > 0) return i;
  return -1;
}

/** Roughly a standard normal draw: the sum of three uniforms, rescaled. */
export function normal(s: GameState): number {
  return (random(s) + random(s) + random(s) - 1.5) * 2;
}
