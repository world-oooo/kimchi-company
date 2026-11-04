import { KIMCHIS } from '../data/kimchis';
import { marketOf, REGION_NAMES } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { EARNINGS, EQUITY, FOUNDING, PEOPLE, RAW, STORE } from './constants';
import { addDirector } from './equity';
import { emptyLedger } from './finance';
import { demandKg, income, openMarket, refreshAll, rollPrefs } from './market';
import { makeSite } from './ops';
import { EXEC_ROLES, rollCandidates } from './people';
import { contractPriceFor, makeCost, seasonal } from './production';
import { newRivals } from './rivals';
import { pick, random } from './rng';
import type { GameState, KimchiId } from './types';

export interface NewGameOptions {
  name: string;
  startCountry: number;
  seed: number;
  /** Where on the map the player clicked. Defaults to the middle of the country. */
  startAt?: [number, number];
}

export function newGame(o: NewGameOptions): GameState {
  const s: GameState = {
    version: 4,
    rng: o.seed | 0,
    nextId: 1,
    day: 0,
    status: 'playing',
    goalDone: false,
    name: o.name,
    startCountry: o.startCountry,
    cash: FOUNDING.cash - FOUNDING.factoryValue,
    finance: { receivable: 0, payable: 0, debt: 0, bonds: [], goodwill: 0, capital: FOUNDING.cash, retained: 0, brokeDays: 0, royaltyRate: 0.03, hedged: false, rateShift: 0, now: emptyLedger(0), ledgers: [] },
    equity: {
      shares: FOUNDING.shares,
      holders: [],
      listing: 'private',
      ipo: null,
      kospiOn: -1,
      listedDay: -1,
      offerPrice: 0,
      price: 5000,
      prev: 5000,
      peak: 5000,
      sentiment: 1,
      index: 1,
      indexAvg: 1,
      tape: [],
      board: [],
      confidence: EQUITY.confidence.start,
      warned: 0,
      rounds: [],
      nextOffer: 0,
      lastRights: -9999,
      ipoRetry: 0,
      payout: 0,
      raid: null,
      raidCooldown: 0,
      credit: 5,
      watch: -1,
      sunkDays: 0,
      mark: 0,
      opinion: 2,
      opinionDay: 0,
      governance: 0.4,
      lastAgm: null,
    },
    people: { execs: [], candidates: [], refresh: PEOPLE.refreshDays, wage: 1, raise: 1, morale: 0.6, union: false, strikeUntil: 0, talksYear: -1, crew: 0 },
    ops: { target: STORE.targets[1], contract: 0, contractPrice: contractPriceFor(), contractNext: -1, rawHome: seasonal(RAW.homeMonths, 0), rawWorld: 1, shock: 0, wobble: 0, incidents: 0, lastIncident: -999, madeMonth: 0, wasteMonth: 0, wasteLast: 0 },
    earnings: { quarters: [], plans: [], credibility: EARNINGS.credibilityStart, cons: null },
    rivals: [],
    freightIndex: 1,
    fx: Object.fromEntries(Object.keys(REGION_NAMES).map((r) => [r, 1])),
    experience: {},
    done: {},
    countries: [],
    transits: [],
    totals: { h: 0, i: 0, d: 0, c: 0, active: 1 },
    informants: [],
    teams: 0,
    sites: [makeSite('factory', o.startCountry, 0, FOUNDING.factoryCap, FOUNDING.factoryValue)],
    devs: [],
    regionalHq: [],
    reportQueue: [],
    inbox: [],
    desk: [],
    nextProposal: {},
    docsSeen: [],
    nextDecisionDay: 200,
    nextEventDay: 120,
    nextFlavorDay: 8,
    mods: [],
    history: [],
    newsLog: [],
    warned: {},
    feed: [],
  };
  s.equity.holders.push({ id: s.nextId++, kind: 'founder', name: '창업자', shares: FOUNDING.shares, cost: FOUNDING.cash, day: 0, seat: true, deadline: -1, lockup: 0, rival: -1 });

  const regionLoves: Record<string, KimchiId[]> = {};
  for (const r of Object.keys(REGION_NAMES)) regionLoves[r] = [pick(s, KIMCHIS).id, pick(s, KIMCHIS).id];

  s.countries = COUNTRIES.map((c, k) => {
    const m = marketOf(c.id);
    return {
      h: c.pop,
      i: 0,
      d: 0,
      c: 0,
      firstDay: -1,
      seedU: c.label[0],
      seedV: c.label[1],
      seedR: 0.1,
      prefs: rollPrefs(s, k, regionLoves),
      thrift: 0.2 + random(s) * 0.6,
      comp: m.comp,
      intel: null,
      mode: 'none',
      modeDay: 0,
      channels: [],
      lineup: [],
      tier: income(k) > 0.72 ? 1 : 0,
      ad: 0,
      brand: 0,
      banUntil: 0,
      fill: 1,
      appeal: 0,
      coverage: 0,
      potential: 0,
      now: { revenue: 0, profit: 0, kg: 0 },
      last: { revenue: 0, profit: 0, kg: 0 },
    };
  });

  const home = s.countries[o.startCountry];
  home.mode = 'branch';
  home.channels = ['grocer', 'mart'];
  home.lineup = ['baechu'];
  home.tier = 1;
  home.brand = 0.04;
  home.prefs[0] = Math.max(home.prefs[0], 0.82);
  home.h -= FOUNDING.customers + FOUNDING.regulars;
  home.i = FOUNDING.customers;
  home.d = FOUNDING.regulars;
  openMarket(s, o.startCountry);
  s.feed.length = 0;
  if (o.startAt) {
    home.seedU = o.startAt[0];
    home.seedV = o.startAt[1];
  }
  s.rivals = newRivals(s);
  s.equity.board.push({ id: s.nextId++, name: '대표이사', face: -1, kind: 'ceo', holder: s.equity.holders[0].id, since: 0 });
  addDirector(s, 'inside');
  addDirector(s, 'inside');
  for (const role of EXEC_ROLES) rollCandidates(s, role);
  refreshAll(s);

  // A week of kimchi already in the cold store, bought with the founders' money.
  const site = s.sites[0];
  const daily = demandKg(s, o.startCountry);
  for (let a = 0; a < STORE.startDays; a++) site.stock[a] = daily;
  site.stockValue = daily * STORE.startDays * makeCost(s, o.startCountry);
  site.flow = daily;
  s.cash -= site.stockValue;

  s.totals.i = home.i;
  s.totals.d = home.d;
  s.totals.h = COUNTRIES.reduce((sum, c) => sum + c.pop, 0) - home.i - home.d;
  return s;
}
