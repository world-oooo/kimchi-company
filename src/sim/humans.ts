import { COUNTRIES, TOTAL_POP } from '../data/world';
import { CORP, RIVAL, DETECT, GOV } from './constants';
import { pushNews } from './news';
import { pick, range } from './rng';
import { modifier } from './spread';
import { rivalFraction, rivalRequired } from './stats';
import { FLAG, SITE, type FlagName, type GameState } from './types';

const GOV_NEWS: Partial<Record<FlagName, string[]>> = {
  SCREENING: ['{c}, 수입 김치 검역 강화', '{c} 세관 "김치 상자는 전부 열어 봐요"', '{c} 식품부 "검사 강화, 과민 반응은 자제"'],
  CAMPAIGN: ['{c}, 자국 농산물 애용 캠페인 시작', '{c} 총리 "우리 반찬이 곧 애국"', '{c} 학교 급식에서 김치 빼라는 지침'],
  INSPECTION: ['{c} 식품안전청, 김치 위생 조사 착수', '{c}, 수입 식품 전담 조사단 구성', '{c} 소비자원 "성분 표시 다시 봐야"'],
  AIRPORT: ['{c}, 항공 화물 김치 수입 금지', '{c} 하늘길로는 김치 못 들어와요', '{c} 공항 냉장 창고 봉인'],
  PORT: ['{c}, 항구 통관 전면 중단', '{c} 앞바다에 김치 컨테이너선 줄지어', '{c} 항만청, 냉장 화물 하역 거부'],
  BORDER: ['{c}, 육로 통관 봉쇄', '{c} 국경 검문소에서 배추 트럭 돌려보내', '{c} 국경 세관, 마늘 냄새 탐지견 투입'],
  STREET: ['{c}, 무허가 유통망 일제 단속', '{c}, 직구 김치 압수 시작', '{c} 편의점 김치 판매 제한'],
  MARTIAL: ['{c}, 수입 식품 비상 규제 발동', '{c}, 김치 광고 전면 금지', '{c} 정부가 식탁까지 들여다봐요'],
};

const ORDER: FlagName[] = ['ALERT', 'SCREENING', 'CAMPAIGN', 'INSPECTION', 'AIRPORT', 'PORT', 'BORDER', 'STREET', 'MARTIAL'];

/** Whether anyone has noticed yet, and how afraid the world is. */
export function stepAwareness(s: GameState) {
  const st = s.stats;
  const t = s.totals;
  if (!s.detected) {
    const scale = Math.pow(t.i / 1e6, DETECT.scaleExp);
    const pressure = (DETECT.base + DETECT.perHype * Math.max(0, st.hype) + DETECT.perAddict * st.addict) * scale;
    const loyaltyKick = t.newD > 0 ? DETECT.loyaltyKick * Math.log10(1 + t.newD) : 0;
    s.suspicion += pressure + loyaltyKick;
    if (s.suspicion >= 1) {
      s.detected = true;
      s.detectedDay = s.day;
      const origin = COUNTRIES[mostCustomers(s)].name;
      pushNews(s, `${origin} 식품 당국, 무섭게 팔리는 ${s.name} 김치 조사 시작`, 2);
      s.feed.push({ t: 'moment', id: 'detect' });
      if (!s.rivalStarted) s.rivalStartDay = s.day + Math.round(range(s, RIVAL.startDelayMin, RIVAL.startDelayMax));
    }
  }
  const loyalFrac = t.d / TOTAL_POP;
  const customerFrac = t.i / TOTAL_POP;
  const nasty = 0.1 + Math.max(0, st.hype) * GOV.hypeWeight + st.addict * GOV.addictWeight;
  const target = s.detected ? Math.min(1, 1.6 * Math.sqrt(loyalFrac) + 0.55 * Math.sqrt(customerFrac) * nasty) : 0;
  s.fear += (target - s.fear) * 0.02;
}

function mostCustomers(s: GameState): number {
  let best = 0;
  for (let k = 1; k < s.countries.length; k++) if (s.countries[k].i > s.countries[best].i) best = k;
  return best;
}

/** Panic per country, and the steps governments take as it climbs. */
export function stepGovernments(s: GameState) {
  if (!s.detected) return;
  const st = s.stats;
  const nasty = 0.12 + Math.max(0, st.hype) * GOV.hypeWeight + st.addict * GOV.addictWeight;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    const def = COUNTRIES[k];
    if (c.flags & FLAG.CONQUERED) continue;
    const alive = c.h + c.i + c.c;
    if (alive <= 0) continue;
    const isolated = def.neighbors.length === 0 ? GOV.isolatedBonus : 0;
    const loyalFrac = c.d / def.pop;
    const local = Math.sqrt(c.i / alive) * GOV.buzzWeight * nasty + loyalFrac * GOV.loyalWeight;
    // A local employer gets a calmer hearing from its own government.
    const employer = c.sites & SITE.CORP ? CORP.panic : 1;
    const target = (local + s.fear * GOV.fearWeight) * (1 + def.health * GOV.healthBonus + isolated) * modifier(s, 'panic', k) * employer;
    c.panic += target > c.panic ? (target - c.panic) * GOV.panicRise : (target - c.panic) * GOV.panicFall;

    if (loyalFrac >= GOV.conquestLoyal + c.jitter) {
      c.flags |= FLAG.CONQUERED;
      pushNews(s, `${def.name} 식탁 점령. 현지 경쟁 식품 시장 붕괴`, 1, k);
      s.feed.push({ t: 'gov', country: k, flag: 'CONQUERED' });
      if (s.worldFirst.conquest === undefined) {
        s.worldFirst.conquest = s.day;
        s.feed.push({ t: 'moment', id: 'conquest', country: k });
      }
      continue;
    }

    // At most one new measure per day, so a country visibly works through its list.
    for (const name of ORDER) {
      const flag = FLAG[name];
      if (c.flags & flag) continue;
      if (name === 'AIRPORT' && !def.airports.length) {
        c.flags |= flag;
        continue;
      }
      if (name === 'PORT' && !def.ports.length) {
        c.flags |= flag;
        continue;
      }
      if (name === 'BORDER' && !def.neighbors.length) {
        c.flags |= flag;
        continue;
      }
      if (name === 'STREET' && st.hop < 0.2) continue;
      if (c.panic < GOV.thresholds[name as keyof typeof GOV.thresholds] + c.jitter) break;
      c.flags |= flag;
      const lines = GOV_NEWS[name];
      if (lines) pushNews(s, pick(s, lines).replace('{c}', def.name), name === 'AIRPORT' || name === 'MARTIAL' ? 1 : 0, k);
      s.feed.push({ t: 'gov', country: k, flag: name });
      if (name === 'AIRPORT' && s.worldFirst.airport === undefined) {
        s.worldFirst.airport = s.day;
        s.feed.push({ t: 'moment', id: 'import_ban', country: k });
      }
      if (name === 'MARTIAL' && s.worldFirst.martial === undefined) s.worldFirst.martial = s.day;
      break;
    }
  }
}

/** Research, then deployment of the rival once it is done. */
export function stepRival(s: GameState) {
  if (!s.rivalStarted && s.rivalStartDay >= 0 && s.day >= s.rivalStartDay) {
    s.rivalStarted = true;
    pushNews(s, `글로벌 식품 대기업 연합, ${s.name} 김치 대항마 개발 착수`, 2);
    s.feed.push({ t: 'moment', id: 'rival_start' });
  }
  if (!s.rivalStarted) return;
  const st = s.stats;
  const urgency = Math.min(1, RIVAL.fundFloor + Math.max(0, st.hype) * RIVAL.hypeWeight + st.addict * RIVAL.addictWeight + s.fear * RIVAL.fearWeight);
  let work = 0;
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.flags & FLAG.CONQUERED) continue;
    const def = COUNTRIES[k];
    const workforce = (c.h + c.c + c.i * 0.5) / def.pop;
    let lab = def.lab * Math.pow(workforce, 1.2);
    if (c.flags & FLAG.INSPECTION) lab *= RIVAL.inspectionBonus;
    if (c.flags & FLAG.MARTIAL) lab *= RIVAL.martialBonus;
    work += lab * modifier(s, 'research', k);
  }
  const relaunch = s.rivalDeployDay >= 0 ? RIVAL.relaunch : 1;
  s.rivalRate = RIVAL.dailyAtFull * urgency * work * st.researchMul * relaunch;
  s.rival = Math.min(rivalRequired(s) * 1.0001, s.rival + s.rivalRate);

  const fraction = rivalFraction(s);
  for (const mark of [25, 50, 75, 95]) {
    if (s.rivalMilestone < mark && fraction * 100 >= mark) {
      s.rivalMilestone = mark;
      pushNews(s, `경쟁사 대항마 개발 ${mark}% 진행`, 2);
    }
  }
  if (!s.rivalDeployed && fraction >= 1) {
    s.rivalDeployed = true;
    s.rivalDeployDay = s.day;
    pushNews(s, `경쟁사 대항마 출시. 세계 매장에 깔리기 시작`, 2);
    s.feed.push({ t: 'moment', id: 'rival_launch' });
  }
  if (s.rivalDeployed && fraction < 0.98) {
    s.rivalDeployed = false;
    pushNews(s, `${s.name} 레시피 개편에 경쟁사 대항마 "맛이 뒤처져" 철수. 떠났던 고객이 돌아오기 시작`, 2);
    s.feed.push({ t: 'toast', text: '대항마가 물러났어요. 떠난 고객이 조금씩 돌아와요', tone: 'good' });
  }
}

/** The first loyalty is a headline of its own. */
export function noteFirstLoyalty(s: GameState) {
  if (s.worldFirst.loyalty === undefined && s.totals.d >= 1) {
    s.worldFirst.loyalty = s.day;
    const k = mostLoyal(s);
    pushNews(s, `${COUNTRIES[k].name}에서 첫 평생 단골 탄생. "이제 김치 없인 밥 못 먹어요"`, 1, k);
  }
}

function mostLoyal(s: GameState): number {
  let best = 0;
  for (let k = 1; k < s.countries.length; k++) if (s.countries[k].d > s.countries[best].d) best = k;
  return best;
}
