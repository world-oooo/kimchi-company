import { COUNTRIES } from '../data/world';
import { CROSS, TRANSIT } from './constants';
import { chance, random, weighted } from './rng';
import { announceCrossing, enterMarket, modifier } from './spread';
import { envFactor } from './stats';
import { FLAG, type GameState, type Transit } from './types';

/** Shortest distance on a map that wraps left to right, in map widths. */
export function wrapDistance(a: [number, number], b: [number, number]): number {
  let dx = Math.abs(a[0] - b[0]);
  if (dx > 0.5) dx = 1 - dx;
  return Math.hypot(dx, (a[1] - b[1]) * 0.45);
}

const airWeights = new Float64Array(COUNTRIES.length);
const seaWeights = new Float64Array(COUNTRIES.length);

function open(s: GameState, k: number, flag: number): boolean {
  const c = s.countries[k];
  return (c.flags & flag) === 0 && (c.flags & FLAG.CONQUERED) === 0;
}

export function stepTransits(s: GameState) {
  for (let k = 0; k < COUNTRIES.length; k++) {
    const def = COUNTRIES[k];
    airWeights[k] = def.airports.length && open(s, k, FLAG.AIRPORT) ? def.air * def.air : 0;
    seaWeights[k] = def.ports.length && open(s, k, FLAG.PORT) ? def.sea * def.sea : 0;
  }

  // Departures.
  for (let k = 0; k < COUNTRIES.length; k++) {
    if (s.transits.length >= TRANSIT.maxActive) break;
    const def = COUNTRIES[k];
    const c = s.countries[k];
    const living = 1 - c.d / def.pop;
    if (airWeights[k] > 0 && chance(s, airWeights[k] * TRANSIT.airPerDay * modifier(s, 'air', k) * (0.3 + 0.7 * living))) {
      launch(s, 'air', k);
    }
    if (seaWeights[k] > 0 && chance(s, seaWeights[k] * TRANSIT.seaPerDay * modifier(s, 'sea', k) * (0.3 + 0.7 * living))) {
      launch(s, 'sea', k);
    }
  }

  // Arrivals.
  for (let t = s.transits.length - 1; t >= 0; t--) {
    const tr = s.transits[t];
    if (s.day < tr.arrive) continue;
    s.transits.splice(t, 1);
    if (!tr.customers) continue;
    const flag = tr.kind === 'air' ? FLAG.AIRPORT : FLAG.PORT;
    const dest = s.countries[tr.to];
    if (dest.flags & flag) continue; // closed while the crew was on the way
    const def = COUNTRIES[tr.to];
    const pt = tr.kind === 'air' ? def.airports[tr.toPt] : def.ports[tr.toPt];
    if (dest.i > 0) {
      const extra = Math.min(dest.h, TRANSIT.extraCustomers);
      dest.h -= extra;
      dest.i += extra;
    } else if (dest.h > 0) {
      const welcome = TRANSIT.seedChance * Math.min(1, Math.pow(envFactor(s.stats, def), 0.35));
      if (chance(s, welcome)) {
        enterMarket(s, tr.to, pt[0], pt[1], { count: 1 + Math.floor(random(s) * 3) });
        announceCrossing(s, tr.to, tr.from, tr.kind);
      }
    }
  }
}

function launch(s: GameState, kind: 'air' | 'sea', from: number) {
  const weights = kind === 'air' ? airWeights : seaWeights;
  const keep = weights[from];
  weights[from] = 0;
  const to = weighted(s, weights);
  weights[from] = keep;
  if (to < 0) return;
  const a = COUNTRIES[from];
  const b = COUNTRIES[to];
  const pointsA = kind === 'air' ? a.airports : a.ports;
  const pointsB = kind === 'air' ? b.airports : b.ports;
  const fromPt = Math.floor(random(s) * pointsA.length);
  const toPt = Math.floor(random(s) * pointsB.length);
  // Planes fly straight across the map; ships can go round through the Pacific.
  const dist = kind === 'air' ? Math.hypot(pointsA[fromPt][0] - pointsB[toPt][0], (pointsA[fromPt][1] - pointsB[toPt][1]) * 0.62) : wrapDistance(pointsA[fromPt], pointsB[toPt]);
  const days = kind === 'air' ? TRANSIT.airDaysMin + dist * TRANSIT.airDaysPerWorld : TRANSIT.seaDaysMin + dist * TRANSIT.seaDaysPerWorld;

  const c = s.countries[from];
  const frac = c.i > 0 ? Math.pow(c.i / a.pop, CROSS.fracPower) : 0;
  const stat = kind === 'air' ? s.stats.air : s.stats.sea;
  const screened = kind === 'air' && c.flags & FLAG.SCREENING ? TRANSIT.screening : 1;
  const transit: Transit = {
    id: s.nextId++,
    kind,
    from,
    to,
    fromPt,
    toPt,
    depart: s.day,
    arrive: s.day + Math.ceil(days),
    customers: chance(s, Math.min(0.95, frac * (TRANSIT.buzzBase + stat) * screened)),
  };
  s.transits.push(transit);
}
