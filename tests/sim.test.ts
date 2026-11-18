import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playBot, playBotState } from '../tools/bot';
import { KIMCHIS } from '../src/data/kimchis';
import { ALL_MARKET_IDS, LEANS, marketOf } from '../src/data/markets';
import { BRANCHES, SKILL, SKILLS } from '../src/data/skills';
import { josa, ro } from '../src/data/korean';
import { latToY, lonToX, MAP_H, MAP_W } from '../src/data/projection';
import { COUNTRIES, countryIndex, TOTAL_POP } from '../src/data/world';
import { CHANNELS, DIFFICULTY, EQUITY, FINANCE, FOUNDING, GOAL, INFORMANT, PACE, PEOPLE, RESEARCH, SITES, SPY, STORE } from '../src/sim/constants';
import { DOCS, pushDoc } from '../src/sim/desk';
import { EVENT_KINDS, EVENTS, fireEvent } from '../src/sim/events';
import { release } from '../src/sim/earnings';
import { egmVote, founderVote, holdAgm, ipoReady, offerTermSheet, outstanding } from '../src/sim/equity';
import { borrow, canBorrow, checkBooks, creditLine, emptyLedger, equity, interestRate, netOf, plantFinancing, rateWith, repay, trailing } from '../src/sim/finance';
import { newGame } from '../src/sim/init';
import { founderTitle, QUESTIONS } from '../src/sim/origin';
import { priceWarMul, raceBoard, racePush, raceRatio, raceTarget, rivalPrice, stepRace } from '../src/sim/rivals';
import { addCoin, canLearn, coinRate, coinsWaiting, gainRp, labMonthly, labsMonthly, skillBlock, skillCost } from '../src/sim/skills';
import { canSpy, sendSpy, spyBlock, spyTerms, stepSpies, vaultMax } from '../src/sim/spy';
import { FEATURES, isOpen, stepUnlocks } from '../src/sim/unlock';
import { cageOf, consumption, coverageOf, demandKg, freshness, hasProduct, income, marketRisk, netPrice, priceFit, refreshMarket, regionRival, shareOf, tasteScore, unitCost } from '../src/sim/market';
import { acquire, believedPref, brandDecay, buildDays, campaignStar, canEnter, canSendInformant, expandCost, hqMonthly, informantLimit, lineupFee, makeSite, reportHeadline, starPower, tasteWord } from '../src/sim/ops';
import { EXEC_ROLES, headcount, hireFee, skillOf } from '../src/sim/people';
import { materialIndex, seasonDemand, stepSales, stockDays, stockKg, storeLife } from '../src/sim/production';
import { stepProposals } from '../src/sim/proposals';
import { applyAction, goalProgress, keepGoing, stepDay } from '../src/sim/step';
import { setTreasury } from '../src/sim/treasury';
import type { Doc, GameState, Holder, KimchiId, Proposal, Quarter } from '../src/sim/types';

const id = (iso: string) => countryIndex.get(iso)!;
const KOR = id('KOR');
const USA = id('USA');
const DEU = id('DEU');
const JPN = id('JPN');
const IDN = id('IDN');
const NGA = id('NGA');
const SYR = id('SYR');

const start = (over: Partial<Parameters<typeof newGame>[0]> = {}): GameState => newGame({ name: '테스트', startCountry: KOR, seed: 42, ...over });
const index = (k: KimchiId) => KIMCHIS.findIndex((p) => p.id === k);

/** Days pass. Documents stay on the desk unanswered; the simulation does not wait for them. */
const run = (s: GameState, days: number) => {
  for (let i = 0; i < days && s.status === 'playing'; i++) {
    stepDay(s);
    s.feed.length = 0;
    s.reportQueue.length = 0;
  }
};

/** Runs until a document of this kind lands on the desk. */
const runUntilDoc = (s: GameState, kind: string, days: number): Doc | undefined => {
  for (let i = 0; i < days && s.status === 'playing'; i++) {
    stepDay(s);
    s.feed.length = 0;
    const doc = s.desk.find((d) => d.kind === kind);
    if (doc) return doc;
  }
  return undefined;
};

/** Money from outside the business, booked as paid-in capital so the books still balance. */
const fund = (s: GameState, amount: number) => {
  s.cash += amount;
  s.finance.capital += amount;
};

const people = (s: GameState) => s.countries.reduce((sum, c) => sum + c.h + c.i + c.d + c.c, 0);

/** A country we already know about, with a sales company selling what it likes. */
const branch = (s: GameState, k: number, kimchi: KimchiId = 'baechu') => {
  fund(s, 500);
  s.countries[k].intel = { level: 3, day: s.day, est: [...s.countries[k].prefs] };
  s.done[`p_${kimchi}`] = true;
  expect(applyAction(s, { type: 'enter', country: k, mode: 'branch' })).toBe(true);
  s.countries[k].lineup = [kimchi];
  refreshMarket(s, k);
};

/** A company already on the KOSDAQ, with its founder holding `founder` of the votes. */
const listed = (founder = 0.6): GameState => {
  const s = start();
  run(s, 30);
  const e = s.equity;
  const holder = e.holders[0];
  const others = (holder.shares * (1 - founder)) / founder;
  e.shares += others;
  e.listing = 'kosdaq';
  e.listedDay = s.day;
  e.offerPrice = e.price;
  return s;
};

const ledgerWith = (patch: Partial<ReturnType<typeof emptyLedger>>) => ({ ...emptyLedger(0), ...patch });

describe('world data', () => {
  it('has about the real number of people and countries', () => {
    expect(COUNTRIES.length).toBeGreaterThan(150);
    expect(TOTAL_POP).toBeGreaterThan(7.5e9);
    expect(TOTAL_POP).toBeLessThan(9e9);
  });
  it('knows every market', () => {
    for (const c of COUNTRIES) expect(marketOf(c.id).note.length, c.name).toBeGreaterThan(0);
    expect(new Set(ALL_MARKET_IDS).size).toBe(COUNTRIES.length);
  });
  it('only leans on countries and kimchi that exist', () => {
    for (const iso of Object.keys(LEANS)) expect(countryIndex.has(iso), iso).toBe(true);
  });
});

describe('content', () => {
  it('has a skill for every kimchi but the first, and only real prerequisites', () => {
    for (const p of KIMCHIS) if (p.id !== 'baechu') expect(SKILL[`p_${p.id}`]?.product, p.id).toBe(p.id);
    for (const p of SKILLS) for (const n of p.needs) expect(SKILL[n], `${p.id} needs ${n}`).toBeDefined();
    expect(new Set(SKILLS.map((p) => p.id)).size).toBe(SKILLS.length);
  });
  it('lays the skill tree out in six branches that grow outward, with room between the skills', () => {
    expect(BRANCHES).toHaveLength(6);
    for (const b of BRANCHES) expect(SKILLS.filter((p) => p.branch === b.id).length, b.name).toBeGreaterThanOrEqual(6);
    // A skill never sits closer to the middle than what it needs.
    for (const p of SKILLS) for (const n of p.needs) expect(SKILL[n].ring, `${p.id} after ${n}`).toBeLessThanOrEqual(p.ring);
    // Skills on the same ring keep at least thirteen degrees apart, so the medallions never touch.
    for (const a of SKILLS)
      for (const b of SKILLS) {
        if (a === b || a.ring !== b.ring) continue;
        const gap = Math.abs(((a.angle - b.angle + 540) % 360) - 180);
        expect(gap, `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(13);
      }
    for (const b of BRANCHES) expect(SKILLS.filter((p) => p.branch === b.id && p.capstone).length, b.name).toBe(1);
  });
  it('ships every picture and icon it asks for', () => {
    for (const p of SKILLS) expect(existsSync(`public/icons/${p.icon}.webp`), p.icon).toBe(true);
    for (const b of BRANCHES) expect(existsSync(`public/icons/${b.icon}.webp`), b.icon).toBe(true);
    for (const [kind, d] of Object.entries(EVENTS)) expect(existsSync(`public/images/moments/${d.image}.webp`), kind).toBe(true);
    for (const f of FEATURES) {
      expect(existsSync(`public/images/moments/${f.image}.webp`), f.id).toBe(true);
      expect(existsSync(`public/icons/${f.icon}.webp`), f.id).toBe(true);
    }
    for (const q of QUESTIONS) {
      expect(existsSync(`public/images/moments/${q.image}.webp`), q.key).toBe(true);
      for (const o of q.options) expect(existsSync(`public/icons/${o.icon}.webp`), o.name).toBe(true);
    }
    for (const d of DIFFICULTY) expect(existsSync(`public/icons/${d.icon}.webp`), d.name).toBe(true);
    for (const n of ['spy_caught', 'detect', 'title_ceo', 'hq']) expect(existsSync(`public/images/moments/${n}.webp`), n).toBe(true);
    for (const c of Object.values(CHANNELS)) expect(existsSync(`public/icons/${c.icon}.webp`), c.icon).toBe(true);
    for (const [kind, d] of Object.entries(DOCS)) expect(existsSync(`public/images/moments/${d.image}.webp`), kind).toBe(true);
    for (const n of ['boardroom', 'agm', 'ipo', 'earnings', 'strike', 'warehouse', 'contract_farm']) expect(existsSync(`public/images/moments/${n}.webp`), n).toBe(true);
    for (let f = 0; f < 36; f++) expect(existsSync(`public/images/faces/${f}.webp`), `face ${f}`).toBe(true);
    for (const n of ['boardtable', 'ballot', 'seal', 'holders', 'bell', 'invest', 'king', 'shield', 'fist', 'exec', 'boxes', 'coldstore', 'farm', 'candles']) expect(existsSync(`public/icons/${n}.webp`), n).toBe(true);
  });
});

describe('a new company', () => {
  it('starts at home with one factory, one kimchi, and its capital accounted for', () => {
    const s = start();
    expect(s.version).toBe(5);
    expect(KIMCHIS.filter((p) => hasProduct(s, p.id)).map((p) => p.id)).toEqual(['baechu']);
    expect(s.sites.map((x) => [x.kind, x.country, x.cap])).toEqual([['factory', KOR, FOUNDING.factoryCap]]);
    expect(s.countries[KOR].mode).toBe('branch');
    expect(s.countries[USA].mode).toBe('none');
    expect(s.countries[USA].i).toBe(0);
    expect(equity(s)).toBeCloseTo(FOUNDING.cash);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('belongs to its founder, with empty executive seats and a week of kimchi in the cold store', () => {
    const s = start();
    expect(s.equity.holders.map((h) => h.kind)).toEqual(['founder']);
    expect(s.equity.holders[0].shares).toBe(s.equity.shares);
    expect(founderVote(s)).toBe(1);
    expect(s.equity.listing).toBe('private');
    expect(s.people.execs).toHaveLength(0);
    for (const role of EXEC_ROLES) expect(skillOf(s, role)).toBeCloseTo(PEOPLE.vacant);
    for (const role of EXEC_ROLES) expect(s.people.candidates.filter((c) => c.role === role).length).toBe(PEOPLE.candidates);
    const demand = s.countries.reduce((sum, _, k) => sum + demandKg(s, k), 0);
    expect(stockKg(s.sites[0]) / demand).toBeCloseTo(STORE.startDays, 0);
  });
  it('can start somewhere else', () => {
    const s = start({ startCountry: id('FRA') });
    expect(s.countries[id('FRA')].mode).toBe('branch');
    expect(s.countries[KOR].i).toBe(0);
  });
});

describe('what a country likes', () => {
  it('differs by kimchi, and from game to game', () => {
    const a = start({ seed: 1 });
    const b = start({ seed: 99 });
    expect(Math.max(...a.countries[USA].prefs) - Math.min(...a.countries[USA].prefs)).toBeGreaterThan(0.4);
    expect(a.countries[USA].prefs).not.toEqual(b.countries[USA].prefs);
  });
  it('usually makes America a radish kimchi market that dislikes most others', () => {
    let radish = 0;
    for (let seed = 0; seed < 40; seed++) {
      const s = start({ seed });
      const p = s.countries[USA].prefs;
      if (p[index('kkakdugi')] === Math.max(...p)) radish++;
      expect(p[index('dongchimi')] < 0.3 || p[index('dongchimi')] === Math.max(...p)).toBe(true);
    }
    expect(radish).toBeGreaterThan(20);
  });
  it('says so in the report, in words', () => {
    for (let seed = 2; seed < 30; seed++) {
      const t = start({ seed });
      const c = t.countries[USA];
      if (c.prefs[index('kkakdugi')] !== Math.max(...c.prefs)) continue;
      c.intel = { level: 3, day: 0, est: [...c.prefs] };
      expect(reportHeadline(t, USA)).toContain('무김치');
      expect(reportHeadline(t, USA)).toContain('싫어');
      return;
    }
    expect.unreachable('no game with a radish America in 30 seeds');
  });
  it('makes selling the right kimchi worth far more customers than the wrong one', () => {
    const potential = (k: KimchiId) => {
      const s = start({ seed: 5 });
      const c = s.countries[USA];
      c.prefs[index('kkakdugi')] = 0.95;
      c.prefs[index('baechu')] = 0.2;
      branch(s, USA, k);
      return c.potential;
    };
    expect(potential('kkakdugi')).toBeGreaterThan(potential('baechu') * 3);
  });
  it('spoils what travels too far, until a closer factory or better starter', () => {
    const s = start();
    const far = freshness(s, DEU, 'geotjeori');
    expect(far).toBeLessThan(1);
    s.done.starter = true;
    expect(freshness(s, DEU, 'geotjeori')).toBeGreaterThan(far);
    delete s.done.starter;
    s.sites.push(makeSite('factory', DEU, 0, 5, 0));
    expect(freshness(s, DEU, 'geotjeori')).toBe(1);
  });
  it('marks down seafood kimchi where people avoid it, until the plant recipe', () => {
    const s = start();
    const before = tasteScore(s, id('IND'), 'baechu');
    s.done.plant = true;
    expect(tasteScore(s, id('IND'), 'baechu')).toBeGreaterThan(before);
  });
});

describe('informants', () => {
  it('cost money, take a seat, take real time, and the better the method the slower', () => {
    const s = start();
    const before = s.cash;
    expect(applyAction(s, { type: 'informant', country: KOR, level: 2 })).toBe(false);
    expect(applyAction(s, { type: 'informant', country: USA, level: 1 })).toBe(true);
    expect(before - s.cash).toBeCloseTo(INFORMANT.levels[1].cost);
    expect(applyAction(s, { type: 'informant', country: USA, level: 2 })).toBe(false);
    expect(applyAction(s, { type: 'informant', country: JPN, level: 3 })).toBe(true);
    expect(s.informants.length).toBe(informantLimit(s));
    expect(canSendInformant(s, DEU, 1)).toBe(false);
    const quick = s.informants.find((a) => a.country === USA)!;
    expect(s.countries[USA].intel).toBeNull();
    run(s, quick.reportOn - s.day - 1);
    expect(s.countries[USA].intel).toBeNull();
    stepDay(s);
    expect(s.countries[USA].intel?.level).toBe(1);
    expect(s.reportQueue).toEqual([USA]);
  });
  it('a panel is much closer to the truth than a desk study', () => {
    const miss = (level: 1 | 3) => {
      let total = 0;
      for (let seed = 0; seed < 25; seed++) {
        const s = start({ seed });
        applyAction(s, { type: 'informant', country: DEU, level });
        run(s, 200);
        const c = s.countries[DEU];
        c.intel!.est.forEach((v, i) => (total += Math.abs(v - c.prefs[i])));
      }
      return total;
    };
    expect(miss(3)).toBeLessThan(miss(1) * 0.6);
  });
  it('more research teams hold more seats', () => {
    const s = start();
    const n = informantLimit(s);
    expect(applyAction(s, { type: 'hireTeam' })).toBe(true);
    expect(informantLimit(s)).toBe(n + 1);
  });
  it('tells the truth about the home market and nothing about an unknown one', () => {
    const s = start();
    expect(believedPref(s, KOR, 0)).toBe(s.countries[KOR].prefs[0]);
    expect(believedPref(s, USA, 0)).toBeNull();
    expect(tasteWord(0.9)).toBe('아주 좋아해요');
    expect(tasteWord(0.1)).toBe('아주 싫어해요');
  });
  it('report faster and closer to the truth under a strong head of overseas business', () => {
    const days = (skill: number) => {
      const s = start();
      if (skill > 0) s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'global')!, skill, since: 0, morale: 0.7, options: 0, strike: 0 });
      applyAction(s, { type: 'informant', country: DEU, level: 2 });
      return s.informants[0].reportOn - s.day;
    };
    expect(days(0.95)).toBeLessThan(days(0));
  });
});

describe('entering a market', () => {
  it('only an importer deal is possible without a report, and the chain only goes up', () => {
    const s = start();
    expect(canEnter(s, USA, 'branch')).toBe(false);
    expect(canEnter(s, USA, 'jv')).toBe(false);
    expect(canEnter(s, USA, 'importer')).toBe(true);
    expect(applyAction(s, { type: 'enter', country: USA, mode: 'importer' })).toBe(true);
    expect(canEnter(s, USA, 'importer')).toBe(false);
    s.countries[USA].intel = { level: 1, day: 0, est: s.countries[USA].prefs };
    expect(canEnter(s, USA, 'branch')).toBe(true);
    expect(canEnter(s, KOR, 'branch')).toBe(false);
  });
  it('reaches far more shelves with a sales company and a supermarket deal', () => {
    const s = start();
    applyAction(s, { type: 'enter', country: USA, mode: 'importer' });
    const importer = coverageOf(s, USA);
    branch(s, USA);
    const own = coverageOf(s, USA);
    expect(applyAction(s, { type: 'channel', country: USA, channel: 'mart' })).toBe(true);
    expect(coverageOf(s, USA)).toBeGreaterThan(own);
    expect(own).toBeGreaterThan(importer);
  });
  it('keeps less per kilo through an importer, and takes only a royalty from a licensee', () => {
    const s = start();
    s.countries[USA].lineup = ['baechu'];
    s.countries[USA].mode = 'branch';
    const own = netPrice(s, USA);
    s.countries[USA].mode = 'importer';
    expect(netPrice(s, USA)).toBeLessThan(own);
    s.countries[USA].mode = 'license';
    expect(netPrice(s, USA)).toBeLessThan(own * 0.2);
  });
  it('needs halal certification for big shops in Muslim markets', () => {
    const s = start();
    branch(s, IDN);
    const before = coverageOf(s, IDN);
    s.done.halal = true;
    expect(coverageOf(s, IDN)).toBeGreaterThan(before);
  });
  it('costs money to run abroad', () => {
    const s = start();
    branch(s, USA);
    run(s, 30);
    expect(s.finance.ledgers[0].overhead).toBeGreaterThan(0);
    expect(cageOf(s, USA).total).toBeGreaterThan(0);
  });
  it('can be left again, at a cost', () => {
    const s = start();
    branch(s, USA);
    const before = s.cash;
    expect(applyAction(s, { type: 'exit', country: USA })).toBe(true);
    expect(s.cash).toBeLessThan(before);
    expect(s.countries[USA].mode).toBe('none');
    expect(applyAction(s, { type: 'exit', country: KOR })).toBe(false);
  });
  it('rates dangerous markets as dangerous', () => {
    expect(marketRisk(SYR)).toBeGreaterThan(marketRisk(DEU));
  });
  it('prices the same kimchi by income, and punishes a price nobody can pay', () => {
    const s = start();
    expect(income(USA)).toBeGreaterThan(income(NGA));
    s.countries[NGA].tier = 2;
    const dear = priceFit(s, NGA);
    s.countries[NGA].tier = 0;
    expect(priceFit(s, NGA)).toBeGreaterThan(dear);
  });
  it('makes it more expensive to ship far than to make locally', () => {
    const s = start();
    s.countries[USA].lineup = ['baechu'];
    s.countries[USA].mode = 'branch';
    const shipped = unitCost(s, KOR, USA);
    const local = unitCost(s, USA, USA);
    expect(shipped.freight).toBeGreaterThan(0);
    expect(local.freight).toBe(0);
    expect(local.tariff).toBe(0);
  });
});

describe('diffusion and demand', () => {
  it('keeps every person accounted for', () => {
    const s = start();
    branch(s, USA);
    run(s, 800);
    expect(people(s)).toBeCloseTo(TOTAL_POP, -2);
  });
  it('grows along an S curve toward what the market allows, and no further', () => {
    const s = start();
    branch(s, USA);
    const c = s.countries[USA];
    s.sites[0].cap = 500;
    run(s, 180);
    const early = c.i + c.d;
    expect(early).toBeGreaterThan(1000);
    run(s, 360 * 2);
    const mid = c.i + c.d;
    expect(mid).toBeGreaterThan(early);
    expect(mid).toBeLessThan(COUNTRIES[USA].pop);
    // An import ban from the news can empty the shelves for a while; the ceiling is the one without it.
    c.banUntil = 0;
    refreshMarket(s, USA);
    expect(mid).toBeLessThanOrEqual(c.potential * 1.2);
  });
  it('sells nothing where the company is absent', () => {
    const s = start();
    run(s, 300);
    expect(s.countries[USA].i).toBe(0);
    expect(s.countries[USA].last.revenue).toBe(0);
    expect(consumption(NGA)).toBeLessThan(consumption(USA));
  });
  it('runs out when demand beats the cold store and the line, and regulars feel it', () => {
    const s = start();
    const c = s.countries[KOR];
    c.i = 2e7;
    c.h -= 2e7;
    run(s, 2);
    expect(c.fill).toBeLessThan(0.5);
    expect(s.finance.now.revenue).toBeGreaterThan(0);
  });
  it('gives way to a strong competitor: buying the local maker shifts the share', () => {
    const s = start();
    branch(s, id('CHN'));
    const k = id('CHN');
    const before = shareOf(s, k);
    expect(acquire(s, k)).toBe(true);
    refreshMarket(s, k);
    expect(shareOf(s, k)).toBeGreaterThan(before);
    expect(s.sites.some((x) => x.kind === 'factory' && x.country === k)).toBe(true);
    expect(acquire(s, k)).toBe(false);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('builds goodwill with advertising, which fades when it stops', () => {
    const s = start();
    branch(s, USA);
    const c = s.countries[USA];
    applyAction(s, { type: 'ad', country: USA, amount: 3 });
    run(s, 360);
    const high = c.brand;
    expect(high).toBeGreaterThan(0.2);
    applyAction(s, { type: 'ad', country: USA, amount: 0 });
    run(s, 360);
    expect(c.brand).toBeLessThan(high);
  });
});

describe('the cold store', () => {
  it('ages kimchi and writes it off after the store life', () => {
    const s = start();
    const site = s.sites[0];
    expect(applyAction(s, { type: 'output', country: KOR, plan: 0 })).toBe(true);
    const home = s.countries[KOR];
    home.h += home.i + home.d;
    home.i = home.d = 0;
    // Nothing on the shelf, so nobody comes back for it while it sits in the cold store.
    home.lineup = [];
    run(s, storeLife(s) + 2);
    expect(stockKg(site)).toBe(0);
    expect(site.stockValue).toBeCloseTo(0, 6);
    const waste = s.finance.ledgers.reduce((sum, l) => sum + l.writeoff, 0) + s.finance.now.writeoff;
    expect(waste).toBeGreaterThan(0);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('sells the oldest kimchi first', () => {
    const s = start();
    const site = s.sites[0];
    site.stock.fill(0);
    site.stock[2] = 100000;
    site.stock[20] = 300;
    site.stockValue = 1;
    stepSales(s);
    expect(site.stock[20]).toBe(0);
    expect(site.stock[2]).toBeLessThan(100000);
  });
  it('keeps about the target days of stock on the automatic plan', () => {
    const s = start();
    run(s, 150);
    const d = stockDays(s, s.sites[0]);
    expect(d).toBeGreaterThan(STORE.targets[1] * 0.4);
    expect(d).toBeLessThan(STORE.targets[1] * 2);
  });
  it('makes cabbage dear at home in late summer, and contract farming takes the edge off', () => {
    const a = start({ seed: 3 });
    const b = start({ seed: 3 });
    expect(applyAction(b, { type: 'contract', share: 0.8 })).toBe(true);
    run(a, 250);
    run(b, 250);
    expect(a.ops.rawHome).toBeGreaterThan(1.2);
    expect(materialIndex(b, KOR)).toBeLessThan(materialIndex(a, KOR));
  });
  it('sells more packaged kimchi at home in kimchi-making season', () => {
    const s = start();
    s.day = 135;
    const may = seasonDemand(s, KOR);
    s.day = 315;
    expect(seasonDemand(s, KOR)).toBeGreaterThan(may * 1.1);
  });
});

describe('people', () => {
  it('hires a candidate for a fee and pays the salary every month', () => {
    const a = start();
    const b = start();
    const c = a.people.candidates.find((x) => x.role === 'rnd')!;
    c.picky = 0;
    const cash = a.cash;
    expect(applyAction(a, { type: 'hire', candidate: c.id })).toBe(true);
    expect(skillOf(a, 'rnd')).toBeCloseTo(c.skill);
    expect(cash - a.cash).toBeCloseTo(c.salary * PEOPLE.headhunterFee);
    run(a, 30);
    run(b, 30);
    expect(a.finance.ledgers[0].officePay - b.finance.ledgers[0].officePay).toBeCloseTo(c.salary / 12, 1);
    expect(applyAction(a, { type: 'fire', role: 'rnd' })).toBe(true);
    expect(skillOf(a, 'rnd')).toBeCloseTo(PEOPLE.vacant);
  });
  it('counts factory workers from what the line makes, with a minimum crew', () => {
    const s = start();
    const h = headcount(s);
    expect(h.factory).toBeGreaterThanOrEqual(Math.round(FOUNDING.factoryCap * PEOPLE.workersPerTon * PEOPLE.minCrew));
    const pay = h.factoryPay;
    expect(applyAction(s, { type: 'wage', level: 1.2 })).toBe(true);
    expect(headcount(s).factoryPay).toBeCloseTo(pay * 1.2);
    expect(applyAction(s, { type: 'wage', level: 3 })).toBe(false);
  });
  it('stops the home line during a strike', () => {
    const s = start();
    s.people.strikeUntil = s.day + 10;
    stepDay(s);
    expect(s.sites[0].made).toBe(0);
  });
});

describe('the books', () => {
  it('always balance, whatever the company does', () => {
    const s = start();
    applyAction(s, { type: 'build', kind: 'lab', country: KOR });
    applyAction(s, { type: 'informant', country: USA, level: 2 });
    run(s, 40);
    expect(checkBooks(s)).toBeLessThan(1e-6);
    branch(s, USA);
    applyAction(s, { type: 'channel', country: USA, channel: 'mart' });
    applyAction(s, { type: 'ad', country: USA, amount: 2 });
    applyAction(s, { type: 'expand', country: KOR });
    borrow(s, 30);
    for (let i = 0; i < 400; i++) {
      stepDay(s);
      expect(checkBooks(s), `day ${s.day}`).toBeLessThan(1e-6);
    }
    s.countries[JPN].intel = { level: 2, day: 0, est: s.countries[JPN].prefs };
    fund(s, 1000);
    expect(applyAction(s, { type: 'acquire', country: JPN })).toBe(true);
    const doc = offerTermSheet(s, 'A');
    applyAction(s, { type: 'answer', id: doc.id, choice: 0 });
    run(s, 200);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('still balance in a cash crunch with an overdraft', () => {
    const s = start();
    const drop = s.cash + 20;
    s.cash -= drop;
    s.finance.capital -= drop;
    for (let i = 0; i < 120 && s.status === 'playing'; i++) {
      stepDay(s);
      expect(checkBooks(s), `day ${s.day}`).toBeLessThan(1e-6);
      for (const site of s.sites) for (const kg of site.stock) expect(kg).toBeGreaterThanOrEqual(0);
    }
  });
  it('explains every month of cash with the cash flow statement', () => {
    const s = start();
    // By hand: the treasury would pay this loan straight back.
    setTreasury(s, 'off');
    applyAction(s, { type: 'build', kind: 'lab', country: KOR });
    borrow(s, 20);
    run(s, 100);
    let before = s.finance.ledgers[0].cashEnd - (s.finance.ledgers[0].cashOp + s.finance.ledgers[0].cashInv + s.finance.ledgers[0].cashFin);
    for (const l of s.finance.ledgers) {
      expect(l.cashEnd - before).toBeCloseTo(l.cashOp + l.cashInv + l.cashFin, 6);
      before = l.cashEnd;
    }
    expect(s.finance.ledgers[0].cashInv).toBeLessThan(0);
    expect(s.finance.ledgers[0].cashFin).toBeGreaterThan(0);
  });
  it('closes a ledger every thirty days with an operating profit line', () => {
    const s = start();
    run(s, 95);
    expect(s.finance.ledgers.length).toBe(3);
    const l = s.finance.ledgers[0];
    expect(l.net).toBeCloseTo(netOf(l));
    expect(l.revenue).toBeGreaterThan(0);
    expect(l.factoryPay).toBeGreaterThan(0);
    expect(l.material).toBeGreaterThan(0);
  });
  it('lends up to a line and charges for it', () => {
    const s = start();
    setTreasury(s, 'off');
    const room = canBorrow(s);
    expect(room).toBeGreaterThanOrEqual(FINANCE.minLine);
    const cash = s.cash;
    expect(borrow(s, room + 1)).toBe(false);
    expect(borrow(s, 20)).toBe(true);
    expect(s.cash).toBe(cash + 20);
    run(s, 30);
    expect(s.finance.ledgers[0].interest).toBeGreaterThan(0);
    expect(repay(s, 5)).toBe(true);
    expect(s.finance.debt).toBe(15);
  });
  it('goes bankrupt when the bank has had enough', () => {
    const s = start();
    s.finance.debt = creditLine(s) + 100;
    for (let i = 0; i < 80 && s.status === 'playing'; i++) {
      s.cash = -100;
      stepDay(s);
      s.feed.length = 0;
    }
    expect(s.end?.reason).toBe('bankrupt');
    expect(s.end?.won).toBe(false);
  });
  it('rejects a royalty rate outside the policy range', () => {
    const s = start();
    expect(applyAction(s, { type: 'royalty', rate: 0.5 })).toBe(false);
    expect(applyAction(s, { type: 'royalty', rate: 0.1 })).toBe(true);
  });
});

describe('shares and the board', () => {
  it('a series A brings cash and dilutes the founder by exactly the stake it buys', () => {
    const s = start();
    run(s, 200);
    const doc = offerTermSheet(s, 'A');
    expect(doc.kind).toBe('termsheet');
    const amount = Number(doc.data.amount);
    const pre = Number(doc.data.pre);
    const cash = s.cash;
    expect(applyAction(s, { type: 'answer', id: doc.id, choice: 0 })).toBe(true);
    expect(s.cash).toBeCloseTo(cash + amount);
    expect(founderVote(s)).toBeCloseTo(pre / (pre + amount), 6);
    expect(s.equity.board.some((d) => d.kind === 'vc')).toBe(true);
    expect(s.equity.rounds).toContain('A');
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('lists in three steps, and the first close is 60-400% of the offer price', () => {
    const s = start();
    for (let m = 0; m < 12; m++) s.finance.ledgers.push(ledgerWith({ day: (m + 1) * 30, revenue: 40, material: 10, officePay: 2, factoryPay: 2 }));
    expect(ipoReady(s)).toBe(true);
    expect(applyAction(s, { type: 'ipo', big: true })).toBe(true);
    expect(s.equity.ipo?.stage).toBe('review');
    const doc = runUntilDoc(s, 'ipo', EQUITY.ipo.reviewDays + 2);
    expect(doc).toBeDefined();
    const shares = outstanding(s);
    expect(applyAction(s, { type: 'answer', id: doc!.id, choice: 1 })).toBe(true);
    expect(s.equity.listing).toBe('kosdaq');
    expect(outstanding(s)).toBeCloseTo(shares / (1 - EQUITY.ipo.sizes[1]), 6);
    const pop = s.equity.price / s.equity.offerPrice;
    expect(pop).toBeGreaterThanOrEqual(EQUITY.ipo.firstLow - 1e-9);
    expect(pop).toBeLessThanOrEqual(EQUITY.ipo.firstHigh + 1e-9);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('never dismisses a founder who holds half the votes', () => {
    const s = start();
    s.equity.confidence = 0;
    run(s, 200);
    expect(s.status).toBe('playing');
  });
  it('dismisses a minority founder once the board loses faith', () => {
    const s = listed(0.4);
    s.equity.confidence = 5;
    run(s, 40);
    expect(s.end?.reason).toBe('dismissed');
  });
  it('hands the company over when a raider wins the extraordinary meeting', () => {
    const s = listed(0.3);
    const raider: Holder = { id: 777, kind: 'raider', name: '테스트 파트너스', shares: outstanding(s) * 0.45, cost: 0, day: s.day, seat: false, deadline: -1, lockup: 0, rival: -1 };
    s.equity.holders.push(raider);
    s.equity.raid = { holder: 777, start: s.day, stage: 'egm', egm: s.day + 1, support: 0 };
    const v = egmVote(s);
    expect(v.raider).toBeGreaterThan(v.management);
    run(s, 3);
    expect(s.end?.reason).toBe('takeover');
  });
  it('keeps the company when the founder holds half the votes, whatever the raider owns', () => {
    const s = listed(0.5);
    const raider: Holder = { id: 778, kind: 'raider', name: '테스트 파트너스', shares: outstanding(s) * 0.5, cost: 0, day: s.day, seat: false, deadline: -1, lockup: 0, rival: -1 };
    s.equity.holders.push(raider);
    s.equity.raid = { holder: 778, start: s.day, stage: 'egm', egm: s.day + 1, support: 0 };
    const v = egmVote(s);
    expect(v.management).toBeGreaterThanOrEqual(v.raider);
    run(s, 3);
    expect(s.status).toBe('playing');
  });
  it('pays the dividend the shareholders approve', () => {
    const s = listed(0.6);
    for (let m = 0; m < 12; m++) s.finance.ledgers.push(ledgerWith({ day: s.day, revenue: 50, material: 20, net: 10 }));
    fund(s, 500);
    expect(applyAction(s, { type: 'payout', ratio: 0.3 })).toBe(true);
    const cash = s.cash;
    const result = holdAgm(s);
    expect(result.dividend).toBeCloseTo(netOf(trailing(s)) * 0.3, 6);
    expect(cash - s.cash).toBeCloseTo(result.dividend, 6);
    expect(result.items.length).toBeGreaterThan(1);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('lets venture investors sell down after the lockup, whatever day the company listed', () => {
    const s = listed(0.6);
    s.equity.listedDay = s.day - 7;
    const vc: Holder = { id: 880, kind: 'vc', name: '테스트벤처스', shares: outstanding(s) * 0.2, cost: 10, day: 0, seat: true, deadline: -1, lockup: s.day, rival: -1 };
    s.equity.holders.push(vc);
    run(s, 200);
    const left = s.equity.holders.find((h) => h.id === 880);
    expect(left ? left.shares : 0).toBeLessThan(outstanding(s) * 0.2);
  });
  it('buys back and cancels shares, which lifts the founder', () => {
    const s = listed(0.6);
    fund(s, 2000);
    const before = founderVote(s);
    expect(applyAction(s, { type: 'buyback', share: 0.03 })).toBe(true);
    expect(founderVote(s)).toBeGreaterThan(before);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
});

describe('earnings', () => {
  it('adds up all three months of a quarter', () => {
    const s = start();
    run(s, 92);
    const q = s.earnings.quarters[0];
    const months = s.finance.ledgers.slice(0, 3).reduce((sum, l) => sum + l.revenue, 0);
    expect(q.revenue).toBeCloseTo(months, 6);
  });
  it('beating the consensus lifts the price and missing it drops it', () => {
    const s = listed();
    const quarter = (consRev: number, consOp: number): Quarter => ({ n: 0, day: s.day, revenue: 100, op: 10, net: 7, consRev, consOp, reaction: 0, released: false });
    const beat = quarter(80, 6);
    let price = s.equity.price;
    release(s, beat);
    expect(beat.reaction).toBeGreaterThan(0);
    expect(s.equity.price).toBeGreaterThan(price);
    const miss = quarter(130, 16);
    price = s.equity.price;
    release(s, miss);
    expect(miss.reaction).toBeLessThan(0);
    expect(s.equity.price).toBeLessThan(price);
  });
  it('asks for a business plan in December, and bold guidance lifts the price at once', () => {
    const pick = (choice: number) => {
      const s = listed();
      const doc = runUntilDoc(s, 'plan', 360)!;
      expect(doc).toBeDefined();
      const price = s.equity.price;
      applyAction(s, { type: 'answer', id: doc.id, choice });
      expect(s.earnings.plans.length).toBe(1);
      return s.equity.price / price;
    };
    expect(pick(3)).toBeGreaterThan(pick(0));
  });
});

describe('the in-tray', () => {
  const proposal = (s: GameState, over: Partial<Proposal> = {}): Proposal => ({ id: 999, role: 'global', day: s.day, expires: s.day + 30, title: '미국 현장 조사', body: '', effect: '', cost: 3, action: { type: 'informant', country: USA, level: 2 }, ...over });
  it('runs the action of an approved proposal', () => {
    const s = start();
    s.inbox.push(proposal(s));
    expect(applyAction(s, { type: 'approve', id: 999 })).toBe(true);
    expect(s.informants.map((a) => a.country)).toEqual([USA]);
    expect(s.inbox).toHaveLength(0);
  });
  it('drops a proposal that can no longer be done, and says so', () => {
    const s = start();
    s.inbox.push(proposal(s, { action: { type: 'informant', country: KOR, level: 2 } }));
    expect(applyAction(s, { type: 'approve', id: 999 })).toBe(false);
    expect(s.inbox).toHaveLength(0);
    expect(s.feed.some((f) => f.t === 'toast')).toBe(true);
  });
  it('borrows the shortfall when an approved proposal costs more than the cash at hand', () => {
    const s = start();
    const drop = s.cash - 5;
    s.cash -= drop;
    s.finance.capital -= drop;
    s.inbox.push(proposal(s, { cost: 25, action: { type: 'build', kind: 'lab', country: KOR } }));
    expect(applyAction(s, { type: 'approve', id: 999 })).toBe(true);
    expect(s.sites.some((x) => x.kind === 'lab')).toBe(true);
    expect(s.finance.debt).toBeGreaterThan(0);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('proposes a plant expansion on a facility loan when the line runs short and cash is thin', () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'ops')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
    const site = s.sites[0];
    site.flow = site.cap * 1000 * 1.5;
    s.finance.ledgers = Array.from({ length: 12 }, () => ledgerWith({ revenue: 10, cashOp: 1 }));
    const drop = s.cash - 30;
    s.cash -= drop;
    s.finance.capital -= drop;
    const debt = creditLine(s) - 5;
    s.finance.debt = debt;
    s.finance.capital -= debt;
    s.nextProposal.ops = 0;
    stepProposals(s);
    const p = s.inbox.find((x) => x.action.type === 'expand');
    expect(p).toBeDefined();
    expect(applyAction(s, { type: 'approve', id: p!.id })).toBe(true);
    expect(site.adding).toBeGreaterThan(0);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('holds back growth proposals while the plants cannot keep up', () => {
    const s = start();
    for (const role of ['global', 'marketing'] as const) s.people.execs.push({ ...s.people.candidates.find((c) => c.role === role)!, skill: 0.9, since: 0, morale: 0.7, options: 0, strike: 0 });
    s.countries[USA].intel = { level: 3, day: 0, est: s.countries[USA].prefs.map(() => 0.9) };
    s.sites[0].flow = s.sites[0].cap * 1000 * 1.4;
    s.countries[KOR].i += 3e6;
    s.countries[KOR].h -= 3e6;
    s.countries[KOR].last.revenue = 20;
    for (let i = 0; i < 12; i++) {
      s.nextProposal.global = 0;
      s.nextProposal.marketing = 0;
      s.inbox.length = 0;
      stepProposals(s);
      expect(s.inbox.some((x) => ['enter', 'ad', 'campaign'].includes(x.action.type))).toBe(false);
    }
  });
  const shortHome = () => {
    const s = start();
    for (const role of ['global', 'marketing'] as const) s.people.execs.push({ ...s.people.candidates.find((c) => c.role === role)!, skill: 0.9, since: 0, morale: 0.7, options: 0, strike: 0 });
    s.sites[0].flow = s.sites[0].cap * 1000 * 1.4;
    s.countries[KOR].i += 3e6;
    s.countries[KOR].h -= 3e6;
    s.countries[KOR].last.revenue = 20;
    const seen = new Set<string>();
    const draw = () => {
      for (let i = 0; i < 12; i++) {
        s.nextProposal.global = 0;
        s.nextProposal.marketing = 0;
        s.inbox.length = 0;
        stepProposals(s);
        for (const p of s.inbox) seen.add(p.action.type);
      }
      return seen;
    };
    return { s, draw };
  };
  it('keeps sending informants while the plants cannot keep up', () => {
    const { draw } = shortHome();
    expect(draw().has('informant')).toBe(true);
  });
  it('grows again once enough new capacity is being built', () => {
    const { s, draw } = shortHome();
    s.sites[0].adding = s.sites[0].cap;
    s.sites[0].addOn = s.day + 120;
    const seen = draw();
    expect(['enter', 'ad', 'campaign'].some((t) => seen.has(t))).toBe(true);
  });
  /** A profitable head office flat out and already adding a line, a sales company in America taking a lot. */
  const flatOut = () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'ops')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
    s.finance.ledgers = Array.from({ length: 12 }, () => ledgerWith({ revenue: 10, cashOp: 1 }));
    branch(s, USA);
    const home = s.sites[0];
    home.flow = home.cap * 1000 * 1.5;
    home.adding = 5;
    home.addOn = s.day + 100;
    s.ops.contract = 0.6;
    s.countries[USA].fill = 0.4;
    s.countries[USA].i += 2e5;
    s.countries[USA].h -= 2e5;
    s.countries[USA].last.kg = 2e5;
    const drop = s.cash - 10;
    s.cash -= drop;
    s.finance.capital -= drop;
    s.nextProposal.ops = 0;
    stepProposals(s);
    return s;
  };
  it('proposes a local plant for a big export market, borrowing what the cash does not cover', () => {
    const s = flatOut();
    const p = s.inbox.find((x) => x.action.type === 'build');
    expect(p?.action).toEqual({ type: 'build', kind: 'factory', country: USA });
    expect(applyAction(s, { type: 'approve', id: p!.id })).toBe(true);
    expect(s.sites.some((x) => x.kind === 'factory' && x.country === USA)).toBe(true);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('does not ask for more days of stock while the plants are flat out', () => {
    const s = flatOut();
    expect(s.inbox.some((x) => x.action.type === 'target')).toBe(false);
  });
  it('quotes the rate after the loan on a borrowing draft, not the base rate', () => {
    const s = start();
    // The finance head drafts loans only while the treasury is not running the cash itself.
    setTreasury(s, 'off');
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'finance')!, skill: 0.6, since: 0, morale: 0.7, options: 0, strike: 0 });
    const drop = s.cash - 2;
    s.cash -= drop;
    s.finance.capital -= drop;
    s.nextProposal.finance = 0;
    stepProposals(s);
    const p = s.inbox.find((x) => x.action.type === 'borrow');
    expect(p).toBeDefined();
    const amount = p!.action.type === 'borrow' ? p!.action.amount : 0;
    expect(rateWith(s, 0)).toBeCloseTo(interestRate(s), 10);
    expect(rateWith(s, amount)).toBeGreaterThan(FINANCE.rateBase + 0.005);
    expect(p!.effect).toContain(`${(rateWith(s, amount) * 100).toFixed(1)}%`);
  });
  it('keeps half a year of losses covered after paying for a plant', () => {
    const propose = (cashOp: number) => {
      const s = start();
      s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'ops')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
      s.sites[0].flow = s.sites[0].cap * 1000 * 1.5;
      s.ops.contract = 0.6;
      s.finance.ledgers = [0, 1, 2].map(() => ledgerWith({ cashOp }));
      const drop = s.cash - (expandCost(s, KOR) + 20);
      s.cash -= drop;
      s.finance.capital -= drop;
      s.nextProposal.ops = 0;
      stepProposals(s);
      return s.inbox.some((x) => x.action.type === 'expand');
    };
    expect(propose(2)).toBe(true);
    expect(propose(-15)).toBe(false);
  });
  it('does not borrow for a plant past four years of cash flow', () => {
    const propose = (debt: number) => {
      const s = start();
      s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'ops')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
      s.sites[0].flow = s.sites[0].cap * 1000 * 1.5;
      s.ops.contract = 0.6;
      s.finance.ledgers = Array.from({ length: 12 }, () => ledgerWith({ revenue: 10, cashOp: 1 }));
      s.sites[0].value = 2000;
      const drop = s.cash - 5;
      s.cash -= drop;
      s.finance.capital -= drop;
      s.finance.debt = debt;
      s.finance.capital -= debt;
      s.nextProposal.ops = 0;
      stepProposals(s);
      expect(canBorrow(s)).toBeGreaterThan(100);
      return s.inbox.some((x) => x.action.type === 'expand');
    };
    expect(propose(0)).toBe(true);
    expect(propose(FINANCE.maxLeverage * 120 - 20)).toBe(false);
  });
  it('lends against a new plant only while cash flow can carry the debt', () => {
    const s = start();
    s.finance.ledgers = Array.from({ length: 12 }, () => ledgerWith({ revenue: 10 }));
    expect(plantFinancing(s, 100)).toBeCloseTo(canBorrow(s) + FINANCE.facilityShare * 100, 6);
    s.finance.debt = 450;
    expect(plantFinancing(s, 100)).toBeCloseTo(canBorrow(s), 6);
    s.finance.debt = 0;
    s.finance.ledgers = Array.from({ length: 12 }, () => ledgerWith({ revenue: 1, overhead: 2 }));
    expect(plantFinancing(s, 100)).toBeCloseTo(canBorrow(s), 6);
  });
  it('builds near a big export market before adding to the home plant again', () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'ops')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
    branch(s, USA);
    s.sites[0].flow = s.sites[0].cap * 1000 * 1.5;
    s.ops.contract = 0.6;
    s.countries[USA].last.kg = 2e5;
    s.nextProposal.ops = 0;
    stepProposals(s);
    expect(s.inbox.find((x) => x.role === 'ops')?.action).toEqual({ type: 'build', kind: 'factory', country: USA });
  });
  it('turns a proven importer market into a sales company before opening new ones', () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'global')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
    fund(s, 500);
    for (const c of s.countries) c.intel = { level: 3, day: 0, est: [...c.prefs] };
    expect(applyAction(s, { type: 'enter', country: USA, mode: 'importer' })).toBe(true);
    s.countries[USA].modeDay = s.day - 200;
    s.countries[USA].last.revenue = 0.5;
    s.nextProposal.global = 0;
    stepProposals(s);
    expect(s.inbox.find((x) => x.role === 'global')?.action).toEqual({ type: 'enter', country: USA, mode: 'branch' });
  });
  it('sets up a sales company in a big importer market before more reports, even while the plants are short', () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'global')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
    fund(s, 500);
    s.countries[USA].intel = { level: 3, day: 0, est: [...s.countries[USA].prefs] };
    expect(applyAction(s, { type: 'enter', country: USA, mode: 'importer' })).toBe(true);
    s.countries[USA].modeDay = s.day - 200;
    s.countries[USA].last.revenue = 3;
    s.countries[USA].last.kg = 1e5;
    s.sites[0].flow = s.sites[0].cap * 1000 * 1.5;
    s.nextProposal.global = 0;
    stepProposals(s);
    expect(s.inbox.find((x) => x.role === 'global')?.action).toEqual({ type: 'enter', country: USA, mode: 'branch' });
  });
  it('does not draft a memo to repay pocket change', () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'finance')!, skill: 0.6, since: 0, morale: 0.7, options: 0, strike: 0 });
    fund(s, 300);
    s.finance.debt = 0.3;
    s.finance.capital -= 0.3;
    s.nextProposal.finance = 0;
    stepProposals(s);
    expect(s.inbox.some((x) => x.action.type === 'repay')).toBe(false);
  });
  it('brings one expansion programme for every plant running hot', () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'ops')!, skill: 0.95, since: 0, morale: 0.7, options: 0, strike: 0 });
    s.finance.ledgers = Array.from({ length: 12 }, () => ledgerWith({ revenue: 10, cashOp: 1 }));
    branch(s, USA);
    branch(s, DEU);
    for (const k of [USA, DEU]) {
      s.sites.push(makeSite('factory', k, 0, 5, 50));
      s.finance.capital += 50;
    }
    for (const site of s.sites) if (site.kind === 'factory') site.flow = site.cap * 1000 * 1.5;
    s.ops.contract = 0.6;
    s.nextProposal.ops = 0;
    stepProposals(s);
    const p = s.inbox.find((x) => x.role === 'ops');
    expect(p?.action.type).toBe('expandAll');
    expect(p?.action.type === 'expandAll' ? [...p.action.countries].sort() : []).toEqual([KOR, USA, DEU].sort());
    expect(applyAction(s, { type: 'approve', id: p!.id })).toBe(true);
    expect(s.sites.filter((x) => x.kind === 'factory' && x.adding).length).toBe(3);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('lets proposals expire', () => {
    const s = start();
    s.inbox.push(proposal(s, { expires: s.day + 1 }));
    run(s, 2);
    expect(s.inbox.find((p) => p.id === 999)).toBeUndefined();
  });
  it('fills with proposals once executives are hired', () => {
    const s = start();
    for (const role of EXEC_ROLES) {
      const c = s.people.candidates.find((x) => x.role === role)!;
      c.picky = 0;
      fund(s, 20);
      applyAction(s, { type: 'hire', candidate: c.id });
    }
    let seen = 0;
    for (let i = 0; i < 150; i++) {
      stepDay(s);
      seen = Math.max(seen, s.inbox.length);
    }
    expect(seen).toBeGreaterThanOrEqual(2);
  });
  it('always takes the free answer, even on an overdraft', () => {
    const s = start();
    const doc = pushDoc(s, 'incident', { factory: KOR, type: 0 });
    s.cash = -5;
    const options = DOCS.incident.options(s, doc);
    expect(applyAction(s, { type: 'answer', id: doc.id, choice: 0 })).toBe(false);
    expect(applyAction(s, { type: 'answer', id: doc.id, choice: options.length - 1 })).toBe(true);
    expect(s.desk).toHaveLength(0);
  });
  it('only brings a random paper when its condition holds', () => {
    const s = start();
    for (let i = 0; i < 40; i++) {
      s.nextDecisionDay = s.day;
      s.desk.length = 0;
      s.docsSeen = s.docsSeen.filter((k) => k !== 'collab');
      run(s, 1);
      expect(s.desk.some((d) => d.kind === 'collab')).toBe(false);
    }
  });
  it('can show and answer every kind of document', () => {
    const SAMPLE: Record<string, Record<string, number | string>> = {
      incident: { factory: KOR, type: 1 },
      wage: { demand: 5 },
      poach: { role: 'ops', rival: 0 },
      termsheet: { round: 'A', investor: '테스트벤처스', amount: 30, pre: 120, seat: 1, haggled: 0 },
      redeem: { holder: 555 },
      plan: { revenue: 300, op: 30 },
      ipo: { demand: 500, price: 9000 },
      raid: { holder: 556 },
      egm: { holder: 556 },
      pricewar: { country: KOR, rival: 0 },
    };
    for (const kind of Object.keys(DOCS)) {
      const s = listed(0.55);
      s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'ops')!, since: 0, morale: 0.5, options: 0, strike: 0 });
      s.equity.holders.push({ id: 555, kind: 'vc', name: '테스트벤처스', shares: 10, cost: 20, day: 0, seat: true, deadline: 0, lockup: 0, rival: -1 });
      s.equity.holders.push({ id: 556, kind: 'raider', name: '테스트 파트너스', shares: 30, cost: 0, day: 0, seat: false, deadline: -1, lockup: 0, rival: -1 });
      s.equity.raid = { holder: 556, start: s.day, stage: 'buying', egm: -1, support: 0 };
      s.equity.ipo = { stage: 'book', start: 0, ready: s.day, big: true };
      fund(s, 10000);
      const doc = pushDoc(s, kind, SAMPLE[kind] ?? {});
      const def = DOCS[kind];
      expect(def.title(s, doc).length, kind).toBeGreaterThan(0);
      expect(def.body(s, doc).length, kind).toBeGreaterThan(0);
      const options = def.options(s, doc);
      expect(options.length, kind).toBeGreaterThan(0);
      expect(applyAction(s, { type: 'answer', id: doc.id, choice: options.length - 1 }), kind).toBe(true);
      expect(s.desk.some((d) => d.id === doc.id), kind).toBe(false);
      expect(checkBooks(s), kind).toBeLessThan(1e-6);
    }
  });
});

describe('rivals', () => {
  it('follow us into the regions where we grow', () => {
    const s = start();
    const west = regionRival(s, 'westeu');
    const africa = regionRival(s, 'africa');
    branch(s, DEU);
    const c = s.countries[DEU];
    c.i = 2e7;
    c.h -= 2e7;
    run(s, 360);
    expect(regionRival(s, 'westeu') - west).toBeGreaterThan(regionRival(s, 'africa') - africa);
  });
  it('can be bought: the rival is gone and its customers and a factory come over', () => {
    const s = start();
    run(s, 360);
    fund(s, 1e5);
    const r = s.rivals.find((x) => x.style === 'global')!;
    const sites = s.sites.length;
    expect(applyAction(s, { type: 'buyRival', rival: r.id })).toBe(true);
    expect(r.acquired).toBe(true);
    expect(Object.values(r.presence).every((v) => v === 0)).toBe(true);
    expect(s.sites.length).toBe(sites + 1);
    expect(applyAction(s, { type: 'buyRival', rival: r.id })).toBe(false);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
});

describe('the race for first place in kimchi sales', () => {
  /** Puts our sales at a pace of `yearly` 억 by filling the last three months' books. */
  const pace = (s: GameState, yearly: number) => {
    s.finance.ledgers = [0, 1, 2].map((m) => ({ ...emptyLedger(s.day - 60 + m * 30), revenue: yearly / 12 }));
  };
  const top = (s: GameState) => raceBoard(s).find((x) => x.id >= 0)!.pace;

  it('ranks us among the rivals by kimchi sales', () => {
    const s = start();
    run(s, 360);
    pace(s, top(s) * 1.5);
    const board = raceBoard(s);
    expect(board[0].id).toBe(-1);
    expect(raceRatio(s, board)).toBeCloseTo(1.5, 5);
    expect(board.every((x, i) => i === 0 || board[i - 1].pace >= x.pace)).toBe(true);
  });
  it('makes the rivals push harder the further we lead, and coast while they are far ahead', () => {
    const s = start();
    run(s, 360);
    pace(s, top(s) * 2);
    const ahead = racePush(s);
    pace(s, top(s) * 0.4);
    const behind = racePush(s);
    expect(ahead).toBeGreaterThan(1.5);
    expect(behind).toBeLessThan(0.6);
  });
  it('lets us lead a little more as the goal comes near', () => {
    const s = start();
    run(s, 360);
    // Seen at the same point of the rivals' swing, so only the progress differs.
    s.race!.phase = 0;
    s.day = 0;
    const early = raceTarget(s);
    s.totals.active = GOAL.countries;
    s.totals.i = GOAL.customers;
    s.finance.ledgers = Array.from({ length: 12 }, (_, m) => ({ ...emptyLedger(m * 30), revenue: GOAL.revenue / 12 }));
    const late = raceTarget(s);
    expect(late).toBeGreaterThan(early * 1.15);
    expect(late).toBeLessThan(early * 1.5);
  });
  it('announces taking and losing first place once, and not on a near tie', () => {
    const s = start();
    run(s, 120);
    pace(s, top(s) * 0.5);
    stepRace(s);
    const rank = s.race!.rank;
    expect(rank).toBeGreaterThan(1);
    s.feed.length = 0;
    pace(s, top(s) * 1.01);
    stepRace(s);
    expect(s.race!.rank).not.toBe(1);
    pace(s, top(s) * 1.2);
    stepRace(s);
    expect(s.race!.rank).toBe(1);
    expect(s.race!.firsts).toBe(1);
    expect(s.feed.some((e) => e.t === 'toast' && e.tone === 'good' && e.text.includes('1위'))).toBe(true);
    stepRace(s);
    expect(s.race!.firsts).toBe(1);
    pace(s, top(s) * 0.7);
    stepRace(s);
    expect(s.race!.losses).toBe(1);
    expect(s.feed.some((e) => e.t === 'toast' && e.tone === 'bad')).toBe(true);
  });
  it('picks up a game saved before the race existed', () => {
    const s = start();
    delete s.race;
    run(s, 120);
    expect(s.race).toBeDefined();
    expect(Number.isFinite(s.race!.push)).toBe(true);
  });
  it('keeps a good game close, with first place changing hands, and ends it a little ahead', () => {
    const s = playBotState({ seed: 77 }, 360 * 8);
    expect(s.end?.won).toBe(true);
    expect(s.race!.firsts + s.race!.losses).toBeGreaterThanOrEqual(2);
    const ratio = raceRatio(s);
    expect(ratio).toBeGreaterThan(1);
    expect(ratio).toBeLessThan(2);
  }, 120000);
});

describe('rivals holding our shares', () => {
  it('stop raiding once we buy them, and their stake votes with us', () => {
    const s = listed(0.45);
    fund(s, 1e6);
    const r = s.rivals.find((x) => x.style === 'global')!;
    s.equity.holders.push({ id: 881, kind: 'rival', name: r.name, shares: outstanding(s) * 0.2, cost: 0, day: s.day, seat: false, deadline: -1, lockup: 0, rival: r.id });
    s.equity.raid = { holder: 881, start: s.day, stage: 'buying', egm: -1, support: 0 };
    expect(applyAction(s, { type: 'buyRival', rival: r.id })).toBe(true);
    expect(s.equity.raid).toBeNull();
    expect(founderVote(s)).toBeCloseTo(0.65, 6);
  });
});

describe('labs and factories', () => {
  it('a laboratory takes time to build and then makes research points every day', () => {
    const s = start();
    fund(s, 300);
    expect(labsMonthly(s)).toBe(0);
    expect(applyAction(s, { type: 'build', kind: 'lab', country: KOR })).toBe(true);
    run(s, SITES.labDays - 1);
    expect(labsMonthly(s)).toBe(0);
    run(s, 1);
    expect(labsMonthly(s)).toBeGreaterThan(1);
    const before = s.rpFrom.labs;
    run(s, 30);
    expect(s.rpFrom.labs - before).toBeCloseTo(labsMonthly(s), 1);
    s.done.labnet = true;
    expect(labsMonthly(s)).toBeCloseTo((s.rpFrom.labs - before) * 1.6, 1);
  });
  it('needs a local company before a foreign factory, and it takes time to pour concrete', () => {
    const s = start();
    fund(s, 900);
    s.countries[USA].intel = { level: 1, day: 0, est: s.countries[USA].prefs };
    expect(applyAction(s, { type: 'build', kind: 'factory', country: USA })).toBe(false);
    applyAction(s, { type: 'enter', country: USA, mode: 'branch' });
    expect(applyAction(s, { type: 'build', kind: 'factory', country: USA })).toBe(true);
    expect(s.sites.find((x) => x.country === USA)!.readyOn).toBe(s.day + SITES.factoryDays);
  });
  it('adds capacity by expansion, at home too, without stopping the line', () => {
    const s = start();
    const cap = s.sites[0].cap;
    expect(applyAction(s, { type: 'expand', country: KOR })).toBe(true);
    expect(s.sites[0].cap).toBe(cap);
    run(s, 2);
    expect(s.countries[KOR].fill).toBeGreaterThan(0.9);
    run(s, SITES.expandDays);
    expect(s.sites[0].cap).toBeGreaterThan(cap);
  });
});

describe('main rules', () => {
  it('replays identically from the same seed', () => {
    const a = start();
    const b = start();
    for (let i = 0; i < 300; i++) {
      stepDay(a);
      stepDay(b);
    }
    const snapshot = (s: GameState) => JSON.stringify({ ...s, feed: [] });
    expect(snapshot(a)).toBe(snapshot(b));
  });
  it('survives a save and load in the middle of a listing and a raid', () => {
    const a = listed(0.45);
    branch(a, USA);
    a.equity.ipo = { stage: 'review', start: a.day, ready: a.day + 40, big: false };
    a.equity.holders.push({ id: 900, kind: 'raider', name: '테스트 파트너스', shares: outstanding(a) * 0.06, cost: 0, day: a.day, seat: false, deadline: -1, lockup: 0, rival: -1 });
    a.equity.raid = { holder: 900, start: a.day, stage: 'buying', egm: -1, support: 0 };
    for (let i = 0; i < 60; i++) stepDay(a);
    a.feed.length = 0;
    const b: GameState = JSON.parse(JSON.stringify(a));
    for (let i = 0; i < 150; i++) {
      stepDay(a);
      stepDay(b);
    }
    expect(JSON.stringify({ ...a, feed: [] })).toBe(JSON.stringify({ ...b, feed: [] }));
  });
  it('wins by revenue, reach and customers together, and play can go on', () => {
    const s = start();
    expect(goalProgress(s).revenue).toBe(0);
    for (let i = 0; i < 12; i++) s.finance.ledgers.push(ledgerWith({ revenue: 40000 }));
    for (let k = 0; k < 70; k++) if (k !== KOR) s.countries[k].mode = 'importer';
    s.countries[id('CHN')].i = 7e8;
    s.countries[id('CHN')].h = 0;
    s.day = 29;
    s.countries[id('CHN')].lineup = ['baechu'];
    s.countries[id('CHN')].mode = 'branch';
    s.countries[id('CHN')].channels = ['mart'];
    stepDay(s);
    expect(s.end?.reason).toBe('goal');
    expect(s.end?.won).toBe(true);
    keepGoing(s);
    expect(s.status).toBe('playing');
    stepDay(s);
    expect(s.status).toBe('playing');
  });
});

describe('korean particles', () => {
  it('picks the right form after a final consonant', () => {
    expect(josa('백김치', '이', '가')).toBe('백김치가');
    expect(josa('한포기식품', '이', '가')).toBe('한포기식품이');
    expect(ro('미국')).toBe('미국으로');
  });
});

describe('a unified Korea', () => {
  it('is one country from Pyongyang to Busan, bordering China and Russia', () => {
    expect(countryIndex.has('PRK')).toBe(false);
    expect(COUNTRIES[KOR].name).toBe('통일 한국');
    expect(COUNTRIES[KOR].pop).toBeGreaterThan(7.5e7);
    expect(COUNTRIES[KOR].neighbors.map((k) => COUNTRIES[k].id).sort()).toEqual(['CHN', 'RUS']);
    for (const c of COUNTRIES) for (const k of [...c.neighbors, ...c.near]) expect(COUNTRIES[k], c.id).toBeDefined();
  });
  it('has one id on the map for the whole peninsula, and every country still has land', () => {
    const data = new Uint8Array(readFileSync('public/map/ids.bin'));
    const ids = new Uint8Array(MAP_W * MAP_H);
    let o = 0;
    let i = 4;
    while (i < data.length) {
      const value = data[i++];
      let length = 0;
      let shift = 0;
      while (true) {
        const b = data[i++];
        length |= (b & 127) << shift;
        if (b < 128) break;
        shift += 7;
      }
      ids.fill(value, o, o + length);
      o += length;
    }
    expect(o).toBe(MAP_W * MAP_H);
    const at = (lon: number, lat: number) => ids[Math.floor(latToY(lat)) * MAP_W + Math.floor(lonToX(lon))];
    expect(at(125.75, 39.03), 'Pyongyang').toBe(KOR + 1);
    expect(at(126.98, 37.57), 'Seoul').toBe(KOR + 1);
    expect(at(129.08, 35.2), 'Busan').toBe(KOR + 1);
    expect(at(116.4, 39.9), 'Beijing').toBe(id('CHN') + 1);
    const seen = new Set(ids);
    for (let k = 0; k < COUNTRIES.length; k++) expect(seen.has(k + 1), COUNTRIES[k].id).toBe(true);
    for (const v of seen) if (v > 0 && v < 255) expect(COUNTRIES[v - 1], String(v)).toBeDefined();
  });
  it('starts the company there, with the whole peninsula as its home market', () => {
    const s = start();
    expect(s.startCountry).toBe(KOR);
    expect(s.countries[KOR].h + s.countries[KOR].i + s.countries[KOR].d).toBeCloseTo(COUNTRIES[KOR].pop, 0);
  });
});

describe('research points and coins', () => {
  it('starts with a few points in hand and a pile of coins in the home town', () => {
    const s = start();
    expect(s.rp).toBe(RESEARCH.start);
    expect(s.coins.map((c) => [c.kind, c.value])).toEqual([['sales', RESEARCH.seedCoins.reduce((a, b) => a + b, 0)]]);
    for (const c of s.coins) {
      expect(c.country).toBe(KOR);
      // Inside the circle that fits in the country, so never in the sea.
      const [u, v, r] = COUNTRIES[KOR].label;
      expect(Math.hypot((c.u - u) * MAP_W, (c.v - v) * MAP_H)).toBeLessThan(r);
    }
    expect(coinsWaiting(s)).toBe(RESEARCH.seedCoins.reduce((a, b) => a + b, 0));
  });
  it('picks up one coin or all of them, and the points land whole', () => {
    const s = start();
    addCoin(s, JPN, 2, 'report');
    const first = s.coins[0];
    expect(applyAction(s, { type: 'collect', coin: first.id })).toBe(true);
    expect(s.rp).toBe(RESEARCH.start + first.value);
    expect(applyAction(s, { type: 'collect', coin: first.id })).toBe(false);
    expect(applyAction(s, { type: 'collectAll' })).toBe(true);
    expect(s.rp).toBe(RESEARCH.start + RESEARCH.seedCoins.reduce((a, b) => a + b, 0) + 2);
    expect(s.coins).toHaveLength(0);
    expect(applyAction(s, { type: 'collectAll' })).toBe(false);
    expect(s.rpEarned).toBe(s.rp);
  });
  it('drops coins faster the more countries buy and the more people there are', () => {
    const s = start();
    const small = coinRate(s);
    s.totals.active = 30;
    s.totals.i = 1e8;
    expect(coinRate(s)).toBeGreaterThan(small * 2.5);
  });
  it('drops them where people buy, one pile to a country', () => {
    const s = start();
    applyAction(s, { type: 'collectAll' });
    run(s, 60);
    const piles = s.coins.filter((c) => c.kind === 'sales');
    expect(piles).toHaveLength(1);
    expect(piles[0].country).toBe(KOR);
    expect(piles[0].value).toBeGreaterThanOrEqual(3);
  });
  it('stops piling up when nobody collects', () => {
    const s = start();
    for (let k = 0; k < 40; k++) if (k !== KOR) Object.assign(s.countries[k], { mode: 'importer', i: 5e5, lineup: ['baechu'] });
    run(s, 500);
    for (const c of s.coins.filter((x) => x.kind === 'sales')) expect(c.value).toBeLessThanOrEqual(RESEARCH.stackCap);
    expect(s.coins.filter((x) => x.kind === 'sales').length).toBeLessThanOrEqual(RESEARCH.maxCoins);
    expect(s.coinAcc).toBeLessThanOrEqual(1);
  });
  it('leaves a coin for a report, for the first export and for a market that grows big', () => {
    const s = start();
    applyAction(s, { type: 'collectAll' });
    applyAction(s, { type: 'informant', country: JPN, level: 1 });
    run(s, 30);
    expect(s.coins.some((c) => c.kind === 'report' && c.country === JPN && c.value === RESEARCH.report[1])).toBe(true);
    applyAction(s, { type: 'enter', country: JPN, mode: 'importer' });
    expect(s.coins.some((c) => c.kind === 'gift' && c.country === JPN && c.value === RESEARCH.firsts.export)).toBe(true);
    s.countries[KOR].i = 2e6;
    run(s, 5);
    expect(s.coins.some((c) => c.kind === 'milestone' && c.country === KOR)).toBe(true);
    const n = s.coins.filter((c) => c.kind === 'milestone').length;
    run(s, 10);
    expect(s.coins.filter((c) => c.kind === 'milestone').length).toBe(n);
  });
  it('picks them up by itself once auto harvest is learnt', () => {
    const s = start();
    s.done.autoharvest = true;
    run(s, 1);
    expect(s.coins).toHaveLength(0);
    expect(s.rp).toBeGreaterThanOrEqual(RESEARCH.start + RESEARCH.seedCoins.reduce((a, b) => a + b, 0));
  });
  it('makes more of the same coins with customer data', () => {
    const s = start();
    applyAction(s, { type: 'collectAll' });
    addCoin(s, KOR, 4, 'sales');
    expect(coinsWaiting(s)).toBe(4);
    s.done.insight = true;
    expect(coinsWaiting(s)).toBeCloseTo(5, 6);
    // A report is worth what it is worth: customer data only improves what the shops teach us.
    addCoin(s, JPN, 2, 'report');
    expect(coinsWaiting(s)).toBeCloseTo(7, 6);
  });
});

describe('the skill tree', () => {
  it('learns a skill at once for points, and that opens what grows from it', () => {
    const s = start();
    s.rp = 60;
    expect(canLearn(s, 'p_chonggak')).toBe(false);
    expect(skillBlock(s, 'p_chonggak')).toContain('깍두기');
    const cost = skillCost(s, 'p_kkakdugi');
    expect(applyAction(s, { type: 'skill', id: 'p_kkakdugi' })).toBe(true);
    expect(s.rp).toBe(60 - cost);
    expect(hasProduct(s, 'kkakdugi')).toBe(true);
    expect(applyAction(s, { type: 'skill', id: 'p_kkakdugi' })).toBe(false);
    expect(canLearn(s, 'p_chonggak')).toBe(true);
    expect(applyAction(s, { type: 'skill', id: 'nothing' })).toBe(false);
  });
  it('gets a point dearer along a branch with every skill learnt in it, and no dearer elsewhere', () => {
    const s = start();
    s.rp = 60;
    const baek = skillCost(s, 'p_baek');
    const label = skillCost(s, 'label');
    applyAction(s, { type: 'skill', id: 'p_kkakdugi' });
    expect(skillCost(s, 'p_baek')).toBe(baek + RESEARCH.crowd);
    expect(skillCost(s, 'label')).toBe(label);
  });
  it('needs the points, and the fee for a contract', () => {
    const s = start();
    s.rp = 0;
    expect(applyAction(s, { type: 'skill', id: 'label' })).toBe(false);
    expect(skillBlock(s, 'label')).toContain('모자라요');
    s.rp = 60;
    fund(s, 1 - s.cash);
    expect(skillBlock(s, 'creator')).toContain('계약금');
    fund(s, 100);
    const cash = s.cash;
    expect(applyAction(s, { type: 'skill', id: 'creator' })).toBe(true);
    expect(cash - s.cash).toBeCloseTo(SKILL.creator.fee!);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('a signed star is known at once where we sell, and a little where we do not yet', () => {
    const s = start();
    fund(s, 500);
    s.rp = 200;
    const home = s.countries[KOR].brand;
    const japan = s.countries[JPN].brand;
    const america = s.countries[USA].brand;
    applyAction(s, { type: 'skill', id: 'creator' });
    expect(s.countries[KOR].brand).toBeCloseTo(home + 0.03, 6);
    applyAction(s, { type: 'skill', id: 'idol' });
    expect(s.countries[KOR].brand).toBeCloseTo(home + 0.11, 6);
    expect(s.countries[JPN].brand).toBeGreaterThan(japan + 0.03);
    // North America is not where the idol group tours.
    expect(s.countries[USA].brand).toBeCloseTo(america + 0.03 * 0.4, 6);
  });
  it('changes the numbers each skill says it changes', () => {
    const s = start();
    fund(s, 2000);
    branch(s, USA);
    const check = (skill: string, read: () => number, better: 'less' | 'more') => {
      const before = read();
      s.done[skill] = true;
      if (better === 'less') expect(read(), skill).toBeLessThan(before);
      else expect(read(), skill).toBeGreaterThan(before);
    };
    check('scouts', () => informantLimit(s), 'more');
    check('analysts', () => informantLimit(s), 'more');
    check('k_master', () => lineupFee(s, USA), 'less');
    check('smart', () => buildDays(s, 'factory'), 'less');
    check('raider', () => rivalPrice(s, s.rivals[1]), 'less');
    check('watch', () => priceWarMul(s), 'more');
    check('holding', () => hqMonthly(s), 'less');
    check('fresh', () => unitCost(s, KOR, USA).freight, 'less');
    check('headhunt', () => hireFee(s, 2), 'less');
    check('chef', () => tasteScore(s, USA, 'baechu'), 'more');
    check('glocal', () => tasteScore(s, JPN, 'baechu'), 'more');
    check('athlete', () => brandDecay(s), 'less');
    check('ambassador', () => starPower(s), 'more');
    check('actor', () => campaignStar(s, 'drama'), 'more');
    check('labnet', () => labMonthly(s, KOR), 'more');
    check('security', () => spyTerms(s, 1, true).chance, 'more');
    check('double', () => spyTerms(s, 1, true).high, 'more');
  });
  it('lets the head of research propose a skill the points can buy', () => {
    const s = start();
    fund(s, 300);
    s.sites.push(makeSite('lab', KOR, 0, 0, 10));
    s.finance.capital += 10;
    s.rp = 40;
    const c = s.people.candidates.find((x) => x.role === 'rnd')!;
    s.people.execs.push({ ...c, since: 0, morale: 0.7, options: 0, strike: 0 });
    s.nextProposal.rnd = 0;
    stepProposals(s);
    const p = s.inbox.find((x) => x.role === 'rnd')!;
    expect(p.action.type).toBe('skill');
    expect(p.effect).toContain('연구 포인트');
    const before = Object.keys(s.done).length;
    expect(applyAction(s, { type: 'approve', id: p.id })).toBe(true);
    expect(Object.keys(s.done).length).toBe(before + 1);
  });
});

describe('industrial spies', () => {
  const armed = (seed = 42) => {
    const s = start({ seed });
    fund(s, 500);
    s.done.spy = true;
    return s;
  };
  it('cannot be sent before the skill is learnt, and only one at a time', () => {
    const s = start();
    fund(s, 500);
    expect(applyAction(s, { type: 'spy', rival: 1, deep: false })).toBe(false);
    expect(spyBlock(s, 1, false)).toContain('산업 스파이');
    s.done.spy = true;
    const cash = s.cash;
    expect(applyAction(s, { type: 'spy', rival: 1, deep: false })).toBe(true);
    expect(cash - s.cash).toBeCloseTo(spyTerms(s, 1, false).cost);
    expect(canSpy(s, 1, false)).toBe(false);
    expect(canSpy(s, 2, false)).toBe(false);
    s.done.double = true;
    expect(canSpy(s, 2, false)).toBe(true);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('shows honest odds: a deep job brings more and fails more, and all three ways it can end add up', () => {
    const s = armed();
    const light = spyTerms(s, 1, false);
    const deep = spyTerms(s, 1, true);
    expect(deep.high).toBeGreaterThan(light.high);
    expect(deep.chance).toBeLessThan(light.chance);
    expect(deep.caught).toBeGreaterThan(light.caught);
    for (const t of [light, deep]) expect(t.chance + t.caught).toBeLessThan(1);
    // Played a few hundred times, a light job comes home about as often as the card says.
    let home = 0;
    let caught = 0;
    let empty = 0;
    for (let seed = 0; seed < 300; seed++) {
      const g = armed(seed);
      sendSpy(g, 1, false);
      const rp = g.rp;
      const cash = g.cash;
      g.day = g.spies[0].done;
      stepSpies(g);
      expect(g.spies).toHaveLength(0);
      if (g.rp > rp) home++;
      else if (g.cash < cash) caught++;
      else empty++;
      expect(checkBooks(g)).toBeLessThan(1e-6);
    }
    expect(home / 300).toBeGreaterThan(light.chance - 0.08);
    expect(home / 300).toBeLessThan(light.chance + 0.08);
    expect(caught).toBeGreaterThan(0);
    expect(empty).toBeGreaterThan(caught);
  });
  it('brings secrets home as research points, empties the vault and puts the rival on its guard', () => {
    for (let seed = 0; seed < 40; seed++) {
      const s = armed(seed);
      const r = s.rivals[1];
      const vault = r.secrets;
      const odds = spyTerms(s, 1, true).chance;
      sendSpy(s, 1, true);
      const rp = s.rp;
      s.day = s.spies[0].done;
      stepSpies(s);
      if (s.rp <= rp) continue;
      const got = s.rp - rp;
      expect(got).toBeGreaterThanOrEqual(10);
      expect(got).toBeLessThanOrEqual(Math.ceil(vault));
      expect(r.secrets).toBeLessThan(vault - got + 1.5);
      expect(r.guard).toBeGreaterThan(0);
      expect(spyTerms(s, 1, true).chance).toBeLessThan(odds);
      expect(s.rpFrom.spies).toBe(got);
      return;
    }
    throw new Error('no spy came home in forty games');
  });
  it('costs a fine and the market its respect when a spy is caught', () => {
    for (let seed = 0; seed < 80; seed++) {
      const s = armed(seed);
      sendSpy(s, 1, true);
      const cash = s.cash;
      const mood = s.equity.sentiment;
      s.day = s.spies[0].done;
      stepSpies(s);
      if (s.cash >= cash) continue;
      expect(cash - s.cash).toBeGreaterThan(SPY.fine[0]);
      expect(s.equity.sentiment).toBeLessThan(mood);
      expect(s.feed.some((e) => e.t === 'moment' && e.id === 'spy_caught')).toBe(true);
      expect(checkBooks(s)).toBeLessThan(1e-6);
      return;
    }
    throw new Error('no spy was caught in eighty games');
  });
  it('never carries out more than the vault holds, and the vault fills up again slowly', () => {
    const s = armed();
    const r = s.rivals[1];
    r.secrets = 4;
    expect(spyTerms(s, 1, true).high).toBeLessThanOrEqual(4);
    r.secrets = 1;
    expect(spyBlock(s, 1, true)).toContain('기밀');
    run(s, 200);
    expect(r.secrets).toBeGreaterThan(5);
    expect(r.secrets).toBeLessThanOrEqual(vaultMax(r));
  });
  it('comes home with nothing to do when the rival is bought first', () => {
    const s = armed();
    sendSpy(s, 1, false);
    s.rivals[1].acquired = true;
    run(s, 2);
    expect(s.spies).toHaveLength(0);
  });
});

describe('good news and bad news', () => {
  /** A company abroad on three continents, with a year of books. */
  const abroad = () => {
    const s = start();
    fund(s, 5000);
    for (const k of [USA, DEU, JPN, IDN]) branch(s, k);
    applyAction(s, { type: 'enter', country: id('BRA'), mode: 'importer' });
    applyAction(s, { type: 'enter', country: id('SAU'), mode: 'importer' });
    run(s, 70);
    s.rp = 40;
    return s;
  };
  it('can show every card, and nearly all of them can happen to a company abroad', () => {
    const base = abroad();
    let fired = 0;
    for (const kind of EVENT_KINDS) {
      const s = structuredClone(base);
      const card = fireEvent(s, kind);
      if (!card) continue;
      fired++;
      const def = EVENTS[kind];
      expect(card.tone).toBe(def.tone);
      expect(def.title(s, card.data).length, kind).toBeGreaterThan(4);
      expect(def.title(s, card.data), kind).not.toContain('undefined');
      expect(def.body(s, card.data).length, kind).toBeGreaterThan(10);
      const lines = def.lines(s, card.data);
      expect(lines.length, kind).toBeGreaterThan(0);
      for (const l of lines) {
        expect(l.text, kind).not.toMatch(/undefined|NaN/);
        // Good news never reads as a loss, and the first line of bad news never as a gain.
        if (def.tone === 'good') expect(l.good, kind).toBe(true);
      }
      if (def.tone === 'bad') expect(lines[0].good, kind).toBe(false);
      expect(checkBooks(s), kind).toBeLessThan(1e-6);
      expect(s.feed.some((e) => e.t === 'event' && e.card.id === card.id), kind).toBe(true);
    }
    expect(fired).toBeGreaterThanOrEqual(EVENT_KINDS.length - 2);
    expect(EVENT_KINDS.filter((k) => EVENTS[k].tone === 'good').length).toBeGreaterThanOrEqual(10);
    expect(EVENT_KINDS.filter((k) => EVENTS[k].tone === 'bad').length).toBeGreaterThanOrEqual(10);
  });
  it('makes the first card of a game good news, and keeps cards a month or more apart', () => {
    const s = start();
    run(s, 400);
    expect(s.events.length).toBeGreaterThanOrEqual(4);
    expect(s.events[0].tone).toBe('good');
    for (let i = 1; i < s.events.length; i++) expect(s.events[i].day - s.events[i - 1].day).toBeGreaterThanOrEqual(30);
  });
  it('brings bad news more often the hotter the game is served', () => {
    const share = (difficulty: 0 | 2) => {
      let bad = 0;
      let all = 0;
      for (let seed = 0; seed < 6; seed++) {
        const s = start({ seed: 500 + seed, difficulty });
        run(s, 900);
        bad += s.events.filter((e) => e.tone === 'bad').length;
        all += s.events.length;
      }
      return bad / all;
    };
    expect(share(2)).toBeGreaterThan(share(0) + 0.12);
  });
  it('moves the numbers it says it moves', () => {
    const s = abroad();
    const raw = materialIndex(s, KOR);
    fireEvent(s, 'cabbage');
    expect(materialIndex(s, KOR)).toBeGreaterThan(raw * 1.2);
    s.ops.shock = 0;
    fireEvent(s, 'harvest');
    expect(materialIndex(s, KOR)).toBeLessThan(raw);
    const rate = interestRate(s);
    fireEvent(s, 'rate_hike');
    expect(interestRate(s)).toBeCloseTo(rate + 0.01, 6);
    const cash = s.cash;
    const card = fireEvent(s, 'voucher')!;
    expect(s.cash - cash).toBeCloseTo(Number(card.data.amount));
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('lets a security team stop a leak that would otherwise cost points', () => {
    const s = abroad();
    const rp = s.rp;
    expect(fireEvent(s, 'leak')).not.toBeNull();
    expect(s.rp).toBeLessThan(rp);
    s.done.security = true;
    s.events.length = 0;
    expect(fireEvent(s, 'leak')).toBeNull();
  });
});

describe('difficulty and the founder', () => {
  it('serves the same game with more money and points when mild, and less when hot', () => {
    const [mild, plain, hot] = ([0, 1, 2] as const).map((difficulty) => start({ difficulty }));
    expect(mild.cash - plain.cash).toBeCloseTo(DIFFICULTY[0].cash);
    expect(hot.cash - plain.cash).toBeCloseTo(DIFFICULTY[2].cash);
    for (const s of [mild, plain, hot]) expect(checkBooks(s)).toBeLessThan(1e-6);
    expect(gainRp(mild, 10, 'news')).toBe(13);
    expect(gainRp(plain, 10, 'news')).toBe(10);
    expect(gainRp(hot, 10, 'news')).toBe(8);
    expect(interestRate(hot)).toBeGreaterThan(interestRate(mild));
    expect(spyTerms(mild, 1, true).chance).toBeGreaterThan(spyTerms(hot, 1, true).chance);
  });
  it('lets rivals grow faster in a hot game', () => {
    const grow = (difficulty: 0 | 2) => {
      const s = start({ difficulty, seed: 9 });
      run(s, 360);
      return s.rivals.reduce((sum, r) => sum + Object.values(r.presence).reduce((a, b) => a + b, 0), 0);
    };
    expect(grow(2)).toBeGreaterThan(grow(0) * 1.2);
  });
  it('keeps the books balanced whatever the founder answers, from the first day', () => {
    for (let roots = 0; roots < 3; roots++)
      for (let money = 0; money < 3; money++)
        for (let plan = 0; plan < 3; plan++) {
          const s = start({ origin: { roots, money, plan } });
          const tag = `${roots}${money}${plan}`;
          expect(checkBooks(s), tag).toBeLessThan(1e-6);
          expect(people(s), tag).toBeCloseTo(TOTAL_POP, -1);
          run(s, 45);
          expect(checkBooks(s), tag).toBeLessThan(1e-6);
          expect(s.status, tag).toBe('playing');
        }
  });
  it('gives each answer what it says on the card', () => {
    const plain = start();
    expect(plain.origin).toBeNull();
    const lab = start({ origin: { roots: 2, money: 0, plan: 0 } });
    expect(lab.sites.some((x) => x.kind === 'lab' && x.readyOn <= 0)).toBe(true);
    expect(labsMonthly(lab)).toBeGreaterThan(0);
    expect(lab.sites.find((x) => x.kind === 'factory')!.cap).toBe(FOUNDING.factoryCap + 4);
    expect(lab.equity.confidence).toBe(82);
    const angel = start({ origin: { roots: 0, money: 1, plan: 1 } });
    expect(founderVote(angel)).toBeCloseTo(0.85, 6);
    expect(angel.cash - plain.cash).toBeGreaterThan(55);
    expect(informantLimit(angel)).toBe(informantLimit(plain) + 1);
    for (const iso of ['USA', 'JPN', 'CHN']) expect(angel.countries[id(iso)].intel?.level, iso).toBe(2);
    expect(angel.countries[KOR].d).toBe(plain.countries[KOR].d + 14000);
    const loan = start({ origin: { roots: 1, money: 2, plan: 2 } });
    expect(loan.finance.debt).toBe(50);
    expect(founderVote(loan)).toBe(1);
    expect(loan.done.coldchain && loan.done.haccp).toBe(true);
    expect(loan.countries[KOR].channels).toContain('club');
    expect(loan.countries[KOR].brand).toBeCloseTo(0.12);
  });
  it('has three questions of three answers, and a name for every kind of founder', () => {
    expect(QUESTIONS.map((q) => q.key)).toEqual(['roots', 'money', 'plan']);
    for (const q of QUESTIONS) {
      expect(q.options).toHaveLength(3);
      for (const o of q.options) expect(o.perks.length, o.name).toBeGreaterThan(0);
    }
    const titles = new Set([0, 1, 2].map((roots) => founderTitle({ roots, money: 0, plan: 0 }).title));
    expect(titles.size).toBe(3);
    expect(founderTitle({ roots: 1, money: 2, plan: 1 }).tags).toEqual(['은행 대출', '수출 먼저']);
  });
});

describe('head office opening one department at a time', () => {
  it('opens everything from the first day without the tutorial, and only the skill tree with it', () => {
    const open = start();
    for (const f of FEATURES) expect(isOpen(open, f.id), f.id).toBe(true);
    const s = start({ tutorial: true });
    expect(FEATURES.filter((f) => isOpen(s, f.id)).map((f) => f.id)).toEqual(['skills']);
  });
  it('opens overseas business a few days after the first skill is learnt', () => {
    const s = start({ tutorial: true });
    run(s, 5);
    expect(isOpen(s, 'global')).toBe(false);
    applyAction(s, { type: 'collectAll' });
    expect(applyAction(s, { type: 'skill', id: 'p_kkakdugi' })).toBe(true);
    run(s, 8);
    expect(isOpen(s, 'global')).toBe(true);
    expect(isOpen(s, 'sales')).toBe(false);
  });
  it('opens every department within a year and a half even if the player does nothing, one card at a time', () => {
    // Departments open on what the player does; the days are only a late safety net (2026-11-15 review).
    const s = start({ tutorial: true });
    const cards: number[] = [];
    for (let i = 0; i < 480; i++) {
      stepDay(s);
      for (const e of s.feed) if (e.t === 'unlock') cards.push(s.day);
      s.feed.length = 0;
      s.reportQueue.length = 0;
    }
    for (const f of FEATURES) expect(isOpen(s, f.id), f.id).toBe(true);
    expect(cards).toHaveLength(FEATURES.length - 1);
    expect(new Set(cards).size).toBe(cards.length);
  });
  it('opens a department at once when something lands on its desk', () => {
    const s = start({ tutorial: true });
    run(s, 3);
    expect(isOpen(s, 'stock')).toBe(false);
    offerTermSheet(s, 'A');
    stepUnlocks(s);
    expect(isOpen(s, 'stock')).toBe(true);
    // The locks are only signs on doors: the simulation never refuses an action because of them.
    const t = start({ tutorial: true });
    expect(isOpen(t, 'global')).toBe(false);
    expect(applyAction(t, { type: 'informant', country: JPN, level: 1 })).toBe(true);
  });
});

describe('the pace of the game', () => {
  it('builds, researches markets and wins people over two and a half times as fast as the textbook', () => {
    expect(PACE).toBe(2.5);
    expect(SITES.factoryDays).toBe(Math.round(270 / PACE));
    expect(INFORMANT.levels[2].days).toBe(Math.round(30 / PACE));
    expect(GOAL.starThree).toBe(360 * 4);
  });
});

describe('whole games', () => {
  it('never crashes or stalls, and every game ends or keeps a live company for years', () => {
    for (let seed = 0; seed < 6; seed++) {
      const r = playBot({ seed: 100 + seed * 17 }, 360 * 10);
      expect(['goal', 'bankrupt', 'delisted', 'dismissed', 'takeover', 'timeout'], String(seed)).toContain(r.reason);
      expect(Number.isFinite(r.cash)).toBe(true);
      expect(Number.isFinite(r.price)).toBe(true);
      expect(r.maxDesk).toBeLessThan(6);
    }
  }, 240000);
  it('rewards reading reports over selling cabbage kimchi blind', () => {
    let informed = 0;
    let blind = 0;
    for (let i = 0; i < 6; i++) {
      informed += playBot({ seed: 3000 + i * 41 }, 360 * 7).revenue;
      blind += playBot({ seed: 3000 + i * 41, blind: true }, 360 * 7).revenue;
    }
    expect(informed).toBeGreaterThan(blind * 2);
  }, 240000);
  it('takes years to win, not minutes', () => {
    const r = playBot({ seed: 77 });
    // At this pace a good game is two to five years of the company's life: an evening, not a week.
    expect(r.won).toBe(true);
    expect(r.day).toBeGreaterThan(360 * 2);
    expect(r.day).toBeLessThan(360 * 5);
  }, 120000);
});
