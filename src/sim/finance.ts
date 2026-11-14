// The books. Every won that moves goes through here, so the balance sheet always balances:
// cash + receivables + inventory + plant + goodwill = payables + loans + bonds + capital + retained + this month's profit.
import { COUNTRIES } from '../data/world';
import { CREDIT_NAMES, DIFFICULTY, EXEC_EFFECT, FINANCE, LEDGER_MAX, MONTH, SITES, STORE } from './constants';
import { relief, skillFor } from './effects';
import { income } from './market';
import { pushNews } from './news';
import { chance } from './rng';
import type { GameState, Ledger, LedgerKey } from './types';

export const emptyLedger = (day: number): Ledger => ({
  day,
  revenue: 0,
  trade: 0,
  material: 0,
  factoryPay: 0,
  factoryCost: 0,
  writeoff: 0,
  freight: 0,
  tariff: 0,
  marketing: 0,
  officePay: 0,
  rnd: 0,
  overhead: 0,
  depreciation: 0,
  interest: 0,
  fxLoss: 0,
  extra: 0,
  tax: 0,
  partner: 0,
  net: 0,
  cashOp: 0,
  cashInv: 0,
  cashFin: 0,
  cashEnd: 0,
});

// ---------------------------------------------------------------------------------------------
// Moving money
// ---------------------------------------------------------------------------------------------
export function cashOp(s: GameState, amount: number) {
  s.cash += amount;
  s.finance.now.cashOp += amount;
}

export function cashInv(s: GameState, amount: number) {
  s.cash += amount;
  s.finance.now.cashInv += amount;
}

export function cashFin(s: GameState, amount: number) {
  s.cash += amount;
  s.finance.now.cashFin += amount;
}

/** An expense paid in cash today. A negative amount is money coming in under that line. */
export function pay(s: GameState, key: LedgerKey, amount: number) {
  s.finance.now[key] += amount;
  cashOp(s, -amount);
}

/** An expense that uses up something already on the books instead of cash. */
export function book(s: GameState, key: LedgerKey, amount: number) {
  s.finance.now[key] += amount;
}

/** Cash going into something that stays on the books, like a factory. The caller adds the asset. */
export function invest(s: GameState, amount: number) {
  cashInv(s, -amount);
}

/** New shares sold for cash. */
export function raiseEquity(s: GameState, amount: number) {
  cashFin(s, amount);
  s.finance.capital += amount;
}

/** Cash handed back to shareholders, as a dividend or by buying shares back and cancelling them. */
export function returnEquity(s: GameState, amount: number) {
  cashFin(s, -amount);
  s.finance.retained -= amount;
}

/** Bought on credit: the stock goes up and so does what we owe suppliers. */
export function buyOnCredit(s: GameState, amount: number) {
  s.finance.payable += amount;
}

// ---------------------------------------------------------------------------------------------
// Statements
// ---------------------------------------------------------------------------------------------
export const operatingProfit = (l: Ledger) =>
  l.revenue - l.trade - l.material - l.factoryPay - l.factoryCost - l.writeoff - l.freight - l.tariff - l.marketing - l.officePay - l.rnd - l.overhead - l.depreciation;
export const preTax = (l: Ledger) => operatingProfit(l) - l.interest - l.fxLoss - l.extra;
export const netOf = (l: Ledger) => preTax(l) - l.tax - l.partner;
export const grossProfit = (l: Ledger) => l.revenue - l.trade - l.material - l.factoryPay - l.factoryCost - l.writeoff;
export const ebitda = (l: Ledger) => operatingProfit(l) + l.depreciation;

export const fixedAssets = (s: GameState) => s.sites.reduce((sum, x) => sum + x.value, 0);
export const inventoryValue = (s: GameState) => s.sites.reduce((sum, x) => sum + x.stockValue, 0);
export const bondTotal = (s: GameState) => s.finance.bonds.reduce((sum, b) => sum + b.amount, 0);
export const totalAssets = (s: GameState) => s.cash + s.finance.receivable + inventoryValue(s) + fixedAssets(s) + s.finance.goodwill;
export const liabilities = (s: GameState) => s.finance.payable + s.finance.debt + bondTotal(s);
export const equity = (s: GameState) => s.finance.capital + s.finance.retained + netOf(s.finance.now);

/** How far the books are off. Zero, give or take rounding, or there is a bug. */
export const checkBooks = (s: GameState) => Math.abs(totalAssets(s) - liabilities(s) - equity(s));

/** The ledger lines that add up over months, in the ledger's own order. */
const SUMMED = (Object.keys(emptyLedger(0)) as (keyof Ledger)[]).filter((key) => key !== 'day' && key !== 'cashEnd');

/** The last `months` closed months added up. Cash at the end is the latest one. */
export function trailing(s: GameState, months = 12): Ledger {
  const out = emptyLedger(s.day);
  const list = s.finance.ledgers.slice(-months);
  for (const l of list) for (const key of SUMMED) out[key] += l[key];
  out.cashEnd = list[list.length - 1]?.cashEnd ?? s.cash;
  return out;
}

// ---------------------------------------------------------------------------------------------
// The bank and the bond market
// ---------------------------------------------------------------------------------------------
/** What the bank will lend in all, with `asset` more plant on the books. */
export function creditLine(s: GameState, asset = 0): number {
  return Math.max(FINANCE.minLine, FINANCE.ebitdaLine * ebitda(trailing(s)) + FINANCE.assetLine * (fixedAssets(s) + asset) + FINANCE.receivableLine * s.finance.receivable);
}

/** Borrowed from the bank, with an overdraft counted in. Bonds are separate. */
export const borrowings = (s: GameState) => s.finance.debt + Math.max(0, -s.cash);
export const canBorrow = (s: GameState) => Math.max(0, creditLine(s) - borrowings(s));
/** Cash and unused bank line left once `cost` is spent and the gap borrowed; a plant (`asset`) lifts the line. */
export const headroomAfter = (s: GameState, cost: number, asset = 0) =>
  Math.max(0, s.cash - cost) + Math.max(0, creditLine(s, asset) - borrowings(s) - Math.max(0, cost - Math.max(0, s.cash)));
/** Operating cash lost a month, on average over the last three closed months. */
export function monthlyBurn(s: GameState): number {
  const recent = s.finance.ledgers.slice(-3);
  return recent.length ? Math.max(0, -recent.reduce((sum, l) => sum + l.cashOp, 0) / recent.length) : 0;
}
/** The bank rate once `loan` more is borrowed and `asset` more plant stands on the books. */
export const rateWith = (s: GameState, loan: number, asset = 0) =>
  Math.max(0.01, FINANCE.rateBase + s.finance.rateShift + DIFFICULTY[s.difficulty].rate) +
  FINANCE.rateRisk * Math.min(1.4, (borrowings(s) + loan) / Math.max(1, creditLine(s, asset))) * relief(s, 'finance', EXEC_EFFECT.rate, 'risk');
export const interestRate = (s: GameState) => rateWith(s, 0);

export function borrow(s: GameState, amount: number): boolean {
  if (amount <= 0 || amount > canBorrow(s) + 1e-6) return false;
  s.finance.debt += amount;
  cashFin(s, amount);
  return true;
}

/** A loan for a new line or plant, secured on the plant itself, so it may go past the usual line. */
export function facilityLoan(s: GameState, amount: number) {
  if (amount <= 0) return;
  s.finance.debt += amount;
  cashFin(s, amount);
}

/** What the bank would lend for a plant that costs this much: the usual line plus the facility share. */
/** The line, plus a loan secured on the new plant if the cash flow can carry the debt afterwards. */
export function plantFinancing(s: GameState, cost: number): number {
  const facility = FINANCE.facilityShare * cost;
  const cash = ebitda(trailing(s));
  const carried = cash > 0 && borrowings(s) + bondTotal(s) + facility <= FINANCE.maxLeverage * cash;
  return canBorrow(s) + (carried ? facility : 0);
}

export function repay(s: GameState, amount: number): boolean {
  const v = Math.min(amount, s.finance.debt);
  if (v <= 0 || v > s.cash) return false;
  s.finance.debt -= v;
  cashFin(s, -v);
  return true;
}

/** A credit grade from size, leverage and whether the company is still worth anything. 0 AAA .. 9 D. */
export function creditGrade(s: GameState): number {
  const y = trailing(s);
  const debt = borrowings(s) + bondTotal(s);
  const lev = debt <= 0 ? 0 : debt / Math.max(0.1, ebitda(y));
  const size = Math.log10(Math.max(1, y.revenue));
  let g = 6.2 - size * 1.2 + Math.min(4, lev * 0.6);
  if (equity(s) < 0) g += 3;
  if (ebitda(y) <= 0 && debt > 0) g += 2;
  g -= (skillFor(s, 'finance', 'info') - 0.5) * 0.8;
  return Math.max(0, Math.min(CREDIT_NAMES.length - 1, Math.round(g)));
}

export const bondRate = (s: GameState) => FINANCE.bondBase + s.finance.rateShift + FINANCE.bondSpread[s.equity.credit];
export const canIssueBond = (s: GameState, amount: number) => amount > 0 && s.equity.credit <= FINANCE.bondGrade && s.status === 'playing';

export function issueBond(s: GameState, amount: number): boolean {
  if (!canIssueBond(s, amount)) return false;
  s.finance.bonds.push({ id: s.nextId++, amount, rate: bondRate(s), due: s.day + FINANCE.bondYears * 360 });
  cashFin(s, amount);
  pushNews(s, `${s.name}, ${CREDIT_NAMES[s.equity.credit]}등급 회사채 ${Math.round(amount)}억 발행`, 0);
  return true;
}

/** Bonds that come due are paid back, or rolled into the bank loan when the cash is not there. */
function matureBonds(s: GameState) {
  const f = s.finance;
  for (let i = f.bonds.length - 1; i >= 0; i--) {
    const b = f.bonds[i];
    if (b.due > s.day) continue;
    f.bonds.splice(i, 1);
    if (s.cash >= b.amount) cashFin(s, -b.amount);
    else f.debt += b.amount;
  }
}

export const taxRate = (k: number) => FINANCE.taxLow + (FINANCE.taxHigh - FINANCE.taxLow) * income(k);

// ---------------------------------------------------------------------------------------------
// Every day and every month
// ---------------------------------------------------------------------------------------------
/** Money retailers pay in, and money paid out to suppliers, a little every day. */
export function settle(s: GameState) {
  const f = s.finance;
  const inflow = f.receivable / FINANCE.receivableDays;
  f.receivable -= inflow;
  cashOp(s, inflow);
  const outflow = f.payable / STORE.payableDays;
  f.payable -= outflow;
  cashOp(s, -outflow);
}

/** Month end: depreciation, interest, royalties and tax, then the page is turned. */
export function closeMonth(s: GameState) {
  const f = s.finance;
  const l = f.now;

  for (const site of s.sites) {
    if (site.readyOn > s.day) continue;
    const dep = Math.min(site.value, site.value / (SITES.lifeMonths / 2));
    site.value -= dep;
    book(s, 'depreciation', dep);
  }
  const bondInterest = f.bonds.reduce((sum, b) => sum + b.amount * b.rate, 0);
  pay(s, 'interest', (borrowings(s) * interestRate(s) + bondInterest) / 12);
  matureBonds(s);

  // Subsidiaries pay head office a royalty for the recipe, deductible where they are. What is left is
  // taxed there, a partner takes their half, and the rest comes home less withholding tax.
  let foreignTax = 0;
  let partner = 0;
  let abroad = 0;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (k === s.startCountry || (c.mode !== 'branch' && c.mode !== 'jv')) continue;
    if (c.now.revenue <= 0 && c.now.profit === 0) continue;
    const royalty = c.now.revenue * f.royaltyRate;
    const local = c.now.profit - royalty;
    abroad += local;
    const tax = Math.max(0, local) * taxRate(k);
    let after = local - tax;
    if (c.mode === 'jv' && after > 0) {
      const theirs = after * 0.5;
      partner += theirs;
      after -= theirs;
    }
    foreignTax += tax + Math.max(0, after) * FINANCE.withholding + royalty * FINANCE.withholding * 0.5;
  }
  const homeTax = Math.max(0, preTax(l) - abroad) * FINANCE.homeTax;
  pay(s, 'tax', foreignTax + homeTax);
  pay(s, 'partner', partner);

  // Too much royalty and somebody's tax office asks why.
  const audit = (FINANCE.auditPerYear / 12) * relief(s, 'finance', 0.5, 'risk');
  if (f.royaltyRate > FINANCE.safeRoyalty && chance(s, ((f.royaltyRate - FINANCE.safeRoyalty) / 0.03) * audit)) {
    const fine = Math.max(1, FINANCE.auditFine + l.revenue * 0.15);
    pay(s, 'extra', fine);
    s.equity.sentiment -= 0.06;
    pushNews(s, `${s.name}, 이전가격 세무조사로 추징금 ${fine.toFixed(1)}억`, 2);
    s.feed.push({ t: 'toast', text: `이전가격 세무조사: 추징금 ${fine.toFixed(1)}억. 로열티율을 낮추면 위험이 줄어요`, tone: 'bad' });
  }

  l.net = netOf(l);
  l.cashEnd = s.cash;
  f.retained += l.net;
  f.ledgers.push(l);
  if (f.ledgers.length > LEDGER_MAX) f.ledgers.shift();
  f.now = emptyLedger(s.day);
  // A rate shock, up or down, wears off over a year or so.
  f.rateShift = f.rateShift > 0 ? Math.max(0, f.rateShift - 0.0025) : Math.min(0, f.rateShift + 0.0025);
  for (const c of s.countries) {
    c.last = c.now;
    c.now = { revenue: 0, profit: 0, kg: 0 };
  }
  s.equity.credit = creditGrade(s);
}

/** Going under: the bank stops extending once the credit line is gone for long enough. */
export function stepSolvency(s: GameState): boolean {
  const f = s.finance;
  const over = s.cash < 0 && borrowings(s) > creditLine(s);
  f.brokeDays = over ? f.brokeDays + 1 : 0;
  if (s.cash < 0 && !s.warned.cash) {
    s.warned.cash = true;
    s.feed.push({ t: 'moment', id: 'cash_short' });
  }
  if (s.cash > 10) s.warned.cash = false;
  return f.brokeDays >= FINANCE.brokeDays;
}

export const isMonthEnd = (day: number) => day % MONTH === 0;
export const countryName = (k: number) => COUNTRIES[k].name;
