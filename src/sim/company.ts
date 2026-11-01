// The parent company: a share price that answers to the market, and papers that wait on the CEO's desk.
import { COUNTRIES, countryIndex, TOTAL_POP } from '../data/world';
import { COMPANY, OPINIONS } from './constants';
import { closeCorp, corpIn, corpName, corpWorry, ratingOf, supportCost } from './market';
import { pushNews } from './news';
import { pick, random, range } from './rng';
import { enterMarket, MARKETS, pointIn } from './spread';
import { rivalFraction, rivalRequired } from './stats';
import type { Effects, GameState } from './types';

// ---------------------------------------------------------------------------------------------
// Shares
// ---------------------------------------------------------------------------------------------
/** What the market thinks the company is worth today, before mood and noise. */
export function fundamentalPrice(s: GameState): number {
  const t = s.totals;
  const share = (t.i + COMPANY.loyalWeight * t.d) / TOTAL_POP;
  const value = COMPANY.baseValue + COMPANY.shareValue * Math.sqrt(share);
  const threat = Math.min(1, rivalFraction(s));
  const pressure = 1 - COMPANY.rivalPressure * threat * threat;
  const lost = 1 - COMPANY.lostPressure * (t.c / TOTAL_POP);
  let affiliates = 1;
  for (const corp of s.corps) affiliates += 0.012 * (corp.rating - 2);
  return (value * pressure * lost * affiliates) / s.company.shares;
}

/** Change against about a month ago, which is the number a shareholder actually looks at. */
export function priceChange(s: GameState): number {
  const then = s.history[Math.max(0, s.history.length - 8)]?.price ?? s.company.price;
  return (s.company.price - then) / then;
}

/** What analysts see in the parent, 0..1. */
export function companyScore(s: GameState): number {
  const threat = s.rivalDeployed ? 1 : s.rivalStarted ? Math.min(1, rivalFraction(s)) ** 2 : 0;
  const reached = Math.sqrt((s.totals.i + s.totals.d) / TOTAL_POP);
  // Regulars are revenue nobody can take away, so a world of them outweighs worries about the rival.
  const held = s.totals.d / TOTAL_POP;
  const score = 0.48 + 0.45 * Math.max(-0.5, Math.min(0.5, priceChange(s))) + 0.18 * reached + 0.2 * held - (0.32 * threat + 0.1 * s.fear) * (1 - held) + 0.5 * (s.company.sentiment - 1);
  return Math.max(0, Math.min(1, score));
}

export const isOverheated = (s: GameState) => priceChange(s) > COMPANY.overheat;

export function stepCompany(s: GameState) {
  const c = s.company;
  c.prev = c.price;
  const target = fundamentalPrice(s) * c.sentiment;
  c.price += (target - c.price) * COMPANY.drift;
  c.price *= 1 + (random(s) - 0.5) * COMPANY.noise;
  c.price = Math.max(100, c.price);
  c.sentiment += (1 - c.sentiment) * COMPANY.sentimentDecay;
  if (c.price > c.peak) c.peak = c.price;

  for (const mark of COMPANY.marks) {
    if (c.mark < mark && c.price >= mark) {
      c.mark = mark;
      pushNews(s, `${s.name} 주가 ${(mark / 10000).toLocaleString('ko-KR')}만 원 돌파`, 1);
      s.feed.push({ t: 'stock', up: true });
    }
  }

  // The watch list: thirty days under the line, then ninety days to climb back and stay back.
  if (c.watch < 0) {
    c.lowDays = c.price < COMPANY.delistPrice ? c.lowDays + 1 : 0;
    if (c.lowDays >= COMPANY.delistDays) {
      c.watch = s.day;
      c.recoverDays = 0;
      pushNews(s, `${s.name} 관리종목 지정. ${COMPANY.watchDays}일 안에 회복 못 하면 상장폐지`, 2);
      s.feed.push({ t: 'moment', id: 'watchlist' });
    }
  } else {
    c.recoverDays = c.price >= COMPANY.delistPrice ? c.recoverDays + 1 : 0;
    if (c.recoverDays >= COMPANY.recoverDays) {
      c.watch = -1;
      c.lowDays = 0;
      pushNews(s, `${s.name} 관리종목 해제`, 1);
      s.feed.push({ t: 'toast', text: '관리종목에서 풀려났어요', tone: 'good' });
    }
  }

  // Analysts change their minds no more than once a month.
  if (s.day - c.ratingDay >= 30) {
    const rating = ratingOf(companyScore(s));
    if (rating !== c.rating) {
      const up = rating > c.rating;
      c.rating = rating;
      c.ratingDay = s.day;
      const goal = Math.round((c.price * (up ? 1.25 : 0.9)) / 100) * 100;
      pushNews(s, `증권가, ${s.name} 투자의견 '${OPINIONS[rating]}'. 목표주가 ${goal.toLocaleString('ko-KR')}원`, 1);
    }
  }
}

export const raiseAmount = (s: GameState) => Math.max(COMPANY.raiseMin, Math.round(s.company.price / COMPANY.raiseDiv));
export const dividendCost = (s: GameState) => Math.max(1, Math.round(s.company.price / COMPANY.dividendDiv));
export const canRaise = (s: GameState) => s.day >= s.company.nextRaise;
export const canDividend = (s: GameState) => s.day >= s.company.nextDividend && dividendCost(s) <= s.cash;

/** Money from issuing new shares. Every issue dilutes everyone, so it is not free. */
export function raiseCapital(s: GameState): number {
  if (!canRaise(s)) return 0;
  const amount = raiseAmount(s);
  s.cash += amount;
  s.cashEarned += amount;
  s.company.shares *= COMPANY.raiseShares;
  s.company.price /= COMPANY.raiseShares;
  s.company.sentiment -= COMPANY.raiseSentiment;
  s.company.nextRaise = s.day + COMPANY.raiseGapDays;
  pushNews(s, `${s.name}, 유상증자로 ${amount}억 조달. 주주들은 시큰둥`, 1);
  return amount;
}

export function payDividend(s: GameState): boolean {
  if (!canDividend(s)) return false;
  s.cash -= dividendCost(s);
  s.company.sentiment += COMPANY.dividendSentiment;
  s.company.nextDividend = s.day + COMPANY.dividendGapDays;
  pushNews(s, `${s.name} 배당 결정. 주주들 환호`, 1);
  return true;
}

/** Revenue per day in 억 won, shown on screen only. */
export function dailyRevenue(s: GameState): number {
  const t = s.totals;
  return (t.i * COMPANY.customerSpend + t.d * COMPANY.loyalSpend) / 1e8;
}

/** Market value in 억 won. */
export const marketCap = (s: GameState) => s.company.price * s.company.shares;

// ---------------------------------------------------------------------------------------------
// The CEO's desk
// ---------------------------------------------------------------------------------------------
export interface DecisionOption {
  label: string;
  /** What will happen, shown on the button so the choice is honest. */
  note: string | ((s: GameState) => string);
  cost?: (s: GameState) => number;
  apply?: (s: GameState) => void;
}

export interface Decision {
  id: string;
  title: string | ((s: GameState) => string);
  body: string | ((s: GameState) => string);
  image: string;
  when?: (s: GameState) => boolean;
  /** Raised by something else in the simulation, never drawn at random. */
  raised?: boolean;
  options: DecisionOption[];
}

const perk = (s: GameState, fx: Effects) => {
  s.perks.push(fx);
};
const mood = (s: GameState, by: number) => {
  s.company.sentiment += by;
};
const worldMod = (s: GameState, kind: 'spread' | 'panic' | 'research', mul: number, days: number) => s.mods.push({ kind, country: -1, mul, until: s.day + days });
const hasCustomers = (s: GameState, id: string) => s.countries[countryIndex.get(id)!].i > 1000;

export const DECISIONS: Decision[] = [
  {
    id: 'youtuber',
    title: '해외 유튜버가 협찬을 원해요',
    body: '구독자 천만 명의 먹방 유튜버가 김치 편을 찍고 싶대요. 협찬비를 달라고 해요.',
    image: 'title',
    options: [
      { label: '협찬한다', note: '3억. 40일 동안 입소문 전파 25% 증가', cost: () => 3, apply: (s) => { worldMod(s, 'spread', 1.25, 40); mood(s, 0.03); } },
      { label: '거절한다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'hygiene',
    title: '공장 위생 논란이 터졌어요',
    body: '한 공장에서 머리카락이 나왔다는 사진이 돌아요. 오늘 안에 입장을 정해야 해요.',
    image: 'detect',
    options: [
      { label: '전량 회수한다', note: '5억. 주가 조금 하락, 신뢰는 지켜요', cost: () => 5, apply: (s) => mood(s, -0.02) },
      { label: '덮는다', note: '돈은 안 들어요. 절반 확률로 크게 터져요', apply: (s) => {
        if (random(s) < 0.5) {
          mood(s, -0.2);
          s.suspicion += 0.2;
          worldMod(s, 'panic', 1.2, 40);
          pushNews(s, `${s.name} 위생 은폐 드러나. 불매 운동 시작`, 2);
        } else pushNews(s, `${s.name} 공장 논란, 조용히 묻혀요`, 0);
      } },
    ],
  },
  {
    id: 'cabbage',
    title: '배춧값이 폭등했어요',
    body: '올해 작황이 나빠요. 값싼 재료로 바꾸자는 의견과 품질을 지키자는 의견이 맞서요.',
    image: 'factory_open',
    options: [
      { label: '비싸도 지킨다', note: '4억. 달라지는 건 없어요', cost: () => 4 },
      { label: '값싼 재료로 바꾼다', note: '돈은 안 들어요. 입소문 영구 -1, 주가 하락', apply: (s) => { perk(s, { buzz: -1 }); mood(s, -0.05); } },
    ],
  },
  {
    id: 'union',
    title: '직원들이 임금 인상을 요구해요',
    body: '공장 노조가 임금을 올려 달라며 파업을 예고했어요.',
    image: 'corp_crisis',
    options: [
      { label: '올려 준다', note: '4억. 주가 소폭 상승', cost: () => 4, apply: (s) => mood(s, 0.02) },
      { label: '거절한다', note: '30일 동안 전파 15% 감소, 주가 하락', apply: (s) => { worldMod(s, 'spread', 0.85, 30); mood(s, -0.06); } },
    ],
  },
  {
    id: 'subsidy',
    title: '정부가 수출 지원금을 제안해요',
    body: '수출 지원금을 주겠대요. 대신 대대적인 홍보 행사를 함께 해야 해서 해외 당국 눈에 띄어요.',
    image: 'hq',
    options: [
      { label: '받는다', note: '자금 +6억. 60일 동안 해외 규제 15% 빨라짐', apply: (s) => { s.cash += 6; s.cashEarned += 6; worldMod(s, 'panic', 1.15, 60); s.suspicion += 0.1; } },
      { label: '사양한다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'chefcollab',
    title: '세계적인 셰프가 협업을 제안해요',
    body: '별 셋 식당의 셰프가 김치 코스 요리를 내고 싶대요. 부유한 나라 입맛을 잡을 기회예요.',
    image: 'new_recipe',
    options: [
      { label: '함께한다', note: '6억. 부유한 나라 +8%, 화제성 +2 영구', cost: () => 6, apply: (s) => perk(s, { env: { rich: 0.08 }, hype: 2 }) },
      { label: '거절한다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'fair',
    title: '세계 식품 박람회에서 초청이 왔어요',
    body: '아직 들어가지 못한 나라의 바이어들을 만날 기회예요.',
    image: 'corp_open',
    when: (s) => s.totals.touched < COUNTRIES.length,
    options: [
      { label: '참가한다', note: '5억. 아직 안 들어간 나라 한 곳에 진출', cost: () => 5, apply: (s) => {
        const open: number[] = [];
        for (let k = 0; k < COUNTRIES.length; k++) if (s.countries[k].firstDay < 0) open.push(k);
        if (!open.length) return;
        const k = pick(s, open);
        const [u, v] = pointIn(s, k);
        enterMarket(s, k, u, v, { count: 20 });
        pushNews(s, `${s.name}, 박람회에서 ${COUNTRIES[k].name} 유통 계약 체결`, 1, k);
      } },
      { label: '불참한다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'paper',
    title: '대학 연구팀이 논문을 쓰고 싶대요',
    body: '김치 유산균이 장 건강에 좋다는 연구를 해 보고 싶다며 연구비를 요청해 왔어요.',
    image: 'new_recipe',
    options: [
      { label: '연구비를 댄다', note: '4억. 입소문 +2 영구', cost: () => 4, apply: (s) => perk(s, { buzz: 2 }) },
      { label: '거절한다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'acquire',
    title: '작은 경쟁사가 매물로 나왔어요',
    body: '대항마 연구에 참여하던 작은 회사가 자금난이에요. 인수하면 연구팀을 해산할 수 있어요.',
    image: 'rival_start',
    when: (s) => s.rivalStarted && s.rival > 3,
    options: [
      { label: '인수한다', note: '10억. 경쟁사 진행도 8% 감소', cost: () => 10, apply: (s) => { s.rival = Math.max(0, s.rival - rivalRequired(s) * 0.08); } },
      { label: '넘긴다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'demand',
    title: '주주들이 배당을 요구해요',
    body: '주주총회에서 큰소리가 났어요. 번 돈을 나눠 달라고 해요.',
    image: 'corp_crisis',
    when: (s) => s.day > 180,
    options: [
      { label: '배당한다', note: '현재 주가에 따라 자금 지출. 주가 상승', cost: (s) => dividendCost(s), apply: (s) => mood(s, 0.1) },
      { label: '거절한다', note: '주가 하락', apply: (s) => mood(s, -0.08) },
    ],
  },
  {
    id: 'lobby',
    title: '로비스트가 찾아왔어요',
    body: '각국 규제 당국을 설득해 주겠대요. 걸리면 크게 망신이에요.',
    image: 'import_ban',
    when: (s) => s.detected,
    options: [
      { label: '맡긴다', note: '6억. 60일 동안 규제 20% 느려짐. 4분의 1 확률로 들통', cost: () => 6, apply: (s) => {
        worldMod(s, 'panic', 0.8, 60);
        if (random(s) < 0.25) {
          mood(s, -0.15);
          pushNews(s, `${s.name} 불법 로비 의혹 보도. 주가 급락`, 2);
        }
      } },
      { label: '돌려보낸다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'leak',
    title: '레시피가 유출됐어요',
    body: '퇴사한 직원이 경쟁사에 배합표를 넘긴 것 같아요.',
    image: 'rival_start',
    when: (s) => s.rivalStarted && s.rival > 3,
    options: [
      { label: '소송을 건다', note: '5억. 경쟁사 진행도 4% 감소', cost: () => 5, apply: (s) => { s.rival = Math.max(0, s.rival - rivalRequired(s) * 0.04); } },
      { label: '그냥 둔다', note: '경쟁사 진행도 4% 증가', apply: (s) => { s.rival = Math.min(rivalRequired(s), s.rival + rivalRequired(s) * 0.04); } },
    ],
  },
  {
    id: 'exclusive',
    title: '대형 유통사가 독점 계약을 제안해요',
    body: '선금을 크게 주겠대요. 대신 다른 유통사 물량을 줄여야 해서 자잘한 판로가 막혀요.',
    image: 'conquest',
    options: [
      { label: '계약한다', note: '자금 +9억. 비행기와 배 유통 영구 감소', apply: (s) => { s.cash += 9; s.cashEarned += 9; perk(s, { air: -0.05, sea: -0.05 }); } },
      { label: '거절한다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'bigretail',
    title: '북미 대형 마트 체인이 입점을 제안해요',
    body: '전국 매장에 한 번에 깔 수 있어요. 대신 입점비가 비싸고, 썰은 김치처럼 먹기 편한 제품을 원해요.',
    image: 'conquest',
    when: (s) => hasCustomers(s, 'USA') || hasCustomers(s, 'CAN'),
    options: [
      { label: '입점한다', note: (s) => (s.traits.sliced ? '8억. 90일 동안 북미 판매 40% 증가' : '8억. 90일 동안 북미 판매 20% 증가. 썰은 김치가 있으면 두 배예요'), cost: () => 8, apply: (s) => {
        const mul = s.traits.sliced ? 1.4 : 1.2;
        for (let k = 0; k < COUNTRIES.length; k++) if (MARKETS[k].region === 'northam') s.mods.push({ kind: 'spread', country: k, mul, until: s.day + 90 });
        pushNews(s, `${s.name} 김치, 북미 대형 마트 전 매장 입점`, 1);
      } },
      { label: '아직 이르다', note: '아무 일도 없어요' },
    ],
  },
  {
    id: 'mislabel',
    title: '유럽 대형 마트가 표기를 잘못했어요',
    body: '유럽 대형 마트 홈페이지에 김치가 다른 나라 음식으로 소개됐대요. 고국에서 여론이 들끓어요.',
    image: 'title',
    when: (s) => s.totals.i > 1e5,
    options: [
      { label: '바로잡아 달라고 나선다', note: '2억. 주가 상승, 화제성 +2 영구', cost: () => 2, apply: (s) => { mood(s, 0.05); perk(s, { hype: 2 }); pushNews(s, `${s.name} 요청에 유럽 마트 "김치" 표기 수정`, 1); } },
      { label: '시끄럽게 하지 않는다', note: '주가 조금 하락', apply: (s) => mood(s, -0.03) },
    ],
  },
  {
    id: 'paochai',
    title: '중국 유통사가 표기를 바꾸래요',
    body: '중국 매장에 넣으려면 포장에 파오차이를 함께 적어야 한대요. 따르면 국내 여론이 나빠지고, 버티면 중국 매장에 못 들어가요.',
    image: 'import_ban',
    when: (s) => hasCustomers(s, 'CHN') && s.detected,
    options: [
      { label: '표기를 따른다', note: '90일 동안 중국 판매 30% 증가. 주가 하락', apply: (s) => { s.mods.push({ kind: 'spread', country: countryIndex.get('CHN')!, mul: 1.3, until: s.day + 90 }); mood(s, -0.08); } },
      { label: '김치 표기를 지킨다', note: '주가 상승. 90일 동안 중국 판매 30% 감소', apply: (s) => { s.mods.push({ kind: 'spread', country: countryIndex.get('CHN')!, mul: 0.7, until: s.day + 90 }); mood(s, 0.06); } },
    ],
  },
  {
    id: 'corp_crisis',
    raised: true,
    title: (s) => `${corpName(s, s.decisionCountry)} 법인이 위기예요`,
    body: (s) => {
      const corp = corpIn(s, s.decisionCountry);
      return `증권가 평가가 '위험'에서 벗어나지 못하고 있어요. ${corp ? corpWorry(s, corp) : ''} 본사가 돈을 넣어 살리거나 철수해야 해요.`;
    },
    image: 'corp_crisis',
    options: [
      { label: '증자로 살린다', note: (s) => { const corp = corpIn(s, s.decisionCountry); return `${corp ? supportCost(s, corp) * 2 : 0}억. 현지 법인 평가가 크게 올라요`; }, cost: (s) => { const corp = corpIn(s, s.decisionCountry); return corp ? supportCost(s, corp) * 2 : 0; }, apply: (s) => {
        const corp = corpIn(s, s.decisionCountry);
        if (corp) corp.mood += 0.45;
      } },
      { label: '철수한다', note: '현지 법인을 닫아요. 판매는 수입상이 이어 가지만 본사 주가가 떨어져요', apply: (s) => {
        pushNews(s, `${corpName(s, s.decisionCountry)} 청산. ${s.name} 주가 출렁`, 1, s.decisionCountry);
        closeCorp(s, s.decisionCountry);
        mood(s, -0.06);
      } },
    ],
  },
];

export const DECISION: Record<string, Decision> = Object.fromEntries(DECISIONS.map((d) => [d.id, d]));

/** A paper lands on the desk now and then. Time waits for the answer. */
export function stepDecisions(s: GameState) {
  if (s.decision || s.day < s.nextDecisionDay) return;
  s.nextDecisionDay = s.day + Math.round(range(s, 90, 150));
  const ready = DECISIONS.filter((d) => !d.raised && !s.decisionsSeen.includes(d.id) && (d.when?.(s) ?? true));
  if (!ready.length) return;
  const d = pick(s, ready);
  s.decisionsSeen.push(d.id);
  s.decision = d.id;
}
