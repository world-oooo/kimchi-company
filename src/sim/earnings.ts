// The quarterly rhythm of a listed company: analysts set expectations, results come out a week after
// the quarter closes, and the price jumps by how far they beat or missed. Every December the chief
// executive sets next year's plan; once listed, the plan is guidance the market holds you to.
import { EARNINGS, QUARTER, YEAR } from './constants';
import { relief } from './effects';
import { listed, reviewBoard } from './equity';
import { netOf, operatingProfit } from './finance';
import { pushNews } from './news';
import { payBonus } from './people';
import { random } from './rng';
import { pushDoc } from './desk';
import type { GameState, PlanState, Quarter } from './types';
import { grouped } from '../data/korean';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const eok = (v: number) => `${grouped(Math.round(v))}억`;

/** The three closed months that make up quarter n. A ledger's day is the day its month began. */
export function quarterBooks(s: GameState, n: number): { revenue: number; op: number; net: number } {
  const from = n * QUARTER;
  const to = from + QUARTER;
  let revenue = 0;
  let op = 0;
  let net = 0;
  for (const l of s.finance.ledgers) {
    if (l.day < from || l.day >= to) continue;
    revenue += l.revenue;
    op += operatingProfit(l);
    net += netOf(l);
  }
  return { revenue, op, net };
}

export const yearOf = (day: number) => Math.floor(day / YEAR);
export const planFor = (s: GameState, year: number): PlanState | undefined => s.earnings.plans.find((p) => p.year === year);

/** What analysts expect for quarter n: our guidance as far as they believe it, and the trend. */
export function consensusFor(s: GameState, n: number): { rev: number; op: number } {
  const qs = s.earnings.quarters;
  const last = qs[qs.length - 1];
  if (!last) return { rev: 0, op: 0 };
  // Analysts start from the same quarter last year, grown at the yearly pace, so the seasons line up.
  const yearAgo = qs.find((q) => q.n === n - 4);
  const recent4 = qs.slice(-4).reduce((a, q) => a + q.revenue, 0);
  const before4 = qs.slice(-8, -4).reduce((a, q) => a + q.revenue, 0);
  const recent = qs.slice(-5);
  let growth = 0;
  for (let i = 1; i < recent.length; i++) if (recent[i - 1].revenue > 0) growth += recent[i].revenue / recent[i - 1].revenue - 1;
  growth = recent.length > 1 ? clamp(growth / (recent.length - 1), -0.1, 0.3) : 0.05;
  const momentum = last.revenue * (1 + growth);
  // Same quarter a year ago grown at the yearly pace keeps the seasons; the recent pace keeps up with a fast grower.
  const rev = yearAgo && before4 > 0 ? 0.5 * yearAgo.revenue * (1 + clamp(recent4 / before4 - 1, -0.3, 1.2)) + 0.5 * momentum : momentum;
  const lastFour = qs.slice(-4);
  const fourRev = lastFour.reduce((a, q) => a + q.revenue, 0);
  const margin = fourRev > 0 ? lastFour.reduce((a, q) => a + q.op, 0) / fourRev : 0;
  let cRev = rev;
  let cOp = rev * margin;
  const plan = planFor(s, Math.floor(n / 4));
  if (plan) {
    // A believed plan pulls the numbers up to it; a company running ahead of its plan is judged on its pace.
    const w = s.earnings.credibility;
    cRev = w * Math.max(plan.revenue / 4, rev) + (1 - w) * rev;
    cOp = w * Math.max(plan.op / 4, rev * margin) + (1 - w) * rev * margin;
  }
  const noise = 1 + (random(s) - 0.5) * 0.1 * relief(s, 'finance', 0.5, 'info');
  return { rev: cRev * noise, op: cOp * noise };
}

/** Daily: close a quarter, release it a week later, and ask for next year's plan in December. */
export function stepEarnings(s: GameState) {
  const e = s.earnings;
  if (s.day > 0 && s.day % QUARTER === 0) {
    const n = s.day / QUARTER - 1;
    const b = quarterBooks(s, n);
    const q: Quarter = { n, day: s.day, ...b, consRev: e.cons?.rev ?? b.revenue, consOp: e.cons?.op ?? b.op, reaction: 0, released: false };
    e.quarters.push(q);
    if (e.quarters.length > 80) e.quarters.shift();
    e.cons = consensusFor(s, n + 1);
  }
  const due = e.quarters.find((q) => !q.released && s.day >= q.day + EARNINGS.releaseDelay);
  if (due) release(s, due);
  if (s.day % YEAR === EARNINGS.planDay && !s.desk.some((d) => d.kind === 'plan')) pushDoc(s, 'plan', planForecast(s));
}

/** The results are out. Returns the share price move. */
export function release(s: GameState, q: Quarter): number {
  q.released = true;
  const e = s.equity;
  const sr = q.consRev > 0 ? (q.revenue - q.consRev) / q.consRev : 0;
  const so = (q.op - q.consOp) / Math.max(Math.abs(q.consOp), Math.abs(q.consRev) * 0.02, 0.5);
  const quarterName = `${yearOf(q.day - 1) + 2027}년 ${(q.n % 4) + 1}분기`;
  if (listed(s)) {
    let r = EARNINGS.revWeight * sr + EARNINGS.opWeight * clamp(so, -1, 1);
    r = clamp(r, -EARNINGS.maxDown, EARNINGS.maxUp) + (random(s) - 0.5) * 0.004;
    q.reaction = r;
    e.price *= 1 + r;
    e.sentiment *= 1 + r * 0.5;
    if (e.tape.length) e.tape[e.tape.length - 1] = Math.round(e.price);
    const word = so > EARNINGS.surprise ? '어닝 서프라이즈' : so < -EARNINGS.surprise ? '어닝 쇼크' : '시장 예상 부합';
    pushNews(s, `${s.name} ${quarterName} 영업이익 ${eok(q.op)}, ${word}. 주가 ${r >= 0 ? '+' : ''}${(r * 100).toFixed(1)}%`, Math.abs(r) > 0.08 ? 2 : 1);
    s.feed.push({ t: 'moment', id: 'earnings', data: { n: q.n } });
    s.feed.push({ t: 'stock', up: r >= 0 });
  }
  // The board reads the same numbers.
  const before = e.confidence;
  reviewBoard(s);
  if (!listed(s)) {
    const moved = Math.round(e.confidence) - Math.round(before);
    s.feed.push({ t: 'toast', text: `${quarterName} 이사회 보고: 매출 ${eok(q.revenue)}, 영업이익 ${eok(q.op)}. 신임 ${Math.round(e.confidence)}${moved ? ` (${moved > 0 ? '+' : ''}${moved})` : ''}`, tone: moved >= 0 ? 'info' : 'bad' });
  }
  if (q.n % 4 === 3) judgeYear(s, Math.floor(q.n / 4));
  return q.reaction;
}

/** The finance chief's base case for next year. */
export function planForecast(s: GameState): { revenue: number; op: number } {
  const L = s.finance.ledgers;
  // A whole year so the seasons even out, or the last half-year's pace for a young company.
  const year = L.slice(-12).reduce((a, l) => a + l.revenue, 0);
  const half = L.slice(-6);
  const pace = (half.reduce((a, l) => a + l.revenue, 0) / Math.max(1, half.length)) * 12;
  const before = L.slice(-24, -12).reduce((a, l) => a + l.revenue, 0);
  const growth = before > 0 ? clamp(year / before - 1, -0.1, 0.6) : 0.3;
  const run = Math.max(year, pace * 0.95);
  const six = L.slice(-6);
  const r6 = six.reduce((a, l) => a + l.revenue, 0);
  const margin = r6 > 0 ? clamp(six.reduce((a, l) => a + operatingProfit(l), 0) / r6, -0.15, 0.3) : 0;
  const revenue = Math.max(1, run * (1 + growth * 0.8));
  return { revenue: Math.round(revenue), op: Math.round(revenue * margin) };
}

export function setPlan(s: GameState, level: number, base: { revenue: number; op: number }) {
  const f = EARNINGS.levels[level] ?? 1;
  const year = yearOf(s.day) + 1;
  const op = base.op >= 0 ? base.op * f : base.op * (2 - f);
  s.earnings.plans = s.earnings.plans.filter((p) => p.year !== year && p.year >= year - 2);
  s.earnings.plans.push({ year, revenue: Math.round(base.revenue * f), op: Math.round(op), level });
  if (listed(s)) {
    const move = (f - 1) * EARNINGS.guidanceMood * s.earnings.credibility;
    s.equity.price *= 1 + move;
    s.equity.sentiment *= 1 + move;
    pushNews(s, `${s.name}, ${year + 2027}년 매출 ${eok(base.revenue * f)}, 영업이익 ${eok(op)} 가이던스 제시`, 1);
  }
}

/** After the fourth quarter: did the company do what it said it would? */
function judgeYear(s: GameState, year: number) {
  const plan = planFor(s, year);
  if (!plan) return;
  const qs = s.earnings.quarters.filter((q) => Math.floor(q.n / 4) === year);
  const revenue = qs.reduce((a, q) => a + q.revenue, 0);
  const op = qs.reduce((a, q) => a + q.op, 0);
  const rev = plan.revenue > 0 ? revenue / plan.revenue : 1;
  const opHit = plan.op > 0 ? op / plan.op : op >= plan.op ? 1 : 0.5;
  const score = 0.65 * Math.min(1.2, rev) + 0.35 * Math.min(1.2, Math.max(0, opHit));
  const e = s.earnings;
  if (score >= 0.97) {
    e.credibility = Math.min(1, e.credibility + 0.1);
    s.equity.confidence = Math.min(100, s.equity.confidence + 6);
    const bonus = payBonus(s);
    pushNews(s, `${s.name}, ${year + 2027}년 사업계획 달성${bonus > 0 ? `. 임원 성과급 ${eok(bonus)}` : ''}`, 1);
  } else {
    e.credibility = Math.max(0.1, e.credibility - 0.15 * Math.min(1, (1 - score) * 4));
    s.equity.confidence = Math.max(0, s.equity.confidence - clamp((1 - score) * 60, 2, 15));
    pushNews(s, `${s.name}, ${year + 2027}년 목표 미달. 달성률 ${Math.round(score * 100)}%`, 1);
  }
}
