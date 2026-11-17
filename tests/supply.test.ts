// Shortages followed from the first empty shelf to the fix and its result, the executives signing
// routine drafts under a budget, and what a new plant or laboratory reports when it opens.
import { describe, expect, it } from 'vitest';
import { countryIndex } from '../src/data/world';
import { MONTH, SHORT } from '../src/sim/constants';
import { delegable, sealOf, stepDelegation } from '../src/sim/delegate';
import { cleanCustom, CUSTOM_RANGE, eased, newGame, presetFor } from '../src/sim/init';
import { demandKg, refreshMarket, unitCost } from '../src/sim/market';
import { buildDays, capexPerTon, makeSite, siteCost } from '../src/sim/ops';
import { stockKg } from '../src/sim/production';
import { diagnose, fixFits, openShortages } from '../src/sim/supply';
import { kimchiRevenue } from '../src/sim/rivals';
import { applyAction, stepDay } from '../src/sim/step';
import type { FeedEvent, GameState, KimchiId, Proposal } from '../src/sim/types';

const KOR = countryIndex.get('KOR')!;
const USA = countryIndex.get('USA')!;
const JPN = countryIndex.get('JPN')!;

const start = () => newGame({ name: '품절점검', startCountry: KOR, seed: 7 });
const fund = (s: GameState, amount: number) => {
  s.cash += amount;
  s.finance.capital += amount;
};
const branch = (s: GameState, k: number, kimchi: KimchiId = 'baechu') => {
  fund(s, 500);
  s.countries[k].intel = { level: 3, day: s.day, est: [...s.countries[k].prefs] };
  expect(applyAction(s, { type: 'enter', country: k, mode: 'branch' })).toBe(true);
  s.countries[k].lineup = [kimchi];
  refreshMarket(s, k);
};

/** Holds a market's orders at about `kg` a day, whatever the shelf does to its customers. */
const pin = (s: GameState, k: number, kg: number) => {
  const c = s.countries[k];
  c.d = 0;
  if (c.i <= 0) {
    c.i = 1000;
    c.h -= 1000;
  }
  for (let i = 0; i < 3; i++) {
    const now = demandKg(s, k);
    if (now <= 0) break;
    const want = c.i * (kg / now);
    c.h -= want - c.i;
    c.i = want;
  }
};

/** Days pass with the markets held where the test wants them. Returns everything the days fed out. */
const run = (s: GameState, days: number, pins: [number, number][]) => {
  const feed: FeedEvent[] = [];
  for (let i = 0; i < days && s.status === 'playing'; i++) {
    for (const [k, kg] of pins) pin(s, k, kg);
    stepDay(s);
    feed.push(...s.feed);
    s.feed.length = 0;
    s.reportQueue.length = 0;
    s.desk.length = 0;
  }
  return feed;
};

const caseOf = (s: GameState, k: number) => openShortages(s).find((x) => x.country === k);

describe('a shortage, from the empty shelf to the fix and what it did', () => {
  it('a plant too small: diagnosed as capacity, fixed by a new line, shown before and after, then closed', () => {
    const s = start();
    const home = s.sites[0];
    // Home asks for half again what the plant can make.
    const feed = run(s, 80, [[KOR, home.cap * 1000 * 1.45]]);
    const x = caseOf(s, KOR)!;
    expect(x).toBeDefined();
    expect(feed.some((e) => e.t === 'shortage' && e.opened && e.id === x.id)).toBe(true);
    expect(x.cause).toBe('capacity');
    expect(x.why).toBe('local');
    expect(x.plant).toBe(KOR);
    expect(x.fill).toBeLessThan(SHORT.open);

    fund(s, 300);
    expect(applyAction(s, { type: 'expand', country: KOR })).toBe(true);
    const fix = x.fixes[x.fixes.length - 1];
    expect(fix.kind).toBe('expand');
    expect(fix.cause).toBe('capacity');
    expect(fix.ready).toBe(home.addOn);
    expect(fixFits(fix.cause, x.why, fix.kind)).toBe(true);
    const before = fix.fill;

    // Until the line is in, the shelf stays short; afterwards it fills and the case closes itself.
    const later = run(s, home.addOn! - s.day + 40, [[KOR, 6 * 1000 * 1.45]]);
    expect(x.closed).toBeGreaterThan(0);
    expect(x.fill).toBeGreaterThan(before + 0.2);
    expect(later.some((e) => e.t === 'shortage' && !e.opened && e.id === x.id)).toBe(true);
    expect(caseOf(s, KOR)).toBeUndefined();
  });

  it('a sudden rush far past the line is capacity, even while the plan is still catching up with it', () => {
    const s = start();
    const home = s.sites[0];
    const feed = run(s, 40, [[KOR, home.cap * 1000 * 2.2]]);
    const opened = feed.find((e) => e.t === 'shortage' && e.opened);
    expect(opened).toBeDefined();
    const x = caseOf(s, KOR)!;
    expect(x.cause0).toBe('capacity');
    expect(x.cause).toBe('capacity');
  });

  it('a plan held at half: diagnosed as stock, not capacity, and back to normal once the plan is lifted', () => {
    const s = start();
    expect(applyAction(s, { type: 'output', country: KOR, plan: 0.5 })).toBe(true);
    const kg = s.sites[0].cap * 1000 * 0.75;
    run(s, 60, [[KOR, kg]]);
    const x = caseOf(s, KOR)!;
    expect(x.cause).toBe('stock');
    expect(x.why).toBe('plan');
    // A new line is no answer to a plan held low.
    expect(fixFits('stock', 'plan', 'expand')).toBe(false);
    expect(applyAction(s, { type: 'output', country: KOR, plan: 'auto' })).toBe(true);
    expect(x.fixes.at(-1)?.kind).toBe('plan');
    run(s, 40, [[KOR, kg]]);
    expect(x.closed).toBeGreaterThan(0);
  });

  it('customs shut: diagnosed as shipping, and more lines at home do not help', () => {
    const s = start();
    branch(s, USA);
    s.countries[USA].banUntil = s.day + 400;
    run(s, 30, [[USA, 2000]]);
    const x = caseOf(s, USA)!;
    expect(x.cause).toBe('shipping');
    expect(x.why).toBe('ban');
    expect(fixFits('shipping', 'ban', 'expand')).toBe(false);
    expect(fixFits('shipping', 'ban', 'build')).toBe(true);
    fund(s, 300);
    applyAction(s, { type: 'expand', country: KOR });
    run(s, 60, [[USA, 2000]]);
    expect(caseOf(s, USA)?.fill ?? 1).toBeLessThan(0.1);
  });

  it('a market with its own small plant ignores the stock elsewhere until told to top up from it', () => {
    const s = start();
    branch(s, USA);
    s.sites.push(makeSite('factory', USA, s.day, 5, 30));
    const usa = s.sites[1];
    // Home sells little, so its store fills; America asks for more than its plant makes.
    run(s, 50, [[KOR, 1500], [USA, 9000]]);
    expect(stockKg(s.sites[0])).toBeGreaterThan(5000);
    expect(diagnose(s, USA).cause).toBe('shipping');
    const x = caseOf(s, USA)!;
    expect(x.why).toBe('route');
    expect(usa.made).toBeGreaterThan(0);
    const short = x.fill;
    expect(applyAction(s, { type: 'topUp', country: USA, on: true })).toBe(true);
    expect(x.fixes.at(-1)?.kind).toBe('topUp');
    run(s, 25, [[KOR, 1500], [USA, 9000]]);
    expect(x.fill).toBeGreaterThan(short + 0.1);
  });

  it('put first in line, a market is served before the others share what is left', () => {
    const s = start();
    branch(s, USA);
    branch(s, JPN);
    run(s, 40, [[KOR, 3000], [USA, 3000], [JPN, 3000]]);
    expect(caseOf(s, USA)?.cause).toBe('capacity');
    expect(caseOf(s, USA)?.why).toBe('pool');
    expect(applyAction(s, { type: 'priority', country: USA, on: true })).toBe(true);
    run(s, 20, [[KOR, 3000], [USA, 3000], [JPN, 3000]]);
    expect(s.countries[USA].fill).toBeGreaterThan(0.95);
    expect(s.countries[JPN].fill).toBeLessThan(s.countries[USA].fill);
  });
});

describe('routine work left to the executives', () => {
  const withExec = (role: 'global' | 'ops') => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === role)!, since: 0, morale: 0.6, options: 0, strike: 0 });
    return s;
  };
  const draft = (s: GameState, over: Partial<Proposal>): Proposal => {
    const p: Proposal = { id: s.nextId++, role: 'global', day: s.day, expires: s.day + 30, title: '미국 현장 조사', body: '', effect: '', cost: 3, action: { type: 'informant', country: USA, level: 2 }, ...over };
    s.inbox.push(p);
    return p;
  };

  it('keeps new plants, cuts behind promised orders and anything over budget on the desk', () => {
    const s = withExec('ops');
    applyAction(s, { type: 'delegate', role: 'ops', budget: 5 });
    expect(sealOf(s, draft(s, { role: 'ops', cost: 40, action: { type: 'build', kind: 'factory', country: KOR } }))?.code).toBe('ceo');
    expect(sealOf(s, draft(s, { role: 'ops', cost: 0, action: { type: 'target', days: 3 } }))?.code).toBe('schedule');
    expect(sealOf(s, draft(s, { role: 'ops', cost: 30, action: { type: 'expand', country: KOR } }))?.code).toBe('budget');
    const ok = draft(s, { role: 'ops', cost: 0, action: { type: 'target', days: 9 } });
    expect(sealOf(s, ok)).toBeNull();
    expect(delegable(s, ok)).toBe(true);
  });

  it('signs what it may alone, counts it against the month and starts the budget again next month', () => {
    const s = withExec('global');
    applyAction(s, { type: 'delegate', role: 'global', budget: 5 });
    const p = draft(s, { cost: 3 });
    const big = draft(s, { cost: 9, title: '미국 소비자 패널', action: { type: 'informant', country: JPN, level: 3 } });
    stepDelegation(s, (a) => applyAction(s, a));
    expect(s.inbox.includes(p)).toBe(false);
    expect(s.informants.some((x) => x.country === USA)).toBe(true);
    expect(s.inbox.includes(big)).toBe(true);
    expect(sealOf(s, big)?.code).toBe('budget');
    expect(s.delegation!.spent.global).toBe(3);
    expect(s.delegation!.log.at(-1)?.title).toBe('미국 현장 조사');
    expect(s.feed.some((e) => e.t === 'delegated')).toBe(true);
    while (s.day % MONTH !== 0 || s.day === 0) stepDay(s);
    expect(s.delegation!.spent.global ?? 0).toBe(0);
  });

  it('leaves everything on the desk for a seat with no budget', () => {
    const s = withExec('global');
    const p = draft(s, { cost: 1 });
    stepDelegation(s, (a) => applyAction(s, a));
    expect(s.inbox.includes(p)).toBe(true);
    expect(delegable(s, p)).toBe(false);
  });
});

describe('a new plant or laboratory says what it did', () => {
  it('a laboratory hands over its first results at once and reports again a month later', () => {
    const s = start();
    fund(s, 100);
    expect(applyAction(s, { type: 'build', kind: 'lab', country: KOR })).toBe(true);
    const coins = s.coins.length;
    const feed = run(s, buildDays(s, 'lab') + MONTH + 2, []);
    const open = feed.find((e) => e.t === 'review' && e.title.includes('연구소 개소'));
    expect(open).toBeDefined();
    expect(s.coins.length + s.rpFrom.coins).toBeGreaterThan(coins);
    expect(feed.some((e) => e.t === 'review' && e.title.includes('한 달 성적'))).toBe(true);
  });

  it('a plant abroad says what freight and tariffs it saves, and how full the shelf got', () => {
    const s = start();
    branch(s, USA);
    run(s, 40, [[USA, 2500]]);
    fund(s, 300);
    expect(applyAction(s, { type: 'build', kind: 'factory', country: USA })).toBe(true);
    const feed = run(s, buildDays(s, 'factory') + MONTH + 2, [[USA, 2500]]);
    const open = feed.find((e): e is Extract<FeedEvent, { t: 'review' }> => e.t === 'review' && e.title.includes('공장 가동'));
    expect(open?.lines.some((l) => l.includes('운임·관세'))).toBe(true);
    const month = feed.find((e): e is Extract<FeedEvent, { t: 'review' }> => e.t === 'review' && e.title.includes('한 달 성적'));
    expect(month?.lines.some((l) => l.includes('매대 채움'))).toBe(true);
  });
});

describe('founding on default settings, or on settings picked one by one', () => {
  it('takes the start-up money, the number of competitors, their speed and the bad news as picked', () => {
    const s = newGame({ name: '세부', startCountry: KOR, seed: 11, difficulty: 1, custom: { cash: 300, rivals: 2, pace: 0.5, bad: 0.2 } });
    expect(s.finance.capital).toBe(300);
    expect(s.rivals.map((r) => r.id)).toEqual([0, 1]);
    expect(s.custom).toEqual({ cash: 300, rivals: 2, pace: 0.5, bad: 0.2 });
    expect(eased(s)).toBe(true);
    const hard = newGame({ name: '세부', startCountry: KOR, seed: 11, difficulty: 1, custom: { cash: 120, rivals: 5, pace: 1.5, bad: 0.7 } });
    expect(eased(hard)).toBe(false);
  });

  it('keeps every setting inside its range, and the plain founding is the difficulty itself', () => {
    expect(cleanCustom({ cash: 9999, rivals: 0, pace: 9, bad: -1 })).toEqual({ cash: CUSTOM_RANGE.cash[1], rivals: 1, pace: CUSTOM_RANGE.pace[1], bad: CUSTOM_RANGE.bad[0] });
    const plain = newGame({ name: '기본', startCountry: KOR, seed: 11, difficulty: 2 });
    expect(plain.custom).toBeUndefined();
    expect(plain.finance.capital).toBe(presetFor(2).cash);
    expect(plain.rivals).toHaveLength(presetFor(2).rivals);
  });

  it('faster competitors spread further and sell more kimchi in the same time', () => {
    const grow = (pace: number) => {
      const s = newGame({ name: '속도', startCountry: KOR, seed: 5, difficulty: 1, custom: { ...presetFor(1), pace } });
      run(s, 360, []);
      const presence = s.rivals.reduce((sum, r) => sum + Object.values(r.presence).reduce((a, b) => a + b, 0), 0);
      const kimchi = s.rivals.reduce((sum, r) => sum + kimchiRevenue(s, r), 0);
      return { presence, kimchi };
    };
    const slow = grow(0.5);
    const fast = grow(2.4);
    expect(fast.presence).toBeGreaterThan(slow.presence * 1.5);
    expect(fast.kimchi).toBeGreaterThan(slow.kimchi);
  });
});

describe('each difficulty favours its own way of growing', () => {
  /** A sales company in market k on difficulty d, and what a plant there would pay back. */
  const economics = (d: 0 | 1 | 2 | 3, iso: string) => {
    const k = countryIndex.get(iso)!;
    const s = newGame({ name: '난이도', startCountry: KOR, seed: 3, difficulty: d });
    branch(s, k);
    const u = unitCost(s, KOR, k);
    const saving = ((u.freight + u.tariff) * 5 * 1000 * 30) / 1e8;
    return { payback: siteCost(s, 'factory', k) / saving, abroadPerTon: capexPerTon(s, k), homePerTon: capexPerTon(s, KOR) };
  };
  it('a plant abroad pays for itself in freight and duty far sooner on 불맛 than on 순한맛', () => {
    for (const iso of ['CHN', 'IND', 'USA']) expect(economics(0, iso).payback).toBeGreaterThan(economics(2, iso).payback * 2.5);
  });
  it('a ton of new line is cheaper at home on 순한맛 and cheaper abroad on 불맛', () => {
    const mild = economics(0, 'CHN');
    const hot = economics(2, 'CHN');
    expect(mild.homePerTon).toBeLessThan(mild.abroadPerTon);
    expect(hot.abroadPerTon).toBeLessThan(hot.homePerTon);
  });
});
