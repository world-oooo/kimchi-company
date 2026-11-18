// One day of the company, in order, and every decision the player can make.
import { EQUITY, GOAL, HISTORY_EVERY, MONTH, YEAR } from './constants';
import { stepAdoption } from './adoption';
import { answer, stepPapers } from './desk';
import { stepEarnings } from './earnings';
import { stepEvents } from './events';
import { buyback, defend, founderWorth, holdAgm, listed, moveToKospi, rights, setPayout, startIpo, stepBoard, stepDeadlines, stepFunding, stepListing, stepRaid, stepStock } from './equity';
import { borrow, closeMonth, issueBond, repay, settle, stepSolvency, trailing } from './finance';
import { acquire, build, enter, exitMarket, expand, fitLineup, hireTeam, recallInformant, regionDeal, runCampaign, sendInformant, setAd, setRegionalHq, setTier, stepCosts, stepInformants, stepSites, stepSpill, stepWorld, toggleChannel, toggleLineup } from './ops';
import { fire, grantOptions, hire, scout, setWage, stepPayroll, stepPeople } from './people';
import { closeOpsMonth, setContract, setOutput, setTarget, stepAging, stepPlantCosts, stepProduction, stepQuality, stepRaw, stepSales, stepTransits } from './production';
import { sign, stepProposals, turnDown } from './proposals';
import { buyRival, stepRace, stepRivals } from './rivals';
import { collect, collectAll, learn, stepResearch } from './skills';
import { sendSpy, stepSpies } from './spy';
import { stepGoals } from './goals';
import { stepUnlocks } from './unlock';
import { noteFix, setPriority, setTopUp, stepShortages } from './supply';
import { resetDelegation, setDelegation, stepDelegation } from './delegate';
import { stepReviews } from './reviews';
import { convertRp, deepen, setRpAuto, stepRpAuto } from './deep';
import { MARKETS } from './market';
import { counter, followLeader, stepOffensives } from './offensive';
import { setTreasury, stepTreasury } from './treasury';
import type { EndReason, GameAction, GameState } from './types';

export function stepDay(s: GameState) {
  if (s.status !== 'playing') return;
  s.day++;
  stepWorld(s);
  stepRaw(s);
  stepAdoption(s);
  stepProduction(s);
  stepSales(s);
  stepShortages(s);
  stepAging(s);
  stepPlantCosts(s);
  stepPayroll(s);
  stepCosts(s);
  stepSpill(s);
  stepTransits(s);
  settle(s);
  stepInformants(s);
  stepSites(s);
  stepResearch(s);
  stepSpies(s);
  stepEvents(s);
  stepStock(s);
  stepListing(s);
  stepProposals(s);
  stepDelegation(s, (a) => applyAction(s, a));
  stepPapers(s);
  stepPeople(s);
  stepReviews(s);
  stepOffensives(s);
  stepTreasury(s);
  if (stepRaid(s)) return finish(s, false, 'takeover');
  if (s.day % MONTH === 0) {
    closeMonth(s);
    closeOpsMonth(s);
    stepQuality(s);
    stepRivals(s);
    stepRace(s);
    stepFunding(s);
    stepDeadlines(s);
    resetDelegation(s);
    stepRpAuto(s);
    if (s.day % YEAR === 90 && listed(s)) holdAgm(s);
    checkGoal(s);
    if (s.status !== 'playing') return;
    // 아주 매운맛: the board's patience runs out.
    if (s.difficulty === 3 && !s.goalDone && s.day >= GOAL.veryHotDays) return finish(s, false, 'deadline');
    if (stepBoard(s)) return finish(s, false, 'dismissed');
  }
  stepEarnings(s);
  stepUnlocks(s);
  stepGoals(s);
  if (s.day % HISTORY_EVERY === 0) recordHistory(s);
  if (stepSolvency(s)) finish(s, false, 'bankrupt');
  else if (s.equity.watch >= 0 && s.day - s.equity.watch >= EQUITY.watchDays) finish(s, false, 'delisted');
}

function recordHistory(s: GameState) {
  const t = s.totals;
  const last = s.finance.ledgers[s.finance.ledgers.length - 1];
  s.history.push({ day: s.day, customers: t.i, loyal: t.d, rival: t.c, countries: t.active, price: s.equity.price, cash: s.cash, revenue: last?.revenue ?? 0, net: last?.net ?? 0 });
  if (s.history.length > 1200) s.history.splice(0, 2);
}

export const goalProgress = (s: GameState) => ({
  revenue: trailing(s).revenue / GOAL.revenue,
  countries: s.totals.active / GOAL.countries,
  customers: (s.totals.i + s.totals.d) / GOAL.customers,
});

function checkGoal(s: GameState) {
  if (s.goalDone) return;
  s.totals.active = s.countries.filter((c) => c.mode !== 'none').length;
  const g = goalProgress(s);
  if (g.revenue >= 1 && g.countries >= 1 && g.customers >= 1) finish(s, true, 'goal');
}

function finish(s: GameState, won: boolean, reason: EndReason) {
  s.status = 'ended';
  const stars = won ? (s.day <= GOAL.starThree ? 3 : s.day <= GOAL.starTwo ? 2 : 1) : 0;
  // The score is what the founder's own shares are worth at the end, in 억.
  s.end = { won, reason, day: s.day, stars, score: Math.round(founderWorth(s)) };
  recordHistory(s);
}

/** Having reached the goal, the player can go on running the company. */
export function keepGoing(s: GameState) {
  s.status = 'playing';
  s.goalDone = true;
}

/** Every player decision goes through here. Returns false when the action is not allowed. An action
 *  that answers a shortage is written into the case, so its effect can be shown later. */
export function applyAction(s: GameState, a: GameAction): boolean {
  const ok = act(s, a);
  if (ok) noteFix(s, a);
  return ok;
}

function act(s: GameState, a: GameAction): boolean {
  if (s.status !== 'playing') return false;
  switch (a.type) {
    case 'informant':
      return sendInformant(s, a.country, a.level);
    case 'recall':
      return recallInformant(s, a.country);
    case 'closeReport':
      return s.reportQueue.shift() !== undefined;
    case 'hireTeam':
      return hireTeam(s);
    case 'enter': {
      // A market new to us may draw a rival in after us.
      const fresh = s.countries[a.country]?.mode === 'none';
      const ok = refreshActive(s, enter(s, a.country, a.mode));
      if (ok && fresh) followLeader(s, MARKETS[a.country].region);
      return ok;
    }
    case 'exit':
      return refreshActive(s, exitMarket(s, a.country));
    case 'channel':
      return toggleChannel(s, a.country, a.channel);
    case 'lineup':
      return toggleLineup(s, a.country, a.kimchi);
    case 'fitLineup':
      return fitLineup(s, a.country);
    case 'tier':
      return setTier(s, a.country, a.tier);
    case 'ad':
      return setAd(s, a.country, a.amount);
    case 'campaign':
      return runCampaign(s, a.id);
    case 'build':
      return build(s, a.kind, a.country);
    case 'expand':
      return expand(s, a.country, a.lines);
    case 'expandAll':
      return a.countries.map((k) => expand(s, k, a.lines)).some(Boolean);
    case 'output':
      return setOutput(s, a.country, a.plan);
    case 'target':
      return setTarget(s, a.days);
    case 'contract':
      return setContract(s, a.share);
    case 'skill': {
      if (!learn(s, a.id)) return false;
      s.warned.firstSkill = true;
      return true;
    }
    case 'collect':
      return collect(s, a.coin) >= 0;
    case 'collectAll':
      return collectAll(s) >= 0;
    case 'spy':
      return sendSpy(s, a.rival, a.deep);
    case 'acquire':
      return refreshActive(s, acquire(s, a.country));
    case 'regionalHq':
      return setRegionalHq(s, a.country);
    case 'hire':
      return hire(s, a.candidate);
    case 'fire':
      return fire(s, a.role);
    case 'scout':
      return scout(s, a.role);
    case 'grant':
      return grantOptions(s, a.role);
    case 'wage':
      return setWage(s, a.level);
    case 'borrow':
      return borrow(s, a.amount);
    case 'repay':
      return repay(s, a.amount);
    case 'bond': {
      if (!issueBond(s, a.amount)) return false;
      // The money from a bond goes first to the dearer bank loan.
      if (s.finance.debt > 0) repay(s, Math.min(s.finance.debt, a.amount));
      return true;
    }
    case 'royalty':
      if (!(a.rate >= 0 && a.rate <= 0.1)) return false;
      s.finance.royaltyRate = a.rate;
      return true;
    case 'hedge':
      s.finance.hedged = a.on;
      return true;
    case 'ipo':
      return startIpo(s, a.big);
    case 'kospi':
      return moveToKospi(s);
    case 'rights':
      return rights(s, a.share);
    case 'buyback':
      return buyback(s, a.share);
    case 'payout':
      return setPayout(s, a.ratio);
    case 'defend':
      return defend(s, a.how);
    case 'buyRival':
      return refreshActive(s, buyRival(s, a.rival));
    case 'approve':
      return sign(s, a.id, (x) => applyAction(s, x));
    case 'reject':
      return turnDown(s, a.id);
    case 'answer':
      return answer(s, a.id, a.choice);
    case 'priority':
      return setPriority(s, a.country, a.on);
    case 'topUp':
      return setTopUp(s, a.country, a.on);
    case 'delegate':
      return setDelegation(s, a.role, a.budget);
    case 'regionDeal': {
      const ok = refreshActive(s, regionDeal(s, a.region).length > 0);
      if (ok) followLeader(s, a.region, 2);
      return ok;
    }
    case 'counter':
      return counter(s, a.id, a.how);
    case 'deep':
      return deepen(s, a.branch);
    case 'convertRp':
      return convertRp(s, a.to);
    case 'rpAuto':
      return setRpAuto(s, a.mode);
    case 'treasury':
      return setTreasury(s, a.policy);
  }
}

function refreshActive(s: GameState, done: boolean): boolean {
  if (done) s.totals.active = s.countries.filter((c) => c.mode !== 'none').length;
  return done;
}
