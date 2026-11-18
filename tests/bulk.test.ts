// Doing at once what took many presses: several lines in one plant, a new job in every plant (한번에
// 증설), and a market's shelf turned to the kimchi it likes (좋아하는 김치로 한번에 바꾸기).
import { describe, expect, it } from 'vitest';
import { KIMCHIS } from '../src/data/kimchis';
import { countryIndex } from '../src/data/world';
import { SITES } from '../src/sim/constants';
import { checkBooks } from '../src/sim/finance';
import { newGame } from '../src/sim/init';
import { refreshMarket } from '../src/sim/market';
import { expandCost, expandDays, expandPlan, expandStep, likedLineup, lineupFee, lineupSwap, makeSite } from '../src/sim/ops';
import { applyAction, stepDay } from '../src/sim/step';
import type { GameState, KimchiId } from '../src/sim/types';

const id = (iso: string) => countryIndex.get(iso)!;
const KOR = id('KOR');
const USA = id('USA');
const DEU = id('DEU');
const JPN = id('JPN');

const start = (): GameState => newGame({ name: '테스트', startCountry: KOR, seed: 42 });

/** Money from outside the business, booked as paid-in capital so the books still balance. */
const fund = (s: GameState, amount: number) => {
  s.cash += amount;
  s.finance.capital += amount;
};

/** A plant that is running, as busy as `use` of what it can make. */
const plant = (s: GameState, k: number, use: number) => {
  let site = s.sites.find((x) => x.kind === 'factory' && x.country === k);
  if (!site) {
    site = makeSite('factory', k, 0, 5, 50);
    s.sites.push(site);
    s.finance.capital += 50;
  }
  site.flow = site.cap * 1000 * use;
  return site;
};

/** What the informant says this market thinks of each kimchi; the rest are disliked. */
const believe = (s: GameState, k: number, scores: Partial<Record<KimchiId, number>>) => {
  s.countries[k].intel = { level: 3, day: s.day, est: KIMCHIS.map((p) => scores[p.id] ?? 0.1) };
};

/** A sales company in `k` selling `lineup`, with these kimchi developed. */
const selling = (s: GameState, k: number, lineup: KimchiId[], made: KimchiId[]) => {
  fund(s, 500);
  for (const p of made) s.done[`p_${p}`] = true;
  believe(s, k, {});
  expect(applyAction(s, { type: 'enter', country: k, mode: 'branch' })).toBe(true);
  s.countries[k].lineup = [...lineup];
  refreshMarket(s, k);
};

describe('한 공장에 라인 여러 개', () => {
  it('puts several lines into one plant in one job, for the price of all of them, a little longer', () => {
    const s = start();
    const site = plant(s, KOR, 1);
    fund(s, 1000);
    const cap = site.cap;
    const step = expandStep(s, KOR);
    const one = expandCost(s, KOR);
    expect(expandCost(s, KOR, 3)).toBeCloseTo(3 * one, 9);
    expect(expandDays(s, KOR, 3)).toBe(Math.round(expandDays(s, KOR) * (1 + 2 * SITES.lineDays)));
    // Faster than three jobs one after another, slower than one.
    expect(expandDays(s, KOR, 3)).toBeGreaterThan(expandDays(s, KOR, 2));
    expect(expandDays(s, KOR, 2)).toBeGreaterThan(expandDays(s, KOR));
    expect(expandDays(s, KOR, 3)).toBeLessThan(2 * expandDays(s, KOR));
    const cash = s.cash;
    expect(applyAction(s, { type: 'expand', country: KOR, lines: 3 })).toBe(true);
    expect(site.adding).toBe(3 * step);
    expect(site.addOn! - s.day).toBe(expandDays(s, KOR, 3));
    expect(s.cash).toBeCloseTo(cash - 3 * one, 9);
    expect(checkBooks(s)).toBeLessThan(1e-6);
    // One job at a time: the plant takes no more until these lines are in.
    expect(applyAction(s, { type: 'expand', country: KOR })).toBe(false);
    const done = site.addOn!;
    while (s.day < done && s.status === 'playing') {
      stepDay(s);
      s.feed.length = 0;
      s.reportQueue.length = 0;
    }
    expect(site.cap).toBe(cap + 3 * step);
    expect(site.adding).toBeUndefined();
  });

  it('refuses no lines, more than the most, part of a line, or more than the cash covers', () => {
    const s = start();
    plant(s, KOR, 1);
    for (const lines of [0, SITES.maxLines + 1, 1.5, Number.NaN]) expect(applyAction(s, { type: 'expand', country: KOR, lines })).toBe(false);
    fund(s, expandCost(s, KOR, 2) + 0.1 - s.cash);
    expect(applyAction(s, { type: 'expand', country: KOR, lines: 3 })).toBe(false);
    expect(applyAction(s, { type: 'expand', country: KOR, lines: 2 })).toBe(true);
  });

  it('a draft or a save from before lines existed still puts in one line', () => {
    const s = start();
    const site = plant(s, KOR, 1);
    fund(s, 1000);
    expect(applyAction(s, { type: 'expand', country: KOR })).toBe(true);
    expect(site.adding).toBe(expandStep(s, KOR));
    expect(site.addOn! - s.day).toBe(expandDays(s, KOR));
  });

  it('한번에 증설 gives every plant the same number of lines, priced at that many', () => {
    const s = start();
    plant(s, KOR, 1.2);
    plant(s, USA, 0.9);
    plant(s, DEU, 0.3);
    // Two lines for the two busiest; the third plant's two lines are more than is left.
    fund(s, expandCost(s, KOR, 2) + expandCost(s, USA, 2) + expandCost(s, DEU) - s.cash);
    expect(expandPlan(s)).toEqual([KOR, USA, DEU]);
    expect(expandPlan(s, 2)).toEqual([KOR, USA]);
    expect(applyAction(s, { type: 'expandAll', countries: expandPlan(s, 2), lines: 2 })).toBe(true);
    for (const k of [KOR, USA]) expect(s.sites.find((x) => x.country === k)!.adding).toBe(2 * expandStep(s, k));
    expect(s.sites.find((x) => x.country === DEU)!.adding).toBeUndefined();
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
});

describe('한번에 증설', () => {
  it('puts a line in every plant that can take one, busiest first, as far as the cash goes', () => {
    const s = start();
    plant(s, KOR, 1.2);
    plant(s, USA, 0.9);
    plant(s, DEU, 0.3);
    const both = expandCost(s, KOR) + expandCost(s, USA);
    fund(s, both + 0.1 - s.cash);
    expect(expandPlan(s)).toEqual([KOR, USA]);
    expect(applyAction(s, { type: 'expandAll', countries: expandPlan(s) })).toBe(true);
    const adding = s.sites.filter((x) => x.adding).map((x) => x.country);
    expect(adding.sort()).toEqual([KOR, USA].sort());
    expect(s.cash).toBeCloseTo(0.1, 6);
    expect(checkBooks(s)).toBeLessThan(1e-6);
    // Both lines are going in and the rest of the money does not cover the third plant.
    expect(expandPlan(s)).toEqual([]);
  });

  it('takes a cheaper plant further down the list when the busiest one costs more than is left', () => {
    const s = start();
    const big = plant(s, KOR, 1.2);
    big.cap = 60;
    big.flow = 60 * 1000 * 1.2;
    plant(s, USA, 0.9);
    expect(expandCost(s, KOR)).toBeGreaterThan(expandCost(s, USA));
    fund(s, expandCost(s, USA) + 0.1 - s.cash);
    expect(expandPlan(s)).toEqual([USA]);
  });

  it('leaves out plants still being built or already taking a line', () => {
    const s = start();
    plant(s, KOR, 1);
    plant(s, USA, 1).readyOn = s.day + 40;
    const deu = plant(s, DEU, 1);
    deu.adding = 5;
    deu.addOn = s.day + 20;
    fund(s, 1000);
    expect(expandPlan(s)).toEqual([KOR]);
  });

  it('does nothing once the game is over', () => {
    const s = start();
    fund(s, 1000);
    s.status = 'ended';
    expect(expandPlan(s)).toEqual([]);
  });
});

describe('좋아하는 김치로 한번에 바꾸기', () => {
  it('puts on every kimchi we make that the market likes and takes the rest off, for the listing fees', () => {
    const s = start();
    selling(s, USA, ['baechu'], ['kkakdugi', 'baek']);
    // 갓김치 is loved but not ours yet; 배추김치 is only so-so.
    believe(s, USA, { baechu: 0.3, kkakdugi: 0.75, baek: 0.55, gat: 0.9 });
    expect(likedLineup(s, USA)).toEqual({ ids: ['kkakdugi', 'baek'], liked: true });
    const swap = lineupSwap(s, USA)!;
    expect(swap.on).toEqual(['kkakdugi', 'baek']);
    expect(swap.off).toEqual(['baechu']);
    expect(swap.cost).toBeCloseTo(2 * lineupFee(s, USA), 9);
    const cash = s.cash;
    expect(applyAction(s, { type: 'fitLineup', country: USA })).toBe(true);
    expect(s.countries[USA].lineup).toEqual(['kkakdugi', 'baek']);
    expect(s.cash).toBeCloseTo(cash - swap.cost, 9);
    expect(checkBooks(s)).toBeLessThan(1e-6);
    // Nothing is left to change, so a second press does nothing.
    expect(applyAction(s, { type: 'fitLineup', country: USA })).toBe(false);
  });

  it('keeps what is already on the shelf and liked, and charges only for what goes on', () => {
    const s = start();
    selling(s, USA, ['baechu', 'kkakdugi'], ['kkakdugi', 'baek']);
    believe(s, USA, { baechu: 0.6, kkakdugi: 0.2, baek: 0.7 });
    const swap = lineupSwap(s, USA)!;
    expect(swap).toMatchObject({ on: ['baek'], off: ['kkakdugi'] });
    expect(swap.cost).toBeCloseTo(lineupFee(s, USA), 9);
    expect(applyAction(s, { type: 'fitLineup', country: USA })).toBe(true);
    expect(s.countries[USA].lineup).toEqual(['baechu', 'baek']);
  });

  it('turns to the one that fits best when the market likes none of ours', () => {
    const s = start();
    selling(s, USA, ['baechu', 'baek'], ['kkakdugi', 'baek']);
    believe(s, USA, { baechu: 0.3, kkakdugi: 0.45, baek: 0.2 });
    expect(likedLineup(s, USA)).toEqual({ ids: ['kkakdugi'], liked: false });
    expect(applyAction(s, { type: 'fitLineup', country: USA })).toBe(true);
    expect(s.countries[USA].lineup).toEqual(['kkakdugi']);
  });

  it('goes by what the report says, not by the true taste', () => {
    const s = start();
    selling(s, USA, ['baechu'], ['kkakdugi']);
    s.countries[USA].prefs[KIMCHIS.findIndex((p) => p.id === 'kkakdugi')] = 0.9;
    believe(s, USA, { baechu: 0.6, kkakdugi: 0.3 });
    expect(lineupSwap(s, USA)).toMatchObject({ on: [], off: [] });
    expect(applyAction(s, { type: 'fitLineup', country: USA })).toBe(false);
  });

  it('needs a report, a market we sell in, and the money for every fee', () => {
    const s = start();
    fund(s, 500);
    s.done.p_kkakdugi = true;
    // An importer in Japan without a report: nobody knows what it likes.
    expect(applyAction(s, { type: 'enter', country: JPN, mode: 'importer' })).toBe(true);
    expect(lineupSwap(s, JPN)).toBeNull();
    expect(applyAction(s, { type: 'fitLineup', country: JPN })).toBe(false);
    // A report from a market we do not sell in.
    believe(s, DEU, { kkakdugi: 0.8 });
    expect(applyAction(s, { type: 'fitLineup', country: DEU })).toBe(false);
    // Two kimchi to put on, money for one and a half.
    selling(s, USA, ['baechu'], ['kkakdugi', 'baek']);
    believe(s, USA, { kkakdugi: 0.8, baek: 0.7 });
    fund(s, lineupFee(s, USA) * 1.5 - s.cash);
    expect(applyAction(s, { type: 'fitLineup', country: USA })).toBe(false);
    expect(s.countries[USA].lineup).toEqual(['baechu']);
    expect(s.cash).toBeCloseTo(lineupFee(s, USA) * 1.5, 9);
  });

  it('reads the home market from what head office knows without a report', () => {
    const s = start();
    s.done.p_baek = true;
    const prefs = s.countries[KOR].prefs;
    prefs.fill(0.2);
    prefs[KIMCHIS.findIndex((p) => p.id === 'baek')] = 0.8;
    expect(s.countries[KOR].intel).toBeNull();
    expect(likedLineup(s, KOR)).toEqual({ ids: ['baek'], liked: true });
    fund(s, 100);
    expect(applyAction(s, { type: 'fitLineup', country: KOR })).toBe(true);
    expect(s.countries[KOR].lineup).toEqual(['baek']);
  });
});
