// What head office can do in a country and in its own buildings: informants, the entry chain,
// shelves and prices, advertising, factories and laboratories, buying local makers and regional
// headquarters. Selling and the cold store live in production.ts, diffusion in adoption.ts, and what
// the laboratories and the skill tree do in skills.ts.
import { KIMCHIS } from '../data/kimchis';
import { REGION_NAMES, type RegionId } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { ACQUIRE, AD, CAMPAIGN_GAP, CAMPAIGNS, CHANNELS, DIFFICULTY, ENTRY, EXEC_EFFECT, FINANCE, INFORMANT, RESEARCH, SITES, STORE } from './constants';
import { boost, dealOf, deepEffect, relief, thriftOf } from './effects';
import { invest, pay } from './finance';
import { adScale, cageOf, experienceCredit, hasProduct, income, MARKETS, openMarket, refreshAll, refreshMarket } from './market';
import { pushNews } from './news';
import { campaignCost, campaignReady } from './proposals';
import { random } from './rng';
import { addCoin } from './skills';
import type { CampaignId, ChannelId, EntryMode, GameState, KimchiId, ResearchLevel, Site, SiteKind, Tier } from './types';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function makeSite(kind: SiteKind, country: number, readyOn: number, cap: number, value: number): Site {
  return { kind, country, readyOn, cap, value, plan: 'auto', stock: kind === 'factory' ? new Array(STORE.maxAge).fill(0) : [], stockValue: 0, made: 0, flow: 0 };
}

// ---------------------------------------------------------------------------------------------
// Running costs, advertising and the world moving on
// ---------------------------------------------------------------------------------------------
/** A subsidiary's rent and running costs besides its staff, 억 a month. */
export function branchMonthly(s: GameState, k: number): number {
  const c = s.countries[k];
  if (c.mode !== 'branch' && c.mode !== 'jv') return 0;
  const def = COUNTRIES[k];
  let v = ENTRY.monthlyBase + ENTRY.monthlyRich * income(k) + ENTRY.monthlyPop * Math.log10(1 + def.pop / 1e6);
  if (k !== s.startCountry) {
    const years = (s.day - c.modeDay) / 360;
    const foreign = ENTRY.foreignPremium * cageOf(s, k).total * Math.exp(-years / ENTRY.foreignYears) * relief(s, 'global', EXEC_EFFECT.foreign);
    v *= 1 + (c.mode === 'jv' ? foreign * 0.4 : foreign);
    if (s.regionalHq.some((h) => MARKETS[h].region === MARKETS[k].region)) v *= 1 - ENTRY.regionalHqSaving;
  }
  if (c.mode === 'jv') v *= ENTRY.jvShare;
  if (s.done.holding) v *= 0.85;
  return v * (1 - deepEffect(s, 'hq'));
}

/** Head office running costs besides people, 억 a month. */
export const hqMonthly = (s: GameState) => {
  const direct = s.countries.filter((c) => c.mode === 'branch' || c.mode === 'jv').length;
  return (FINANCE.hqBase + FINANCE.hqPerCountry * direct + FINANCE.hqPerAgent * (s.totals.active - direct) + s.regionalHq.length * ENTRY.regionalHqMonthly) * (s.done.holding ? 0.85 : 1) * (1 - deepEffect(s, 'hq'));
};

/** What the famous faces do for every won of advertising, and for how long people remember it. */
export const starPower = (s: GameState) => (s.done.creator ? 1.1 : 1) * (s.done.ambassador ? 1.2 : 1);
export const brandDecay = (s: GameState) => AD.decay * (s.done.athlete ? 0.6 : 1);

export const managedMode = (mode: EntryMode) => mode === 'branch' || mode === 'jv';

export function stepCosts(s: GameState) {
  const monthly = s.countries.reduce((sum, c) => sum + c.last.revenue, 0);
  pay(s, 'overhead', (hqMonthly(s) + monthly * FINANCE.hqRevenue) / 30);
  if (s.finance.hedged) pay(s, 'overhead', (monthly * FINANCE.hedgeCost) / 30);
  for (const site of s.sites) if (site.kind === 'lab' && site.readyOn <= s.day) pay(s, 'rnd', SITES.labMonthly / 30);

  const adPower = boost(s, 'marketing', EXEC_EFFECT.ads) * starPower(s) * (1 + deepEffect(s, 'star'));
  const adThrift = thriftOf(s, 'marketing');
  const decay = brandDecay(s);
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.mode === 'none') {
      c.brand *= 1 - decay / 30;
      continue;
    }
    const fixed = branchMonthly(s, k) / 30;
    if (fixed > 0) {
      pay(s, 'overhead', fixed);
      c.now.profit -= fixed;
    }
    if (c.ad > 0 && managedMode(c.mode)) {
      const daily = (c.ad * adThrift) / 30;
      pay(s, 'marketing', daily);
      c.now.profit -= daily;
    }
    const spend = managedMode(c.mode) ? c.ad : AD.unmanaged * 0.2;
    const gain = ((AD.gain * spend) / (spend + adScale(k))) * (managedMode(c.mode) ? adPower : 1);
    c.brand = clamp01(c.brand + (gain * (1 - c.brand) - decay * c.brand) / 30);
  }
}

/** What gets said in one country travels through the rest of the region. */
export function stepSpill(s: GameState) {
  const byRegion: Record<string, number> = {};
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    const r = MARKETS[k].region;
    byRegion[r] = Math.max(byRegion[r] ?? 0, c.brand);
    if (c.mode !== 'none') s.experience[r] = (s.experience[r] ?? 0) + 1;
  }
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    const lift = byRegion[MARKETS[k].region] * 0.35;
    if (c.brand < lift) c.brand += (lift - c.brand) * AD.spill;
  }
}

export function stepWorld(s: GameState) {
  s.freightIndex += (1 - s.freightIndex) * 0.01 + (random(s) - 0.5) * 0.01;
  s.freightIndex = Math.max(0.6, s.freightIndex);
  for (const key of Object.keys(s.fx)) {
    s.fx[key] += (1 - s.fx[key]) * 0.003 + (random(s) - 0.5) * 0.0035;
    s.fx[key] = Math.max(0.6, Math.min(1.4, s.fx[key]));
  }
  s.mods = s.mods.filter((m) => m.until > s.day);
}

/** A campaign works half as hard again with the right face signed on the skill tree. */
const CAMPAIGN_STAR: Record<CampaignId, string> = { drama: 'actor', sns: 'creator', sports: 'athlete' };
export const campaignStar = (s: GameState, id: CampaignId) => (s.done[CAMPAIGN_STAR[id]] ? 1.5 : 1);

/** A head-office campaign: a one-off spend that lifts brand awareness across several regions. */
export function runCampaign(s: GameState, id: CampaignId): boolean {
  const def = CAMPAIGNS[id];
  if (!def || !campaignReady(s, id) || s.status !== 'playing') return false;
  const cost = campaignCost(s, id) * thriftOf(s, 'marketing');
  if (cost > s.cash) return false;
  pay(s, 'marketing', cost);
  const gain = def.gain * boost(s, 'marketing', EXEC_EFFECT.ads) * campaignStar(s, id);
  for (let k = 0; k < s.countries.length; k++) {
    if (!def.regions.includes(MARKETS[k].region)) continue;
    const c = s.countries[k];
    c.brand = clamp01(c.brand + gain * (1 - c.brand) * (c.mode === 'none' ? 0.4 : 1));
  }
  s.nextProposal[`camp_${id}`] = s.day + CAMPAIGN_GAP;
  pushNews(s, `${s.name}, ${def.name} 시작`, 1);
  return true;
}

// ---------------------------------------------------------------------------------------------
// Informants
// ---------------------------------------------------------------------------------------------
export const informantLimit = (s: GameState) => INFORMANT.baseSlots + s.teams + (s.done.scouts ? 1 : 0) + (s.done.analysts ? 1 : 0);
export const informantIn = (s: GameState, k: number) => s.informants.find((a) => a.country === k);
export const teamCost = (s: GameState) => INFORMANT.teamCost * (s.teams + 1);

export function canSendInformant(s: GameState, k: number, level: ResearchLevel): boolean {
  if (s.status !== 'playing' || k < 0 || informantIn(s, k) || k === s.startCountry) return false;
  const known = s.countries[k].intel;
  if (known && known.level >= level) return false;
  return s.informants.length < informantLimit(s) && INFORMANT.levels[level].cost <= s.cash;
}

export function reportDays(s: GameState, k: number, level: ResearchLevel): { travel: number; total: number } {
  const [hu, hv] = COUNTRIES[s.startCountry].label;
  const [u, v] = COUNTRIES[k].label;
  const travel = Math.ceil(INFORMANT.travelMin + Math.hypot(u - hu, (v - hv) * 0.62) * INFORMANT.travelPerWorld);
  const work = INFORMANT.levels[level].days * (1 - experienceCredit(s, k) * 0.5) * relief(s, 'global', EXEC_EFFECT.intelDays) * (s.done.scouts ? 0.8 : 1);
  return { travel, total: travel + Math.round(work) };
}

export function sendInformant(s: GameState, k: number, level: ResearchLevel): boolean {
  if (!canSendInformant(s, k, level)) return false;
  const { travel, total } = reportDays(s, k, level);
  pay(s, 'overhead', INFORMANT.levels[level].cost);
  s.informants.push({ id: s.nextId++, country: k, level, depart: s.day, arrive: s.day + travel, reportOn: s.day + total });
  return true;
}

export function recallInformant(s: GameState, k: number): boolean {
  const i = s.informants.findIndex((a) => a.country === k);
  if (i < 0) return false;
  s.informants.splice(i, 1);
  return true;
}

export function stepInformants(s: GameState) {
  for (let i = s.informants.length - 1; i >= 0; i--) {
    const a = s.informants[i];
    if (s.day === a.arrive) s.feed.push({ t: 'informantArrived', country: a.country });
    if (s.day < a.reportOn) continue;
    s.informants.splice(i, 1);
    const c = s.countries[a.country];
    const base = INFORMANT.levels[a.level].noise + INFORMANT.distanceNoise * cageOf(s, a.country).total * (a.level === 3 ? 0.2 : 1);
    const noise = base * relief(s, 'global', EXEC_EFFECT.intelNoise, 'info') * (s.done.analysts ? 0.6 : 1);
    c.intel = { level: a.level, day: s.day, est: c.prefs.map((v) => clamp01(v + (random(s) + random(s) - 1) * noise)) };
    // Knowing a market is worth research points: the report leaves a coin on the country.
    addCoin(s, a.country, RESEARCH.report[a.level] ?? 2, 'report');
    s.reportQueue.push(a.country);
    s.feed.push({ t: 'report', country: a.country });
  }
}

export const knowsMarket = (s: GameState, k: number) => k === s.startCountry || !!s.countries[k].intel;

/** What head office believes a kimchi scores here: the truth at home, the informant's word abroad. */
export const believedPref = (s: GameState, k: number, index: number): number | null => (k === s.startCountry ? s.countries[k].prefs[index] : (s.countries[k].intel?.est[index] ?? null));

export const tasteWord = (v: number) => (v >= 0.7 ? '아주 좋아해요' : v >= 0.5 ? '좋아해요' : v >= 0.32 ? '그저 그래요' : v >= 0.18 ? '싫어해요' : '아주 싫어해요');

/** The sentence the informant most wants the CEO to read. */
export function reportHeadline(s: GameState, k: number): string {
  const pairs = KIMCHIS.map((p, i) => ({ p, v: believedPref(s, k, i) ?? 0 }));
  const loves = pairs.filter((x) => x.v >= 0.62).sort((a, b) => b.v - a.v);
  const hates = pairs.filter((x) => x.v < 0.3);
  const name = COUNTRIES[k].name;
  if (!loves.length) return `${name} 소비자는 아직 뚜렷이 좋아하는 김치가 없어요. 낯선 음식이라 더 조사가 필요해요.`;
  const top = loves
    .slice(0, 2)
    .map((x) => x.p.family)
    .join(', ');
  if (hates.length >= 6) return `${name} 소비자는 ${top}를 좋아하고 나머지는 대체로 싫어해요.`;
  if (hates.length)
    return `${name} 소비자는 ${top}를 좋아해요. ${hates
      .slice(0, 2)
      .map((x) => x.p.family)
      .join(', ')}는 싫어해요.`;
  return `${name} 소비자는 ${top}를 가장 좋아해요. 다른 김치도 크게 거부하지 않아요.`;
}

export function canHireTeam(s: GameState): boolean {
  return s.teams < INFORMANT.maxTeams && teamCost(s) <= s.cash;
}

export function hireTeam(s: GameState): boolean {
  if (!canHireTeam(s)) return false;
  pay(s, 'overhead', teamCost(s));
  s.teams++;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Entering, and how a market is run
// ---------------------------------------------------------------------------------------------
export function setupCost(s: GameState, k: number, mode: EntryMode): number {
  const deal = relief(s, 'global', EXEC_EFFECT.entry) * dealOf(s, 'global');
  if (mode === 'importer') return ENTRY.importerFee * deal * DIFFICULTY[s.difficulty].importerFee;
  if (mode === 'license') return ENTRY.licenseFee * deal;
  if (mode === 'none') return 0;
  const def = COUNTRIES[k];
  const full = ENTRY.branchBase + ENTRY.branchRich * income(k) + ENTRY.branchPop * Math.log10(1 + def.pop / 1e6);
  return (mode === 'jv' ? full * ENTRY.jvShare : full) * deal;
}

export const MODE_RANK: Record<EntryMode, number> = { none: 0, importer: 1, license: 2, jv: 3, branch: 4 };
export const MODE_NAME: Record<EntryMode, string> = { none: '미진출', importer: '수입상 수출', license: '라이선스 생산', jv: '합작법인', branch: '100% 판매법인' };

export function canEnter(s: GameState, k: number, mode: EntryMode): boolean {
  if (s.status !== 'playing' || k < 0 || k === s.startCountry) return false;
  const c = s.countries[k];
  if (mode === 'none' || mode === c.mode) return false;
  // Moving down the chain goes through exit; only the importer deal is possible with no market knowledge.
  if (MODE_RANK[mode] <= MODE_RANK[c.mode]) return false;
  if (mode !== 'importer' && !c.intel) return false;
  return setupCost(s, k, mode) <= s.cash;
}

export function enter(s: GameState, k: number, mode: EntryMode): boolean {
  if (!canEnter(s, k, mode)) return false;
  pay(s, 'overhead', setupCost(s, k, mode));
  setUp(s, k, mode);
  const verb = mode === 'importer' ? '수입상과 계약' : mode === 'license' ? '현지 업체에 라이선스' : mode === 'jv' ? '합작법인 설립' : '판매법인 설립';
  pushNews(s, `${s.name}, ${COUNTRIES[k].name} ${verb}`, 1, k);
  firsts(s, k, mode);
  return true;
}

/** The market opens under its new arrangement. Paid for and announced by the caller. */
function setUp(s: GameState, k: number, mode: EntryMode) {
  const c = s.countries[k];
  const was = c.mode;
  c.mode = mode;
  if (was === 'none' || MODE_RANK[was] < 3) c.modeDay = s.day;
  if (!c.lineup.length) c.lineup = [bestKnownProduct(s, k)];
  if ((mode === 'branch' || mode === 'jv') && !c.channels.length) c.channels = ['grocer'];
  refreshMarket(s, k);
  openMarket(s, k);
  if (c.i <= 0 && c.h > 0) {
    const seed = Math.min(c.h, 40);
    c.h -= seed;
    c.i += seed;
  }
}

/** The company's first export and first subsidiary are worth points and a moment. */
function firsts(s: GameState, k: number, mode: EntryMode) {
  if (mode === 'importer' && !s.warned.first_export) {
    s.warned.first_export = true;
    addCoin(s, k, RESEARCH.firsts.export, 'gift');
    s.feed.push({ t: 'moment', id: 'first_export', country: k });
  }
  if ((mode === 'branch' || mode === 'jv') && !s.warned.first_branch) {
    s.warned.first_branch = true;
    addCoin(s, k, RESEARCH.firsts.branch, 'gift');
    s.feed.push({ t: 'moment', id: 'first_branch', country: k });
  }
}

// ---------------------------------------------------------------------------------------------
// A master distributor for a whole region
// ---------------------------------------------------------------------------------------------
/** The countries of a region a master distributor (총판) would take on: every one we do not sell in yet. */
export const regionDealCountries = (s: GameState, region: string) =>
  s.countries.flatMap((c, k) => (MARKETS[k].region === region && k !== s.startCountry && c.mode === 'none' ? [k] : []));

/** One contract for the lot: the importers' fees, less what a distributor knocks off for the whole region. */
export const regionDealCost = (s: GameState, region: string) => regionDealCountries(s, region).length * setupCost(s, -1, 'importer') * (1 - ENTRY.regionDiscount);

/** Why the region cannot be signed for now, or null when it can. */
export function regionDealBlock(s: GameState, region: string): string | null {
  const n = regionDealCountries(s, region).length;
  if (n === 0) return '이미 모든 나라에서 팔아요';
  if (n < ENTRY.regionMin) return '남은 나라는 시장 카드에서 하나씩 계약해요';
  const cost = regionDealCost(s, region);
  if (cost > s.cash) return `현금이 ${(cost - s.cash).toFixed(1)}억 모자라요`;
  return null;
}

/** Every country of the region left goes to importers at once, under one distributor. */
export function regionDeal(s: GameState, region: string): number[] {
  if (s.status !== 'playing' || regionDealBlock(s, region)) return [];
  const ks = regionDealCountries(s, region);
  pay(s, 'overhead', regionDealCost(s, region));
  for (const k of ks) setUp(s, k, 'importer');
  // The biggest market of the lot is where the news and the first-export moment point.
  const big = ks.reduce((a, b) => (COUNTRIES[b].pop > COUNTRIES[a].pop ? b : a));
  pushNews(s, `${s.name}, ${REGION_NAMES[region as RegionId]} ${ks.length}개국 총판 계약`, 1, big);
  firsts(s, big, 'importer');
  return ks;
}

export function exitMarket(s: GameState, k: number): boolean {
  const c = s.countries[k];
  if (k === s.startCountry || c.mode === 'none') return false;
  const cost = setupCost(s, k, c.mode) * ENTRY.exitCost;
  pay(s, 'overhead', cost);
  c.mode = 'none';
  c.channels = [];
  c.ad = 0;
  refreshMarket(s, k);
  pushNews(s, `${s.name}, ${COUNTRIES[k].name} 시장에서 철수`, 1, k);
  return true;
}

function bestKnownProduct(s: GameState, k: number): KimchiId {
  let best: KimchiId = 'baechu';
  let bestV = -1;
  KIMCHIS.forEach((p, i) => {
    if (!hasProduct(s, p.id)) return;
    const v = believedPref(s, k, i) ?? (p.id === 'baechu' ? 0.5 : 0);
    if (v > bestV) {
      bestV = v;
      best = p.id;
    }
  });
  return best;
}

export const channelFee = (s: GameState, k: number, id: ChannelId) =>
  CHANNELS[id].slotting * Math.sqrt(COUNTRIES[k].pop / 1e7) * (0.35 + income(k)) * relief(s, 'sales', EXEC_EFFECT.slotting) * dealOf(s, 'sales');
export const managed = (s: GameState, k: number) => s.countries[k].mode === 'branch' || s.countries[k].mode === 'jv';

export function canChannel(s: GameState, k: number, id: ChannelId): boolean {
  if (!managed(s, k)) return false;
  const c = s.countries[k];
  return c.channels.includes(id) || channelFee(s, k, id) <= s.cash;
}

export function toggleChannel(s: GameState, k: number, id: ChannelId): boolean {
  if (!canChannel(s, k, id)) return false;
  const c = s.countries[k];
  if (c.channels.includes(id)) {
    if (c.channels.length === 1) return false;
    c.channels = c.channels.filter((x) => x !== id);
  } else {
    pay(s, 'trade', channelFee(s, k, id));
    c.channels = [...c.channels, id];
    pushNews(s, `${s.name} 김치, ${COUNTRIES[k].name} ${CHANNELS[id].name} 입점`, 0, k);
  }
  refreshMarket(s, k);
  return true;
}

export const lineupFee = (s: GameState, k: number) => ENTRY.listing * Math.sqrt(COUNTRIES[k].pop / 1e7) * (0.35 + income(k)) * (s.done.k_master ? 0.5 : 1);

export function toggleLineup(s: GameState, k: number, id: KimchiId): boolean {
  const c = s.countries[k];
  if (!hasProduct(s, id) || c.mode === 'none') return false;
  if (c.lineup.includes(id)) {
    if (c.lineup.length === 1) return false;
    c.lineup = c.lineup.filter((x) => x !== id);
  } else {
    const fee = lineupFee(s, k);
    if (fee > s.cash) return false;
    pay(s, 'trade', fee);
    c.lineup = [...c.lineup, id];
  }
  refreshMarket(s, k);
  return true;
}

/** 좋아해요 and up, as the report words it (tasteWord). */
const LIKED = 0.5;

/** The shelf this market wants, as head office believes it: every kimchi we make that it likes, best
 *  first, or the one that fits best when it likes none of them. Null while we know nothing of its taste. */
export function likedLineup(s: GameState, k: number): { ids: KimchiId[]; liked: boolean } | null {
  if (!knowsMarket(s, k)) return null;
  const owned = KIMCHIS.map((p, i) => ({ id: p.id, v: believedPref(s, k, i) ?? 0 }))
    .filter((x) => hasProduct(s, x.id))
    .sort((a, b) => b.v - a.v);
  const liked = owned.filter((x) => x.v >= LIKED);
  return { ids: (liked.length ? liked : owned.slice(0, 1)).map((x) => x.id), liked: liked.length > 0 };
}

/** What putting that shelf up changes: the kimchi to put on, the ones to take off, and the listing fees. */
export function lineupSwap(s: GameState, k: number) {
  const want = likedLineup(s, k);
  if (!want) return null;
  const line = s.countries[k].lineup;
  const on = want.ids.filter((id) => !line.includes(id));
  return { want: want.ids, liked: want.liked, on, off: line.filter((id) => !want.ids.includes(id)), cost: on.length * lineupFee(s, k) };
}

/** "좋아하는 김치로 한번에": the shelf becomes the kimchi this market likes, in one go. */
export function fitLineup(s: GameState, k: number): boolean {
  const c = s.countries[k];
  const swap = lineupSwap(s, k);
  if (c.mode === 'none' || !swap || !(swap.on.length || swap.off.length) || swap.cost > s.cash) return false;
  if (swap.cost > 0) pay(s, 'trade', swap.cost);
  c.lineup = [...c.lineup.filter((id) => swap.want.includes(id)), ...swap.on];
  refreshMarket(s, k);
  return true;
}

export function setTier(s: GameState, k: number, tier: Tier): boolean {
  if (!managed(s, k) || ![0, 1, 2].includes(tier)) return false;
  s.countries[k].tier = tier;
  refreshMarket(s, k);
  return true;
}

export function setAd(s: GameState, k: number, amount: number): boolean {
  if (!managed(s, k) || !(amount >= 0)) return false;
  s.countries[k].ad = amount;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Factories and laboratories
// ---------------------------------------------------------------------------------------------
export const capexPerTon = (s: GameState, k: number) => (SITES.capexLow + (SITES.capexHigh - SITES.capexLow) * income(k)) * relief(s, 'ops', EXEC_EFFECT.capex) * (s.done.smart ? 0.9 : 1) * (k === s.startCountry ? DIFFICULTY[s.difficulty].capexHome : DIFFICULTY[s.difficulty].capex);
/** Days to pour the concrete. A standard design goes up faster. */
export const buildDays = (s: GameState, kind: SiteKind) => (kind === 'lab' ? SITES.labDays : Math.round(SITES.factoryDays * (s.done.smart ? 0.7 : 1)));
/** Days to put in new lines. At home it goes as fast as the difficulty's permits allow (DIFFICULTY.lineHome);
 *  every line past the first makes the job SITES.lineDays longer. */
export const expandDays = (s: GameState, k = -1, lines = 1) =>
  Math.round(SITES.expandDays * (s.done.smart ? 0.7 : 1) * (k === s.startCountry ? DIFFICULTY[s.difficulty].lineHome : 1) * (1 + SITES.lineDays * (lines - 1)));
export const hasSite = (s: GameState, kind: SiteKind, k: number) => s.sites.some((x) => x.kind === kind && x.country === k);

export function siteCost(s: GameState, kind: SiteKind, k: number): number {
  if (kind === 'factory') return capexPerTon(s, k) * SITES.factoryStep;
  return SITES.labBase + SITES.labRich * income(k) + SITES.labStep * s.sites.filter((x) => x.kind === 'lab').length;
}

export function canBuild(s: GameState, kind: SiteKind, k: number): boolean {
  if (s.status !== 'playing' || k < 0 || hasSite(s, kind, k)) return false;
  if (k !== s.startCountry && !managed(s, k)) return false;
  return siteCost(s, kind, k) <= s.cash;
}

export function build(s: GameState, kind: SiteKind, k: number): boolean {
  if (!canBuild(s, kind, k)) return false;
  const cost = siteCost(s, kind, k);
  invest(s, cost);
  s.sites.push(makeSite(kind, k, s.day + buildDays(s, kind), kind === 'factory' ? SITES.factoryStep : 0, cost));
  return true;
}

export const expandStep = (s: GameState, k: number) => Math.max(SITES.factoryStep, Math.round((s.sites.find((x) => x.kind === 'factory' && x.country === k)?.cap ?? 0) * 0.5));
/** One job may put in 1 to SITES.maxLines lines at once, each of them expandStep tons. */
export const expandCost = (s: GameState, k: number, lines = 1) => capexPerTon(s, k) * expandStep(s, k) * lines;

export function canExpand(s: GameState, k: number, lines = 1): boolean {
  const site = s.sites.find((x) => x.kind === 'factory' && x.country === k);
  const fits = Number.isInteger(lines) && lines >= 1 && lines <= SITES.maxLines;
  return fits && !!site && site.readyOn <= s.day && !site.adding && expandCost(s, k, lines) <= s.cash && s.status === 'playing';
}

export function expand(s: GameState, k: number, lines = 1): boolean {
  if (!canExpand(s, k, lines)) return false;
  const site = s.sites.find((x) => x.kind === 'factory' && x.country === k)!;
  const cost = expandCost(s, k, lines);
  invest(s, cost);
  site.adding = expandStep(s, k) * lines;
  site.addOn = s.day + expandDays(s, k, lines);
  site.value += cost;
  pushNews(s, `${s.name}, ${COUNTRIES[k].name} 공장 ${lines > 1 ? `라인 ${lines}개 ` : ''}증설 착수`, 0, k);
  return true;
}

/** "한번에 증설": every plant that can take `lines` new lines now, busiest first, as many as the cash covers. */
export function expandPlan(s: GameState, lines = 1): number[] {
  if (s.status !== 'playing') return [];
  let left = s.cash;
  const plan: number[] = [];
  const plants = s.sites.filter((x) => x.kind === 'factory' && x.readyOn <= s.day && !x.adding).sort((a, b) => b.flow / b.cap - a.flow / a.cap);
  for (const site of plants) {
    const cost = expandCost(s, site.country, lines);
    if (cost > left) continue;
    plan.push(site.country);
    left -= cost;
  }
  return plan;
}

export function stepSites(s: GameState) {
  for (const site of s.sites) {
    if (site.adding && site.addOn === s.day) {
      site.cap += site.adding;
      pushNews(s, `${COUNTRIES[site.country].name} 공장 증설 완료. 하루 ${site.cap}톤`, 0, site.country);
      site.adding = undefined;
      site.addOn = undefined;
    }
    if (site.readyOn !== s.day) continue;
    const name = COUNTRIES[site.country].name;
    pushNews(s, site.kind === 'lab' ? `${s.name}, ${name}에 김치 연구소 개소` : `${s.name}, ${name} 김치 공장 가동`, 1, site.country);
    s.feed.push({ t: 'built', kind: site.kind, country: site.country });
    if (site.kind === 'factory' && !s.warned.factory && site.country !== s.startCountry) {
      s.warned.factory = true;
      addCoin(s, site.country, RESEARCH.firsts.factory, 'gift');
      s.feed.push({ t: 'moment', id: 'factory_open', country: site.country });
    }
    refreshAll(s);
  }
}

// ---------------------------------------------------------------------------------------------
// Growing by buying and by organising
// ---------------------------------------------------------------------------------------------
export function acquireCost(s: GameState, k: number): number {
  return (ACQUIRE.base + ACQUIRE.perPop * Math.sqrt(COUNTRIES[k].pop / 1e8) * (0.3 + income(k))) * (0.4 + s.countries[k].comp) * (s.done.raider ? 0.9 : 1);
}

export function canAcquire(s: GameState, k: number): boolean {
  if (k === s.startCountry || !s.countries[k].intel || s.countries[k].comp < 0.1 || s.status !== 'playing') return false;
  return !s.warned[`acq${k}`] && acquireCost(s, k) <= s.cash;
}

/** Buying a local maker: its plant, its customers, its shelf space. How Daesang took Lucky Foods. */
export function acquire(s: GameState, k: number): boolean {
  if (!canAcquire(s, k)) return false;
  const cost = acquireCost(s, k);
  const c = s.countries[k];
  s.warned[`acq${k}`] = true;
  const site = s.sites.find((x) => x.kind === 'factory' && x.country === k);
  // The plant goes on the books at what it is worth; the rest of the price is goodwill.
  const plant = cost * ACQUIRE.plant;
  invest(s, cost);
  s.finance.goodwill += cost - plant;
  if (site) {
    site.cap += ACQUIRE.cap;
    site.value += plant;
  } else s.sites.push(makeSite('factory', k, s.day, ACQUIRE.cap, plant));
  c.comp *= 1 - ACQUIRE.compCut;
  if (c.mode !== 'branch') {
    c.mode = 'branch';
    c.modeDay = s.day - 360;
  }
  if (!c.channels.length) c.channels = ['grocer', 'mart'];
  if (!c.lineup.length) c.lineup = [bestKnownProduct(s, k)];
  openMarket(s, k);
  const buyers = Math.min(c.h + c.c, COUNTRIES[k].pop * ACQUIRE.customers * (0.3 + c.comp));
  const fromC = Math.min(c.c, buyers);
  c.c -= fromC;
  c.h -= buyers - fromC;
  c.i += buyers;
  c.brand = Math.max(c.brand, 0.2);
  refreshMarket(s, k);
  pushNews(s, `${s.name}, ${COUNTRIES[k].name} 현지 김치 업체 인수`, 2, k);
  return true;
}

export const regionalHqCost = (s: GameState) => ENTRY.regionalHqCost * (s.done.holding ? 0.5 : 1);

export function canRegionalHq(s: GameState, k: number): boolean {
  if (k === s.startCountry || s.countries[k].mode !== 'branch') return false;
  if (s.regionalHq.some((h) => MARKETS[h].region === MARKETS[k].region)) return false;
  return regionalHqCost(s) <= s.cash;
}

export function setRegionalHq(s: GameState, k: number): boolean {
  if (!canRegionalHq(s, k)) return false;
  pay(s, 'overhead', regionalHqCost(s));
  s.regionalHq.push(k);
  pushNews(s, `${s.name}, ${COUNTRIES[k].name}에 지역본부 설치`, 1, k);
  return true;
}
