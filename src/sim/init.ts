import { marketOf } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { COMPANY, FOUNDING, MARKET } from './constants';
import { refreshFit } from './market';
import { random } from './rng';
import { enterMarket, refreshTotals } from './spread';
import { computeStats } from './stats';
import { SITE, type GameState } from './types';

export interface NewGameOptions {
  name: string;
  /** Head office. */
  startCountry: number;
  seed: number;
  /** Where on the map the player clicked. Defaults to the middle of the country. */
  startAt?: [number, number];
}

export function newGame(o: NewGameOptions): GameState {
  const s: GameState = {
    version: 2,
    rng: o.seed | 0,
    nextId: 1,
    day: 0,
    status: 'playing',
    name: o.name,
    startCountry: o.startCountry,
    kimchi: 'baechu',
    cash: FOUNDING.cash,
    cashFrac: 0,
    cashEarned: FOUNDING.cash,
    traits: {},
    evolutionLog: [],
    evolvedCount: { product: 0, route: 0, taste: 0, biz: 0 },
    devolvedCount: { product: 0, route: 0, taste: 0, biz: 0 },
    combos: [],
    stats: computeStats({ traits: {}, combos: [], perks: [] }),
    countries: [],
    transits: [],
    bubbles: [],
    mods: [],
    suspicion: 0,
    detected: false,
    detectedDay: -1,
    rivalStarted: false,
    rivalStartDay: -1,
    rival: 0,
    rivalRate: 0,
    rivalDeployed: false,
    rivalDeployDay: -1,
    rivalMilestone: 0,
    fear: 0,
    worldFirst: {},
    totals: { h: 0, i: 0, d: 0, c: 0, touched: 0, active: 0, conquered: 0, newI: 0, newD: 0 },
    informants: [],
    shipments: [],
    sites: [{ kind: 'factory', country: o.startCountry, readyOn: 0 }],
    devs: [],
    corps: [],
    company: { price: COMPANY.ipoPrice, prev: COMPANY.ipoPrice, sentiment: 1, shares: 1, nextRaise: 30, nextDividend: 60, lowDays: 0, watch: -1, recoverDays: 0, rating: 2, ratingDay: 0, mark: 0, peak: COMPANY.ipoPrice },
    reportQueue: [],
    decision: null,
    decisionCountry: -1,
    decisionsSeen: [],
    nextDecisionDay: 70,
    perks: [],
    history: [],
    newsLog: [],
    eventCooldowns: {},
    flavorSeen: {},
    nextFlavorDay: 6,
    nextEventDay: 60,
    feed: [],
  };
  s.countries = COUNTRIES.map((c) => {
    const m = marketOf(c.id);
    return {
      h: c.pop,
      i: 0,
      d: 0,
      c: 0,
      panic: 0,
      flags: 0,
      firstDay: -1,
      seedU: c.label[0],
      seedV: c.label[1],
      seedR: 0.1,
      jitter: -0.04 + random(s) * 0.14,
      newI: 0,
      newD: 0,
      spice: Math.max(0, Math.min(1, m.spice + (random(s) - 0.5) * 2 * MARKET.jitter)),
      sour: Math.max(0, Math.min(1, m.sour + (random(s) - 0.5) * 2 * MARKET.jitter)),
      sent: null,
      fit: 0,
      report: -1,
      sites: 0,
    };
  });
  s.countries[o.startCountry].sites |= SITE.FACTORY;
  refreshFit(s);
  const at = o.startAt ?? [COUNTRIES[o.startCountry].label[0], COUNTRIES[o.startCountry].label[1]];
  enterMarket(s, o.startCountry, at[0], at[1], { silent: true, count: FOUNDING.customers });
  refreshTotals(s);
  return s;
}
