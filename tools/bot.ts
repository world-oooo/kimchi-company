// Chief executives used to measure balance.
//   good:   reads reports, hires a team, signs sensible proposals, keeps control of the company.
//   blind:  never sends an informant and just sells cabbage kimchi everywhere it can.
//   greedy: takes every round of money offered and sells shares whenever it can, control be damned.
//   trusting: hires the whole team, signs every draft, takes the first answer on every paper and opens
//             each market a report brings, unless the report warns that the plants are full.
// The sensible one can lean two ways (style), to see which way of growing each difficulty favours:
//   wide:   sets up companies abroad like the sensible one but keeps making at home and shipping:
//           a plant abroad only for a market of 2,500 tons a year;
//   deep:   localises: its own company early in the thirty biggest markets, and a plant abroad from
//           300 tons a year.
// All of them pick up the coins on the map; all but the blind one spend the points on the skill tree,
// put what the tree cannot use into deep research, and answer the rivals' offensives (the trusting one
// with money, the others in court when there are points to spare, with money where the market is worth
// it, or not at all). All but the blind one sign up the rest of a region at once where they already sell
// and the plants can take it. The treasury runs the cash on its middle setting for all of them.
import { KIMCHIS } from '../src/data/kimchis';
import { SKILL } from '../src/data/skills';
import { COUNTRIES, countryIndex } from '../src/data/world';
import { EQUITY, GOAL } from '../src/sim/constants';
import { DOCS } from '../src/sim/desk';
import { canRights, founderVote, ipoReady, listed, marketCap } from '../src/sim/equity';
import { canBorrow, netOf, trailing } from '../src/sim/finance';
import { newGame } from '../src/sim/init';
import { demandKg, hasProduct, income, MARKETS, marketRisk, nearestFactory, netPrice, shareOf, tasteScore, unitCost } from '../src/sim/market';
import { canAcquire, canBuild, canEnter, canExpand, canSendInformant, channelFee, informantLimit, setupCost, siteCost, expandCost, lineupFee, regionDealBlock, regionDealCost, regionDealCountries } from '../src/sim/ops';
import { defendCost, liveOffensives, patentCost } from '../src/sim/offensive';
import { canHire, EXEC_ROLES } from '../src/sim/people';
import { shortOfKimchi } from '../src/sim/proposals';
import { readyFactories, utilization } from '../src/sim/production';
import { canLearn, skillOpen } from '../src/sim/skills';
import { canSpy, spyTerms } from '../src/sim/spy';
import { applyAction, keepGoing, stepDay } from '../src/sim/step';
import type { ChannelId, CounterKind, CustomSetup, Difficulty, Doc, GameState, KimchiId, Origin, ScenarioId, TreasuryPolicy } from '../src/sim/types';

export interface BotOptions {
  seed: number;
  thinkEvery?: number;
  start?: string;
  blind?: boolean;
  greedy?: boolean;
  trusting?: boolean;
  difficulty?: Difficulty;
  origin?: Origin;
  scenario?: ScenarioId;
  style?: 'wide' | 'deep';
  custom?: CustomSetup;
  /** How the treasury runs the cash; the middle setting when missing. */
  treasury?: TreasuryPolicy;
}

/** How the sensible chief executive grows, by style: how well a report must fit before exporting,
 *  how long an importer must sell (and how much) before a company of our own replaces it, and the
 *  yearly volume worth a plant abroad. Deep sets up early only in the thirty biggest markets. */
const GROWTH = {
  plain: { fit: 0.5, margin: 300, branchDays: 80, branchRev: 0.08, plantKg: 900000 },
  wide: { fit: 0.5, margin: 300, branchDays: 80, branchRev: 0.08, plantKg: 2500000 },
  deep: { fit: 0.5, margin: 300, branchDays: 80, branchRev: 0.08, plantKg: 300000 },
} as const;
const growth = (o: BotOptions, rank: number) => (o.style === 'deep' && rank >= 30 ? GROWTH.plain : GROWTH[o.style ?? 'plain']);
const rankOf = new Map<number, number>();

/** What a sensible chief executive learns, most useful first. A skill waits its turn until what it needs is learnt. */
const SKILL_ORDER = [
  'p_kkakdugi', 'label', 'sliced', 'p_baek', 'scouts', 'insight', 'haccp', 'coldchain', 'p_geotjeori', 'plant', 'watch', 'creator',
  'cutting', 'automation', 'p_pa', 'starter', 'spy', 'halal', 'p_bul', 'lowsalt', 'labnet', 'analysts', 'patent', 'security',
  'p_oisobagi', 'p_yeolmu', 'p_chonggak', 'p_dongchimi', 'fresh', 'ambient', 'p_cup', 'carrot', 'coriander', 'chef', 'idol', 'actor',
  'athlete', 'p_mukeunji', 'p_gat', 'smart', 'holding', 'double', 'headhunt', 'raider', 'ambassador', 'glocal', 'k_master', 'autoharvest',
];
const CHANNEL_ORDER: ChannelId[] = ['mart', 'online', 'club', 'food'];
const HIRE_ORDER = ['global', 'ops', 'finance', 'sales', 'rnd', 'marketing'] as const;

export interface BotStats {
  maxDesk: number;
  rounds: number;
  listedDay: number;
  agms: number;
  earnings: number;
  raids: number;
  strikes: number;
  incidents: number;
  approved: number;
  rejected: number;
  hires: number;
  skills: number;
  spies: number;
  caught: number;
  cards: number;
  /** Rivals' offensives answered, by how. */
  counters: Record<CounterKind, number>;
  /** Regions signed up through one distributor. */
  regionDeals: number;
}

const reserve = (s: GameState) => 8 + (s.finance.ledgers[s.finance.ledgers.length - 1]?.overhead ?? 0) * 1.5 + (s.finance.ledgers[s.finance.ledgers.length - 1]?.officePay ?? 0);
const spendable = (s: GameState) => s.cash - reserve(s);

function funds(s: GameState, need: number): boolean {
  if (spendable(s) >= need) return true;
  const gap = need - spendable(s);
  if (canBorrow(s) >= gap * 1.2) return applyAction(s, { type: 'borrow', amount: gap });
  return false;
}

/** Picks an answer the way a sensible chief executive would. */
function decide(s: GameState, doc: Doc, o: BotOptions): number {
  const options = DOCS[doc.kind].options(s, doc);
  const open = (i: number) => i >= 0 && i < options.length && !options[i].disabled && (options[i].cost ?? 0) <= s.cash;
  const last = options.length - 1;
  if (o.trusting) {
    const first = options.findIndex((x, i) => open(i) && !/문제없다고|조용히|철회/.test(x.label));
    return first >= 0 ? first : last;
  }
  switch (doc.kind) {
    case 'incident':
      return open(0) && (options[0].cost ?? 0) <= s.cash * 0.3 ? 0 : open(1) ? 1 : last;
    case 'wage':
      return trailing(s).revenue > 0 && netOf(trailing(s)) / trailing(s).revenue > 0.08 ? 0 : 1;
    case 'poach':
      return 0;
    case 'termsheet': {
      if (o.greedy) return 0;
      const amount = Number(doc.data.amount);
      const pre = Number(doc.data.pre);
      const after = founderVote(s) * (pre / (pre + amount));
      return after >= 0.55 ? 0 : last;
    }
    case 'redeem':
      return open(0) ? 0 : 1;
    case 'plan':
      return o.greedy ? 3 : 1;
    case 'ipo': {
      const sizes = EQUITY.ipo.sizes;
      if (o.greedy) return sizes.length - 1;
      const fit = sizes.findIndex((x, i) => founderVote(s) * (1 - x) >= 0.52 && (i === sizes.length - 1 || founderVote(s) * (1 - sizes[i + 1]) < 0.52));
      return fit >= 0 ? fit : 0;
    }
    case 'raid':
    case 'egm': {
      const knight = options.findIndex((x) => x.label.startsWith('백기사'));
      if (knight >= 0 && open(knight)) return knight;
      if (open(0) && (options[0].cost ?? 0) <= s.cash * 0.5 && !options[0].disabled) return 0;
      const persuade = options.findIndex((x) => x.label.startsWith('기관'));
      return persuade >= 0 && open(persuade) ? persuade : last;
    }
    case 'pricewar':
      return open(0) ? 0 : last;
    default: {
      const pickable = options.findIndex((x, i) => i < last && !x.disabled && (x.cost ?? 0) <= Math.max(0, spendable(s)) * 0.2);
      return pickable >= 0 ? pickable : last;
    }
  }
}

function answerDesk(s: GameState, o: BotOptions, stats: BotStats) {
  stats.maxDesk = Math.max(stats.maxDesk, s.desk.length);
  let guard = 0;
  while (s.desk.length && guard++ < 10) {
    const doc = s.desk[0];
    if (doc.kind === 'incident') stats.incidents++;
    if (doc.kind === 'raid') stats.raids++;
    const choice = decide(s, doc, o);
    if (!applyAction(s, { type: 'answer', id: doc.id, choice })) applyAction(s, { type: 'answer', id: doc.id, choice: DOCS[doc.kind].options(s, doc).length - 1 });
  }
  if (o.trusting) for (const k of s.reportQueue) if (!shortOfKimchi(s, true) && canEnter(s, k, 'importer')) applyAction(s, { type: 'enter', country: k, mode: 'importer' });
  s.reportQueue.length = 0;
}

/** One executive every two months while there is cash, then every draft signed. */
function trust(s: GameState, stats: BotStats) {
  if (s.day % 60 < 5 && s.people.execs.length < 6 && s.cash > 20) {
    const c = s.people.candidates.find((x) => canHire(s, x.id));
    if (c && applyAction(s, { type: 'hire', candidate: c.id })) stats.hires++;
  }
  for (const p of [...s.inbox]) {
    applyAction(s, { type: 'approve', id: p.id });
    stats.approved++;
  }
  answerOffensives(s, { seed: 0, trusting: true }, stats);
}

/** Puts the kimchi people like most on the shelf, by what we believe or what we actually measured. */
function tuneLineup(s: GameState, k: number, blind: boolean) {
  const c = s.countries[k];
  if (c.mode === 'none' || blind) return;
  const best = KIMCHIS.map((p, i) => ({ id: p.id as KimchiId, v: k === s.startCountry ? c.prefs[i] : (c.intel?.est[i] ?? 0) }))
    .filter((x) => hasProduct(s, x.id))
    .sort((a, b) => b.v - a.v)[0];
  if (!best || c.lineup.includes(best.id)) return;
  if (spendable(s) < lineupFee(s, k)) return;
  applyAction(s, { type: 'lineup', country: k, kimchi: best.id });
  if (c.lineup.length > 1) {
    const worst = c.lineup.filter((id) => id !== best.id).sort((a, b) => tasteScore(s, k, a) - tasteScore(s, k, b))[0];
    if (tasteScore(s, k, worst) < tasteScore(s, k, best.id) - 0.25) applyAction(s, { type: 'lineup', country: k, kimchi: worst });
  }
}

function hireTeam(s: GameState, stats: BotStats) {
  const monthly = s.finance.ledgers[s.finance.ledgers.length - 1]?.revenue ?? 0;
  const seats = monthly < 3 ? 1 : monthly < 15 ? 3 : 6;
  if (s.people.execs.length >= seats) return;
  for (const role of HIRE_ORDER) {
    if (s.people.execs.some((e) => e.role === role)) continue;
    const best = s.people.candidates.filter((c) => c.role === role).sort((a, b) => b.skill / b.salary - a.skill / a.salary)[0];
    if (!best || best.salary * 3 > spendable(s) || best.salary > monthly * 1.2 + 1.5) return;
    if (applyAction(s, { type: 'hire', candidate: best.id })) stats.hires++;
    return;
  }
}

function signProposals(s: GameState, o: BotOptions, stats: BotStats) {
  for (const p of [...s.inbox]) {
    // A company or plant abroad that an executive proposes is signed only on the style's own terms.
    const a = p.action;
    const g = 'country' in a ? growth(o, rankOf.get(a.country) ?? 0) : GROWTH.plain;
    const c = 'country' in a ? s.countries[a.country] : null;
    const early = !!c && a.type === 'enter' && a.mode !== 'importer' && (s.day - c.modeDay <= g.branchDays || c.last.revenue <= g.branchRev);
    const small = !!c && a.type === 'build' && a.kind === 'factory' && a.country !== s.startCountry && c.last.kg * 12 <= g.plantKg;
    const ok = p.cost <= Math.max(0, spendable(s)) * 0.5 && !(o.blind && (a.type === 'informant' || a.type === 'skill' || a.type === 'lineup')) && !(o.style && (early || small));
    if (ok) {
      applyAction(s, { type: 'approve', id: p.id });
      stats.approved++;
    } else {
      applyAction(s, { type: 'reject', id: p.id });
      stats.rejected++;
    }
  }
}

/** The next skill on the list that is open. Waits for the points rather than buying something lesser. */
function learnNext(s: GameState, stats: BotStats) {
  for (const id of SKILL_ORDER) {
    if (s.done[id] || !skillOpen(s, id)) continue;
    // A contract the till cannot carry is skipped for now, not waited for.
    if ((SKILL[id].fee ?? 0) * 3 > Math.max(0, spendable(s))) continue;
    if (canLearn(s, id) && applyAction(s, { type: 'skill', id })) stats.skills++;
    return;
  }
}

/** A rival's offensive: in court while there are points to spare, else money where the market is worth
 *  it, else let it be. The trusting one pays whenever it can. */
function answerOffensives(s: GameState, o: BotOptions, stats: BotStats) {
  for (const x of liveOffensives(s)) {
    if (x.counter) continue;
    const order: CounterKind[] = o.trusting ? ['defend'] : [];
    if (!o.trusting && s.rp >= patentCost(s) + 20) order.push('patent');
    if (!o.trusting && spendable(s) > defendCost(s, x) * 3) order.push('defend');
    order.push('ignore');
    for (const how of order)
      if (applyAction(s, { type: 'counter', id: x.id, how })) {
        stats.counters[how]++;
        break;
      }
  }
}

/** The rest of a region through one distributor, where we already sell and the plants can take more. */
function signRegions(s: GameState, stats: BotStats) {
  const regions = new Set(s.countries.flatMap((c, k) => (k !== s.startCountry && c.mode !== 'none' && c.last.revenue > 0.05 ? [MARKETS[k].region] : [])));
  for (const g of regions) {
    if (regionDealCountries(s, g).length < 3 || regionDealBlock(s, g) || regionDealCost(s, g) * 3 > spendable(s)) continue;
    if (applyAction(s, { type: 'regionDeal', region: g })) stats.regionDeals++;
    return;
  }
}

/** A spy wherever one can go, deep when the odds are decent and the fine would not hurt. */
function spy(s: GameState, stats: BotStats) {
  if (!s.done.spy) return;
  for (const r of s.rivals) {
    if (r.acquired) continue;
    const deep = spyTerms(s, r.id, true).chance >= 0.5 && spendable(s) > 60;
    if (spendable(s) > spyTerms(s, r.id, deep).cost * 4 && canSpy(s, r.id, deep) && applyAction(s, { type: 'spy', rival: r.id, deep })) stats.spies++;
  }
}

function think(s: GameState, o: BotOptions, stats: BotStats) {
  applyAction(s, { type: 'collectAll' });
  if (o.trusting) return trust(s, stats);
  const blind = !!o.blind;
  const year = trailing(s);
  const lastRev = s.finance.ledgers[s.finance.ledgers.length - 1]?.revenue ?? 0;

  hireTeam(s, stats);
  signProposals(s, o, stats);

  if (ipoReady(s) && netOf(trailing(s, 3)) > -2) applyAction(s, { type: 'ipo', big: true });
  if (listed(s) && s.equity.payout === 0 && netOf(year) > 0) applyAction(s, { type: 'payout', ratio: o.greedy ? 0 : 0.2 });
  if (o.greedy && canRights(s)) applyAction(s, { type: 'rights', share: 0.2 });
  if (!o.greedy && canRights(s) && spendable(s) < marketCap(s) * 0.02 && founderVote(s) > 0.6) applyAction(s, { type: 'rights', share: 0.1 });
  if (s.finance.debt > 0 && spendable(s) > s.finance.debt + lastRev) applyAction(s, { type: 'repay', amount: s.finance.debt });
  if (s.day % 360 < 30 && s.ops.contract < 0.5) applyAction(s, { type: 'contract', share: 0.5 });

  // Capacity first: an empty shelf costs customers.
  const kgNow = s.countries.reduce((sum, c, k) => sum + (c.mode === 'license' ? 0 : demandKg(s, k)), 0);
  const capKg = readyFactories(s).reduce((sum, x) => sum + x.cap * 1000, 0);
  if (kgNow > capKg * 0.72) {
    const f = readyFactories(s).sort((a, b) => utilization(b) - utilization(a))[0];
    if (f && !f.adding && funds(s, expandCost(s, f.country)) && canExpand(s, f.country)) applyAction(s, { type: 'expand', country: f.country });
  }
  const tight = kgNow > capKg * 0.95 && spendable(s) < 300;
  // Short of kimchi at home: let the price do the rationing.
  const home = s.countries[s.startCountry];
  if (tight && home.fill < 0.8 && home.tier < 2) applyAction(s, { type: 'tier', country: s.startCountry, tier: (home.tier + 1) as 0 | 1 | 2 });
  if (!blind && !tight && !s.sites.some((x) => x.kind === 'lab') && canBuild(s, 'lab', s.startCountry) && spendable(s) > siteCost(s, 'lab', s.startCountry)) applyAction(s, { type: 'build', kind: 'lab', country: s.startCountry });
  if (!blind) {
    learnNext(s, stats);
    spy(s, stats);
    answerOffensives(s, o, stats);
    if (s.rpAuto !== 'deep') applyAction(s, { type: 'rpAuto', mode: 'deep' });
    if (!tight) signRegions(s, stats);
  }

  // Research the biggest markets by money, nearest level the budget allows.
  const known = s.countries.filter((c) => c.intel).length;
  if (!blind && !tight && s.informants.length < informantLimit(s) && known < 3 + year.revenue / 50) {
    let best = -1;
    let bestV = 0;
    COUNTRIES.forEach((c, k) => {
      if (s.countries[k].intel || !canSendInformant(s, k, 2) || marketRisk(k) > 0.75) return;
      const v = c.pop * (0.2 + income(k) * income(k)) * (MARKETS[k].unstable ? 0.1 : 1);
      if (v > bestV) {
        bestV = v;
        best = k;
      }
    });
    if (best >= 0 && spendable(s) > 4 && !tight) applyAction(s, { type: 'informant', country: best, level: 2 });
  }
  if (!blind && s.informants.length >= informantLimit(s) && s.day > 96 && spendable(s) > 40 + 30 * s.teams) applyAction(s, { type: 'hireTeam' });

  // Enter and climb.
  const list = COUNTRIES.map((_, k) => k)
    .filter((k) => k !== s.startCountry)
    .sort((a, b) => COUNTRIES[b].pop * (0.2 + income(b) ** 2) - COUNTRIES[a].pop * (0.2 + income(a) ** 2));
  for (const [rank, k] of list.entries()) rankOf.set(k, rank);
  for (const [rank, k] of list.entries()) {
    const g = growth(o, rank);
    const c = s.countries[k];
    if (MARKETS[k].unstable) continue;
    if (c.mode === 'none') {
      if (!blind) {
        const best = KIMCHIS.map((p, i) => ({ id: p.id, v: c.intel?.est[i] ?? 0 }))
          .filter((x) => hasProduct(s, x.id))
          .sort((a, b) => b.v - a.v)[0];
        if (!best || best.v < g.fit) continue;
        const was = c.lineup;
        const mode = c.mode;
        c.lineup = [best.id];
        c.mode = 'importer';
        const u = unitCost(s, nearestFactory(s, k), k);
        const margin = netPrice(s, k) - u.cogs - u.freight;
        c.lineup = was;
        c.mode = mode;
        if (margin < g.margin) continue;
      }
      if (!tight && (blind ? s.day > 60 && s.totals.active < 16 && spendable(s) > 8 : !!c.intel && spendable(s) > 6) && canEnter(s, k, 'importer')) applyAction(s, { type: 'enter', country: k, mode: 'importer' });
      continue;
    }
    tuneLineup(s, k, blind);
    if (!tight && c.mode === 'importer' && c.intel && s.day - c.modeDay > g.branchDays && c.last.revenue > g.branchRev) {
      const mode = income(k) < 0.45 ? 'jv' : 'branch';
      if (canEnter(s, k, mode) && funds(s, setupCost(s, k, mode) * 2)) applyAction(s, { type: 'enter', country: k, mode });
    }
  }

  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.mode !== 'branch' && c.mode !== 'jv') continue;
    const next = CHANNEL_ORDER.find((id) => !c.channels.includes(id));
    if (next && c.last.profit > 0 && spendable(s) > channelFee(s, k, next) * 3 && (next !== 'mart' || c.appeal > 0.4)) applyAction(s, { type: 'channel', country: k, channel: next });
    const ad = Math.max(0.05, c.last.revenue * 0.07);
    if (Math.abs(c.ad - ad) > 0.1 * ad + 0.02) applyAction(s, { type: 'ad', country: k, amount: netOf(trailing(s, 3)) > -5 ? ad : ad * 0.3 });
    const yearly = c.last.kg * 12;
    if (k !== s.startCountry && yearly > growth(o, rankOf.get(k) ?? 0).plantKg && canBuild(s, 'factory', k) && funds(s, siteCost(s, 'factory', k))) applyAction(s, { type: 'build', kind: 'factory', country: k });
    if (k !== s.startCountry && canAcquire(s, k) && c.comp > 0.3 && spendable(s) > 800 + year.revenue * 0.2 && shareOf(s, k) < 0.5) applyAction(s, { type: 'acquire', country: k });
  }
}

export interface BotResult {
  won: boolean;
  reason: string;
  day: number;
  stars: number;
  revenue: number;
  net: number;
  countries: number;
  customers: number;
  cash: number;
  debt: number;
  factories: number;
  tons: number;
  products: number;
  listed: boolean;
  price: number;
  founder: number;
  /** Skills learnt, and research points earned over the whole game. */
  skills: number;
  rp: number;
  rpFrom: Record<string, number>;
  maxDesk: number;
  stats: BotStats;
  /** Year by year: revenue, net, cash, countries. */
  years: string[];
}

const emptyStats = (): BotStats => ({ maxDesk: 0, rounds: 0, listedDay: -1, agms: 0, earnings: 0, raids: 0, strikes: 0, incidents: 0, approved: 0, rejected: 0, hires: 0, skills: 0, spies: 0, caught: 0, cards: 0, counters: { defend: 0, patent: 0, strike: 0, ignore: 0 }, regionDeals: 0 });

function run(o: BotOptions, maxDays: number, onYear?: (s: GameState) => void, onDay?: (s: GameState) => void): { s: GameState; stats: BotStats } {
  const s = newGame({ name: '봇', startCountry: countryIndex.get(o.start ?? 'KOR')!, seed: o.seed, difficulty: o.difficulty, origin: o.origin, scenario: o.scenario, custom: o.custom });
  const every = o.thinkEvery ?? 5;
  const stats = emptyStats();
  if (o.treasury) applyAction(s, { type: 'treasury', policy: o.treasury });
  while (s.status === 'playing' && s.day < maxDays) {
    stepDay(s);
    for (const ev of s.feed) {
      if (ev.t === 'event') stats.cards++;
      if (ev.t !== 'moment') continue;
      if (ev.id === 'spy_caught') stats.caught++;
      if (ev.id === 'agm') stats.agms++;
      if (ev.id === 'earnings') stats.earnings++;
      if (ev.id === 'strike') stats.strikes++;
      if (ev.id === 'invested') stats.rounds++;
      if (ev.id === 'listed') stats.listedDay = s.day;
    }
    // The day's feed is still there for a watcher: what would have reached the screen.
    onDay?.(s);
    s.feed.length = 0;
    if (onYear && s.day % 360 === 0) onYear(s);
    if (s.status !== 'playing') break;
    answerDesk(s, o, stats);
    if (s.day % every === 0) think(s, o, stats);
  }
  return { s, stats };
}

export function playBotState(o: BotOptions, maxDays = 360 * 30): GameState {
  return run(o, maxDays).s;
}

/** A game played by the bot with a look at the state after every day (tools/race.ts watches the race with the rivals this way). */
export function playBotWatching(o: BotOptions, maxDays: number, onDay: (s: GameState) => void): GameState {
  return run(o, maxDays, undefined, onDay).s;
}

export function playBot(o: BotOptions, maxDays = 360 * 30): BotResult {
  const years: string[] = [];
  const { s, stats } = run(o, maxDays, (g) => {
    const y = trailing(g);
    years.push(`y${g.day / 360}: 매출 ${Math.round(y.revenue)} 순익 ${Math.round(netOf(y))} 현금 ${Math.round(g.cash)} 빚 ${Math.round(g.finance.debt)} 나라 ${g.totals.active} 고객 ${Math.round((g.totals.i + g.totals.d) / 1e6)}M 지분 ${Math.round(founderVote(g) * 100)}% 신임 ${Math.round(g.equity.confidence)} ${g.equity.listing} 스킬 ${Object.keys(g.done).length} 연구포인트 ${g.rpEarned}`);
  });
  const y = trailing(s);
  return {
    won: s.end?.won ?? false,
    reason: s.end?.reason ?? 'timeout',
    day: s.day,
    stars: s.end?.stars ?? 0,
    revenue: y.revenue,
    net: netOf(y),
    countries: s.totals.active,
    customers: s.totals.i + s.totals.d,
    cash: s.cash,
    debt: s.finance.debt,
    factories: s.sites.filter((x) => x.kind === 'factory').length,
    tons: s.sites.filter((x) => x.kind === 'factory').reduce((sum, x) => sum + x.cap, 0),
    products: KIMCHIS.filter((p) => hasProduct(s, p.id)).length,
    listed: s.equity.listing !== 'private',
    price: s.equity.price,
    founder: founderVote(s),
    skills: Object.keys(s.done).length,
    rp: s.rpEarned,
    rpFrom: { ...s.rpFrom },
    maxDesk: stats.maxDesk,
    stats,
    years,
  };
}

export { EXEC_ROLES, GOAL, keepGoing };
