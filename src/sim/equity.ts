// Who owns the company and what that means: the share register, venture rounds, the listing, the
// share price, the board's faith in the chief executive, the annual meeting and raiders.
import { ACTIVISTS, BOARD_FACES, FACES, INVESTORS, KNIGHTS } from '../data/people';
import { EQUITY, EXEC_EFFECT, OPINIONS, RESEARCH, TAPE_MAX, YEAR } from './constants';
import { boost, dealOf, skillFor } from './effects';
import { equity, netOf, operatingProfit, pay, preTax, raiseEquity, returnEquity, trailing } from './finance';
import { pushNews } from './news';
import { personName } from './people';
import { chance, normal, pick, random, range } from './rng';
import { pushDoc } from './desk';
import { gainRp } from './skills';
import type { AgmItem, AgmResult, DirectorKind, Doc, GameState, Holder } from './types';
import { grouped } from '../data/korean';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const eok = (v: number) => (v >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${grouped(Math.round(v))}억`);

// ---------------------------------------------------------------------------------------------
// The register
// ---------------------------------------------------------------------------------------------
export const outstanding = (s: GameState) => s.equity.shares;
export const founderOf = (s: GameState) => s.equity.holders.find((h) => h.kind === 'founder')!;
export const holderById = (s: GameState, id: number) => s.equity.holders.find((h) => h.id === id);
export const named = (s: GameState) => s.equity.holders.reduce((sum, h) => sum + h.shares, 0);
/** Shares in nobody's name: institutions, foreigners, small investors. */
export const floatShares = (s: GameState) => Math.max(0, s.equity.shares - named(s));
export const stake = (s: GameState, h: Holder) => h.shares / s.equity.shares;
/** The founder's votes together with friendly holders, as a share of all votes. */
export const founderVote = (s: GameState) => s.equity.holders.reduce((sum, h) => sum + (h.kind === 'founder' || h.kind === 'ally' ? h.shares : 0), 0) / s.equity.shares;
export const listed = (s: GameState) => s.equity.listing !== 'private';

export const marketCap = (s: GameState) => (s.equity.price * s.equity.shares) / 10000;
/** What the founder's own shares are worth, 억. */
export const founderWorth = (s: GameState) => (founderOf(s).shares * s.equity.price) / 10000;
export const priceFromValue = (s: GameState, value: number) => (value * 10000) / s.equity.shares;

export function priceChange(s: GameState, days = 30): number {
  const t = s.equity.tape;
  const then = t.length > days ? t[t.length - 1 - days] : (s.history[Math.max(0, s.history.length - 3)]?.price ?? s.equity.price);
  return then > 0 ? (s.equity.price - then) / then : 0;
}

export function addDirector(s: GameState, kind: DirectorKind, holder = -1, name?: string) {
  const used = new Set(s.equity.board.map((d) => d.face));
  const pool = BOARD_FACES.filter((f) => !used.has(f));
  const face = pick(s, pool.length ? pool : BOARD_FACES);
  s.equity.board.push({ id: s.nextId++, name: name ?? personName(s, FACES[face]), face, kind, holder, since: s.day });
}

function removeHolder(s: GameState, h: Holder) {
  s.equity.holders = s.equity.holders.filter((x) => x !== h);
  s.equity.board = s.equity.board.filter((d) => d.holder !== h.id);
}

// ---------------------------------------------------------------------------------------------
// Value
// ---------------------------------------------------------------------------------------------
/** What investors would pay for the whole company, in 억: earnings with growth, or at least book and sales. */
export function companyValue(s: GameState): number {
  const year = trailing(s);
  const before = s.finance.ledgers.slice(-24, -12).reduce((sum, l) => sum + l.revenue, 0);
  const growth = before > 0 ? year.revenue / before - 1 : 0.2;
  const pe = clamp(14 + growth * 40, EQUITY.peLow, EQUITY.peHigh);
  const months = Math.max(1, s.finance.ledgers.slice(-12).length);
  const earnings = (netOf(year) * 12) / months;
  const sales = (year.revenue * 12) / months;
  return Math.max(1, Math.max(earnings * pe, equity(s) * EQUITY.bookFloor, sales * EQUITY.salesFloor));
}

/** Growth over the last year, or over the last quarter while the books are short. */
export function growthRate(s: GameState): number {
  const L = s.finance.ledgers;
  const last3 = L.slice(-3).reduce((a, l) => a + l.revenue, 0);
  const yearAgo = L.slice(-15, -12).reduce((a, l) => a + l.revenue, 0);
  if (yearAgo > 0) return last3 / yearAgo - 1;
  const prev3 = L.slice(-6, -3).reduce((a, l) => a + l.revenue, 0);
  return prev3 > 0 ? Math.pow(last3 / prev3, 4) - 1 : 0;
}

/** Before listing, venture investors price a growing company on its sales. */
export function ventureValue(s: GameState): number {
  const L = s.finance.ledgers.slice(-3);
  const runRate = (L.reduce((a, l) => a + l.revenue, 0) / Math.max(1, L.length)) * 12;
  const g = clamp(growthRate(s), 0, 1);
  return Math.max(companyValue(s), runRate * (EQUITY.psLow + (EQUITY.psHigh - EQUITY.psLow) * g));
}

// ---------------------------------------------------------------------------------------------
// The share price
// ---------------------------------------------------------------------------------------------
export function stepStock(s: GameState) {
  const e = s.equity;
  e.index *= Math.exp(EQUITY.index.drift / YEAR + EQUITY.index.vol * normal(s));
  if (chance(s, EQUITY.index.crash)) {
    e.index *= 0.82;
    pushNews(s, '증시 급락. 외국인 매도에 지수 하루 새 18% 빠져', 2);
  }
  e.indexAvg += (e.index - e.indexAvg) / 240;
  const mood = Math.pow(e.index / e.indexAvg, 1.1);
  e.prev = e.price;
  const target = priceFromValue(s, companyValue(s)) * e.sentiment * mood;
  if (e.listing === 'private') e.price += (target - e.price) * 0.05;
  else {
    e.price += (target - e.price) * EQUITY.drift;
    e.price *= 1 + (random(s) - 0.5) * EQUITY.noise * (e.listing === 'kospi' ? 0.7 : 1);
    e.tape.push(Math.round(e.price));
    if (e.tape.length > TAPE_MAX) e.tape.shift();
  }
  e.price = Math.max(10, e.price);
  e.sentiment += (1 - e.sentiment) * EQUITY.sentimentDecay;
  if (e.price > e.peak) e.peak = e.price;
  if (!listed(s)) return;

  for (const mark of EQUITY.marks) {
    if (e.mark < mark && e.price >= mark) {
      e.mark = mark;
      pushNews(s, `${s.name} 주가 ${grouped(mark / 10000)}만 원 돌파`, 1);
      s.feed.push({ t: 'stock', up: true });
    }
  }

  // Negative equity gets a listed company on the watch list, and a long stay there ends it.
  const sunk = equity(s) < 0;
  e.sunkDays = sunk ? e.sunkDays + 1 : 0;
  if (e.watch < 0 && e.sunkDays >= EQUITY.sunkDays) {
    e.watch = s.day;
    pushNews(s, `${s.name} 자본잠식으로 관리종목 지정`, 2);
    s.feed.push({ t: 'moment', id: 'watchlist' });
  } else if (e.watch >= 0 && !sunk) {
    e.watch = -1;
    pushNews(s, `${s.name} 자본잠식 해소, 관리종목 해제`, 1);
    s.feed.push({ t: 'toast', text: '관리종목에서 풀려났어요', tone: 'good' });
  }

  if (s.day - e.opinionDay >= 90) {
    const year = trailing(s);
    const margin = year.revenue > 0 ? netOf(year) / year.revenue : 0;
    const score = 0.45 + margin * 2 + priceChange(s, 60) * 0.4 - (e.watch >= 0 ? 0.3 : 0) + (s.earnings.credibility - 0.5) * 0.3;
    const opinion = score < 0.2 ? 0 : score < 0.38 ? 1 : score < 0.55 ? 2 : score < 0.72 ? 3 : 4;
    if (opinion !== e.opinion) {
      e.opinion = opinion;
      e.opinionDay = s.day;
      pushNews(s, `증권가, ${s.name} 투자의견 '${OPINIONS[opinion]}'. 목표주가 ${grouped(Math.round((e.price * (opinion >= 3 ? 1.25 : 0.9)) / 100) * 100)}원`, 1);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Venture money
// ---------------------------------------------------------------------------------------------
const ROUND_NAMES: Record<string, string> = { A: '시리즈 A', B: '시리즈 B', pre: '프리IPO' };
export const roundName = (r: string) => ROUND_NAMES[r] ?? r;

/** Monthly: an investor knocks once the company has the numbers for the next round. */
export function stepFunding(s: GameState) {
  const e = s.equity;
  if (listed(s) || e.ipo || s.day < e.nextOffer || s.desk.some((d) => d.kind === 'termsheet')) return;
  const last = s.finance.ledgers[s.finance.ledgers.length - 1]?.revenue ?? 0;
  const year = trailing(s).revenue;
  const vcs = e.holders.filter((h) => h.kind === 'vc');
  const firstRound = vcs.length ? Math.min(...vcs.map((h) => h.day)) : 0;
  for (const round of ['A', 'B', 'pre']) {
    if (e.rounds.includes(round)) continue;
    const r = EQUITY.rounds[round];
    if (round !== 'A' && !e.rounds.includes('A')) return;
    const after = round === 'A' ? r.after : firstRound + r.after;
    if (s.day >= after && last >= r.monthly && year >= r.yearly) offerTermSheet(s, round);
    return;
  }
}

export function offerTermSheet(s: GameState, round: string): Doc {
  const r = EQUITY.rounds[round] ?? EQUITY.rounds.A;
  const share = range(s, r.stake[0], r.stake[1]);
  const pre = ventureValue(s) * boost(s, 'finance', EXEC_EFFECT.valuation, 'growth') * (dealOf(s, 'finance') < 1 ? 1.05 : 1) * range(s, 0.9, 1.12);
  const amount = (pre * share) / (1 - share);
  return pushDoc(s, 'termsheet', { round, investor: pick(s, INVESTORS), amount: Math.round(amount * 10) / 10, pre: Math.round(pre * 10) / 10, seat: r.seat ? 1 : 0, haggled: 0 });
}

export function acceptTerms(s: GameState, doc: Doc) {
  const e = s.equity;
  const amount = Number(doc.data.amount);
  const pre = Number(doc.data.pre);
  const fresh = (e.shares * amount) / pre;
  e.shares += fresh;
  raiseEquity(s, amount);
  const h: Holder = { id: s.nextId++, kind: 'vc', name: String(doc.data.investor), shares: fresh, cost: amount, day: s.day, seat: Number(doc.data.seat) === 1, deadline: s.day + EQUITY.deadlineYears * YEAR, lockup: 0, rival: -1 };
  e.holders.push(h);
  if (h.seat) addDirector(s, 'vc', h.id);
  e.rounds.push(String(doc.data.round));
  e.nextOffer = s.day + 72;
  pushNews(s, `${s.name}, ${h.name}에서 ${roundName(String(doc.data.round))} ${eok(amount)} 투자 유치. 기업가치 ${eok(pre + amount)}`, 1);
  s.feed.push({ t: 'moment', id: 'invested', data: { amount, pre, investor: h.name, round: String(doc.data.round), stake: fresh / e.shares } });
}

/** How likely an investor is to accept a higher price: better with a strong head of finance. */
export const haggleOdds = (s: GameState) => 0.3 + 0.45 * skillFor(s, 'finance', 'growth') + (dealOf(s, 'finance') < 1 ? 0.15 : 0);

/** Asking for a better price works more often with a strong head of finance. */
export function haggle(s: GameState, doc: Doc): boolean {
  if (chance(s, haggleOdds(s))) {
    const pre = Number(doc.data.pre) * EQUITY.haggle;
    const share = Number(doc.data.amount) / (Number(doc.data.pre) + Number(doc.data.amount));
    pushDoc(s, 'termsheet', { ...doc.data, pre: Math.round(pre * 10) / 10, amount: Math.round(((pre * share) / (1 - share)) * 10) / 10, haggled: 1 });
    return true;
  }
  s.equity.nextOffer = s.day + EQUITY.declineWait;
  pushNews(s, `${doc.data.investor}, ${s.name} 투자 검토 중단. 기업가치 눈높이 차이`, 0);
  return false;
}

/** Monthly: a venture investor whose listing deadline passed asks for its money back. */
export function stepDeadlines(s: GameState) {
  if (listed(s)) return;
  for (const h of s.equity.holders) {
    if (h.kind !== 'vc' || h.deadline < 0 || s.day < h.deadline) continue;
    h.deadline = -2;
    s.equity.confidence -= 10;
    pushDoc(s, 'redeem', { holder: h.id });
    return;
  }
}

export const redeemCost = (h: Holder) => h.cost * EQUITY.redeemPremium;

export function redeem(s: GameState, h: Holder): boolean {
  const cost = redeemCost(h);
  // Redeemable preference shares can only be bought back out of retained earnings.
  if (cost > s.cash || cost > s.finance.retained) return false;
  returnEquity(s, cost);
  s.equity.shares -= h.shares;
  removeHolder(s, h);
  pushNews(s, `${s.name}, ${h.name} 투자 지분 ${eok(cost)}에 상환`, 1);
  return true;
}

// ---------------------------------------------------------------------------------------------
// Listing
// ---------------------------------------------------------------------------------------------
export function ipoReady(s: GameState): boolean {
  const e = s.equity;
  if (listed(s) || e.ipo || s.day < e.ipoRetry || s.finance.ledgers.length < EQUITY.ipo.months || equity(s) <= 0) return false;
  const y = trailing(s);
  const v = companyValue(s);
  return (preTax(y) >= EQUITY.ipo.profit && v >= EQUITY.ipo.value) || (y.revenue >= EQUITY.ipo.revenueAlt && v >= EQUITY.ipo.valueAlt);
}

export function startIpo(s: GameState, big: boolean): boolean {
  if (!ipoReady(s) || EQUITY.ipo.prep > s.cash) return false;
  pay(s, 'overhead', EQUITY.ipo.prep);
  s.equity.ipo = { stage: 'review', start: s.day, ready: s.day + EQUITY.ipo.reviewDays, big };
  pushNews(s, `${s.name}, 코스닥 상장 예비심사 청구. ${big ? '대형' : '중소형'} 증권사가 주관`, 1);
  return true;
}

/** Institutions bid for the shares. Growth, margins and the market's mood decide how hard. */
export function bookbuild(s: GameState): { demand: number; price: number } {
  const e = s.equity;
  const y = trailing(s);
  const margin = y.revenue > 0 ? operatingProfit(y) / y.revenue : 0;
  const mood = e.index / Math.max(0.5, e.indexAvg);
  const score = 0.3 + clamp(growthRate(s), -0.3, 1.5) * 0.6 + clamp(margin, -0.2, 0.3) * 2 + (mood - 1) * 3 + (e.ipo?.big ? 0.1 : 0) + (skillFor(s, 'finance', 'growth') - 0.5) * 0.3;
  const demand = Math.round(clamp(30 + 1100 * score + (random(s) - 0.5) * 200, 15, 1800));
  const band = priceFromValue(s, companyValue(s)) * EQUITY.ipo.discount;
  const price = band * (demand < 100 ? 0.85 : demand < 400 ? 1 : demand < 900 ? 1.08 : 1.15);
  return { demand, price: Math.max(100, Math.round(price / 50) * 50) };
}

export function stepIpo(s: GameState) {
  const ipo = s.equity.ipo;
  if (!ipo) return;
  if (ipo.stage === 'review' && s.day >= ipo.ready) {
    ipo.stage = 'book';
    pushDoc(s, 'ipo', bookbuild(s));
  } else if (ipo.stage === 'book' && !s.desk.some((d) => d.kind === 'ipo')) pushDoc(s, 'ipo', bookbuild(s));
}

/** Sells new shares at the offer price and starts trading. */
export function listShares(s: GameState, doc: Doc, size: number) {
  const e = s.equity;
  const ipo = e.ipo;
  const price = Number(doc.data.price);
  const demand = Number(doc.data.demand);
  const fresh = (e.shares * size) / (1 - size);
  const raised = (fresh * price) / 10000;
  const fee = raised * (ipo?.big ? EQUITY.ipo.feeBig : EQUITY.ipo.feeSmall);
  e.shares += fresh;
  raiseEquity(s, raised - fee);
  e.listing = 'kosdaq';
  e.ipo = null;
  e.listedDay = s.day;
  e.offerPrice = price;
  const pop = clamp(0.6 + demand / 350 + (random(s) - 0.5) * 0.4, EQUITY.ipo.firstLow, EQUITY.ipo.firstHigh);
  e.price = price * pop;
  e.prev = price;
  e.peak = e.price;
  e.tape = [Math.round(price), Math.round(e.price)];
  const mood = Math.pow(e.index / e.indexAvg, 1.1);
  e.sentiment = e.price / Math.max(1, priceFromValue(s, companyValue(s)) * mood);
  for (const h of e.holders) if (h.kind === 'vc') h.lockup = s.day + EQUITY.ipo.lockup;
  for (let i = e.board.filter((d) => d.kind === 'outside').length; i < 2; i++) addDirector(s, 'outside');
  e.governance = Math.min(1, e.governance + 0.2);
  e.confidence = Math.min(100, e.confidence + 10);
  pushNews(s, `${s.name} 코스닥 상장. 공모가 ${grouped(price)}원, 첫날 ${Math.round((pop - 1) * 100)}% ${pop >= 1 ? '상승' : '하락'}`, 2);
  gainRp(s, RESEARCH.firsts.listed, 'firsts');
  s.feed.push({ t: 'moment', id: 'listed', data: { offer: price, close: Math.round(e.price), raised: Math.round(raised - fee), demand } });
}

export function withdrawIpo(s: GameState) {
  s.equity.ipo = null;
  s.equity.ipoRetry = s.day + EQUITY.ipo.retryDays;
  s.equity.confidence -= 5;
  pushNews(s, `${s.name}, 수요예측 부진에 상장 철회`, 1);
}

export const canKospi = (s: GameState) =>
  s.equity.listing === 'kosdaq' && s.equity.kospiOn < 0 && marketCap(s) >= EQUITY.kospi.cap && trailing(s).revenue >= EQUITY.kospi.revenue && EQUITY.kospi.cost <= s.cash;

export function moveToKospi(s: GameState): boolean {
  if (!canKospi(s)) return false;
  pay(s, 'overhead', EQUITY.kospi.cost);
  s.equity.kospiOn = s.day + EQUITY.kospi.days;
  pushNews(s, `${s.name}, 코스피 이전 상장 신청`, 1);
  return true;
}

// ---------------------------------------------------------------------------------------------
// Capital
// ---------------------------------------------------------------------------------------------
export const canRights = (s: GameState) => listed(s) && s.equity.watch < 0 && s.day >= s.equity.lastRights + EQUITY.rights.gap && s.equity.confidence >= EQUITY.rights.approve;
/** The market minds a second issue within two years twice as much. */
export const rightsMood = (s: GameState) => EQUITY.rights.mood * (s.day - s.equity.lastRights < 720 ? 2 : 1);
export const rightsAmount = (s: GameState, share: number) => (s.equity.shares * share * s.equity.price * (1 - EQUITY.rights.discount)) / 10000;

export function rights(s: GameState, share: number): boolean {
  if (!EQUITY.rights.shares.includes(share) || !canRights(s)) return false;
  const e = s.equity;
  const raised = rightsAmount(s, share);
  const mood = rightsMood(s);
  e.shares += e.shares * share;
  raiseEquity(s, raised);
  e.sentiment += mood;
  e.price *= 1 + mood;
  e.lastRights = s.day;
  pushNews(s, `${s.name}, 유상증자로 ${eok(raised)} 조달. 주주들은 시큰둥`, 1);
  s.feed.push({ t: 'stock', up: false });
  return true;
}

export const buybackCost = (s: GameState, share: number) => (Math.min(floatShares(s), s.equity.shares * share) * s.equity.price * (1 + EQUITY.buyback.premium)) / 10000;

/** Shares bought on the market and cancelled. Everyone left owns a little more. */
export function buyback(s: GameState, share: number): boolean {
  if (!listed(s) || !EQUITY.buyback.shares.includes(share)) return false;
  const e = s.equity;
  const n = Math.min(floatShares(s), e.shares * share);
  const cost = buybackCost(s, share);
  if (n <= 0 || cost > s.cash) return false;
  e.shares -= n;
  returnEquity(s, cost);
  e.sentiment += EQUITY.buyback.mood;
  if (e.raid) e.raid.support += 0.03;
  pushNews(s, `${s.name}, 자사주 ${eok(cost)} 매입 후 소각`, 1);
  s.feed.push({ t: 'stock', up: true });
  return true;
}

export function setPayout(s: GameState, ratio: number): boolean {
  if (!EQUITY.payouts.includes(ratio)) return false;
  s.equity.payout = ratio;
  return true;
}

// ---------------------------------------------------------------------------------------------
// The board
// ---------------------------------------------------------------------------------------------
/** Monthly. Returns true when the board removes the chief executive. */
export function stepBoard(s: GameState): boolean {
  const e = s.equity;
  const c = EQUITY.confidence;
  e.confidence = clamp(e.confidence, 0, 100);
  if (e.confidence < c.warn && e.warned < 1) {
    e.warned = 1;
    s.feed.push({ t: 'moment', id: 'warning', data: { level: 1 } });
  } else if (e.confidence < c.ultimatum && e.warned < 2) {
    e.warned = 2;
    s.feed.push({ t: 'moment', id: 'warning', data: { level: 2 } });
  } else if (e.confidence >= c.warn + 5) e.warned = 0;
  // Venture holders sell down after the lockup, a fifth of what they hold each quarter.
  // Every third month end after listing, whatever day the listing fell on.
  if (listed(s) && s.day > e.listedDay && Math.floor((s.day - e.listedDay) / 30) % 3 === 0) {
    for (const h of [...e.holders]) {
      if (h.kind !== 'vc' || s.day < h.lockup) continue;
      h.shares *= 1 - EQUITY.ipo.vcSell;
      e.sentiment -= 0.01;
      if (stake(s, h) < 0.05) {
        pushNews(s, `${h.name}, ${s.name} 지분 정리 마치고 이사회에서 물러나`, 0);
        removeHolder(s, h);
      }
    }
  }
  return e.confidence < c.fire && founderVote(s) < 0.5;
}

/** How the board scores the company, -1..1: growth and margins, and once listed the market's verdict. */
export function boardScore(s: GameState): number {
  const y = trailing(s);
  const before = s.finance.ledgers.slice(-24, -12).reduce((sum, l) => sum + l.revenue, 0);
  const growth = before > 0 ? y.revenue / before - 1 : growthRate(s);
  const margin = y.revenue > 0 ? operatingProfit(y) / y.revenue : -0.2;
  let p = 0.45 * clamp(growth, -0.5, 1) + 0.35 * clamp(margin * 6, -1, 1);
  if (listed(s)) {
    const last = s.earnings.quarters.filter((q) => q.released).slice(-1)[0];
    p += 0.15 * clamp((last?.reaction ?? 0) * 6, -1, 1) + 0.15 * clamp(priceChange(s, 250), -1, 1);
  } else p += 0.1;
  return clamp(p, -1, 1);
}

/** Quarterly: the board's faith moves a good way toward what the numbers say. */
export function reviewBoard(s: GameState) {
  const e = s.equity;
  const target = 50 + 45 * boardScore(s);
  e.confidence = clamp(e.confidence + (target - e.confidence) * EQUITY.confidence.pull, 0, 100);
}

/** How willing the public float is to back management, 0..1. */
export function publicSupport(s: GameState): number {
  const e = s.equity;
  const t = e.tape;
  const year = t.length > 250 ? e.price / t[t.length - 250] - 1 : 0;
  return clamp(0.35 + (0.3 * (e.confidence - 50)) / 50 + 0.25 * e.payout + 0.15 * clamp(year, -0.5, 0.5) + 0.15 * e.governance + (e.raid?.support ?? 0), 0.1, 0.9);
}

/** Votes for and against management, by who owns what. */
function sides(s: GameState) {
  const e = s.equity;
  let management = 0;
  let against = 0;
  for (const h of e.holders) {
    if (h.kind === 'founder' || h.kind === 'ally') management += h.shares;
    else if (h.kind === 'vc') {
      if (e.confidence >= 40) management += h.shares;
      else {
        management += h.shares / 2;
        against += h.shares / 2;
      }
    } else against += h.shares;
  }
  return { management, against, public: floatShares(s) * EQUITY.turnout, support: publicSupport(s) };
}

/** The annual general meeting in late March: books, dividend, directors, and any shareholder proposal. */
export function holdAgm(s: GameState): AgmResult {
  const e = s.equity;
  const v = sides(s);
  const cast = v.management + v.against + v.public;
  const items: AgmItem[] = [];
  const managementItem = (title: string, note: string): boolean => {
    const yes = (v.management + v.public * v.support) / cast;
    items.push({ title, yes, passed: yes > 0.5, note });
    return yes > 0.5;
  };
  managementItem('재무제표 승인', `최근 1년 매출 ${eok(trailing(s).revenue)}, 순이익 ${eok(netOf(trailing(s)))}`);
  const due = Math.max(0, netOf(trailing(s))) * e.payout;
  const dividend = Math.min(due, Math.max(0, s.cash));
  let paid = 0;
  if (dividend > 0) {
    const perShare = Math.round((dividend * 10000) / e.shares);
    if (managementItem(`이익 배당 (주당 ${grouped(perShare)}원)`, `배당 총액 ${eok(dividend)}, 배당성향 ${Math.round(e.payout * 100)}%`)) {
      returnEquity(s, dividend);
      paid = dividend;
      e.confidence = Math.min(100, e.confidence + 3);
    }
  }
  if (e.board.filter((d) => d.kind === 'outside').length < 2) {
    if (managementItem('사외이사 선임', '독립적인 사외이사를 이사회에 더해요')) addDirector(s, 'outside');
  }
  // An activist with 3% or more puts its own proposal on the agenda.
  const activist = e.holders.find((h) => (h.kind === 'raider' || h.kind === 'rival') && stake(s, h) >= 0.03);
  if (activist) {
    const yes = (v.against + v.public * (1 - v.support)) / cast;
    const passed = yes > 0.5;
    if (e.payout < 0.3) {
      items.push({ title: `주주제안: 배당성향 50%로 확대 (${activist.name})`, yes, passed, note: passed ? '가결되어 배당성향이 50%가 돼요' : '부결됐어요' });
      if (passed) e.payout = 0.5;
    } else {
      items.push({ title: `주주제안: ${activist.name} 추천 이사 선임`, yes, passed, note: passed ? '이사회에 반대편 이사가 들어와요' : '부결됐어요' });
      if (passed && !e.board.some((d) => d.holder === activist.id)) addDirector(s, activist.kind === 'rival' ? 'rival' : 'raider', activist.id);
    }
  }
  e.governance = clamp(e.governance + (paid > 0 ? 0.03 : -0.02), 0, 1);
  const result: AgmResult = { year: Math.floor(s.day / YEAR), turnout: v.public / Math.max(1, floatShares(s)), dividend: paid, items };
  e.lastAgm = result;
  pushNews(s, `${s.name} 정기 주주총회. ${paid > 0 ? `배당 ${eok(paid)} 확정` : '무배당'}`, 1);
  s.feed.push({ t: 'moment', id: 'agm' });
  return result;
}

// ---------------------------------------------------------------------------------------------
// Raiders
// ---------------------------------------------------------------------------------------------
function startRaid(s: GameState, strategic = false) {
  const e = s.equity;
  const cap = marketCap(s);
  const big = s.rivals.filter((r) => !r.acquired && r.value > cap * (strategic ? 0.6 : 1.5));
  const rival = big.length ? big.reduce((a, b) => (b.value > a.value ? b : a)) : null;
  const h: Holder = { id: s.nextId++, kind: rival ? 'rival' : 'raider', name: rival ? rival.name : pick(s, ACTIVISTS), shares: Math.min(floatShares(s), e.shares * 0.02), cost: (e.shares * 0.02 * e.price) / 10000, day: s.day, seat: false, deadline: -1, lockup: 0, rival: rival ? s.rivals.indexOf(rival) : -1 };
  e.holders.push(h);
  e.raid = { holder: h.id, start: s.day, stage: 'buying', egm: -1, support: 0 };
}

/** Daily: the extraordinary meeting when it is due. Monthly: the raider buys more. Returns true on a lost vote. */
export function stepRaid(s: GameState): boolean {
  const e = s.equity;
  const monthly = s.day % 30 === 0;
  if (!e.raid) {
    if (!monthly || !listed(s) || s.day < e.raidCooldown || founderVote(s) >= EQUITY.raid.founder) return false;
    const pb = marketCap(s) / Math.max(1, equity(s));
    const cheap = pb < EQUITY.raid.pb || e.price <= e.peak * (1 - EQUITY.raid.drop);
    // A founder with too little left invites a strategic buyer whatever the price.
    const exposed = founderVote(s) < EQUITY.raid.exposed;
    if ((cheap && chance(s, EQUITY.raid.chance)) || (exposed && chance(s, EQUITY.raid.exposedChance))) startRaid(s, exposed && !cheap);
    return false;
  }
  const r = e.raid;
  const h = holderById(s, r.holder);
  if (!h) {
    e.raid = null;
    return false;
  }
  if (r.stage === 'buying' && monthly) {
    const before = stake(s, h);
    const buy = Math.min(floatShares(s), e.shares * range(s, EQUITY.raid.buyLow, EQUITY.raid.buyHigh) * Math.max(0.2, 1 - r.support * 2));
    h.shares += buy;
    h.cost += (buy * e.price) / 10000;
    e.sentiment += 0.01;
    const after = stake(s, h);
    for (const mark of [0.05, 0.1, 0.15, 0.2, 0.25]) {
      if (before < mark && after >= mark) {
        pushNews(s, `[대량보유 공시] ${h.name}, ${s.name} 지분 ${(after * 100).toFixed(1)}% 확보. "경영 참여 목적"`, 2);
        if (mark === 0.05) {
          pushDoc(s, 'raid', { holder: h.id });
          s.feed.push({ t: 'moment', id: 'raid', data: { holder: h.id } });
        }
      }
    }
    if (after >= EQUITY.raid.egmAt) {
      r.stage = 'egm';
      r.egm = s.day + EQUITY.raid.egmDays;
      pushNews(s, `${h.name}, ${s.name} 임시주주총회 소집 청구. 이사회 교체 요구`, 2);
      pushDoc(s, 'egm', { holder: h.id });
    }
  }
  if (r.stage === 'egm' && s.day >= r.egm) {
    const v = egmVote(s);
    if (v.raider > v.management) return true;
    pushNews(s, `${s.name} 임시주총 표 대결에서 경영진 승리. ${h.name} 지분 매각`, 2);
    s.feed.push({ t: 'moment', id: 'egm_won', data: { management: v.management, raider: v.raider } });
    removeHolder(s, h);
    e.raid = null;
    e.raidCooldown = s.day + EQUITY.raid.cooldown;
    e.confidence = Math.min(100, e.confidence + 10);
  }
  return false;
}

export function egmVote(s: GameState): { management: number; raider: number } {
  const v = sides(s);
  return { management: v.management + v.public * v.support, raider: v.against + v.public * (1 - v.support) };
}

export function defend(s: GameState, how: 'knight' | 'persuade'): boolean {
  const e = s.equity;
  const r = e.raid;
  if (!r || s.status !== 'playing') return false;
  if (how === 'knight') {
    if (e.holders.some((h) => h.kind === 'ally')) return false;
    const n = e.shares * EQUITY.knight.share;
    const raised = (n * e.price * (1 - EQUITY.knight.discount)) / 10000;
    e.shares += n;
    raiseEquity(s, raised);
    const name = pick(s, KNIGHTS);
    e.holders.push({ id: s.nextId++, kind: 'ally', name, shares: n, cost: raised, day: s.day, seat: false, deadline: -1, lockup: 0, rival: -1 });
    pushNews(s, `${s.name}, 우호 기업 ${name}에 신주 ${(EQUITY.knight.share * 100).toFixed(0)}% 배정. 백기사 등장`, 2);
    return true;
  }
  if (EQUITY.persuadeCost > s.cash) return false;
  pay(s, 'overhead', EQUITY.persuadeCost);
  r.support += 0.06 * (0.5 + e.governance);
  pushNews(s, `${s.name}, 기관투자자 설득 나서. 의결권 대리 행사 권유`, 1);
  return true;
}

/** Daily housekeeping for listing steps and the KOSPI move. */
export function stepListing(s: GameState) {
  stepIpo(s);
  const e = s.equity;
  if (e.kospiOn > 0 && s.day >= e.kospiOn) {
    e.listing = 'kospi';
    e.kospiOn = -1;
    e.sentiment += EQUITY.kospi.mood;
    pushNews(s, `${s.name}, 코스피 이전 상장. 기관 매수세 유입`, 2);
    s.feed.push({ t: 'moment', id: 'kospi' });
  }
}
