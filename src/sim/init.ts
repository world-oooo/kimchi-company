import { KIMCHIS } from '../data/kimchis';
import { marketOf, REGION_NAMES } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { DIFFICULTY, EARNINGS, EQUITY, EVENT, FOUNDING, PEOPLE, RAW, RESEARCH, STORE } from './constants';
import { addDirector } from './equity';
import { emptyLedger } from './finance';
import { demandKg, income, openMarket, refreshAll, rollPrefs } from './market';
import { makeSite } from './ops';
import { applyOrigin } from './origin';
import { EXEC_ROLES, rollCandidates } from './people';
import { contractPriceFor, makeCost, seasonal } from './production';
import { newRivals } from './rivals';
import { pick, random } from './rng';
import { addCoin } from './skills';
import { applyScenario, SCENARIO } from './scenarios';
import { openEverything } from './unlock';
import type { CustomSetup, Difficulty, GameState, KimchiId, Origin, ScenarioId } from './types';
import { RIVAL_DEFS } from '../data/rivals';

export interface NewGameOptions {
  name: string;
  startCountry: number;
  seed: number;
  /** Where on the map the player clicked. Defaults to the middle of the country. */
  startAt?: [number, number];
  /** 0 순한맛, 1 보통맛, 2 불맛. */
  difficulty?: Difficulty;
  /** Answers to the three opening questions. Left out, the company starts plain: no head start of any kind. */
  origin?: Origin;
  /** Open head office one department at a time. Off, everything is open from the first day. */
  tutorial?: boolean;
  /** Starting conditions (scenarios.ts); plain when left out. */
  scenario?: ScenarioId;
  /** Today's challenge: its date. */
  daily?: string;
  /** Settings picked one by one (세부 설정) instead of the difficulty's own. */
  custom?: CustomSetup;
}

/** What the difficulty and the starting conditions give, as the detailed settings show them. */
export function presetFor(difficulty: Difficulty, scenario: ScenarioId = 'classic'): CustomSetup {
  return { cash: FOUNDING.cash + DIFFICULTY[difficulty].cash + SCENARIO[scenario].cash, rivals: RIVAL_DEFS.length, pace: DIFFICULTY[difficulty].rival, bad: DIFFICULTY[difficulty].bad };
}

/** The range each detailed setting may take. */
export const CUSTOM_RANGE = { cash: [60, 400], rivals: [1, RIVAL_DEFS.length], pace: [0.4, 2.5], bad: [0.2, 0.8] } as const;

/** A setting kept inside its range, or null when it is not a usable set at all. */
export function cleanCustom(c: CustomSetup | undefined | null): CustomSetup | null {
  if (!c) return null;
  const fit = (v: number, [lo, hi]: readonly [number, number]) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : NaN);
  const out = { cash: fit(c.cash, CUSTOM_RANGE.cash), rivals: Math.round(fit(c.rivals, CUSTOM_RANGE.rivals)), pace: fit(c.pace, CUSTOM_RANGE.pace), bad: fit(c.bad, CUSTOM_RANGE.bad) };
  return Object.values(out).some(Number.isNaN) ? null : out;
}

/** Settings picked to make the game easier than its difficulty: such a win does not count as beating
 *  that difficulty (or its starting conditions) for the achievements. */
export function eased(s: GameState): boolean {
  const c = s.custom;
  if (!c) return false;
  const p = presetFor(s.difficulty, s.scenario ?? 'classic');
  return c.cash > p.cash || c.rivals < p.rivals || c.pace < p.pace - 1e-9 || c.bad < p.bad - 1e-9;
}

export function newGame(o: NewGameOptions): GameState {
  const difficulty = o.difficulty ?? 1;
  const scenario = o.scenario && SCENARIO[o.scenario] ? o.scenario : 'classic';
  const custom = cleanCustom(o.custom);
  const capital = custom ? custom.cash : FOUNDING.cash + DIFFICULTY[difficulty].cash + SCENARIO[scenario].cash;
  const s: GameState = {
    version: 5,
    rng: o.seed | 0,
    nextId: 1,
    day: 0,
    status: 'playing',
    goalDone: false,
    name: o.name,
    startCountry: o.startCountry,
    difficulty,
    origin: o.origin ? { ...o.origin } : null,
    tutorial: !!o.tutorial,
    unlocked: { skills: 0 },
    goals: [],
    scenario,
    ...(o.daily ? { daily: o.daily } : {}),
    rp: RESEARCH.start,
    rpFrac: 0,
    rpEarned: RESEARCH.start,
    rpFrom: { coins: 0, labs: 0, reports: 0, spies: 0, news: 0, firsts: 0 },
    coins: [],
    coinAcc: 0,
    spies: [],
    events: [],
    cash: capital - FOUNDING.factoryValue,
    finance: { receivable: 0, payable: 0, debt: 0, bonds: [], goodwill: 0, capital, retained: 0, brokeDays: 0, royaltyRate: 0.03, hedged: false, rateShift: 0, now: emptyLedger(0), ledgers: [] },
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
    race: { rank: 0, firsts: 0, losses: 0, since: -1, first: -1, push: 1, phase: (((o.seed | 0) * 0.6180339887) % 1) * 2 * Math.PI, bias: 0 },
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
    regionalHq: [],
    reportQueue: [],
    inbox: [],
    desk: [],
    nextProposal: {},
    docsSeen: [],
    nextDecisionDay: 80,
    nextEventDay: EVENT.first,
    nextFlavorDay: 8,
    mods: [],
    history: [],
    newsLog: [],
    warned: {},
    feed: [],
  };
  s.equity.holders.push({ id: s.nextId++, kind: 'founder', name: '창업자', shares: FOUNDING.shares, cost: capital, day: 0, seat: true, deadline: -1, lockup: 0, rival: -1 });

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

  // What the founder brings: a skill, a way of paying for it all, and a first plan.
  if (s.origin) applyOrigin(s, s.origin);
  s.rpEarned = s.rp;

  s.rivals = newRivals(s);
  if (custom) {
    // Fewer competitors: the first ones stay (the home incumbent always among them), so a rival's
    // number is still its place in the list.
    s.rivals = s.rivals.slice(0, custom.rivals);
    s.custom = custom;
  }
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

  // A pile of coins already lies in the home town, so the first skill is a minute away.
  for (const value of RESEARCH.seedCoins) addCoin(s, o.startCountry, value, 'sales');

  s.totals.i = home.i;
  s.totals.d = home.d;
  s.totals.h = COUNTRIES.reduce((sum, c) => sum + c.pop, 0) - home.i - home.d;
  applyScenario(s);
  if (!s.tutorial) openEverything(s);
  return s;
}
