import { COMBOS } from '../data/kimchis';
import { ALL_TRAITS, CHILDREN, TRAITS } from '../data/traits';
import { COUNTRIES, TOTAL_POP } from '../data/world';
import { CASH, COMPANY, END, HISTORY_EVERY, STARS, TREND } from './constants';
import { canDividend, canRaise, DECISION, payDividend, raiseCapital, stepCompany, stepDecisions } from './company';
import { stepEvents, stepFlavor } from './events';
import { noteFirstLoyalty, stepAwareness, stepGovernments, stepRival } from './humans';
import { build, found, recallInformant, refreshFit, sellStake, sendInformant, ship, startDev, stepCorps, stepInformants, stepShipments, stepSites, support } from './market';
import { pushNews } from './news';
import { chance, pick, random, weighted } from './rng';
import { refreshTotals, spawnBubble, stepBorders, stepInternal } from './spread';
import { canEvolve, computeStats, devolveCost, evolveCost, isHoldingChildren, isUnlocked, rivalFraction, rivalRequired } from './stats';
import { stepTransits } from './transit';
import type { GameAction, GameState } from './types';

export function stepDay(s: GameState) {
  if (s.status !== 'playing') return;
  s.day++;
  stepInternal(s);
  stepBorders(s);
  stepTransits(s);
  stepShipments(s);
  refreshTotals(s);
  stepAwareness(s);
  stepGovernments(s);
  stepRival(s);
  stepCash(s);
  stepTrend(s);
  stepEvents(s);
  stepFlavor(s);
  stepInformants(s);
  stepSites(s);
  stepDevs(s);
  stepCorps(s);
  stepCompany(s);
  stepDecisions(s);
  noteFirstLoyalty(s);
  if (s.day % HISTORY_EVERY === 0) recordHistory(s);
  checkEnd(s);
}

function recordHistory(s: GameState) {
  const t = s.totals;
  s.history.push({ day: s.day, customers: t.i, loyal: t.d, healthy: t.h, switched: t.c, rival: rivalFraction(s), countries: t.active, buzz: s.stats.buzz, hype: s.stats.hype, addict: s.stats.addict, price: s.company.price });
}

function addCash(s: GameState, amount: number) {
  s.cashFrac += amount;
  const whole = Math.floor(s.cashFrac);
  if (whole > 0) {
    s.cashFrac -= whole;
    s.cash += whole;
    s.cashEarned += whole;
  }
}

function stepCash(s: GameState) {
  const t = s.totals;
  const st = s.stats;
  if (t.i > 0) {
    const fromCustomers = Math.log10(1 + t.newI) * CASH.perCustomerLog * (1 + Math.max(0, st.hype) * CASH.hypeBoost);
    const fromLoyaltys = Math.log10(1 + t.newD) * CASH.perLoyalLog * (1 + st.addict * CASH.addictBoost);
    const fromBase = Math.log10(1 + t.i) * CASH.perBaseLog;
    addCash(s, CASH.tick + fromCustomers + fromLoyaltys + fromBase + salesRevenue(s) * CASH.revenue);

    if (chance(s, Math.min(CASH.orangeMax, CASH.orangeBase + CASH.orangePerCountry * t.active))) {
      const weights = s.countries.map((c) => Math.sqrt(c.i));
      const k = weighted(s, weights);
      if (k >= 0) {
        const hypeBonus = st.hype >= 30 ? 2 : st.hype >= 12 ? 1 : 0;
        spawnBubble(s, 'orange', k, CASH.orangeValue + st.cashOrange + hypeBonus + (random(s) < 0.35 ? 1 : 0));
      }
    }
    if (s.rivalStarted && chance(s, CASH.blueChance)) {
      const weights = COUNTRIES.map((c, k) => (s.countries[k].flags & 512 ? 0 : c.lab));
      const k = weighted(s, weights);
      if (k >= 0) spawnBubble(s, 'blue', k, CASH.blueValue + st.cashBlue);
    }
  }
  s.bubbles = s.bubbles.filter((b) => b.expires > s.day);
}

/** Money from what is actually selling: more people, richer people, and a kimchi they really like. */
export function salesRevenue(s: GameState): number {
  let total = 0;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    const buyers = c.i + 1.5 * c.d;
    if (buyers <= 0) continue;
    total += Math.sqrt(buyers / 1e8) * (0.5 + COUNTRIES[k].rich) * c.fit;
  }
  return total;
}

function stepTrend(s: GameState) {
  const t = s.totals;
  if (t.i <= 0 || s.stats.trend <= 0) return;
  const p = TREND.perDay * s.stats.trend * (1 + TREND.sizeBonus * Math.log10(1 + t.i));
  if (!chance(s, p)) return;
  const options = ALL_TRAITS.filter((x) => x.tab === 'taste' && !s.traits[x.id] && isUnlocked(s, x));
  if (!options.length) return;
  const trait = pick(s, options);
  s.traits[trait.id] = 'trended';
  s.evolutionLog.push({ trait: trait.id, day: s.day, how: 'trended' });
  refreshStats(s);
  checkCombos(s);
  s.feed.push({ t: 'trended', trait: trait.id });
  pushNews(s, `SNS에서 유행 시작: 소비자들이 직접 만든 "${trait.name}" 인기`, 1);
}

/** Finished work at the laboratories. */
function stepDevs(s: GameState) {
  for (let i = s.devs.length - 1; i >= 0; i--) {
    const dev = s.devs[i];
    if (s.day < dev.done) continue;
    s.devs.splice(i, 1);
    const t = TRAITS[dev.trait];
    s.traits[t.id] = 'evolved';
    s.evolutionLog.push({ trait: t.id, day: s.day, how: 'evolved' });
    s.evolvedCount[t.tab]++;
    refreshStats(s);
    s.feed.push({ t: 'developed', trait: t.id });
    pushNews(s, `${s.name} ${COUNTRIES[dev.lab].name} 연구소, ${t.name.replace(' 개발', '')} 개발 완료`, 1, dev.lab);
    if (s.worldFirst.recipe === undefined) {
      s.worldFirst.recipe = s.day;
      s.feed.push({ t: 'moment', id: 'new_recipe', country: dev.lab, trait: t.id });
    }
  }
}

function refreshStats(s: GameState) {
  s.stats = computeStats(s);
  refreshFit(s);
}

function checkCombos(s: GameState) {
  for (const combo of COMBOS) {
    if (s.combos.includes(combo.id)) continue;
    if (combo.needs.every((id) => s.traits[id])) {
      s.combos.push(combo.id);
      refreshStats(s);
      s.feed.push({ t: 'combo', id: combo.id });
      s.feed.push({ t: 'toast', text: `조합 발견: ${combo.name}. ${combo.desc}`, tone: 'good' });
    }
  }
}

function checkEnd(s: GameState) {
  const t = s.totals;
  if (t.d >= TOTAL_POP * END.winShare) {
    for (const c of s.countries) {
      c.d += c.h + c.i + c.c;
      c.h = c.i = c.c = 0;
    }
    refreshTotals(s);
    return finish(s, true, 'domination');
  }
  if (s.company.watch >= 0 && s.day - s.company.watch >= COMPANY.watchDays) return finish(s, false, 'delisted');
  // Anyone switched at all means the rival did it, even if a late trend switched it off again.
  if (t.i <= 0 && !s.transits.some((x) => x.customers) && !s.shipments.length) return finish(s, false, t.c > 0 ? 'switched' : 'burnout');
  // A rival on sale with nothing left to win back: nobody should have to watch an empty map run out.
  if (s.rivalDeployed && t.i < TOTAL_POP * END.lostCustomers && t.h < TOTAL_POP * END.lostUnreached) finish(s, false, 'switched');
}

function finish(s: GameState, won: boolean, reason: 'domination' | 'switched' | 'burnout' | 'delisted') {
  s.status = 'ended';
  const stars = won ? (s.day <= STARS.three ? 3 : s.day <= STARS.two ? 2 : 1) : 0;
  const score = won ? Math.round(2 * (1000 + Math.max(0, 1200 - s.day) * 2)) : Math.round((s.totals.d / 8e9) * 1600);
  s.end = { won, reason, day: s.day, stars, score };
  recordHistory(s);
}

/** Every player decision goes through here. Returns false when the action is not allowed. */
export function applyAction(s: GameState, a: GameAction): boolean {
  if (s.status !== 'playing') return false;
  switch (a.type) {
    case 'informant':
      return sendInformant(s, a.country);
    case 'recall':
      return recallInformant(s, a.country);
    case 'ship': {
      const done = ship(s, a.country, a.product);
      // Choosing what to send answers the report that asked.
      if (done && s.reportQueue[0] === a.country) s.reportQueue.shift();
      return done;
    }
    case 'closeReport':
      return s.reportQueue.shift() !== undefined;
    case 'found':
      return found(s, a.country);
    case 'build':
      return build(s, a.kind, a.country);
    case 'support':
      return support(s, a.country);
    case 'sellStake':
      return sellStake(s, a.country);
    case 'raise':
      if (!canRaise(s)) return false;
      raiseCapital(s);
      s.feed.push({ t: 'stock', up: false });
      return true;
    case 'dividend':
      if (!canDividend(s)) return false;
      payDividend(s);
      s.feed.push({ t: 'stock', up: true });
      return true;
    case 'decide': {
      if (s.decision !== a.id) return false;
      const option = DECISION[a.id].options[a.choice];
      if (!option) return false;
      const cost = option.cost?.(s) ?? 0;
      if (cost > s.cash) return false;
      s.cash -= cost;
      option.apply?.(s);
      s.decision = null;
      s.decisionCountry = -1;
      refreshStats(s);
      return true;
    }
    case 'evolve': {
      const t = TRAITS[a.trait];
      if (!t || !canEvolve(s, t)) return false;
      s.cash -= evolveCost(s, t);
      if (t.rd) {
        startDev(s, t);
        return true;
      }
      s.traits[t.id] = 'evolved';
      s.evolutionLog.push({ trait: t.id, day: s.day, how: 'evolved' });
      s.evolvedCount[t.tab]++;
      if (t.knock) s.rival = Math.max(0, s.rival - rivalRequired(s) * t.knock);
      refreshStats(s);
      checkCombos(s);
      s.feed.push({ t: 'evolved', trait: t.id });
      return true;
    }
    case 'devolve': {
      const t = TRAITS[a.trait];
      if (!t || !s.traits[t.id] || t.rd) return false;
      if (isHoldingChildren(s, t, CHILDREN[t.id] ?? [])) return false;
      const cost = devolveCost(s, t);
      if (cost > s.cash) return false;
      s.cash -= cost;
      if (s.traits[t.id] === 'evolved') s.evolvedCount[t.tab]--;
      delete s.traits[t.id];
      s.evolutionLog.push({ trait: t.id, day: s.day, how: 'devolved' });
      s.devolvedCount[t.tab]++;
      refreshStats(s);
      return true;
    }
    case 'pop': {
      const index = s.bubbles.findIndex((b) => b.id === a.bubble);
      if (index < 0) return false;
      const b = s.bubbles[index];
      s.bubbles.splice(index, 1);
      addCash(s, b.value);
      if (b.kind === 'blue') s.rival = Math.max(0, s.rival - rivalRequired(s) * 0.002);
      s.feed.push({ t: 'cash', amount: b.value, u: b.u, v: b.v, kind: b.kind });
      return true;
    }
  }
}
