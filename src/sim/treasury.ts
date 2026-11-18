// The treasury running the cash on its own. A band after Miller & Orr (1966): below the floor it borrows
// back up to the return point, above the ceiling it pays the bank back down to it, and between the two it
// leaves the cash alone, so it moves seldom and in round sums. Once a month it also does what a finance
// team does without asking: moves a bank loan into a cheaper bond, hedges once the currencies cost more
// than the hedge, books the recipe royalty while it saves tax, and sets a dividend once the company is
// listed and in the black. The chief executive picks how big a cushion it keeps, or switches it off;
// whatever is done by hand still works, and the treasury carries on from there.
import { FINANCE, MONTH, TREASURY } from './constants';
import { listed, setPayout } from './equity';
import { bondRate, borrow, borrowings, canIssueBond, creditLine, ebitda, interestRate, issueBond, monthlyBurn, repay, taxRate, trailing } from './finance';
import type { GameState, TreasuryPolicy, TreasuryState } from './types';

export const POLICIES: TreasuryPolicy[] = ['off', 'safe', 'balanced', 'bold'];

export const treasuryOf = (s: GameState): TreasuryState => (s.treasury ??= { policy: 'balanced', log: [] });
export const treasuryOn = (s: GameState) => treasuryOf(s).policy !== 'off';

const eok = (v: number) => (Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${Math.abs(v) >= 100 ? Math.round(v).toLocaleString('ko-KR') : v.toFixed(1).replace(/\.0$/, '')}억`);
const pct = (v: number) => `${(v * 100).toFixed(1).replace(/\.0$/, '')}%`;

/** Money that goes out in a month whatever sells: pay, rent, research, advertising, the plants, interest; or the losses, if more. 억. */
export function monthlyNeed(s: GameState): number {
  const l = s.finance.ledgers[s.finance.ledgers.length - 1];
  const fixed = l ? l.officePay + l.overhead + l.rnd + l.marketing + l.factoryPay + l.factoryCost + l.interest : 0;
  return Math.max(TREASURY.floor, fixed, monthlyBurn(s));
}

export interface Band {
  low: number;
  aim: number;
  high: number;
}

/** The floor, the return point a third of the way up, and the ceiling, for a policy. */
export function bandOf(s: GameState, policy: TreasuryPolicy = treasuryOf(s).policy): Band {
  const low = (TREASURY.months[policy] ?? TREASURY.months.balanced) * monthlyNeed(s);
  const high = low * (TREASURY.spread[policy] ?? TREASURY.spread.balanced);
  return { low, aim: low + (high - low) / 3, high };
}

/**
 * Tax saved in a month by booking the safe royalty on the subsidiaries abroad, from last month's books;
 * below zero it costs. A won moved home pays home tax and half the withholding instead of the tax there
 * and the withholding on the dividend; out of a joint venture it also stops being half the partner's.
 */
export function royaltySaving(s: GameState, rate = FINANCE.safeRoyalty): number {
  const w = FINANCE.withholding;
  let v = 0;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (k === s.startCountry || (c.mode !== 'branch' && c.mode !== 'jv')) continue;
    const r = c.last.revenue * rate;
    if (r <= 0) continue;
    const t = taxRate(k);
    const kept = c.mode === 'jv' ? 0.5 * (1 - t) * (1 + w) : (1 - t) * w;
    v += r * (c.last.profit - r > 0 ? t + kept - FINANCE.homeTax - w * 0.5 : -(FINANCE.homeTax + w * 0.5));
  }
  return v;
}

function note(s: GameState, text: string, amount: number) {
  const t = treasuryOf(s);
  t.log.unshift({ day: s.day, text, amount });
  if (t.log.length > TREASURY.keep) t.log.length = TREASURY.keep;
  s.feed.push({ t: 'treasury', text, amount });
}

export function setTreasury(s: GameState, policy: TreasuryPolicy): boolean {
  if (!POLICIES.includes(policy)) return false;
  treasuryOf(s).policy = policy;
  return true;
}

/** Whether the last three closed months lost money before interest and depreciation. */
export const losing = (s: GameState) => s.finance.ledgers.length > 0 && ebitda(trailing(s, 3)) < 0;

/** What the treasury may still borrow for its cushion: up to its share of the bank line, a smaller one while losing money. */
export function cushionRoom(s: GameState, policy: TreasuryPolicy = treasuryOf(s).policy): number {
  const share = (losing(s) ? TREASURY.lossShare : TREASURY.lineShare)[policy] ?? 0;
  return Math.max(0, creditLine(s) * share - borrowings(s));
}

/** Daily: the cash band, and on the first day of a month the rest of the standing orders. */
export function stepTreasury(s: GameState) {
  const t = treasuryOf(s);
  if (t.policy === 'off') return;
  const { low, aim, high } = bandOf(s, t.policy);
  if (s.cash < low) {
    const v = Math.min(Math.ceil(aim - s.cash), Math.floor(cushionRoom(s, t.policy)));
    if (v >= 1 && borrow(s, v)) note(s, `현금이 하한 ${eok(low)} 밑으로 내려가 운영자금 ${eok(v)}을 빌렸어요`, v);
  } else if (s.cash > high && s.finance.debt >= 1) {
    const v = Math.floor(Math.min(s.finance.debt, s.cash - aim));
    if (v >= 1 && repay(s, v)) note(s, `현금이 상한 ${eok(high)}을 넘어 은행 빚 ${eok(v)}을 갚았어요`, v);
  }
  if (s.day % MONTH === 1) monthly(s, t.policy);
}

function monthly(s: GameState, policy: TreasuryPolicy) {
  const f = s.finance;
  // Bank debt into a bond once the grade makes the bond cheaper. The bond money pays the bank first.
  const rate = bondRate(s);
  if (f.debt >= TREASURY.bondAt && rate + TREASURY.bondGain < interestRate(s)) {
    const amount = Math.round(f.debt);
    if (canIssueBond(s, amount) && issueBond(s, amount)) {
      repay(s, Math.min(f.debt, amount));
      note(s, `은행 빚 ${eok(amount)}을 금리 연 ${pct(rate)} 회사채로 바꿨어요`, amount);
    }
  }
  const y = trailing(s);
  if (!f.hedged && y.revenue > 0 && y.fxLoss / y.revenue > TREASURY.hedgeAt) {
    f.hedged = true;
    note(s, `지난 1년 환차손이 ${eok(y.fxLoss)}이라 환헤지를 시작했어요`, 0);
  }
  // A royalty above the safe rate is the chief executive's own gamble with the tax office; left alone.
  if (f.royaltyRate <= FINANCE.safeRoyalty) {
    const saving = royaltySaving(s);
    const want = saving > 0.01 ? FINANCE.safeRoyalty : saving < -0.01 ? 0 : f.royaltyRate;
    if (want !== f.royaltyRate) {
      f.royaltyRate = want;
      note(s, want ? `해외 법인 로열티율을 ${pct(want)}로 정했어요. 세금이 한 달 약 ${eok(saving)} 줄어요` : '해외 법인 로열티율을 0%로 내렸어요. 지금은 로열티가 세금을 늘려요', 0);
    }
  }
  if (listed(s) && s.equity.payout === 0 && y.net > 0 && setPayout(s, TREASURY.payout[policy])) note(s, `흑자 상장사라 배당성향을 ${pct(TREASURY.payout[policy])}로 정했어요`, 0);
}
