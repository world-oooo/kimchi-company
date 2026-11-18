// Head office opens one department at a time. A new chief executive starts with the map, the coins
// and the skill tree; each other part of the building opens when the company first has a use for
// it, with a card that says what it is for. With the tutorial off everything is open from the start.
// The locks only hide buttons: the simulation itself never refuses an action because of them.
import { ipoReady } from './equity';
import type { FeatureId, GameState } from './types';

export interface FeatureDef {
  id: FeatureId;
  name: string;
  icon: string;
  image: string;
  /** Shown on the locked button. */
  hint: string;
  /** What the department is for. */
  body: string;
  /** The first thing to try. */
  todo: string;
}

/** In the order they usually open. */
export const FEATURES: FeatureDef[] = [
  {
    id: 'skills',
    name: '스킬 트리',
    icon: 'lab',
    image: 'dept_rnd',
    hint: '',
    body: '김치가 팔리는 나라마다 지도에 동전이 떠요. 동전을 모으면 연구 포인트가 쌓이고, 스킬 트리에서 새 김치와 기술, 유명인 계약, 경쟁사 대응을 배울 수 있어요.',
    todo: '지도의 동전을 누르거나 오른쪽 아래 "전체 수확"으로 모은 다음, 아래 "스킬" 버튼에서 첫 스킬을 배워 보세요.',
  },
  {
    id: 'global',
    name: '해외사업본부',
    icon: 'globe',
    image: 'dept_market',
    hint: '첫 스킬을 배우면 열려요',
    body: '지도에서 나라를 누르면 시장 카드가 열려요. 정보원을 보내면 그 나라가 어떤 김치를 좋아하는지 보고서가 오고, 수입상과 계약하면 수출이 시작돼요.',
    todo: '가깝고 큰 나라부터 정보원을 보내 보세요. 보고서가 오면 연구 포인트도 따라와요.',
  },
  {
    id: 'sales',
    name: '영업·마케팅본부',
    icon: 'supermarket',
    image: 'dept_brand',
    hint: '해외에 처음 진출하면 열려요',
    body: '판매법인을 세운 나라에서는 어느 매장에 넣을지, 값을 얼마로 할지, 광고를 얼마나 할지 직접 정해요. 세계 캠페인도 여기서 해요.',
    todo: '수출이 잘되는 나라는 시장 카드에서 판매법인으로 올려 보세요.',
  },
  {
    id: 'ops',
    name: '생산본부',
    icon: 'factorygear',
    image: 'warehouse',
    hint: '시장이 늘어 공장이 바빠지면 열려요',
    body: '공장이 주문을 못 따라가면 매대가 비고 단골이 떠나요. 여기서 공장을 늘리고, 창고에 며칠 치를 쌓아 둘지, 배추를 얼마나 미리 계약할지 정해요.',
    todo: '가동률이 85%를 넘으면 증설할 때예요. 공사는 시간이 걸려요.',
  },
  {
    id: 'people',
    name: '인사실',
    icon: 'orgchart',
    image: 'interview',
    hint: '회사가 조금 더 크면 열려요',
    body: '본부장을 영입하면 그 부서가 알아서 기안을 올려요. 대표는 결재함에서 승인하거나 반려하면 돼요. 사람이 좋을수록 기안도 좋아요.',
    todo: '해외사업본부장부터 영입해 보세요. 연봉은 매달 나가요.',
  },
  {
    id: 'finance',
    name: '재무실',
    icon: 'bank',
    image: 'dept_finance',
    hint: '돈 쓸 일이 커지면 열려요',
    body: '손익과 현금 흐름을 보고 은행에서 돈을 빌려요. 현금이 바닥난 채 신용한도를 넘겨 버티면 부도가 나요.',
    todo: '공장을 지을 돈이 모자라면 여기서 빌릴 수 있어요.',
  },
  {
    id: 'rivals',
    name: '경쟁사 동향',
    icon: 'pricewar',
    image: 'rival_launch',
    hint: '경쟁사가 움직이면 열려요',
    body: '이름 있는 경쟁사 다섯이 시장을 넓히고 값을 깎아요. 스킬 트리의 경쟁·첩보 가지에서 산업 스파이를 배우면 여기서 기밀을 빼 와 연구 포인트를 한꺼번에 얻을 수 있어요. 돈이 모이면 통째로 사들일 수도 있어요.',
    todo: '경쟁사가 어느 권역을 노리는지 먼저 보세요.',
  },
  {
    id: 'stock',
    name: '주식·IR',
    icon: 'candles',
    image: 'boardroom',
    hint: '투자 제안이 오면 열려요',
    body: '투자를 받으면 돈이 생기는 대신 지분이 줄어요. 요건을 채우면 상장해서 큰돈을 모을 수 있어요. 창업자 의결권이 절반 아래로 내려가면 이사회가 대표를 바꿀 수 있어요.',
    todo: '투자 조건서가 오면 지분이 얼마나 줄어드는지부터 보세요.',
  },
];

export const FEATURE: Record<FeatureId, FeatureDef> = Object.fromEntries(FEATURES.map((f) => [f.id, f])) as Record<FeatureId, FeatureDef>;

export const isOpen = (s: GameState, id: FeatureId) => !s.tutorial || s.unlocked[id] !== undefined;

/** Days between two unlock cards, so they never arrive in a heap. */
const GAP = 12;

const lastRevenue = (s: GameState) => s.finance.ledgers[s.finance.ledgers.length - 1]?.revenue ?? 0;
const onDesk = (s: GameState, ...kinds: string[]) => s.desk.some((d) => kinds.includes(d.kind));

/** Something has happened that the department is needed for right now. */
function urgent(s: GameState, id: FeatureId): boolean {
  switch (id) {
    case 'finance':
      return s.cash < 20 || s.finance.debt > 0;
    case 'rivals':
      // An offensive heard of is answered on the competition page, so the page opens with the rumour.
      return onDesk(s, 'pricewar', 'poach') || !!s.done.spy || (s.offensives ?? []).some((o) => o.end > s.day);
    case 'stock':
      return onDesk(s, 'termsheet', 'ipo', 'raid', 'egm', 'redeem') || s.equity.rounds.length > 0 || s.equity.listing !== 'private';
    case 'people':
      return s.people.execs.length > 0 || onDesk(s, 'wage');
    case 'ops':
      return onDesk(s, 'incident');
    default:
      return false;
  }
}

/**
 * The company has grown into it. Each department opens on something the player did (the first skill,
 * the first export, a busy factory); the day on the end of each line is only a safety net for someone
 * who has not got there, and comes late so the cards do not all arrive in the first months regardless.
 */
function due(s: GameState, id: FeatureId): boolean {
  switch (id) {
    case 'skills':
      return true;
    case 'global':
      return !!s.warned.firstSkill || s.day >= 60;
    case 'sales':
      return s.totals.active >= 2 || s.day >= 150;
    case 'ops':
      return s.totals.active >= 3 || s.countries[s.startCountry].fill < 0.95 || s.day >= 200;
    case 'people':
      return s.totals.active >= 3 || lastRevenue(s) >= 10 || s.day >= 260;
    case 'finance':
      return s.cash < 40 || s.day >= 300;
    case 'rivals':
      return s.totals.active >= 6 || !!s.done.watch || !!s.done.patent || s.day >= 330;
    case 'stock':
      return ipoReady(s) || s.day >= 420;
  }
}

export function openFeature(s: GameState, id: FeatureId) {
  if (s.unlocked[id] !== undefined) return;
  s.unlocked[id] = s.day;
  s.feed.push({ t: 'unlock', feature: id });
}

/** Daily while the tutorial runs. */
export function stepUnlocks(s: GameState) {
  if (!s.tutorial) return;
  let last = -99;
  for (const f of FEATURES) {
    const day = s.unlocked[f.id];
    if (day !== undefined && day > last) last = day;
  }
  for (const f of FEATURES) {
    if (s.unlocked[f.id] !== undefined) continue;
    if (urgent(s, f.id) || (s.day - last >= GAP && due(s, f.id))) {
      openFeature(s, f.id);
      return;
    }
    // Later departments wait for the earlier ones, unless something urgent calls for them.
    if (!FEATURES.slice(FEATURES.indexOf(f) + 1).some((x) => s.unlocked[x.id] === undefined && urgent(s, x.id))) return;
  }
}

/** All of it at once, for someone who has played before. */
export function openEverything(s: GameState) {
  s.tutorial = false;
  for (const f of FEATURES) if (s.unlocked[f.id] === undefined) s.unlocked[f.id] = s.day;
}
