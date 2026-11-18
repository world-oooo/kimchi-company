// What 11-18 added: one distributor for a whole region, the treasury running the cash, deep research and
// spare points, and the rivals' offensives with the answers to them.
import { describe, expect, it } from 'vitest';
import { SKILLS } from '../src/data/skills';
import { countryIndex } from '../src/data/world';
import { DEEP, ENTRY, FINANCE, MONTH, OFFENSE, PRICE, RP_TRADE, TREASURY } from '../src/sim/constants';
import { convertRp, deepCost, deepEffect, deepen, licenceValue, rpReserve, stepRpAuto } from '../src/sim/deep';
import { checkBooks, creditLine, emptyLedger, interestRate } from '../src/sim/finance';
import { newGame } from '../src/sim/init';
import { coverageOf, MARKETS, modMul, netPrice, pricePressure, refreshAll, tasteScore } from '../src/sim/market';
import { counter, followLeader, offenseTaste, patentCost, planOffensive, stepOffensives } from '../src/sim/offensive';
import { hqMonthly, regionDealCost, regionDealCountries, setupCost } from '../src/sim/ops';
import { stepProposals } from '../src/sim/proposals';
import { skillCost, skillOpen } from '../src/sim/skills';
import { applyAction, stepDay } from '../src/sim/step';
import { isOpen, stepUnlocks } from '../src/sim/unlock';
import { bandOf, cushionRoom, royaltySaving, setTreasury, stepTreasury } from '../src/sim/treasury';
import type { GameState, Offensive, OffenseKind } from '../src/sim/types';

const KOR = countryIndex.get('KOR')!;
const USA = countryIndex.get('USA')!;
const JPN = countryIndex.get('JPN')!;
const CAN = countryIndex.get('CAN')!;
const DEU = countryIndex.get('DEU')!;

const start = () => newGame({ name: '경쟁점검', startCountry: KOR, seed: 11 });
const fund = (s: GameState, amount: number) => {
  s.cash += amount;
  s.finance.capital += amount;
};
/** Moves cash out of the company without touching the books' other side, the way the tests in sim.test.ts do. */
const drain = (s: GameState, amount: number) => {
  s.cash -= amount;
  s.finance.capital -= amount;
};
const learn = (s: GameState, ids: string[]) => {
  for (const id of ids) s.done[id] = true;
  refreshAll(s);
};
const offensive = (s: GameState, kind: OffenseKind, country: number, startIn = 0, rival = 1): Offensive => {
  const o: Offensive = { id: s.nextId++, rival, kind, country, seen: s.day, start: s.day + startIn, end: s.day + startIn + OFFENSE.days[kind], power: 1, lost: 0 };
  (s.offensives ??= []).push(o);
  return o;
};
const sell = (s: GameState, k: number, people = 200000) => {
  fund(s, 300);
  s.countries[k].intel = { level: 3, day: s.day, est: [...s.countries[k].prefs] };
  expect(applyAction(s, { type: 'enter', country: k, mode: 'branch' })).toBe(true);
  s.countries[k].i = people;
  s.countries[k].last = { revenue: 30, profit: 5, kg: 300000 };
  refreshAll(s);
};

describe('a master distributor for a region (총판)', () => {
  it('opens every country left in the region in one contract, cheaper than one by one', () => {
    const s = start();
    fund(s, 100);
    const left = regionDealCountries(s, 'westeu');
    expect(left.length).toBeGreaterThan(10);
    const cost = regionDealCost(s, 'westeu');
    expect(cost).toBeCloseTo(left.length * setupCost(s, DEU, 'importer') * (1 - ENTRY.regionDiscount), 6);
    const cash = s.cash;
    expect(applyAction(s, { type: 'regionDeal', region: 'westeu' })).toBe(true);
    expect(cash - s.cash).toBeCloseTo(cost, 6);
    for (const k of left) expect(s.countries[k].mode).toBe('importer');
    expect(s.totals.active).toBe(1 + left.length);
    expect(regionDealCountries(s, 'westeu')).toEqual([]);
    expect(checkBooks(s)).toBeLessThan(1e-6);
    // Nothing left to sign, and a region with one country left goes back to the market card.
    expect(applyAction(s, { type: 'regionDeal', region: 'westeu' })).toBe(false);
    expect(applyAction(s, { type: 'enter', country: USA, mode: 'importer' })).toBe(true);
    expect(regionDealCountries(s, 'northam')).toEqual([CAN]);
    expect(applyAction(s, { type: 'regionDeal', region: 'northam' })).toBe(false);
  });
  it('waits for the cash and never signs the home country', () => {
    const s = start();
    drain(s, s.cash - 1);
    expect(applyAction(s, { type: 'regionDeal', region: 'africa' })).toBe(false);
    expect(regionDealCountries(s, 'eastasia')).not.toContain(KOR);
  });
  it('is one of the papers only the chief executive signs, and the head of overseas business drafts it where we sell', () => {
    const s = start();
    fund(s, 2000);
    sell(s, USA);
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'global')!, skill: 0.9, since: 0, morale: 0.7, options: 0, strike: 0 });
    // Only CAN is left in 북미, so make the region wider: a market in Europe.
    sell(s, DEU);
    s.nextProposal.global = 0;
    stepProposals(s);
    const p = s.inbox.find((x) => x.role === 'global');
    expect(p?.action).toEqual({ type: 'regionDeal', region: 'westeu' });
  });
});

describe('the treasury', () => {
  it('borrows back to the return point below the floor, and pays the bank down above the ceiling', () => {
    const s = start();
    expect(s.treasury?.policy ?? 'balanced').toBe('balanced');
    const band = bandOf(s);
    expect(band.low).toBeGreaterThanOrEqual(TREASURY.floor * TREASURY.months.balanced);
    drain(s, s.cash - band.low / 2);
    stepTreasury(s);
    expect(s.cash).toBeGreaterThanOrEqual(bandOf(s).aim - 1);
    expect(s.finance.debt).toBeGreaterThan(0);
    expect(s.treasury!.log[0].text).toContain('빌렸어요');
    fund(s, band.high * 2);
    stepTreasury(s);
    expect(s.finance.debt).toBe(0);
    expect(s.treasury!.log[0].text).toContain('갚았어요');
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('leaves the cash alone inside the band, and does nothing at all when switched off', () => {
    const s = start();
    const band = bandOf(s);
    s.cash = (band.low + band.high) / 2;
    stepTreasury(s);
    expect(s.finance.debt).toBe(0);
    setTreasury(s, 'off');
    drain(s, s.cash);
    stepTreasury(s);
    expect(s.finance.debt).toBe(0);
    expect(s.treasury!.log).toEqual([]);
  });
  it('keeps most of the bank line free, more of it while the company is losing money', () => {
    const s = start();
    const line = creditLine(s);
    expect(cushionRoom(s, 'balanced')).toBeCloseTo(line * TREASURY.lineShare.balanced, 6);
    // Three months of losses on the books.
    for (let i = 0; i < 3; i++) s.finance.ledgers.push({ ...emptyLedger(i * MONTH), officePay: 10 });
    expect(cushionRoom(s, 'safe')).toBe(0);
    expect(cushionRoom(s, 'balanced')).toBeCloseTo(creditLine(s) * TREASURY.lossShare.balanced, 6);
    expect(cushionRoom(s, 'bold')).toBeGreaterThan(cushionRoom(s, 'balanced'));
    // A losing company on the safe setting goes into the red rather than into new debt for a cushion.
    setTreasury(s, 'safe');
    drain(s, s.cash - 1);
    stepTreasury(s);
    expect(s.finance.debt).toBe(0);
  });
  it('pays back soonest on the safe setting and keeps the most cash on the bold one', () => {
    const s = start();
    const [safe, mid, bold] = (['safe', 'balanced', 'bold'] as const).map((p) => bandOf(s, p));
    expect(safe.low).toBeGreaterThan(mid.low);
    expect(safe.high / safe.low).toBeLessThan(mid.high / mid.low);
    expect(bold.aim).toBeGreaterThan(mid.aim);
    expect(bold.high).toBeGreaterThan(mid.high);
  });
  it('moves bank debt into a bond once the grade makes the bond cheaper', () => {
    const s = start();
    // Borrowed 60 and holding it, with the cash inside the band so the daily rule leaves it alone.
    s.finance.debt = 60;
    s.cash += 60;
    const band = bandOf(s);
    fund(s, (band.low + band.high) / 2 - s.cash);
    s.equity.credit = 1;
    expect(interestRate(s)).toBeGreaterThan(0.04);
    // The first of a month is when the standing orders are looked at.
    s.day = MONTH + 1;
    stepTreasury(s);
    expect(s.finance.bonds.length).toBe(1);
    expect(s.finance.debt).toBe(0);
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('books the safe royalty only while it saves tax', () => {
    const s = start();
    sell(s, USA);
    s.countries[USA].last = { revenue: 100, profit: 30, kg: 1e6 };
    expect(royaltySaving(s)).toBeGreaterThan(0);
    s.day = MONTH + 1;
    stepTreasury(s);
    expect(s.finance.royaltyRate).toBe(FINANCE.safeRoyalty);
    // A loss abroad: the royalty would only add home tax.
    s.countries[USA].last = { revenue: 100, profit: -20, kg: 1e6 };
    expect(royaltySaving(s)).toBeLessThan(0);
    s.day = 2 * MONTH + 1;
    stepTreasury(s);
    expect(s.finance.royaltyRate).toBe(0);
  });
  it('leaves loans to the treasury: the finance head drafts none while it runs', () => {
    const s = start();
    s.people.execs.push({ ...s.people.candidates.find((c) => c.role === 'finance')!, skill: 0.6, since: 0, morale: 0.7, options: 0, strike: 0 });
    drain(s, s.cash - 2);
    s.nextProposal.finance = 0;
    stepProposals(s);
    expect(s.inbox.some((x) => x.action.type === 'borrow')).toBe(false);
  });
});

describe('deep research and spare points', () => {
  it('opens a branch once four of its skills are learnt, and costs a little more every level', () => {
    const s = start();
    s.rp = 500;
    expect(applyAction(s, { type: 'deep', branch: 'tech' })).toBe(false);
    learn(s, ['starter', 'coldchain', 'haccp', 'cutting']);
    const first = deepCost(s, 'tech');
    expect(first).toBe(DEEP.base);
    expect(applyAction(s, { type: 'deep', branch: 'tech' })).toBe(true);
    expect(s.rp).toBe(500 - first);
    expect(deepCost(s, 'tech')).toBe(DEEP.base + DEEP.step);
  });
  it('gives less every level and never more than the branch allows', () => {
    const s = start();
    learn(s, ['p_baek', 'p_oisobagi', 'p_geotjeori', 'p_kkakdugi']);
    s.rp = 100000;
    const gains: number[] = [];
    let was = 0;
    for (let i = 0; i < 30; i++) {
      deepen(s, 'kimchi');
      gains.push(deepEffect(s, 'kimchi') - was);
      was = deepEffect(s, 'kimchi');
    }
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1]);
    expect(deepEffect(s, 'kimchi')).toBeLessThan(DEEP.max.kimchi);
    expect(deepEffect(s, 'kimchi')).toBeGreaterThan(DEEP.max.kimchi * 0.95);
  });
  it('moves the numbers it says it moves', () => {
    const s = start();
    sell(s, USA);
    learn(s, ['p_baek', 'p_oisobagi', 'p_geotjeori', 'p_kkakdugi', 'scouts', 'insight', 'analysts', 'labnet', 'sliced', 'label', 'plant', 'lowsalt']);
    s.rp = 100000;
    const taste = tasteScore(s, USA, 'baechu');
    const hq = hqMonthly(s);
    const reach = coverageOf(s, USA);
    for (const b of ['kimchi', 'hq', 'local']) for (let i = 0; i < 5; i++) deepen(s, b);
    expect(tasteScore(s, USA, 'baechu')).toBeGreaterThan(taste);
    expect(hqMonthly(s)).toBeLessThan(hq);
    expect(coverageOf(s, USA)).toBeGreaterThan(reach);
  });
  it('licenses ten points out for money and keeps the books', () => {
    const s = start();
    s.rp = 25;
    const cash = s.cash;
    const value = licenceValue(s);
    expect(value).toBeGreaterThanOrEqual(RP_TRADE.lot * RP_TRADE.cashMin);
    expect(convertRp(s, 'cash')).toBe(true);
    expect(s.cash - cash).toBeCloseTo(value, 6);
    expect(s.rp).toBe(15);
    expect(checkBooks(s)).toBeLessThan(1e-6);
    expect(convertRp(s, 'brand')).toBe(true);
    expect(convertRp(s, 'brand')).toBe(false);
  });
  it('spends only what is beyond the dearest open skill on its own each month', () => {
    const s = start();
    learn(s, ['starter', 'coldchain', 'haccp', 'cutting']);
    s.rp = 400;
    applyAction(s, { type: 'rpAuto', mode: 'deep' });
    const keep = rpReserve(s);
    expect(keep).toBeGreaterThanOrEqual(RP_TRADE.reserve);
    for (const x of SKILLS) if (skillOpen(s, x.id) && (x.fee ?? 0) <= s.cash) expect(keep).toBeGreaterThanOrEqual(skillCost(s, x.id));
    stepRpAuto(s);
    expect(s.deep?.tech ?? 0).toBeGreaterThan(0);
    expect(s.rp).toBeGreaterThanOrEqual(keep);
    expect(s.rp).toBeLessThan(keep + deepCost(s, 'tech'));
  });
});

describe("the rivals' offensives", () => {
  it('go for a market where we sell and the rival is strong, heard of before they start', () => {
    const s = start();
    sell(s, USA, 500000);
    s.day = OFFENSE.from + 10;
    for (const r of s.rivals) r.presence.northam = 0.3;
    for (let i = 0; i < 200 && !(s.offensives ?? []).length; i++) planOffensive(s, OFFENSE.pushHigh);
    const o = s.offensives![0];
    expect(o).toBeDefined();
    expect(o.start - o.seen).toBeGreaterThanOrEqual(OFFENSE.lead);
    expect([USA, KOR]).toContain(o.country);
    // Analysts hear of the next one earlier.
    s.done.watch = true;
    s.offensives = [];
    for (let i = 0; i < 200 && !(s.offensives ?? []).length; i++) planOffensive(s, OFFENSE.pushHigh);
    expect(s.offensives![0].start - s.offensives![0].seen).toBeGreaterThanOrEqual(OFFENSE.lead + OFFENSE.leadWatch);
  });
  it('hit only while they run: a price cut, a shelf deal, a lookalike across the region', () => {
    const s = start();
    sell(s, USA);
    sell(s, JPN);
    const price = offensive(s, 'price', USA, 5);
    const usa = netPrice(s, USA);
    const jpn = netPrice(s, JPN);
    s.day += 5;
    // We match the cut to keep the shelf: every kilo there fetches less, the volume stays.
    expect(netPrice(s, USA)).toBeCloseTo(usa * (1 - OFFENSE.price), 3);
    expect(modMul(s, USA)).toBe(1);
    expect(netPrice(s, JPN)).toBeCloseTo(jpn, 6);
    s.day = price.end;
    expect(netPrice(s, USA)).toBeCloseTo(usa, 6);
    const reach = coverageOf(s, USA);
    offensive(s, 'shelf', USA);
    expect(coverageOf(s, USA)).toBeLessThan(reach);
    offensive(s, 'copycat', countryIndex.get('CHN')!);
    expect(offenseTaste(s, JPN)).toBeCloseTo(OFFENSE.copycat, 6);
    expect(offenseTaste(s, USA)).toBe(0);
  });
  it('can be answered once: with money, in court with dearer points each time, or by striking at home', () => {
    const s = start();
    sell(s, USA);
    fund(s, 500);
    s.rp = 200;
    const a = offensive(s, 'price', USA, 10);
    const cash = s.cash;
    expect(applyAction(s, { type: 'counter', id: a.id, how: 'defend' })).toBe(true);
    expect(s.cash).toBeLessThan(cash);
    expect(a.power).toBeCloseTo(OFFENSE.defendLeft, 6);
    expect(applyAction(s, { type: 'counter', id: a.id, how: 'patent' })).toBe(false);
    const b = offensive(s, 'copycat', USA, 10, 2);
    const first = patentCost(s);
    expect(counter(s, b.id, 'patent')).toBe(true);
    expect(b.power).toBe(0);
    expect(s.rp).toBe(200 - first);
    expect(patentCost(s)).toBe(first + OFFENSE.patentStep);
    const r = s.rivals[3];
    const c = offensive(s, 'shelf', USA, 10, 3);
    const home = r.presence[r.region];
    // Striking back needs a shop of ours in the rival's home region.
    const reachable = s.countries.some((x, k) => x.mode !== 'none' && MARKETS[k].region === r.region);
    expect(counter(s, c.id, 'strike')).toBe(reachable);
    if (reachable) {
      expect(r.truce).toBe(s.day + OFFENSE.truce);
      expect(r.presence[r.region]).toBeLessThan(home);
    }
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
  it('a rival that struck nothing keeps quiet during a truce, and one we bought calls its offensive off', () => {
    const s = start();
    sell(s, USA, 500000);
    s.day = OFFENSE.from + 10;
    for (const r of s.rivals) {
      r.presence.northam = 0.3;
      r.truce = s.day + 100;
    }
    for (let i = 0; i < 100; i++) planOffensive(s, OFFENSE.pushHigh);
    expect(s.offensives ?? []).toEqual([]);
    const o = offensive(s, 'price', USA, 0, 1);
    s.rivals[1].acquired = true;
    stepOffensives(s);
    expect(o.power).toBe(0);
    expect(o.end).toBe(s.day);
  });
  it('take some of our customers with them when nobody answered, none when called off in court', () => {
    const s = start();
    sell(s, USA, 400000);
    sell(s, DEU, 400000);
    s.rp = 100;
    const a = offensive(s, 'price', USA, 0);
    const b = offensive(s, 'price', DEU, 0, 2);
    expect(counter(s, b.id, 'patent')).toBe(true);
    const usa = s.countries[USA].i;
    const deu = s.countries[DEU].i;
    s.day = a.end;
    stepOffensives(s);
    expect(s.countries[USA].i).toBeCloseTo(usa * (1 - OFFENSE.defect.price), 3);
    expect(a.defected).toBeGreaterThan(0);
    expect(s.countries[DEU].i).toBe(deu);
    expect(b.defected ?? 0).toBe(0);
  });
  it('are forgotten a while after they end, with the sales they took written down', () => {
    const s = start();
    sell(s, USA);
    const o = offensive(s, 'price', USA, 0);
    for (let d = 0; d < OFFENSE.days.price + 2; d++) {
      s.day++;
      stepOffensives(s);
    }
    expect(o.lost).toBeGreaterThan(0);
    s.day += OFFENSE.keep;
    stepOffensives(s);
    expect(s.offensives).toEqual([]);
  });
  it('open the competition room in the tutorial as soon as one is heard of, where it is answered', () => {
    const s = newGame({ name: '경쟁점검', startCountry: KOR, seed: 11, tutorial: true });
    expect(isOpen(s, 'rivals')).toBe(false);
    offensive(s, 'price', KOR, 20);
    stepUnlocks(s);
    expect(isOpen(s, 'rivals')).toBe(true);
  });
  it('draw a big rival in after us now and then when we open a region', () => {
    const s = start();
    const before = s.rivals.map((r) => r.presence.latam ?? 0);
    for (let i = 0; i < 40; i++) followLeader(s, 'latam');
    const after = s.rivals.map((r) => r.presence.latam ?? 0);
    expect(after.some((v, i) => v > before[i])).toBe(true);
  });
});

describe('competition on price', () => {
  it('takes more of the price the more of the market the rivals hold, and gives it back as we win buyers', () => {
    const s = start();
    sell(s, USA, 100000);
    const c = s.countries[USA];
    c.c = 900000;
    const held = pricePressure(s, USA);
    expect(held).toBeCloseTo(PRICE.rivalry * 0.9, 6);
    const low = netPrice(s, USA);
    c.i = 900000;
    c.c = 100000;
    expect(pricePressure(s, USA)).toBeCloseTo(PRICE.rivalry * 0.1, 6);
    expect(netPrice(s, USA)).toBeGreaterThan(low);
  });
});

describe('older saves', () => {
  it('run on without the new parts', () => {
    const s = start();
    delete s.offensives;
    delete s.treasury;
    delete s.deep;
    delete s.rpAuto;
    for (let i = 0; i < 400 && s.status === 'playing'; i++) {
      stepDay(s);
      s.desk.length = 0;
      s.reportQueue.length = 0;
    }
    const after: GameState = s;
    expect(after.treasury?.policy).toBe('balanced');
    expect(checkBooks(s)).toBeLessThan(1e-6);
  });
});
