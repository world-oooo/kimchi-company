// Good news and bad news from the outside world. Each card changes the numbers the moment it lands
// and says exactly how, so the chief executive only has to read it and nod. How often the news is bad
// depends on the difficulty. Papers that need a decision live in desk.ts.
import { REGION_NAMES } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { DIFFICULTY, EVENT, RAW_SHOCKS, RIVAL } from './constants';
import { book, pay } from './finance';
import { hasFactory, income, MARKETS, refreshAll } from './market';
import { pushNews } from './news';
import { chance, pick, random, range, weighted } from './rng';
import { gainRp, has } from './skills';
import type { EventCard, GameState } from './types';
import { grouped } from '../data/korean';

type Data = Record<string, number | string>;

export interface EventLine {
  text: string;
  /** Good for us. */
  good: boolean;
}

export interface EventDef {
  tone: 'good' | 'bad';
  image: string;
  /** Makes it happen and returns what the card needs to say, or null when it cannot happen right now. */
  run: (s: GameState) => Data | null;
  title: (s: GameState, d: Data) => string;
  body: (s: GameState, d: Data) => string;
  lines: (s: GameState, d: Data) => EventLine[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const REGION = REGION_NAMES as Record<string, string>;
const num = (d: Data, key: string) => Number(d[key] ?? 0);
const pct = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;
const eok = (v: number) => `${v >= 100 ? grouped(Math.round(v)) : v.toFixed(1).replace(/\.0$/, '')}억`;
const name = (d: Data, key = 'country') => COUNTRIES[num(d, key)]?.name ?? '';
const up = (text: string): EventLine => ({ text, good: true });
const down = (text: string): EventLine => ({ text, good: false });

const sales = (s: GameState, country: number, mul: number, days: number) => s.mods.push({ country, mul, until: s.day + days });
const inRegion = (region: string) => COUNTRIES.map((_, k) => k).filter((k) => MARKETS[k].region === region);
const present = (s: GameState, abroad = false) => s.countries.map((c, k) => (c.mode !== 'none' && (!abroad || k !== s.startCountry) ? k : -1)).filter((k) => k >= 0);
/** Regions where we sell, home included or not. */
const ourRegions = (s: GameState, abroad = false) => [...new Set(present(s, abroad).map((k) => MARKETS[k].region as string))];
const brandIn = (s: GameState, regions: string[] | null, by: number) => {
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    if (c.mode === 'none' || (regions && !regions.includes(MARKETS[k].region))) continue;
    c.brand = clamp01(c.brand + by);
  }
};
const byCustomers = (s: GameState, ks: number[]) => {
  const i = weighted(
    s,
    ks.map((k) => Math.sqrt(1 + s.countries[k].i + s.countries[k].d)),
  );
  return i < 0 ? -1 : ks[i];
};
const liveRivals = (s: GameState) => s.rivals.filter((r) => !r.acquired);
const monthly = (s: GameState) => s.finance.ledgers[s.finance.ledgers.length - 1]?.revenue ?? 0;

const WEATHER = ['폭염에 고랭지 배추 흉작', '태풍이 배추밭을 덮쳤어요', '가뭄에 배추와 무 출하 급감'];

export const EVENTS: Record<string, EventDef> = {
  // ------------------------------------------------------------------------------------------- 호재
  kdrama: {
    tone: 'good',
    image: 'dept_brand',
    run: (s) => {
      const regions = ourRegions(s).filter((r) => ['eastasia', 'seasia', 'latam', 'mena', 'southasia'].includes(r));
      if (!regions.length) return null;
      const region = pick(s, regions);
      const star = has(s, 'actor');
      const mul = star ? 1.35 : 1.25;
      for (const k of inRegion(region)) sales(s, k, mul, 60);
      return { region, mul, star: star ? 1 : 0 };
    },
    title: (_s, d) => `K-드라마 열풍, ${REGION[String(d.region)]}에 김치 바람`,
    body: (_s, d) => `주인공이 김치찌개를 끓이는 장면이 화제예요. ${REGION[String(d.region)]} 마트마다 김치를 찾는 손님이 늘었어요.`,
    lines: (_s, d) => [up(`${REGION[String(d.region)]} 판매 +${pct(num(d, 'mul') - 1)} (60일)`), ...(num(d, 'star') ? [up('한류 배우 PPL 계약 덕에 효과가 더 커요')] : [])],
  },
  chef_praise: {
    tone: 'good',
    image: 'new_recipe',
    run: (s) => {
      const regions = ['westeu', 'northam', 'oceania'];
      if (!ourRegions(s).some((r) => regions.includes(r))) return null;
      brandIn(s, regions, 0.05);
      return { points: gainRp(s, 6, 'news') };
    },
    title: () => '세계적 셰프 "올해의 식재료는 김치"',
    body: () => '미식 잡지 표지에 김치가 올랐어요. 고급 식당들이 앞다퉈 김치 메뉴를 내요.',
    lines: (_s, d) => [up('서유럽·북미·오세아니아 인지도 +5%p'), up(`연구 포인트 +${num(d, 'points')}`)],
  },
  health: {
    tone: 'good',
    image: 'dept_rnd',
    run: (s) => {
      sales(s, -1, 1.1, 72);
      return {};
    },
    title: () => '"김치 유산균, 장 건강에 좋다" 연구 발표',
    body: () => '국제 학술지에 실린 연구가 뉴스를 타면서 건강식으로 김치를 찾는 사람이 늘었어요.',
    lines: () => [up('전 세계 판매 +10% (72일)')],
  },
  harvest: {
    tone: 'good',
    image: 'contract_farm',
    run: (s) => {
      if (s.ops.shock > 0.1) return null;
      s.ops.shock = Math.min(s.ops.shock, -0.22);
      return {};
    },
    title: () => '배추 대풍, 산지 가격 뚝',
    body: () => '날씨가 좋아 배추와 무가 넘쳐 나요. 한동안 원재료를 싸게 살 수 있어요.',
    lines: () => [up('본국 원재료 시세 -22% (서서히 돌아와요)')],
  },
  fx_up: {
    tone: 'good',
    image: 'dept_finance',
    run: (s) => {
      const regions = ourRegions(s, true);
      if (!regions.length || s.finance.hedged) return null;
      const region = pick(s, regions);
      s.fx[region] = Math.min(1.4, s.fx[region] + 0.12);
      return { region };
    },
    title: (_s, d) => `${REGION[String(d.region)]} 통화 강세`,
    body: () => '현지에서 번 돈을 원화로 바꾸면 전보다 많아져요.',
    lines: (_s, d) => [up(`${REGION[String(d.region)]} 매출에 환차익 +12% (서서히 돌아와요)`)],
  },
  voucher: {
    tone: 'good',
    image: 'subsidy',
    run: (s) => {
      if (s.totals.active < 2) return null;
      const amount = Math.round(Math.min(60, Math.max(5, monthly(s) * 0.25)));
      pay(s, 'extra', -amount);
      return { amount };
    },
    title: () => '정부 K-푸드 수출 바우처 선정',
    body: () => '수출 실적이 좋은 식품 기업에 주는 지원금을 받았어요. 따라붙는 조건은 없어요.',
    lines: (_s, d) => [up(`현금 +${eok(num(d, 'amount'))}`)],
  },
  kimchi_day: {
    tone: 'good',
    image: 'first_export',
    run: (s) => {
      const ks = present(s, true);
      if (!ks.length) return null;
      const i = weighted(
        s,
        ks.map((k) => 0.2 + income(k)),
      );
      const k = ks[Math.max(0, i)];
      s.countries[k].brand = clamp01(s.countries[k].brand + 0.1);
      sales(s, k, 1.15, 90);
      return { country: k };
    },
    title: (_s, d) => `${name(d)}, '김치의 날' 제정`,
    body: () => '의회가 김치의 날을 기념일로 정했어요. 현지 신문과 방송이 앞다퉈 김치를 소개해요.',
    lines: (_s, d) => [up(`${name(d)} 인지도 +10%p`), up(`${name(d)} 판매 +15% (90일)`)],
  },
  award: {
    tone: 'good',
    image: 'conquest',
    run: (s) => {
      brandIn(s, null, 0.02);
      return { points: gainRp(s, 10, 'news') };
    },
    title: () => '세계 식품 박람회 대상 수상',
    body: () => '심사위원단이 만장일치로 우리 김치를 골랐어요. 연구진의 어깨가 올라갔어요.',
    lines: (_s, d) => [up(`연구 포인트 +${num(d, 'points')}`), up('진출한 모든 나라 인지도 +2%p')],
  },
  viral: {
    tone: 'good',
    image: 'youtuber',
    run: (s) => {
      const k = byCustomers(s, present(s));
      if (k < 0) return null;
      s.countries[k].brand = clamp01(s.countries[k].brand + 0.05);
      sales(s, k, 1.35, 40);
      return { country: k };
    },
    title: (_s, d) => `먹방 영상 1억 뷰, ${name(d)}에서 품절 행렬`,
    body: () => '한 크리에이터의 김치 먹방이 퍼지면서 매장마다 김치가 동나요. 공장이 따라갈 수 있을지가 문제예요.',
    lines: (_s, d) => [up(`${name(d)} 판매 +35% (40일)`), up(`${name(d)} 인지도 +5%p`)],
  },
  freight_down: {
    tone: 'good',
    image: 'warehouse',
    run: (s) => {
      if (s.freightIndex < 0.85 || !present(s, true).length) return null;
      s.freightIndex = Math.min(s.freightIndex, 0.72);
      return {};
    },
    title: () => '해상 운임 급락',
    body: () => '새 컨테이너선이 한꺼번에 풀리면서 냉장 컨테이너 값이 내렸어요.',
    lines: () => [up('냉장 운임 -28% (서서히 돌아와요)')],
  },
  rate_cut: {
    tone: 'good',
    image: 'dept_finance',
    run: (s) => {
      if (s.finance.rateShift < -0.005) return null;
      s.finance.rateShift -= 0.01;
      return {};
    },
    title: () => '중앙은행 기준금리 인하',
    body: () => '경기를 살리려고 금리를 내렸어요. 은행 대출 이자가 줄어요.',
    lines: () => [up('대출 금리 -1%p (서서히 돌아와요)')],
  },
  olympics: {
    tone: 'good',
    image: 'conquest',
    run: (s) => {
      if (s.totals.active < 3) return null;
      brandIn(s, null, 0.03);
      sales(s, -1, 1.06, 40);
      return {};
    },
    title: () => '국제 대회 선수촌 공식 김치로 선정',
    body: () => '세계 선수들이 식당에서 김치를 집어 가는 사진이 퍼졌어요.',
    lines: () => [up('진출한 모든 나라 인지도 +3%p'), up('전 세계 판매 +6% (40일)')],
  },

  // ------------------------------------------------------------------------------------------- 악재
  cabbage: {
    tone: 'bad',
    image: 'contract_farm',
    run: (s) => {
      const size = range(s, RAW_SHOCKS.heat[0], RAW_SHOCKS.heat[1]);
      s.ops.shock = Math.max(s.ops.shock, size);
      return { size: Math.round(size * 100) / 100, why: Math.floor(random(s) * WEATHER.length), contract: Math.round(s.ops.contract * 100) / 100 };
    },
    title: (_s, d) => WEATHER[num(d, 'why')] ?? WEATHER[0],
    body: () => '배춧값이 한 달 새 크게 뛰었어요. 농가와 미리 계약한 물량은 값이 그대로예요.',
    lines: (_s, d) => [down(`본국 원재료 시세 +${pct(num(d, 'size'))} (서서히 돌아와요)`), ...(num(d, 'contract') > 0 ? [up(`계약재배 ${pct(num(d, 'contract'))}는 영향이 없어요`)] : [])],
  },
  freight_up: {
    tone: 'bad',
    image: 'warehouse',
    run: (s) => {
      if (!present(s, true).length) return null;
      s.freightIndex = Math.max(s.freightIndex, 1.5 + random(s) * 0.5);
      return { index: Math.round(s.freightIndex * 100) / 100 };
    },
    title: () => '해상 운임 급등',
    body: () => '냉장 컨테이너를 잡기 어려워졌어요. 현지 공장에서 만드는 김치는 영향이 없어요.',
    lines: (_s, d) => [down(`냉장 운임 +${pct(num(d, 'index') - 1)} (서서히 돌아와요)`)],
  },
  quarantine: {
    tone: 'bad',
    image: 'import_ban',
    run: (s) => {
      const ks = present(s, true).filter((k) => !hasFactory(s, k) && s.countries[k].mode !== 'license' && s.countries[k].banUntil <= s.day);
      const k = byCustomers(s, ks);
      if (k < 0) return null;
      const days = Math.round(range(s, 20, 48) * DIFFICULTY[s.difficulty].ban);
      s.countries[k].banUntil = s.day + days;
      return { country: k, days };
    },
    title: (_s, d) => `${name(d)}, 수입 김치 통관 중단`,
    body: () => '검역 당국이 수입 김치 검사를 강화했어요. 풀릴 때까지 배로 보낸 김치가 항구에 묶여요. 현지 공장이 있었다면 영향이 없었을 거예요.',
    lines: (_s, d) => [down(`${name(d)} 판매 ${num(d, 'days')}일 중단`)],
  },
  fx_down: {
    tone: 'bad',
    image: 'crash',
    run: (s) => {
      const regions = ourRegions(s, true);
      if (!regions.length || s.finance.hedged) return null;
      const region = pick(s, regions);
      s.fx[region] = Math.max(0.7, s.fx[region] - 0.15);
      return { region };
    },
    title: (_s, d) => `외환시장 출렁, ${REGION[String(d.region)]} 통화 약세`,
    body: () => '현지에서 번 돈을 원화로 바꾸면 전보다 줄어요. 재무실에서 환헤지를 해 두면 이런 일을 피해요.',
    lines: (_s, d) => [down(`${REGION[String(d.region)]} 매출에 환차손 -15% (서서히 돌아와요)`)],
  },
  rate_hike: {
    tone: 'bad',
    image: 'dept_finance',
    run: (s) => {
      s.finance.rateShift += 0.01;
      return {};
    },
    title: () => '중앙은행 기준금리 인상',
    body: () => '물가를 잡으려고 금리를 올렸어요. 은행 대출 이자가 늘어요.',
    lines: () => [down('대출 금리 +1%p (서서히 돌아와요)')],
  },
  min_wage: {
    tone: 'bad',
    image: 'union_talks',
    run: (s) => {
      s.people.raise *= 1.03;
      return {};
    },
    title: () => '최저임금 큰 폭 인상',
    body: () => '식품 공장은 사람 손이 많이 가요. 인건비 부담이 늘었어요.',
    lines: () => [down('인건비 +3%')],
  },
  smear: {
    tone: 'bad',
    image: 'rival_launch',
    run: (s) => {
      const rivals = liveRivals(s);
      const regions = ourRegions(s);
      if (!rivals.length || !regions.length) return null;
      const region = pick(s, regions);
      const r = [...rivals].sort((a, b) => (b.presence[region] ?? 0) - (a.presence[region] ?? 0))[0];
      const watched = has(s, 'watch');
      brandIn(s, [region], watched ? -0.025 : -0.05);
      return { region, rival: r.id, watched: watched ? 1 : 0 };
    },
    title: (s, d) => `${s.rivals[num(d, 'rival')]?.name ?? '경쟁사'}, ${REGION[String(d.region)]}에서 비방 광고`,
    body: () => '"그 김치는 공장에서 찍어 낸 맛"이라는 광고가 돌고 있어요.',
    lines: (_s, d) => [down(`${REGION[String(d.region)]} 인지도 -${num(d, 'watched') ? '2.5' : '5'}%p`), ...(num(d, 'watched') ? [up('경쟁사 분석팀이 먼저 알아채 피해를 절반으로 막았어요')] : [])],
  },
  blackout: {
    tone: 'bad',
    image: 'warehouse',
    run: (s) => {
      const site = s.sites.find((x) => x.kind === 'factory' && x.country === s.startCountry && x.readyOn <= s.day);
      if (!site || site.stockValue < 0.5) return null;
      const loss = site.stockValue * 0.35;
      for (let a = 0; a < site.stock.length; a++) site.stock[a] *= 0.65;
      site.stockValue -= loss;
      book(s, 'writeoff', loss);
      return { loss: Math.round(loss * 10) / 10 };
    },
    title: () => '본국 냉장 창고 정전',
    body: () => '밤새 전기가 끊겨 창고에 있던 김치 일부가 시어 버렸어요. 며칠 동안 매대가 빌 수 있어요.',
    lines: (_s, d) => [down(`본국 창고 재고 35% 폐기 (${eok(num(d, 'loss'))})`)],
  },
  fake: {
    tone: 'bad',
    image: 'label',
    run: (s) => {
      if (s.totals.active < 2) return null;
      sales(s, -1, 0.93, 50);
      s.equity.sentiment -= 0.03;
      return {};
    },
    title: () => '가짜 김치 유통 적발',
    body: () => '우리 상표를 흉내 낸 모조품이 돌았어요. 진짜까지 의심받고 있어요.',
    lines: () => [down('전 세계 판매 -7% (50일)')],
  },
  leak: {
    tone: 'bad',
    image: 'detect',
    run: (s) => {
      const rivals = liveRivals(s);
      if (has(s, 'security') || s.rp < 5 || !rivals.length) return null;
      const r = pick(s, rivals);
      const lost = Math.min(12, 3 + Math.floor(s.rp * 0.15));
      s.rp -= lost;
      r.presence[r.focus] = Math.min(RIVAL.cap, (r.presence[r.focus] ?? 0) + 0.02);
      return { rival: r.id, lost };
    },
    title: (s, d) => `${s.rivals[num(d, 'rival')]?.name ?? '경쟁사'}에 레시피 유출`,
    body: () => '퇴사한 연구원이 경쟁사로 옮기면서 자료를 들고 나갔어요. 스킬 트리의 방첩·보안팀이 있었다면 막았을 일이에요.',
    lines: (s, d) => [down(`연구 포인트 -${num(d, 'lost')}`), down(`${s.rivals[num(d, 'rival')]?.name ?? '경쟁사'} 세력 확대`)],
  },
  port_strike: {
    tone: 'bad',
    image: 'strike',
    run: (s) => {
      const ks = present(s, true).filter((k) => !hasFactory(s, k));
      if (ks.length < 2) return null;
      for (const k of ks) sales(s, k, 0.88, 30);
      return { n: ks.length };
    },
    title: () => '주요 항만 파업',
    body: () => '배가 항구 밖에서 기다리고 있어요. 현지 공장이 있는 나라는 괜찮아요.',
    lines: (_s, d) => [down(`공장 없는 해외 시장 ${num(d, 'n')}곳 판매 -12% (30일)`)],
  },
};

export const EVENT_KINDS = Object.keys(EVENTS);

/** Makes one event happen. Null when it cannot happen in the company's present state. */
export function fireEvent(s: GameState, kind: string): EventCard | null {
  const def = EVENTS[kind];
  const data = def?.run(s);
  if (!def || !data) return null;
  const card: EventCard = { id: s.nextId++, kind, day: s.day, tone: def.tone, data };
  s.events.push(card);
  if (s.events.length > 30) s.events.shift();
  refreshAll(s);
  pushNews(s, def.title(s, data), 1, typeof data.country === 'number' ? data.country : undefined);
  s.feed.push({ t: 'event', card });
  return card;
}

/** Daily: a line of colour for the news bar now and then, and every month or two a card of real news. */
export function stepEvents(s: GameState) {
  if (s.day >= s.nextFlavorDay) {
    s.nextFlavorDay = s.day + Math.round(range(s, 14, 30));
    pushNews(s, pick(s, FLAVOR), 0);
  }
  if (s.day < s.nextEventDay) return;
  s.nextEventDay = s.day + Math.round(range(s, EVENT.gapLow, EVENT.gapHigh));
  // The first card of a game is always good news: a new company has enough to worry about.
  const bad = s.events.length > 0 && chance(s, s.custom?.bad ?? DIFFICULTY[s.difficulty].bad);
  const recent = new Set(s.events.slice(-5).map((e) => e.kind));
  const pool = EVENT_KINDS.filter((k) => EVENTS[k].tone === (bad ? 'bad' : 'good') && !recent.has(k));
  while (pool.length) {
    const [kind] = pool.splice(Math.floor(random(s) * pool.length), 1);
    if (fireEvent(s, kind)) return;
  }
}

const FLAVOR = [
  '뉴욕 브런치 메뉴에 김치 토스트 등장',
  '영양학자들 "발효식품 하루 한 번" 권고',
  '유학생들이 차린 김장 행사에 줄이 길게 늘어서',
  '독일 사워크라우트 업계 "김치 인기 놀랍다"',
  '김장 문화 다큐멘터리, 해외 영화제 초청',
  '세계 식품 박람회 올해의 주제는 발효',
  '콜드체인 물류 수요, 올해 또 최대치',
  '배추 재배 농가 "올해 김장철은 쉽지 않아"',
  '파리 비스트로 셰프, 김치 소스 실험 중',
  '시카고 대학 식당에 김치 코너 신설',
  '증권가 "식품주, 해외 매출 비중이 주가 가른다"',
  '김치 공장 외국인 근로자 비자 쿼터 확대 논의',
  '개성 배추와 해남 배추, 올해 김장철 맞대결',
  '평양 냉면집들, 포장김치 납품 받기 시작',
  '통일 한국 식품 수출, 사상 최대 기록',
];
