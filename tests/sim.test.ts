import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playBot } from '../tools/bot';
import { KIMCHIS } from '../src/data/kimchis';
import { ALL_MARKET_IDS, LEANS, marketOf } from '../src/data/markets';
import { PROJECT, PROJECTS } from '../src/data/rnd';
import { josa, ro } from '../src/data/korean';
import { COUNTRIES, countryIndex, TOTAL_POP } from '../src/data/world';
import { CHANNELS, EQUITY, FINANCE, FOUNDING, INFORMANT, PEOPLE, SITES, STORE } from '../src/sim/constants';
import { DOCS, pushDoc } from '../src/sim/desk';
import { release } from '../src/sim/earnings';
import { egmVote, founderVote, holdAgm, ipoReady, offerTermSheet, outstanding } from '../src/sim/equity';
import { borrow, canBorrow, checkBooks, creditLine, emptyLedger, equity, interestRate, netOf, plantFinancing, rateWith, repay, trailing } from '../src/sim/finance';
import { newGame } from '../src/sim/init';
import { cageOf, consumption, coverageOf, demandKg, freshness, hasProduct, income, marketRisk, netPrice, priceFit, refreshMarket, regionRival, shareOf, tasteScore, unitCost } from '../src/sim/market';
import { acquire, believedPref, canEnter, canSendInformant, expandCost, informantLimit, makeSite, reportHeadline, tasteWord } from '../src/sim/ops';
import { EXEC_ROLES, headcount, skillOf } from '../src/sim/people';
import { materialIndex, seasonDemand, stepSales, stockDays, stockKg, storeLife } from '../src/sim/production';
import { stepProposals } from '../src/sim/proposals';
import { applyAction, goalProgress, keepGoing, stepDay } from '../src/sim/step';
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
  it('has a project for every kimchi but the first, and only real prerequisites', () => {
    for (const p of KIMCHIS) if (p.id !== 'baechu') expect(PROJECT[`p_${p.id}`]?.product, p.id).toBe(p.id);
    for (const p of PROJECTS) for (const n of p.needs) expect(PROJECT[n], `${p.id} needs ${n}`).toBeDefined();
  });
  it('ships every picture and icon it asks for', () => {
    for (const p of PROJECTS) expect(existsSync(`public/icons/${p.icon}.webp`), p.icon).toBe(true);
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
    expect(s.version).toBe(4);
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
  it('needs a lab, takes time, and one bench does one thing', () => {
    const s = start();
    fund(s, 300);
    expect(applyAction(s, { type: 'research', project: 'p_kkakdugi' })).toBe(false);
    expect(applyAction(s, { type: 'build', kind: 'lab', country: KOR })).toBe(true);
    run(s, SITES.labDays);
    expect(applyAction(s, { type: 'research', project: 'p_chonggak' })).toBe(false);
    expect(applyAction(s, { type: 'research', project: 'p_kkakdugi' })).toBe(true);
    expect(applyAction(s, { type: 'research', project: 'p_baek' })).toBe(false);
    expect(hasProduct(s, 'kkakdugi')).toBe(false);
    run(s, 150);
    expect(hasProduct(s, 'kkakdugi')).toBe(true);
    expect(applyAction(s, { type: 'research', project: 'p_chonggak' })).toBe(true);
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

describe('whole games', () => {
  it('never crashes or stalls, and every game ends or keeps a live company for years', () => {
    for (let seed = 0; seed < 6; seed++) {
      const r = playBot({ seed: 100 + seed * 17 }, 360 * 22);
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
      informed += playBot({ seed: 3000 + i * 41 }, 360 * 16).revenue;
      blind += playBot({ seed: 3000 + i * 41, blind: true }, 360 * 16).revenue;
    }
    expect(informed).toBeGreaterThan(blind * 2);
  }, 240000);
  it('takes years to win, not minutes', () => {
    const r = playBot({ seed: 77 });
    if (r.won) expect(r.day).toBeGreaterThan(360 * 6);
  }, 120000);
});
