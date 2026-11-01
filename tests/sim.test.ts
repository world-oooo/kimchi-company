import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playBot } from '../tools/bot';
import { ALL_MARKET_IDS, marketOf } from '../src/data/markets';
import { CHILDREN, TRAITS, ALL_TRAITS } from '../src/data/traits';
import { COMBOS, KIMCHI, KIMCHIS } from '../src/data/kimchis';
import { josa, ro } from '../src/data/korean';
import { COUNTRIES, countryIndex, TOTAL_POP } from '../src/data/world';
import { DECISION, DECISIONS, canRaise, fundamentalPrice } from '../src/sim/company';
import { COMPANY, CORP, END, INFORMANT, RATINGS, SITES } from '../src/sim/constants';
import { canBuild, canFound, canShip, corpCost, corpIn, corpScore, fitOf, hasProduct, informantCost, informantLimit, marketRisk, onSale, ratingOf, refreshFit, sendInformant, shelfDays, ship, siteCost, stakeValue, travelDays } from '../src/sim/market';
import { newGame } from '../src/sim/init';
import { computeStats, rivalFraction, envFactor, evolveCost, isHoldingChildren, labSpeed } from '../src/sim/stats';
import { applyAction, stepDay } from '../src/sim/step';
import { SITE, type GameState, type KimchiId } from '../src/sim/types';

const id = (iso: string) => countryIndex.get(iso)!;
const KOR = id('KOR');
const JPN = id('JPN');
const USA = id('USA');
const DEU = id('DEU');
const FRA = id('FRA');
const CAN = id('CAN');
const IDN = id('IDN');
const IND = id('IND');
const AUS = id('AUS');
const SYR = id('SYR');

const start = (over: Partial<Parameters<typeof newGame>[0]> = {}): GameState => newGame({ name: '테스트', startCountry: KOR, seed: 42, ...over });

const headcount = (s: GameState) => s.countries.reduce((sum, c) => sum + c.h + c.i + c.d + c.c, 0);

/** Runs days, answering anything that would stop the clock in the real game. */
const run = (s: GameState, days: number) => {
  for (let i = 0; i < days && s.status === 'playing'; i++) {
    stepDay(s);
    s.feed.length = 0;
    if (s.decision) s.decision = null;
    s.reportQueue.length = 0;
  }
};

const withLab = (over: Partial<Parameters<typeof newGame>[0]> = {}) => {
  const s = start(over);
  s.cash = 500;
  applyAction(s, { type: 'build', kind: 'lab', country: s.startCountry });
  run(s, SITES.labDays);
  return s;
};

const reported = (s: GameState, k: number) => {
  s.countries[k].report = s.day;
};

describe('world data', () => {
  it('has about the real number of people and countries', () => {
    expect(COUNTRIES.length).toBeGreaterThan(150);
    expect(COUNTRIES.length).toBeLessThan(250);
    expect(TOTAL_POP).toBeGreaterThan(7.5e9);
    expect(TOTAL_POP).toBeLessThan(9e9);
  });
  it('lets every country be reached somehow', () => {
    for (const c of COUNTRIES) {
      const reachable = c.airports.length > 0 || c.ports.length > 0 || c.neighbors.length > 0;
      expect(reachable, c.name).toBe(true);
    }
  });
  it('has symmetric land borders', () => {
    COUNTRIES.forEach((c, i) => {
      for (const n of c.neighbors) expect(COUNTRIES[n].neighbors, `${c.name}-${COUNTRIES[n].name}`).toContain(i);
    });
  });
  it('splits research capacity across countries', () => {
    expect(COUNTRIES.reduce((sum, c) => sum + c.lab, 0)).toBeCloseTo(1, 2);
  });
  it('knows what every market wants', () => {
    for (const c of COUNTRIES) {
      const m = marketOf(c.id);
      expect(m.spice, c.name).toBeGreaterThanOrEqual(0);
      expect(m.note.length, c.name).toBeGreaterThan(0);
    }
    expect(new Set(ALL_MARKET_IDS).size).toBe(COUNTRIES.length);
  });
});

describe('content', () => {
  it('only references traits that exist', () => {
    for (const t of ALL_TRAITS) for (const p of t.parents) expect(TRAITS[p], `${t.id} parent ${p}`).toBeDefined();
    for (const c of COMBOS) for (const n of c.needs) expect(TRAITS[n], `${c.id} needs ${n}`).toBeDefined();
  });
  it('has no duplicate cells in a honeycomb', () => {
    const seen = new Set<string>();
    for (const t of ALL_TRAITS) {
      const key = `${t.tab}:${t.q},${t.r}`;
      expect(seen.has(key), `${t.id} on ${key}`).toBe(false);
      seen.add(key);
    }
  });
  it('has a way to develop every kimchi except the one the company starts with', () => {
    const developed = ALL_TRAITS.filter((t) => t.product).map((t) => t.product);
    for (const p of KIMCHIS) {
      if (p.id === 'baechu') expect(developed).not.toContain('baechu');
      else {
        expect(developed, p.name).toContain(p.id);
        expect(TRAITS[`p_${p.id}`].product).toBe(p.id);
      }
    }
  });
  it('ships every picture and icon the game asks for', () => {
    for (const t of ALL_TRAITS) expect(existsSync(`public/icons/${t.icon}.webp`), t.icon).toBe(true);
    for (const p of KIMCHIS) expect(existsSync(`public/images/cutouts/${p.id}.webp`), p.id).toBe(true);
    for (const d of DECISIONS) expect(existsSync(`public/images/moments/${d.image}.webp`), d.id).toBe(true);
    for (const name of ['hq', 'lab', 'corp', 'informant', 'factory', 'report']) expect(existsSync(`public/icons/${name}.webp`), name).toBe(true);
  });
  it('never mentions spies', () => {
    for (const t of ALL_TRAITS) expect(`${t.name}${t.desc}`).not.toMatch(/스파이|첩보|잠입/);
    expect(existsSync('public/icons/spy.webp')).toBe(false);
  });
});

describe('a new company', () => {
  it('sells only baechu kimchi, from a factory at head office, with no laboratory yet', () => {
    const s = start();
    expect(s.kimchi).toBe('baechu');
    expect(KIMCHIS.filter((p) => hasProduct(s, p.id)).map((p) => p.id)).toEqual(['baechu']);
    expect(s.sites).toEqual([{ kind: 'factory', country: KOR, readyOn: 0 }]);
    expect(s.countries[KOR].i).toBeGreaterThan(0);
    expect(onSale(s, JPN)).toBe('baechu');
  });
  it('can have its head office somewhere else', () => {
    const s = start({ startCountry: FRA });
    expect(s.countries[FRA].i).toBeGreaterThan(0);
    expect(s.countries[KOR].i).toBe(0);
    expect(s.countries[FRA].sites & SITE.FACTORY).toBeTruthy();
  });
});

describe('rules', () => {
  it('keeps every person accounted for while the company grows', () => {
    const s = start();
    run(s, 400);
    expect(headcount(s)).toBeCloseTo(TOTAL_POP, -2);
  });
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
  it('survives a save and load', () => {
    const a = start();
    a.cash = 100;
    applyAction(a, { type: 'build', kind: 'lab', country: KOR });
    sendInformant(a, USA);
    for (let i = 0; i < 150; i++) stepDay(a);
    a.feed.length = 0;
    const b: GameState = JSON.parse(JSON.stringify(a));
    for (let i = 0; i < 150; i++) {
      stepDay(a);
      stepDay(b);
    }
    expect(JSON.stringify({ ...a, feed: [] })).toBe(JSON.stringify({ ...b, feed: [] }));
  });
  it('charges more as ordinary upgrades are bought', () => {
    const s = start();
    s.cash = 100;
    const before = evolveCost(s, TRAITS.air2);
    expect(applyAction(s, { type: 'evolve', trait: 'air1' })).toBe(true);
    expect(evolveCost(s, TRAITS.air2)).toBe(before + 1);
    expect(s.stats.buzz).toBeGreaterThan(computeStats({ traits: {}, combos: [], perks: [] }).buzz);
  });
  it('refuses a trait whose parents are missing', () => {
    const s = start();
    s.cash = 100;
    expect(applyAction(s, { type: 'evolve', trait: 'air2' })).toBe(false);
    expect(applyAction(s, { type: 'evolve', trait: 'nolife' })).toBe(false);
  });
  it('protects children when devolving', () => {
    const s = start();
    s.cash = 100;
    applyAction(s, { type: 'evolve', trait: 'air1' });
    applyAction(s, { type: 'evolve', trait: 'air2' });
    expect(isHoldingChildren(s, TRAITS.air1, CHILDREN.air1)).toBe(true);
    expect(applyAction(s, { type: 'devolve', trait: 'air1' })).toBe(false);
    expect(applyAction(s, { type: 'devolve', trait: 'air2' })).toBe(true);
    expect(applyAction(s, { type: 'devolve', trait: 'air1' })).toBe(true);
  });
  it('makes cold rich countries harder than hot poor ones until resisted', () => {
    const s = start();
    const can = COUNTRIES[CAN];
    const nga = COUNTRIES[id('NGA')];
    expect(envFactor(s.stats, can)).toBeLessThan(envFactor(s.stats, nga));
    s.cash = 100;
    const before = envFactor(s.stats, can);
    applyAction(s, { type: 'evolve', trait: 'cold1' });
    expect(envFactor(s.stats, can)).toBeGreaterThan(before);
  });
  it('makes reshuffling cost the rival progress', () => {
    const s = start();
    s.rivalStarted = true;
    s.rival = 50;
    s.cash = 100;
    const before = rivalFraction(s);
    applyAction(s, { type: 'evolve', trait: 'reshuffle1' });
    expect(rivalFraction(s)).toBeLessThan(before);
  });
  it('turns a collected pin into money once', () => {
    const s = start();
    s.bubbles.push({ id: 99999, kind: 'orange', country: KOR, u: 0.8, v: 0.3, born: 0, expires: 10, value: 3 });
    const before = s.cash;
    expect(applyAction(s, { type: 'pop', bubble: 99999 })).toBe(true);
    expect(s.cash).toBe(before + 3);
    expect(applyAction(s, { type: 'pop', bubble: 99999 })).toBe(false);
  });
});

describe('informants', () => {
  it('costs money and takes a seat, and cannot go home or be sent twice', () => {
    const s = start();
    s.cash = 100;
    const cost = informantCost(s);
    expect(applyAction(s, { type: 'informant', country: KOR })).toBe(false);
    expect(applyAction(s, { type: 'informant', country: FRA })).toBe(true);
    expect(s.cash).toBe(100 - cost);
    expect(applyAction(s, { type: 'informant', country: FRA })).toBe(false);
    expect(s.informants.length).toBe(1);
  });
  it('refuses a fourth informant until the research network grows', () => {
    const s = start();
    s.cash = 100;
    const targets = ['FRA', 'DEU', 'USA', 'BRA'].map(id);
    expect(targets.slice(0, 3).every((k) => applyAction(s, { type: 'informant', country: k }))).toBe(true);
    expect(applyAction(s, { type: 'informant', country: targets[3] })).toBe(false);
    expect(applyAction(s, { type: 'evolve', trait: 'intel1' })).toBe(true);
    expect(informantLimit(s)).toBe(INFORMANT.baseSlots + TRAITS.intel1.fx.informants!);
    expect(applyAction(s, { type: 'informant', country: targets[3] })).toBe(true);
  });
  it('reports back only after real time has passed, then frees the seat', () => {
    const s = start();
    s.cash = 100;
    sendInformant(s, FRA);
    const a = s.informants[0];
    expect(a.reportOn - a.depart).toBeGreaterThanOrEqual(INFORMANT.travelMin + INFORMANT.researchMin);
    while (s.day < a.reportOn - 1) stepDay(s);
    expect(s.countries[FRA].report).toBe(-1);
    expect(s.reportQueue).toEqual([]);
    stepDay(s);
    expect(s.countries[FRA].report).toBe(s.day);
    expect(s.reportQueue).toEqual([FRA]);
    expect(s.informants.length).toBe(0);
  });
  it('does not open a market by itself and is never arrested', () => {
    const s = start();
    s.cash = 100;
    s.detected = true;
    s.countries[FRA].panic = 2;
    sendInformant(s, FRA);
    const a = s.informants[0];
    while (s.day < a.arrive + 3) {
      s.countries[FRA].panic = 2;
      stepDay(s);
    }
    expect(s.informants.length).toBe(1);
    expect(s.countries[FRA].firstDay).toBe(-1);
  });
  it('gets reports faster with the research network', () => {
    const slow = start();
    const fast = start();
    fast.stats = { ...fast.stats, reportSpeed: 0.5 };
    slow.cash = fast.cash = 100;
    sendInformant(slow, FRA);
    sendInformant(fast, FRA);
    expect(fast.informants[0].reportOn).toBeLessThan(slow.informants[0].reportOn);
  });
  it('can be called home', () => {
    const s = start();
    s.cash = 100;
    sendInformant(s, FRA);
    expect(applyAction(s, { type: 'recall', country: FRA })).toBe(true);
    expect(s.informants.length).toBe(0);
    expect(applyAction(s, { type: 'recall', country: FRA })).toBe(false);
  });
});

describe('deciding what to send', () => {
  it('stops the report queue when one is waiting and clears it when answered', () => {
    const s = start();
    s.cash = 50;
    reported(s, FRA);
    s.reportQueue.push(FRA);
    expect(applyAction(s, { type: 'ship', country: FRA, product: 'baechu' })).toBe(true);
    expect(s.reportQueue).toEqual([]);
    s.reportQueue.push(JPN);
    expect(applyAction(s, { type: 'closeReport' })).toBe(true);
    expect(s.reportQueue).toEqual([]);
  });
  it('needs a report and a kimchi the company actually makes', () => {
    const s = start();
    s.cash = 50;
    expect(canShip(s, FRA, 'baechu')).toBe(false);
    reported(s, FRA);
    expect(canShip(s, FRA, 'baechu')).toBe(true);
    expect(canShip(s, FRA, 'baek')).toBe(false);
  });
  it('takes the shipping time to arrive, then opens the market and the rest of its region', () => {
    const s = start();
    s.cash = 50;
    reported(s, CAN);
    expect(ship(s, CAN, 'baechu')).toBe(true);
    expect(s.transits.some((t) => t.to === CAN && !t.customers)).toBe(true);
    const arrive = s.shipments[0].arrive;
    expect(arrive - s.day).toBe(Math.ceil(travelDays(s, CAN)));
    while (s.day < arrive - 1) stepDay(s);
    expect(s.countries[CAN].sent).toBe(null);
    stepDay(s);
    expect(s.countries[CAN].sent).toBe('baechu');
    expect(s.countries[CAN].i).toBeGreaterThan(0);
    expect(s.countries[USA].sent).toBe('baechu');
  });
  it('does not overwrite a market that has its own report', () => {
    const s = withLab();
    applyAction(s, { type: 'evolve', trait: 'p_baek' });
    run(s, 60);
    expect(hasProduct(s, 'baek')).toBe(true);
    s.shipments.length = 0;
    reported(s, FRA);
    reported(s, DEU);
    s.countries[DEU].sent = 'baek';
    ship(s, FRA, 'baechu');
    run(s, 60);
    expect(s.countries[DEU].sent).toBe('baek');
    expect(s.countries[id('ESP')].sent).toBe('baechu');
  });
  it('sells much slower where only importers carry it', () => {
    const grow = (entered: boolean) => {
      const s = start();
      const c = s.countries[USA];
      c.i = 1000;
      c.h -= 1000;
      c.firstDay = 0;
      if (entered) c.sent = 'baechu';
      s.transits.length = 0;
      run(s, 60);
      return c.i + c.d;
    };
    expect(grow(true)).toBeGreaterThan(grow(false) * 1.5);
  });
  it('refuses to send what is already on the shelves, or to a closed country', () => {
    const s = start();
    s.cash = 50;
    reported(s, FRA);
    s.countries[FRA].sent = 'baechu';
    s.countries[FRA].firstDay = 0;
    expect(canShip(s, FRA, 'baechu')).toBe(false);
    const k = AUS;
    reported(s, k);
    s.countries[k].flags |= 16 | 32 | 64;
    expect(canShip(s, k, 'baechu')).toBe(false);
    s.countries[k].sites |= SITE.FACTORY;
    expect(canShip(s, k, 'baechu')).toBe(true);
  });
});

describe('what suits which market', () => {
  const fit = (s: GameState, k: number, p: KimchiId) => fitOf(s, k, p);
  it('gives Japan white kimchi and Thailand fire', () => {
    const s = start();
    expect(fit(s, JPN, 'baek')).toBeGreaterThan(fit(s, JPN, 'bul'));
    const tha = id('THA');
    expect(fit(s, tha, 'bul')).toBeGreaterThan(fit(s, tha, 'baek'));
  });
  it('rewards every certification where it is needed', () => {
    const s = start();
    const before = { idn: fit(s, IDN, 'baechu'), ind: fit(s, IND, 'baechu'), deu: fit(s, DEU, 'baechu') };
    s.traits.halal = 'evolved';
    s.traits.plant = 'evolved';
    s.traits.label = 'evolved';
    expect(fit(s, IDN, 'baechu')).toBeGreaterThan(before.idn);
    expect(fit(s, IND, 'baechu')).toBeGreaterThan(before.ind);
    expect(fit(s, DEU, 'baechu')).toBeGreaterThan(before.deu);
  });
  it('does not ask a kimchi with no salted seafood to change its recipe', () => {
    const s = start();
    const before = fit(s, IND, 'baek');
    s.traits.plant = 'evolved';
    expect(fit(s, IND, 'baek')).toBe(before);
  });
  it('spoils a short-lived kimchi on a long voyage until the technology or a closer factory arrives', () => {
    const s = start();
    expect(travelDays(s, DEU)).toBeGreaterThan(KIMCHI.geotjeori.shelf);
    const far = fit(s, DEU, 'geotjeori');
    s.traits.starter = 'evolved';
    expect(shelfDays(s, 'geotjeori')).toBeGreaterThan(KIMCHI.geotjeori.shelf);
    expect(fit(s, DEU, 'geotjeori')).toBeGreaterThan(far);
    s.traits.starter = undefined as never;
    delete s.traits.starter;
    s.sites.push({ kind: 'factory', country: FRA, readyOn: 0 });
    expect(travelDays(s, DEU)).toBeLessThan(15);
    expect(fit(s, DEU, 'geotjeori')).toBeGreaterThan(far);
  });
  it('keeps fit between its limits for every market and kimchi', () => {
    const s = start();
    for (let k = 0; k < COUNTRIES.length; k++) {
      for (const p of KIMCHIS) {
        const f = fit(s, k, p.id);
        expect(f, `${COUNTRIES[k].name} ${p.name}`).toBeGreaterThanOrEqual(0.05);
        expect(f, `${COUNTRIES[k].name} ${p.name}`).toBeLessThanOrEqual(1);
      }
    }
  });
  it('rates dangerous markets as dangerous', () => {
    expect(marketRisk(SYR)).toBeGreaterThan(marketRisk(DEU));
    expect(marketRisk(USA)).toBeLessThan(0.3);
  });
});

describe('laboratories', () => {
  it('are needed before anything can be developed', () => {
    const s = start();
    s.cash = 100;
    expect(applyAction(s, { type: 'evolve', trait: 'p_kkakdugi' })).toBe(false);
    expect(applyAction(s, { type: 'build', kind: 'lab', country: KOR })).toBe(true);
    expect(applyAction(s, { type: 'evolve', trait: 'p_kkakdugi' })).toBe(false);
    run(s, SITES.labDays);
    expect(s.countries[KOR].sites & SITE.LAB).toBeTruthy();
    expect(applyAction(s, { type: 'evolve', trait: 'p_kkakdugi' })).toBe(true);
  });
  it('take time to develop a kimchi, one at a time, faster in a rich country', () => {
    const s = withLab();
    const days = Math.ceil(TRAITS.p_kkakdugi.rd! / labSpeed(KOR));
    expect(applyAction(s, { type: 'evolve', trait: 'p_kkakdugi' })).toBe(true);
    expect(s.traits.p_kkakdugi).toBeUndefined();
    expect(hasProduct(s, 'kkakdugi')).toBe(false);
    expect(applyAction(s, { type: 'evolve', trait: 'p_baek' })).toBe(false);
    run(s, days - 1);
    expect(hasProduct(s, 'kkakdugi')).toBe(false);
    run(s, 1);
    expect(hasProduct(s, 'kkakdugi')).toBe(true);
    expect(applyAction(s, { type: 'evolve', trait: 'p_baek' })).toBe(true);
    expect(labSpeed(USA)).toBeGreaterThan(labSpeed(id('NGA')));
  });
  it('grow the range step by step', () => {
    const s = withLab();
    expect(applyAction(s, { type: 'evolve', trait: 'p_chonggak' })).toBe(false);
    applyAction(s, { type: 'evolve', trait: 'p_kkakdugi' });
    run(s, 60);
    expect(applyAction(s, { type: 'evolve', trait: 'p_chonggak' })).toBe(true);
  });
  it('cannot have their finished work undone', () => {
    const s = withLab();
    applyAction(s, { type: 'evolve', trait: 'p_kkakdugi' });
    run(s, 60);
    expect(applyAction(s, { type: 'devolve', trait: 'p_kkakdugi' })).toBe(false);
  });
  it('help every market in their own region', () => {
    const s = start();
    const before = fitOf(s, DEU, 'baechu');
    s.sites.push({ kind: 'lab', country: FRA, readyOn: 0 });
    expect(fitOf(s, DEU, 'baechu')).toBeGreaterThan(before);
  });
  it('and factories cost money and time', () => {
    const s = start();
    s.cash = 200;
    reported(s, USA);
    expect(canBuild(s, 'factory', FRA)).toBe(false);
    const cost = siteCost(s, 'factory', USA);
    expect(applyAction(s, { type: 'build', kind: 'factory', country: USA })).toBe(true);
    expect(s.cash).toBe(200 - cost);
    expect(s.countries[USA].sites & SITE.FACTORY).toBeFalsy();
    run(s, SITES.factoryDays);
    expect(s.countries[USA].sites & SITE.FACTORY).toBeTruthy();
    expect(travelDays(s, USA)).toBe(0);
  });
});

describe('local companies', () => {
  const withCorp = (k = USA) => {
    const s = start();
    s.cash = 500;
    reported(s, k);
    applyAction(s, { type: 'found', country: k });
    return s;
  };
  it('need a report, cost money, and open the market', () => {
    const s = start();
    s.cash = 100;
    expect(canFound(s, USA)).toBe(false);
    reported(s, USA);
    expect(canFound(s, KOR)).toBe(false);
    const cost = corpCost(USA);
    expect(applyAction(s, { type: 'found', country: USA })).toBe(true);
    expect(s.cash).toBe(100 - cost);
    expect(s.countries[USA].sites & SITE.CORP).toBeTruthy();
    expect(s.countries[USA].i).toBeGreaterThan(0);
    expect(applyAction(s, { type: 'found', country: USA })).toBe(false);
  });
  it('have a share price that really moves, up and down', () => {
    const s = withCorp();
    const prices = new Set<number>();
    let ups = 0;
    let downs = 0;
    let last = corpIn(s, USA)!.price;
    for (let i = 0; i < 120; i++) {
      run(s, 1);
      const p = corpIn(s, USA)!.price;
      prices.add(Math.round(p));
      if (p > last) ups++;
      if (p < last) downs++;
      last = p;
    }
    expect(prices.size).toBeGreaterThan(50);
    expect(ups).toBeGreaterThan(20);
    expect(downs).toBeGreaterThan(20);
    expect(corpIn(s, USA)!.history.length).toBeGreaterThan(10);
  });
  it('are rated by how the market is really going', () => {
    const s = withCorp();
    const corp = corpIn(s, USA)!;
    const c = s.countries[USA];
    c.i = c.h * 0.5;
    c.h *= 0.5;
    c.fit = 0.9;
    const good = corpScore(s, corp);
    c.fit = 0.1;
    c.panic = 1;
    s.rivalDeployed = true;
    const bad = corpScore(s, corp);
    expect(ratingOf(good)).toBeGreaterThan(ratingOf(bad));
    expect(RATINGS[ratingOf(bad)]).toBe('위험');
  });
  it('are not called a danger once regulars hold the market', () => {
    const s = withCorp();
    const corp = corpIn(s, USA)!;
    const c = s.countries[USA];
    c.d = c.h * 0.9;
    c.i = c.h * 0.1;
    c.h = 0;
    c.fit = 0.5;
    c.panic = 1;
    s.rivalStarted = true;
    s.rival = 90;
    expect(ratingOf(corpScore(s, corp))).toBeGreaterThanOrEqual(3);
  });
  it('pay dividends once they sell, less after selling a stake', () => {
    const payout = (stake: number) => {
      const s = withCorp();
      const corp = corpIn(s, USA)!;
      corp.stake = stake;
      s.countries[USA].i = s.countries[USA].h * 0.6;
      s.countries[USA].h *= 0.4;
      const before = s.cash;
      s.day = CORP.dividendEvery - 1;
      s.transits.length = 0;
      s.decision = null;
      stepDay(s);
      return s.cash - before;
    };
    expect(payout(1)).toBeGreaterThan(payout(0.5));
  });
  it('can have a stake sold, down to a floor, at a cost to the price', () => {
    const s = withCorp();
    const corp = corpIn(s, USA)!;
    s.countries[USA].i = s.countries[USA].h * 0.5;
    s.countries[USA].h *= 0.5;
    corp.nextDeal = 0;
    const cash = s.cash;
    const value = stakeValue(s, corp);
    const price = corp.price;
    expect(applyAction(s, { type: 'sellStake', country: USA })).toBe(true);
    expect(s.cash).toBe(cash + value);
    expect(corp.stake).toBeCloseTo(0.9);
    expect(corp.price).toBeLessThan(price);
    expect(applyAction(s, { type: 'sellStake', country: USA })).toBe(false);
    for (let i = 0; i < 10; i++) {
      corp.nextDeal = 0;
      applyAction(s, { type: 'sellStake', country: USA });
    }
    expect(corp.stake).toBeCloseTo(CORP.sellFloor);
  });
  it('are not worth more to sell on day one than they cost to found', () => {
    const s = withCorp();
    expect(stakeValue(s, corpIn(s, USA)!) * 5).toBeLessThan(corpCost(USA));
  });
  it('raise a crisis paper after long enough in danger, and can be closed', () => {
    const s = withCorp(SYR);
    const corp = corpIn(s, SYR)!;
    corp.rating = 0;
    corp.mood = -1;
    let found = false;
    for (let i = 0; i < CORP.dangerDays + 5 && !found; i++) {
      stepDay(s);
      s.feed.length = 0;
      corp.mood = -1;
      found = s.decision === 'corp_crisis';
      if (s.decision && !found) s.decision = null;
    }
    expect(found).toBe(true);
    expect(s.decisionCountry).toBe(SYR);
    expect(applyAction(s, { type: 'decide', id: 'corp_crisis', choice: 1 })).toBe(true);
    expect(corpIn(s, SYR)).toBeUndefined();
    expect(s.countries[SYR].sites & SITE.CORP).toBeFalsy();
    expect(s.decision).toBeNull();
  });
});

describe('the stock', () => {
  it('starts at the listing price', () => {
    expect(start().company.price).toBe(COMPANY.ipoPrice);
  });
  it('rises as customers and regulars grow', () => {
    const s = start();
    const before = fundamentalPrice(s);
    for (const c of s.countries) {
      c.i = c.h * 0.4;
      c.h *= 0.6;
    }
    s.totals.i = s.countries.reduce((sum, c) => sum + c.i, 0);
    expect(fundamentalPrice(s)).toBeGreaterThan(before * 2);
  });
  it('dilutes when raising money, and refuses until the wait is over', () => {
    const s = start();
    expect(applyAction(s, { type: 'raise' })).toBe(false);
    s.company.nextRaise = 0;
    const cash = s.cash;
    const price = s.company.price;
    expect(applyAction(s, { type: 'raise' })).toBe(true);
    expect(s.cash).toBeGreaterThan(cash);
    expect(s.company.price).toBeLessThan(price);
    expect(canRaise(s)).toBe(false);
    expect(applyAction(s, { type: 'raise' })).toBe(false);
  });
  it('pays a dividend for a mood lift', () => {
    const s = start();
    s.cash = 100;
    expect(applyAction(s, { type: 'dividend' })).toBe(false);
    s.company.nextDividend = 0;
    const mood = s.company.sentiment;
    expect(applyAction(s, { type: 'dividend' })).toBe(true);
    expect(s.cash).toBeLessThan(100);
    expect(s.company.sentiment).toBeGreaterThan(mood);
  });
  const sink = (s: GameState) => {
    s.company.price = COMPANY.delistPrice - 100;
    s.company.sentiment = 0.01;
    s.company.shares = 1000;
  };
  it('goes on the watch list first, and only then gets delisted', () => {
    const s = start();
    s.transits.length = 0;
    let watchDay = -1;
    for (let i = 0; i < 400 && s.status === 'playing'; i++) {
      sink(s);
      stepDay(s);
      s.feed.length = 0;
      s.decision = null;
      if (watchDay < 0 && s.company.watch >= 0) watchDay = s.day;
    }
    expect(watchDay).toBeGreaterThanOrEqual(COMPANY.delistDays);
    expect(s.end?.reason).toBe('delisted');
    expect(s.day - watchDay).toBeGreaterThanOrEqual(COMPANY.watchDays);
  });
  it('comes off the watch list by staying above the line long enough', () => {
    const s = start();
    s.company.watch = s.day;
    for (let i = 0; i < COMPANY.recoverDays + 2; i++) {
      s.company.price = COMPANY.delistPrice * 3;
      s.company.shares = 1;
      stepDay(s);
      s.feed.length = 0;
      s.decision = null;
    }
    expect(s.company.watch).toBe(-1);
    expect(s.status).toBe('playing');
  });
});

describe("the CEO's desk", () => {
  const option = (s: GameState, d: (typeof DECISIONS)[number], i: number) => {
    const note = d.options[i].note;
    return typeof note === 'function' ? note(s) : note;
  };
  it('has a usable picture and at least two honest options on every paper', () => {
    const s = start();
    s.decisionCountry = USA;
    for (const d of DECISIONS) {
      expect(d.options.length, d.id).toBeGreaterThanOrEqual(2);
      d.options.forEach((_, i) => expect(option(s, d, i).length, `${d.id} ${i}`).toBeGreaterThan(0));
      // Refusing never costs money, so a broke company can always answer.
      expect(d.options.some((o) => !o.cost), d.id).toBe(true);
    }
  });
  it('brings up papers, and answers change the state', () => {
    const s = start();
    s.nextDecisionDay = 1;
    for (let i = 0; i < 5 && !s.decision; i++) stepDay(s);
    expect(s.decision).not.toBeNull();
    const paper = s.decision!;
    const free = DECISION[paper].options.findIndex((o) => !o.cost);
    expect(applyAction(s, { type: 'decide', id: 'nope', choice: 0 })).toBe(false);
    expect(applyAction(s, { type: 'decide', id: paper, choice: free })).toBe(true);
    expect(s.decision).toBeNull();
    expect(s.decisionsSeen).toContain(paper);
  });
  it('refuses a paid option the company cannot pay', () => {
    const s = start();
    s.decision = 'youtuber';
    s.cash = 0;
    expect(applyAction(s, { type: 'decide', id: 'youtuber', choice: 0 })).toBe(false);
    expect(s.decision).toBe('youtuber');
  });
  it('keeps permanent perks through a save', () => {
    const s = start();
    s.cash = 100;
    s.decision = 'paper';
    const buzz = s.stats.buzz;
    applyAction(s, { type: 'decide', id: 'paper', choice: 0 });
    expect(s.stats.buzz).toBe(buzz + 2);
    const copy: GameState = JSON.parse(JSON.stringify(s));
    stepDay(copy);
    expect(copy.stats.buzz).toBeGreaterThanOrEqual(buzz + 2);
  });
});

describe('player-chosen names', () => {
  it('prints any name literally in the news, even characters replaceAll treats specially', () => {
    const s = start({ name: '$&식품' });
    s.detected = true;
    for (let i = 0; i < 200; i++) {
      stepDay(s);
      s.decision = null;
    }
    expect(s.newsLog.some((n) => n.text.includes('$&식품'))).toBe(true);
    expect(s.newsLog.some((n) => n.text.includes('{d}'))).toBe(false);
  });
});

describe('korean particles', () => {
  it('picks the right form after a final consonant', () => {
    expect(josa('백김치', '이', '가')).toBe('백김치가');
    expect(josa('동치미상회', '이', '가')).toBe('동치미상회가');
    expect(josa('한포기식품', '이', '가')).toBe('한포기식품이');
    expect(ro('묵은지')).toBe('묵은지로');
    expect(ro('한포기식품')).toBe('한포기식품으로');
    expect(ro('브라질')).toBe('브라질로');
    expect(ro('미국')).toBe('미국으로');
  });
});

describe('the rival pulling out', () => {
  it('lets switched customers drift back so the game stays winnable', () => {
    const s = start();
    run(s, 5);
    const c = s.countries[KOR];
    c.c = 1000;
    c.h = Math.max(0, c.h - 1000);
    c.i = Math.max(c.i, 100);
    const before = c.c;
    run(s, 2);
    expect(c.c).toBeLessThan(before);
    for (let i = 0; i < 900 && c.c > 0 && s.status === 'playing'; i++) {
      c.i = Math.max(c.i, 100);
      run(s, 1);
    }
    expect(c.c).toBe(0);
  });
  it('does not bring anyone back while the rival is still on the market', () => {
    const s = start();
    s.rivalStarted = true;
    s.rivalDeployed = true;
    s.rivalDeployDay = 0;
    s.rival = 1000;
    const c = s.countries[KOR];
    c.c = 1000;
    c.i = 100;
    stepDay(s);
    expect(c.c).toBeGreaterThanOrEqual(1000);
  });
});

describe('endings', () => {
  it('wins once nearly the whole world are regulars, whoever is left over', () => {
    // 100% regulars once ended as a loss because a few leavers were still drifting back years later.
    const s = start();
    s.rivalStarted = true;
    for (const c of s.countries) {
      const left = Math.min(c.h, 100);
      c.d += c.h - left;
      c.c = left;
      c.h = 0;
    }
    stepDay(s);
    expect(s.end?.won).toBe(true);
    expect(s.end?.reason).toBe('domination');
    expect(s.totals.d).toBeCloseTo(TOTAL_POP, -2);
  });
  it('ends a lost game instead of running out an empty map', () => {
    const s = start();
    s.rivalStarted = true;
    s.rivalDeployed = true;
    s.rivalDeployDay = 0;
    s.rival = 1000;
    for (const c of s.countries) {
      c.c = c.h;
      c.h = 0;
    }
    s.countries[KOR].i = TOTAL_POP * END.lostCustomers * 0.5;
    stepDay(s);
    expect(s.end?.won).toBe(false);
    expect(s.end?.reason).toBe('switched');
  });
  it('calls it the rival when anyone was switched, even after the rival stopped working', () => {
    const s = start();
    run(s, 5);
    for (const c of s.countries) {
      c.c += c.i;
      c.i = 0;
    }
    s.transits.length = 0;
    stepDay(s);
    expect(s.end?.won).toBe(false);
    expect(s.end?.reason).toBe('switched');
  });
  it('calls it burnout when nobody is left to tell anyone', () => {
    const s = start();
    for (const c of s.countries) {
      c.d += c.i;
      c.i = 0;
    }
    s.transits.length = 0;
    stepDay(s);
    expect(s.end?.reason).toBe('burnout');
  });
  it('waits for kimchi already at sea before calling it over', () => {
    const s = start();
    reported(s, USA);
    s.cash = 10;
    ship(s, USA, 'baechu');
    for (const c of s.countries) {
      c.d += c.i;
      c.i = 0;
    }
    s.transits.length = 0;
    stepDay(s);
    expect(s.status).toBe('playing');
  });
  it('wins when everyone is a regular', () => {
    const s = start();
    for (const c of s.countries) {
      c.d += c.h + c.i;
      c.h = 0;
      c.i = 0;
    }
    stepDay(s);
    expect(s.end?.won).toBe(true);
    expect(s.end?.stars).toBe(3);
  });
});

describe('whole games', () => {
  it('never has an event crash, whatever it picks', () => {
    for (let seed = 0; seed < 30; seed++) {
      const s = start({ seed });
      run(s, 600);
    }
  }, 60000);
  it('finishes both ways of running the company, and no game just keeps going', () => {
    // One customer left in Japan, topped up forever by a trickle from the mop-up, once ran 6000 days.
    for (let i = 0; i < 12; i++) {
      for (const plain of [false, true]) {
        const r = playBot({ seed: 1000 + i * 37, plain });
        expect(['domination', 'switched', 'burnout', 'delisted'], `seed ${1000 + i * 37} ${plain}`).toContain(r.reason);
        expect(r.day, `seed ${1000 + i * 37} ${plain}`).toBeLessThan(1500);
      }
    }
  }, 120000);
  it('rewards actually running the company', () => {
    let company = 0;
    let plain = 0;
    for (let i = 0; i < 16; i++) {
      if (playBot({ seed: 3000 + i * 41 }).won) company++;
      if (playBot({ seed: 3000 + i * 41, plain: true }).won) plain++;
    }
    expect(company).toBeGreaterThan(plain);
  }, 120000);
  it('keeps fit current when reports and recipes change it', () => {
    const s = start();
    const before = s.countries[DEU].fit;
    s.traits.label = 'evolved';
    refreshFit(s);
    expect(s.countries[DEU].fit).toBeGreaterThan(before);
  });
});
