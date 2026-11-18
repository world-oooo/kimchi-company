import { grouped, josa, ro } from '../data/korean';
// Executives' drafts for the chief executive's seal. Each seat looks at the company from its own desk
// and puts one proposal in the tray at a time. A weak executive aims less well: it may pick the
// third-best market instead of the best, or forecast a little wrong.
import { KIMCHIS } from '../data/kimchis';
import { ROLES } from '../data/people';
import { SKILLS } from '../data/skills';
import { COUNTRIES } from '../data/world';
import { REGION_NAMES, type RegionId } from '../data/markets';
import { CAMPAIGN_GAP, CAMPAIGNS, CHANNEL_IDS, CHANNELS, ENTRY, EQUITY, FINANCE, INFORMANT, PROPOSAL, RAW, STORE } from './constants';
import { execOf, skillFor } from './effects';
import { canKospi, ipoReady, listed } from './equity';
import { bondTotal, borrow, borrowings, canBorrow, ebitda, facilityLoan, headroomAfter, monthlyBurn, plantFinancing, rateWith, trailing } from './finance';
import { channelReach, hasProduct, income, mainChannel, MARKETS, priceFit, regionName, tasteScore } from './market';
import {
  believedPref,
  buildDays,
  hasSite,
  canChannel,
  canEnter,
  canRegionalHq,
  canSendInformant,
  channelFee,
  expandCost,
  expandDays,
  expandStep,
  informantLimit,
  knowsMarket,
  lineupFee,
  managed,
  regionalHqCost,
  regionDealBlock,
  regionDealCost,
  regionDealCountries,
  reportDays,
  setupCost,
  siteCost,
} from './ops';
import { readyFactories, utilization } from './production';
import { random, range } from './rng';
import { canLearn, labMonthly, skillCost } from './skills';
import { treasuryOn } from './treasury';
import type { CampaignId, Exec, ExecRole, GameAction, GameState, Proposal, Site, Tier } from './types';

const eok = (v: number) => (v >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${v >= 100 ? grouped(Math.round(v)) : v.toFixed(1).replace(/\.0$/, '')}억`);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const people = (n: number) => (n >= 1e8 ? `${(n / 1e8).toFixed(1).replace(/\.0$/, '')}억` : n >= 1e4 ? `${grouped(Math.round(n / 1e4))}만` : `${Math.round(n)}`);
const TIER_NAMES = ['저가', '표준', '프리미엄'];

/** Picks from a ranked list: a strong executive takes the best, a weak one wanders down the list. */
function choose<T>(s: GameState, role: ExecRole, ranked: T[]): T | undefined {
  if (!ranked.length) return undefined;
  const skill = skillFor(s, role, 'info');
  const reach = Math.min(ranked.length, 1 + Math.floor((1 - skill) * 4 * random(s)));
  return ranked[Math.floor(random(s) * reach)];
}

/** The plants cannot make what the shelves ask for. With `building`, lines and plants under
 *  construction count too: that is the question before opening markets or advertising. */
export function shortOfKimchi(s: GameState, building = false): boolean {
  let flow = 0;
  let cap = 0;
  for (const site of readyFactories(s)) {
    flow += site.flow;
    cap += (site.cap + (building ? (site.adding ?? 0) : 0)) * 1000;
  }
  if (building) for (const site of s.sites) if (site.kind === 'factory' && site.readyOn > s.day) cap += site.cap * 1000;
  return cap > 0 && flow > cap * 0.95;
}

const isPlant = (a: GameAction) => a.type === 'expand' || a.type === 'expandAll' || (a.type === 'build' && a.kind === 'factory');

/** A plant the company can pay for, partly on loans, without running out of road: half a year of
 *  the present losses stays covered, and any borrowing keeps all debt within the years of cash
 *  flow a bank would accept. */
function plantPays(s: GameState, cost: number): boolean {
  if (cost > Math.max(0, s.cash) + plantFinancing(s, cost)) return false;
  if (headroomAfter(s, cost, cost) < PROPOSAL.runway * monthlyBurn(s)) return false;
  const loan = Math.max(0, cost - Math.max(0, s.cash));
  return loan <= 0 || borrowings(s) + bondTotal(s) + loan <= FINANCE.maxLeverage * ebitda(trailing(s));
}

const reserve = (s: GameState) => 6 + (s.finance.ledgers[s.finance.ledgers.length - 1]?.overhead ?? 0) + (s.finance.ledgers[s.finance.ledgers.length - 1]?.officePay ?? 0);
const spare = (s: GameState) => s.cash - reserve(s);

function draft(s: GameState, e: Exec, title: string, body: string, effect: string, cost: number, action: GameAction): Proposal {
  return { id: s.nextId++, role: e.role, day: s.day, expires: s.day + PROPOSAL.life, title, body, effect, cost, action };
}

// ---------------------------------------------------------------------------------------------
// One desk each
// ---------------------------------------------------------------------------------------------
function global(s: GameState, e: Exec): Proposal | null {
  // A sales company where the importer has proved the market, the biggest first. While the plants
  // are short, only where the market is big enough for a plant of its own, which needs the company.
  const short = shortOfKimchi(s, true);
  const proven = s.countries
    .map((c, k) => ({ c, k }))
    .filter((x) => x.c.mode === 'importer' && x.c.intel && s.day - x.c.modeDay > 72 && x.c.last.revenue > 0.08 && (!short || x.c.last.kg * 12 > 900000))
    .sort((a, b) => b.c.last.revenue - a.c.last.revenue);
  for (const { c, k } of proven) {
    const mode = income(k) < 0.45 ? 'jv' : 'branch';
    if (!canEnter(s, k, mode) || setupCost(s, k, mode) > spare(s)) continue;
    const cost = setupCost(s, k, mode);
    return draft(s, e, `${COUNTRIES[k].name} ${mode === 'jv' ? '합작법인' : '판매법인'} 설립`, `수입상이 지난달 ${josa(eok(c.last.revenue), '을', '를')} 팔았어요. 직접 법인을 세우면 매장, 가격, 광고를 우리가 정하고 대형마트에도 들어갈 수 있어요.`, '매장, 가격, 광고를 직접 정해요. 매달 운영비와 현지 직원 급여가 나가요', cost, { type: 'enter', country: k, mode });
  }
  // One distributor for the rest of a region where we already sell: one contract instead of many, while
  // the plants can take more.
  const regions = short ? new Set<string>() : new Set(s.countries.flatMap((c, k) => (k !== s.startCountry && c.mode !== 'none' && c.last.revenue > 0 ? [MARKETS[k].region] : [])));
  const deal = [...regions]
    .map((g) => ({ g, ks: regionDealCountries(s, g) }))
    .filter((x) => x.ks.length >= 3 && !regionDealBlock(s, x.g) && regionDealCost(s, x.g) <= spare(s))
    .sort((a, b) => b.ks.reduce((n, k) => n + COUNTRIES[k].pop, 0) - a.ks.reduce((n, k) => n + COUNTRIES[k].pop, 0))[0];
  if (deal) {
    const name = REGION_NAMES[deal.g as RegionId];
    return draft(s, e, `${name} ${deal.ks.length}개국 총판 계약`, `${name}에서 이미 팔고 있어요. 남은 ${deal.ks.length}개국을 총판 한 곳에 맡기면 하나씩 계약하는 것보다 수수료가 ${Math.round(ENTRY.regionDiscount * 100)}% 싸요.`, `${deal.ks.length}개국에 한 번에 수입상이 생겨요`, regionDealCost(s, deal.g), { type: 'regionDeal', region: deal.g });
  }
  // A report on the biggest market we know nothing about.
  if (s.informants.length < informantLimit(s)) {
    const level = spare(s) > 60 ? 3 : spare(s) > 8 ? 2 : 1;
    const ranked = COUNTRIES.map((c, k) => ({ k, v: c.pop * (0.2 + income(k) ** 2) * (MARKETS[k].unstable ? 0.1 : 1) }))
      .filter((x) => !s.countries[x.k].intel && canSendInformant(s, x.k, level))
      .sort((a, b) => b.v - a.v)
      .slice(0, 6);
    const pickK = choose(s, 'global', ranked);
    if (pickK && INFORMANT.levels[level].cost <= spare(s)) {
      const k = pickK.k;
      const days = reportDays(s, k, level).total;
      return draft(s, e, `${COUNTRIES[k].name} ${INFORMANT.levels[level].name}`, `${josa(COUNTRIES[k].name, '은', '는')} 인구 ${people(COUNTRIES[k].pop)}명, 1인 소득 $${Math.round(COUNTRIES[k].gdp).toLocaleString('en-US')}인데 어떤 김치를 좋아하는지 아직 몰라요. 정보원을 보내 알아 오겠습니다.`, `${days}일 뒤 보고서가 와요`, INFORMANT.levels[level].cost, { type: 'informant', country: k, level });
    }
  }
  // A sensible head of overseas business does not open markets that even the plants being built
  // could not supply. Reports cost little and take months, so those go on.
  if (short) return null;
  // An importer where the report says they will like what we make.
  const ready = s.countries
    .map((c, k) => {
      if (k === s.startCountry || c.mode !== 'none' || !c.intel || MARKETS[k].unstable) return null;
      const best = KIMCHIS.map((p, i) => ({ p, v: believedPref(s, k, i) ?? 0 })).filter((x) => hasProduct(s, x.p.id)).sort((a, b) => b.v - a.v)[0];
      return best && best.v >= 0.55 ? { k, best, v: COUNTRIES[k].pop * (0.2 + income(k) ** 2) * best.v } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x && canEnter(s, x.k, 'importer'))
    .sort((a, b) => b.v - a.v);
  const imp = choose(s, 'global', ready);
  if (imp) {
    const cost = setupCost(s, imp.k, 'importer');
    return draft(s, e, `${COUNTRIES[imp.k].name} 수입상 계약`, `보고서에 따르면 ${COUNTRIES[imp.k].name} 소비자는 ${josa(imp.best.p.name, '을', '를')} ${pct(imp.best.v)} 정도로 좋아해요. 수입상을 통해 먼저 조금 팔아 보겠습니다.`, `${imp.best.p.name}부터 진열해요`, cost, { type: 'enter', country: imp.k, mode: 'importer' });
  }
  // A regional headquarters where three or more subsidiaries share a region.
  const byRegion = new Map<string, number[]>();
  s.countries.forEach((c, k) => {
    if (k !== s.startCountry && c.mode === 'branch') byRegion.set(MARKETS[k].region, [...(byRegion.get(MARKETS[k].region) ?? []), k]);
  });
  for (const [, ks] of byRegion) {
    if (ks.length < 3) continue;
    const k = ks.reduce((a, b) => (s.countries[b].last.revenue > s.countries[a].last.revenue ? b : a));
    if (!canRegionalHq(s, k)) continue;
    return draft(s, e, `${regionName(k)} 지역본부 설치`, `${regionName(k)}에 법인이 ${ks.length}곳이에요. ${COUNTRIES[k].name}에 지역본부를 두면 권역 법인 운영비가 줄어요.`, '권역 법인 운영비가 28% 줄어요', regionalHqCost(s), { type: 'regionalHq', country: k });
  }
  return null;
}

function sales(s: GameState, e: Exec): Proposal | null {
  const ks = s.countries.map((c, k) => ({ c, k })).filter((x) => managed(s, x.k)).sort((a, b) => b.c.last.revenue - a.c.last.revenue);
  if (shortOfKimchi(s)) {
    // With too little kimchi to go round, a higher price keeps margins and the most loyal buyers.
    const short = ks.find(({ c }) => c.fill < 0.85 && c.tier < 2);
    if (!short) return null;
    const next = (short.c.tier + 1) as Tier;
    return draft(s, e, `${COUNTRIES[short.k].name} 가격대를 ${ro(TIER_NAMES[next])}`, `공장이 모자라 ${COUNTRIES[short.k].name} 주문의 ${pct(short.c.fill)}만 채우고 있어요. 증설이 끝날 때까지 값을 올려 남는 김치로 더 벌겠습니다.`, `kg당 매출이 오르고 손님은 조금 줄어요`, 0, { type: 'tier', country: short.k, tier: next });
  }
  for (const { c, k } of ks) {
    // With a report in hand, the shops that carry most of this market's kimchi come first.
    const known = knowsMarket(s, k);
    const order = known ? [...CHANNEL_IDS].sort((a, b) => Number(mainChannel(k, b)) - Number(mainChannel(k, a))) : CHANNEL_IDS;
    const next = order.find((id) => !c.channels.includes(id) && (id !== 'mart' || c.appeal > 0.4));
    if (!next || c.last.profit <= 0 || !canChannel(s, k, next) || channelFee(s, k, next) * 2 > spare(s)) continue;
    const fee = channelFee(s, k, next);
    const main = known && mainChannel(k, next) ? ' 보고서에 따르면 이 나라 김치가 주로 팔리는 곳이에요.' : '';
    return draft(s, e, `${COUNTRIES[k].name} ${CHANNELS[next].name} 입점`, `${COUNTRIES[k].name}에서 지난달 ${josa(eok(c.last.profit), '을', '를')} 남겼어요. ${CHANNELS[next].note}.${main}`, `매장 도달 +${Math.round(channelReach(k, next) * 100)}%. 매출의 ${Math.round(CHANNELS[next].trade * 100)}%를 판촉비로 내요`, fee, { type: 'channel', country: k, channel: next });
  }
  for (const { c, k } of ks) {
    if (priceFit(s, k) >= 0.78) continue;
    const ideal = Math.max(0, Math.min(2, Math.round(income(k) * 1.6 + c.thrift * 0.5))) as Tier;
    if (ideal === c.tier) continue;
    return draft(s, e, `${COUNTRIES[k].name} 가격대를 ${ro(TIER_NAMES[ideal])}`, `지금 ${TIER_NAMES[c.tier]} 가격이 이 나라 지갑과 맞지 않아요. 가격 맞음 ${pct(priceFit(s, k))}.`, `가격대 ${TIER_NAMES[c.tier]} → ${TIER_NAMES[ideal]}`, 0, { type: 'tier', country: k, tier: ideal });
  }
  for (const { c, k } of ks) {
    const best = KIMCHIS.filter((p) => hasProduct(s, p.id) && !c.lineup.includes(p.id)).sort((a, b) => tasteScore(s, k, b.id) - tasteScore(s, k, a.id))[0];
    const current = Math.max(...c.lineup.map((id) => tasteScore(s, k, id)));
    if (!best || tasteScore(s, k, best.id) < current + 0.1 || lineupFee(s, k) > spare(s)) continue;
    return draft(s, e, `${COUNTRIES[k].name}에 ${best.name} 진열`, `${josa(best.name, '이', '가')} 지금 파는 김치보다 이 나라 입맛에 더 맞을 것 같아요.`, '이 나라 취향 점수가 오를 거예요', lineupFee(s, k), { type: 'lineup', country: k, kimchi: best.id });
  }
  return null;
}

function marketing(s: GameState, e: Exec): Proposal | null {
  if (shortOfKimchi(s, true)) return null;
  const ks = s.countries.map((c, k) => ({ c, k })).filter((x) => managed(s, x.k) && x.c.last.revenue > 0.2).sort((a, b) => b.c.last.revenue - a.c.last.revenue);
  for (const { c, k } of ks) {
    const want = Math.round(Math.max(0.1, c.last.revenue * 0.07) * 10) / 10;
    if (c.brand >= 0.3 || c.ad >= want * 0.8 || want > spare(s) / 3) continue;
    return draft(s, e, `${COUNTRIES[k].name} 월 광고비 ${eok(want)}`, `${COUNTRIES[k].name} 브랜드 인지도가 ${pct(c.brand)}예요. 매출의 7%쯤을 광고에 쓰면 손님이 더 빨리 늘어요.`, `매달 ${eok(want)}, 인지도가 조금씩 쌓여요`, 0, { type: 'ad', country: k, amount: want });
  }
  const yearRev = trailing(s).revenue;
  const options = (Object.keys(CAMPAIGNS) as CampaignId[])
    .filter((id) => campaignReady(s, id))
    .map((id) => {
      const def = CAMPAIGNS[id];
      const reach = s.countries.reduce((sum, c, k) => sum + (def.regions.includes(MARKETS[k].region) ? c.i + c.d : 0), 0);
      return { id, reach };
    })
    .sort((a, b) => b.reach - a.reach);
  const camp = choose(s, 'marketing', options);
  if (camp && yearRev > 50) {
    const def = CAMPAIGNS[camp.id];
    const cost = campaignCost(s, camp.id);
    if (cost <= spare(s) / 2) return draft(s, e, def.name, `${def.note}. 한 번 하면 ${CAMPAIGN_GAP}일 뒤에 다시 할 수 있어요.`, '해당 권역 인지도가 올라요', cost, { type: 'campaign', id: camp.id });
  }
  return null;
}

function ops(s: GameState, e: Exec): Proposal | null {
  // A plant where a big market is, before shipping it ever more from home.
  const far = s.countries
    .map((c, k) => ({ c, k }))
    .filter((x) => x.k !== s.startCountry && managed(s, x.k) && x.c.last.kg * 12 > 900000 && !hasSite(s, 'factory', x.k))
    .sort((a, b) => b.c.last.kg - a.c.last.kg)[0];
  const farCost = far ? siteCost(s, 'factory', far.k) : 0;
  if (far && plantPays(s, farCost)) {
    const loan = farCost > s.cash ? ' 모자라는 돈은 공장을 담보로 시설자금을 빌려요.' : '';
    return draft(s, e, `${COUNTRIES[far.k].name} 공장 건설`, `${COUNTRIES[far.k].name}에 한 해 ${Math.round((far.c.last.kg * 12) / 1000)}톤을 배로 보내고 있어요. 현지에서 만들면 운임과 관세가 사라지고 더 신선해요.${loan}`, `${buildDays(s, 'factory')}일 뒤 가동. 운임과 관세가 사라져요`, farCost, { type: 'build', kind: 'factory', country: far.k });
  }
  // Every line running hot, as many as the money allows, in one programme: one at a time falls behind.
  const program: Site[] = [];
  let total = 0;
  for (const site of readyFactories(s).sort((a, b) => utilization(b) - utilization(a))) {
    if (utilization(site) < 0.85 || site.adding) continue;
    const cost = expandCost(s, site.country);
    if (!plantPays(s, total + cost)) continue;
    program.push(site);
    total += cost;
  }
  const loan = total > s.cash ? ' 모자라는 돈은 공장을 담보로 시설자금을 빌려요.' : '';
  if (program.length === 1) {
    const site = program[0];
    return draft(s, e, `${COUNTRIES[site.country].name} 공장 증설`, `가동률이 ${pct(utilization(site))}예요. 이대로면 매대가 비고 단골이 떠나요. 라인을 하나 더 놓겠습니다.${loan}`, `${expandDays(s, site.country)}일 뒤 하루 +${expandStep(s, site.country)}톤`, total, { type: 'expand', country: site.country });
  }
  if (program.length > 1) {
    const names = program.slice(0, 3).map((x) => COUNTRIES[x.country].name).join(', ') + (program.length > 3 ? ` 외 ${program.length - 3}곳` : '');
    const tons = program.reduce((sum, x) => sum + expandStep(s, x.country), 0);
    return draft(s, e, `공장 ${program.length}곳 증설`, `${names} 공장 가동률이 85%를 넘었어요. 한 곳씩 늘리면 수요를 못 따라가요. 한꺼번에 라인을 놓겠습니다.${loan}`, `${Math.max(...program.map((x) => expandDays(s, x.country)))}일 뒤 하루 +${tons}톤`, total, { type: 'expandAll', countries: program.map((x) => x.country) });
  }
  const month = Math.floor((s.day % 360) / 30);
  if (s.ops.contract < 0.4 && s.ops.contractNext < 0 && (month >= 9 || month <= 1)) {
    return draft(s, e, '내년 계약재배 비중 60%로', `여름이면 고랭지 배춧값이 뛰어요. 농가와 미리 계약해 두면 시세보다 ${Math.round((RAW.contractPremium - 1) * 100)}% 비싸게 사는 대신 폭등을 피해요.`, '원재료값 출렁임이 크게 줄어요', 0, { type: 'contract', share: 0.6 });
  }
  if (s.ops.wasteLast > 0.06 && s.ops.target > STORE.targets[0]) {
    const lower = STORE.targets[STORE.targets.indexOf(s.ops.target) - 1];
    return draft(s, e, `재고 목표를 ${lower}일로`, `지난달 만든 김치의 ${pct(s.ops.wasteLast)}가 시어서 버려졌어요. 창고에 덜 쌓아 두겠습니다.`, '폐기 손실이 줄고 품절 위험은 조금 늘어요', 0, { type: 'target', days: lower });
  }
  // More days of stock only help when the lines have time to spare.
  const short = s.countries.filter((c) => c.mode !== 'none' && c.mode !== 'license' && c.fill < 0.9 && c.i + c.d > 50000).length;
  if (short && !shortOfKimchi(s) && s.ops.target < STORE.targets[2] && s.ops.wasteLast < 0.03) {
    const higher = STORE.targets[STORE.targets.indexOf(s.ops.target) + 1];
    return draft(s, e, `재고 목표를 ${higher}일로`, `${short}개 나라에서 매대가 비고 있어요. 창고에 조금 더 쌓아 두겠습니다.`, '품절이 줄고 폐기는 조금 늘어요', 0, { type: 'target', days: higher });
  }
  return null;
}

function rnd(s: GameState, e: Exec): Proposal | null {
  const labs = s.sites.filter((x) => x.kind === 'lab');
  if (!labs.length) {
    const cost = siteCost(s, 'lab', s.startCountry);
    if (cost > spare(s) + 10) return null;
    return draft(s, e, '본사 김치 연구소 설립', '동전만 모아서는 연구가 더뎌요. 연구소가 있으면 매달 연구 포인트가 꼬박꼬박 들어와요.', `${buildDays(s, 'lab')}일 뒤 개소. 매달 연구 포인트 +${labMonthly(s, s.startCountry).toFixed(1)}`, cost, { type: 'build', kind: 'lab', country: s.startCountry });
  }
  // The skill that would do the most for the markets we know, among those the points in hand can buy.
  const known = s.countries.map((c, k) => ({ c, k })).filter((x) => x.k === s.startCountry || x.c.intel || x.c.mode !== 'none');
  const ranked = SKILLS.filter((p) => canLearn(s, p.id) && (p.fee ?? 0) <= spare(s))
    .map((p) => {
      let v = 0;
      if (p.product) {
        const i = KIMCHIS.findIndex((x) => x.id === p.product);
        for (const { k } of known) {
          const best = Math.max(0, ...KIMCHIS.map((x, j) => (hasProduct(s, x.id) ? (believedPref(s, k, j) ?? 0) : 0)));
          v += Math.max(0, (believedPref(s, k, i) ?? 0) - best) * COUNTRIES[k].pop * (0.2 + income(k));
        }
      } else v = COUNTRIES[s.startCountry].pop * 0.05 * (1 + random(s));
      return { p, v };
    })
    .sort((a, b) => b.v - a.v);
  const pickP = choose(s, 'rnd', ranked);
  if (!pickP) return null;
  const p = pickP.p;
  return draft(s, e, `${p.name} ${p.fee ? '계약' : p.product ? '개발' : '도입'}`, p.desc, `연구 포인트 ${skillCost(s, p.id)} 사용. ${p.effects[0]}`, p.fee ?? 0, { type: 'skill', id: p.id });
}

function finance(s: GameState, e: Exec): Proposal | null {
  // With the treasury running the cash (treasury.ts), the loans, bonds, hedge and dividend are its job;
  // the listing is still put to the chief executive.
  const auto = treasuryOn(s);
  const r = reserve(s);
  if (!auto && s.cash < r && canBorrow(s) > 5) {
    const amount = Math.min(canBorrow(s), Math.max(10, Math.ceil((r * 2 - s.cash) / 10) * 10));
    return draft(s, e, `운영자금 ${eok(amount)} 차입`, `현금이 ${eok(s.cash)}까지 줄었어요. 거래처 대금과 급여가 밀리면 안 돼요.`, `빌린 뒤 금리 연 ${(rateWith(s, amount) * 100).toFixed(1)}%`, 0, { type: 'borrow', amount });
  }
  if (ipoReady(s)) {
    const big = skillFor(s, 'finance', 'growth') > 0.55;
    return draft(s, e, '코스닥 상장 추진', '상장 요건을 채웠어요. 공모로 큰돈이 들어오고 이름이 알려져요. 대신 분기마다 실적으로 평가받고 지분이 줄어요.', `거래소 심사 ${EQUITY.ipo.reviewDays}일`, EQUITY.ipo.prep, { type: 'ipo', big });
  }
  if (canKospi(s)) return draft(s, e, '코스피 이전 상장', '시가총액이 1조를 넘었어요. 코스피로 옮기면 기관 자금이 들어오고 주가 변동이 줄어요.', `${EQUITY.kospi.days}일 걸려요`, 5, { type: 'kospi' });
  if (auto) return null;
  if (s.finance.debt > 30 && s.equity.credit <= FINANCE.bondGrade) {
    const amount = Math.round(s.finance.debt);
    return draft(s, e, `회사채 ${eok(amount)} 발행`, `신용등급이 좋아 은행보다 싸게 빌릴 수 있어요. 발행한 돈으로 은행 빚을 갚겠습니다.`, `${FINANCE.bondYears}년 만기, 은행 대출보다 낮은 금리`, 0, { type: 'bond', amount });
  }
  if (s.finance.debt >= 5 && s.cash > r * 3 + s.finance.debt) return draft(s, e, `차입금 ${eok(s.finance.debt)} 상환`, '남는 현금으로 빚을 갚아 이자를 줄이겠습니다.', '이자 비용 감소', 0, { type: 'repay', amount: s.finance.debt });
  const month = Math.floor((s.day % 360) / 30);
  if (listed(s) && s.equity.payout === 0 && month <= 2 && trailing(s).net > 0) return draft(s, e, '배당성향 20% 도입', '주총 전에 배당 정책을 정하면 일반 주주가 우리 편에 서요. 경영권 분쟁에도 도움이 돼요.', '이익의 20%를 3월 주총에서 배당', 0, { type: 'payout', ratio: 0.2 });
  const y = trailing(s);
  if (!s.finance.hedged && y.revenue > 0 && y.fxLoss / y.revenue > 0.01) return draft(s, e, '환헤지 시작', `지난 1년 환율로 ${josa(eok(y.fxLoss), '을', '를')} 잃었어요. 매출의 0.6%를 내면 환율 영향을 없앨 수 있어요.`, '환차손이 사라져요', 0, { type: 'hedge', on: true });
  return null;
}

const GENERATORS: Record<ExecRole, (s: GameState, e: Exec) => Proposal | null> = { global, sales, marketing, ops, rnd, finance };

export function campaignCost(s: GameState, id: CampaignId): number {
  const def = CAMPAIGNS[id];
  return Math.max(def.min, trailing(s).revenue * def.cost);
}

/** A campaign can run again a year after the last one. */
export const campaignReady = (s: GameState, id: CampaignId) => s.day >= (s.nextProposal[`camp_${id}`] ?? 0);
export const campaignGap = CAMPAIGN_GAP;

/** Daily: proposals expire, and each executive drafts the next one when it is time. */
export function stepProposals(s: GameState) {
  if (s.inbox.length) s.inbox = s.inbox.filter((p) => p.expires > s.day);
  for (const e of s.people.execs) {
    const next = s.nextProposal[e.role] ?? 0;
    if (s.day < next) continue;
    s.nextProposal[e.role] = s.day + Math.round(range(s, PROPOSAL.gapLow, PROPOSAL.gapHigh));
    if (s.inbox.some((p) => p.role === e.role)) continue;
    const p = GENERATORS[e.role](s, e);
    if (p) s.inbox.push(p);
  }
}

/** The seal. Runs the proposal's action through `run`, which is the game's own action handler.
 *  `alone`: the executive signs it under a delegated budget, so there is no stamp to hear. */
export function sign(s: GameState, id: number, run: (a: GameAction) => boolean, alone = false): boolean {
  const p = s.inbox.find((x) => x.id === id);
  if (!p) return false;
  s.inbox = s.inbox.filter((x) => x !== p);
  const e = execOf(s, p.role);
  // A draft that needs more than the cash at hand comes with a loan when the bank allows it; a plant
  // can also be financed against itself.
  const gap = p.cost - s.cash;
  if (gap > 0) {
    const want = gap * 1.05 + 0.5;
    const line = canBorrow(s);
    if (line >= gap) borrow(s, Math.min(line, want));
    else if (isPlant(p.action) && plantFinancing(s, p.cost) >= gap) {
      if (line > 0) borrow(s, line);
      facilityLoan(s, Math.min(want, plantFinancing(s, p.cost)) - line);
    }
  }
  const ok = run(p.action);
  if (ok) {
    if (e) e.morale = Math.min(1, e.morale + PROPOSAL.approveMood);
    if (!alone) s.feed.push({ t: 'stamp' });
  } else if (!alone) s.feed.push({ t: 'toast', text: `"${p.title}" 기안은 지금은 할 수 없어요. 상황이 바뀌었거나 돈이 모자라요`, tone: 'bad' });
  return ok;
}

export function turnDown(s: GameState, id: number): boolean {
  const p = s.inbox.find((x) => x.id === id);
  if (!p) return false;
  s.inbox = s.inbox.filter((x) => x !== p);
  const e = execOf(s, p.role);
  if (e) e.morale = Math.max(0, e.morale - PROPOSAL.rejectMood);
  return true;
}

export const roleTitle = (role: ExecRole) => ROLES[role].name;
