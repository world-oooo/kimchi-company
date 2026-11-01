import { ro } from '../data/korean';
import { REGION_NAMES, type RegionId } from '../data/markets';
import { COUNTRIES, countryIndex, TOTAL_POP } from '../data/world';
import { flavorStage, FLAVOR } from '../data/news';
import { refreshFit } from './market';
import { pushNews } from './news';
import { chance, pick, random, range } from './rng';
import { enterMarket, MARKETS, pointIn } from './spread';
import { rivalRequired, rivalFraction } from './stats';
import { FLAG, type GameState, type ModKind } from './types';

interface WorldEvent {
  id: string;
  cooldown: number;
  when: (s: GameState) => boolean;
  run: (s: GameState) => void;
}

const mod = (s: GameState, kind: ModKind, country: number, mul: number, days: number) => s.mods.push({ kind, country, mul, until: s.day + days });
const name = (k: number) => COUNTRIES[k].name;

function pickCountry(s: GameState, test: (k: number) => boolean): number {
  const list: number[] = [];
  for (let k = 0; k < COUNTRIES.length; k++) if (test(k)) list.push(k);
  return list.length ? pick(s, list) : -1;
}
const functioning = (s: GameState, k: number) => (s.countries[k].flags & FLAG.CONQUERED) === 0 && s.countries[k].h + s.countries[k].i > 0;
const hasCustomers = (s: GameState, k: number) => s.countries[k].i > 1000;

const EVENTS: WorldEvent[] = [
  {
    id: 'games',
    cooldown: 400,
    when: (s) => !s.detected,
    run: (s) => {
      const k = pickCountry(s, (i) => COUNTRIES[i].air > 0.6 && COUNTRIES[i].rich > 0.5 && functioning(s, i));
      if (k < 0) return;
      mod(s, 'air', k, 2, 24);
      pushNews(s, `${name(k)}, 세계 스포츠 대회 개막. 선수촌 식당에 김치 입점`, 1, k);
    },
  },
  {
    id: 'expo',
    cooldown: 360,
    when: (s) => s.totals.active >= 1,
    run: (s) => {
      const k = pickCountry(s, (i) => COUNTRIES[i].air > 0.5 && (s.countries[i].flags & FLAG.AIRPORT) === 0);
      if (k < 0) return;
      mod(s, 'air', k, 2.2, 16);
      pushNews(s, `${name(k)}에서 세계 식품 박람회 개막. 바이어 수만 명이 몰려요`, 1, k);
    },
  },
  {
    id: 'cruise',
    cooldown: 300,
    when: (s) => s.totals.active >= 2,
    run: (s) => {
      const k = pickCountry(s, (i) => COUNTRIES[i].sea > 0.5 && hasCustomers(s, i) && (s.countries[i].flags & FLAG.PORT) === 0);
      if (k < 0) return;
      mod(s, 'sea', k, 2, 25);
      pushNews(s, `${name(k)} 출발 유람선 뷔페에 김치 등장. 기항지마다 입소문`, 1, k);
    },
  },
  {
    id: 'volcano',
    cooldown: 500,
    when: () => true,
    run: (s) => {
      const k = countryIndex.get(pick(s, ['ISL', 'IDN', 'PHL', 'JPN', 'ITA']))!;
      mod(s, 'air', -1, 0.55, 12);
      pushNews(s, `${name(k)} 화산 폭발. 화물 항공편 대거 취소`, 1, k);
    },
  },
  {
    id: 'crash',
    cooldown: 420,
    when: (s) => s.rivalStarted,
    run: (s) => {
      mod(s, 'research', -1, 0.88, 70);
      s.company.sentiment -= 0.08;
      pushNews(s, '세계 증시 폭락. 식품 대기업들도 연구 예산 깎여요', 1);
      s.feed.push({ t: 'toast', text: '주가가 흔들리지만 경쟁사 연구도 느려져요', tone: 'info' });
    },
  },
  {
    id: 'fund',
    cooldown: 380,
    when: (s) => s.rivalStarted && s.fear > 0.05,
    run: (s) => {
      mod(s, 'research', -1, 1.16, 70);
      pushNews(s, '글로벌 식품 대기업들 공동 연구 기금 출범. 대항마 개발에 속도', 1);
      s.feed.push({ t: 'toast', text: '경쟁사 연구가 빨라져요', tone: 'bad' });
    },
  },
  {
    id: 'fans',
    cooldown: 260,
    when: (s) => s.rivalStarted,
    run: (s) => {
      const k = pickCountry(s, (i) => COUNTRIES[i].lab > 0.008 && functioning(s, i));
      if (k < 0) return;
      mod(s, 'research', k, 0.75, 90);
      mod(s, 'panic', k, 0.8, 90);
      pushNews(s, `${name(k)}에서 "대체 식품 거부" 운동 번져. 경쟁사 연구소 앞 시위`, 1, k);
    },
  },
  {
    id: 'trialfail',
    cooldown: 300,
    when: (s) => s.rivalStarted && rivalFraction(s) > 0.2 && rivalFraction(s) < 0.97,
    run: (s) => {
      s.rival = Math.max(0, s.rival - rivalRequired(s) * 0.07);
      pushNews(s, '경쟁사 시제품 식중독 논란. 대항마 연구 일부 원점으로', 1);
      s.feed.push({ t: 'toast', text: '경쟁사 진행도가 7% 떨어졌어요', tone: 'good' });
    },
  },
  {
    id: 'breakthrough',
    cooldown: 340,
    when: (s) => s.rivalStarted && rivalFraction(s) > 0.3 && rivalFraction(s) < 0.97,
    run: (s) => {
      s.rival = Math.min(rivalRequired(s), s.rival + rivalRequired(s) * 0.05);
      pushNews(s, '경쟁사 "냄새 없는 발효" 돌파구 발표. 대항마에 속도 붙어요', 1);
      s.feed.push({ t: 'toast', text: '경쟁사 진행도가 5% 올랐어요', tone: 'bad' });
    },
  },
  {
    id: 'staffcanteen',
    cooldown: 450,
    when: (s) => s.rivalStarted && s.totals.touched < COUNTRIES.length,
    run: (s) => {
      const k = pickCountry(s, (i) => s.countries[i].firstDay < 0 && COUNTRIES[i].lab > 0.003);
      if (k < 0) return;
      const [u, v] = pointIn(s, k);
      enterMarket(s, k, u, v, { count: 3 });
      pushNews(s, `${name(k)} 경쟁사 연구원들이 몰래 김치 구매. 사내 식당까지 번져요`, 1, k);
    },
  },
  {
    id: 'migrant',
    cooldown: 180,
    when: (s) => s.totals.active >= 3,
    run: (s) => {
      const k = pickCountry(s, (i) => hasCustomers(s, i) && COUNTRIES[i].rich < 0.4 && COUNTRIES[i].neighbors.some((n) => s.countries[n].i <= 0 && s.countries[n].h > 0));
      if (k < 0) return;
      const options = COUNTRIES[k].neighbors.filter((n) => s.countries[n].i <= 0 && s.countries[n].h > 0);
      const to = pick(s, options);
      const [u, v] = pointIn(s, to);
      enterMarket(s, to, u, v, { count: 5 });
      pushNews(s, `${name(k)} 이주 노동자들이 김치를 들고 ${ro(name(to))} 넘어가요`, 1, to);
    },
  },
  {
    id: 'flood',
    cooldown: 200,
    when: (s) => s.totals.active >= 2,
    run: (s) => {
      const k = pickCountry(s, (i) => COUNTRIES[i].humid > 0.3 && hasCustomers(s, i));
      if (k < 0) return;
      mod(s, 'spread', k, 1.35, 35);
      pushNews(s, `${name(k)} 대홍수로 식료품 부족. 오래 두는 김치 인기 급증`, 1, k);
    },
  },
  {
    id: 'heat',
    cooldown: 200,
    when: (s) => s.totals.active >= 2,
    run: (s) => {
      const k = pickCountry(s, (i) => COUNTRIES[i].hot > 0.3 && hasCustomers(s, i));
      if (k < 0) return;
      mod(s, 'spread', k, 1.25, 30);
      pushNews(s, `${name(k)} 기록적 폭염. 시원한 김치말이국수 열풍`, 1, k);
    },
  },
  {
    id: 'cold',
    cooldown: 200,
    when: (s) => s.totals.active >= 2,
    run: (s) => {
      const k = pickCountry(s, (i) => COUNTRIES[i].cold > 0.2 && hasCustomers(s, i));
      if (k < 0) return;
      mod(s, 'spread', k, 1.25, 30);
      pushNews(s, `${name(k)} 기록적 한파. 뜨끈한 김치찌개 열풍`, 1, k);
    },
  },
  {
    id: 'foodcrisis',
    cooldown: 320,
    when: (s) => s.totals.active >= 3,
    run: (s) => {
      const k = pickCountry(s, (i) => hasCustomers(s, i) && COUNTRIES[i].rich < 0.25 && functioning(s, i));
      if (k < 0) return;
      mod(s, 'spread', k, 1.4, 90);
      mod(s, 'research', k, 0.3, 90);
      pushNews(s, `${name(k)} 식량난 심각. 보관 쉬운 김치가 구호 식품으로`, 1, k);
    },
  },
  {
    id: 'investigative',
    cooldown: 150,
    when: (s) => !s.detected && s.totals.i > 50_000,
    run: (s) => {
      const k = pickCountry(s, (i) => hasCustomers(s, i) && COUNTRIES[i].rich > 0.3);
      if (k < 0) return;
      s.suspicion += 0.22;
      pushNews(s, `${name(k)} 식품 기자 "이 김치 어디서 왔나" 탐사 보도`, 1, k);
    },
  },
  {
    id: 'lowprofile',
    cooldown: 150,
    when: (s) => !s.detected && s.totals.i > 50_000,
    run: (s) => {
      const k = pickCountry(s, (i) => hasCustomers(s, i));
      if (k < 0) return;
      s.suspicion = Math.max(0, s.suspicion - 0.18);
      pushNews(s, `${name(k)} 유통사 판매량 공개 거부. 업계 "그냥 반짝 유행이겠죠"`, 1, k);
    },
  },
  {
    id: 'summit',
    cooldown: 300,
    when: (s) => s.detected && s.fear > 0.08,
    run: (s) => {
      mod(s, 'panic', -1, 1.2, 50);
      pushNews(s, '주요국 식품 장관 긴급 회의, 수입 규제 공조 합의', 1);
    },
  },
  {
    id: 'diet',
    cooldown: 220,
    when: (s) => s.detected && s.totals.active >= 3,
    run: (s) => {
      const k = pickCountry(s, (i) => hasCustomers(s, i) && functioning(s, i));
      if (k < 0) return;
      mod(s, 'spread', k, 1.2, 40);
      mod(s, 'panic', k, 0.75, 40);
      pushNews(s, `${name(k)}에서 "김치 다이어트" 유행. 효과는 아직 몰라요`, 1, k);
    },
  },
  {
    id: 'election',
    cooldown: 260,
    when: (s) => s.totals.active >= 2,
    run: (s) => {
      const k = pickCountry(s, (i) => hasCustomers(s, i) && functioning(s, i) && COUNTRIES[i].rich > 0.2);
      if (k < 0) return;
      mod(s, 'spread', k, 1.2, 30);
      pushNews(s, `${name(k)} 선거 유세 현장마다 김치 먹방. 후보들 눈물 흘려요`, 1, k);
    },
  },
  {
    id: 'dietguide',
    cooldown: 900,
    when: (s) => hasCustomers(s, countryIndex.get('USA')!),
    run: (s) => {
      const k = countryIndex.get('USA')!;
      mod(s, 'spread', k, 1.35, 60);
      s.company.sentiment += 0.04;
      pushNews(s, '미국 정부 식단 지침에 김치 등재. 건강 발효식품으로 소개', 1, k);
    },
  },
  {
    id: 'kimchiday',
    cooldown: 700,
    when: (s) => s.totals.active >= 5,
    run: (s) => {
      mod(s, 'spread', -1, 1.1, 40);
      pushNews(s, '세계 곳곳에서 김치의 날 제정. 시장마다 김장 체험 행사', 1);
    },
  },
  {
    id: 'weakyen',
    cooldown: 500,
    when: (s) => hasCustomers(s, countryIndex.get('JPN')!),
    run: (s) => {
      const k = countryIndex.get('JPN')!;
      mod(s, 'spread', k, 0.75, 60);
      pushNews(s, '엔저 장기화. 일본 매장에서 수입 김치 값 부담 커져요', 1, k);
    },
  },
  {
    id: 'spicywave',
    cooldown: 400,
    when: (s) => s.totals.active >= 6,
    run: (s) => {
      const region = pick(s, Object.keys(REGION_NAMES)) as RegionId;
      const shift = random(s) < 0.6 ? 0.14 : -0.14;
      for (let k = 0; k < COUNTRIES.length; k++) {
        if (MARKETS[k].region === region) s.countries[k].spice = Math.max(0, Math.min(1, s.countries[k].spice + shift));
      }
      refreshFit(s);
      pushNews(s, `${REGION_NAMES[region]}에 ${shift > 0 ? '매운맛 유행' : '순한 맛 유행'}. 옛날 시장 보고서는 믿기 어려워요`, 1);
    },
  },
  {
    id: 'gasburst',
    cooldown: 450,
    when: (s) => s.totals.active >= 3 && !s.traits.starter,
    run: (s) => {
      mod(s, 'sea', -1, 0.8, 20);
      s.company.sentiment -= 0.04;
      pushNews(s, `${s.name} 수출 컨테이너에서 포장 터짐 사고. 배 위에서 김치가 계속 익어요`, 1);
      s.feed.push({ t: 'toast', text: '저온 숙성 유산균을 개발하면 이런 일이 줄어요', tone: 'info' });
    },
  },
  {
    id: 'exchange',
    cooldown: 240,
    when: (s) => s.totals.active >= 3,
    run: (s) => {
      const good = random(s) < 0.5;
      s.company.sentiment += good ? 0.05 : -0.05;
      pushNews(s, good ? '원화 약세로 수출 기업 수혜. 식품주 동반 상승' : '원화 강세로 수출 마진 비상. 식품주 동반 하락', 1);
    },
  },
];

/** One world event every couple of months, skipping any that fired recently. */
export function stepEvents(s: GameState) {
  s.mods = s.mods.filter((m) => m.until > s.day);
  if (s.day < s.nextEventDay) return;
  s.nextEventDay = s.day + Math.round(range(s, 28, 62));
  const ready = EVENTS.filter((e) => (s.eventCooldowns[e.id] ?? -1) <= s.day && e.when(s));
  if (!ready.length) return;
  const e = pick(s, ready);
  s.eventCooldowns[e.id] = s.day + e.cooldown;
  e.run(s);
}

/** A flavour headline every week or two, never the same one twice in a season. */
export function stepFlavor(s: GameState) {
  if (s.day < s.nextFlavorDay) return;
  const t = s.totals;
  const stage = flavorStage(s.detected, t.i, t.i / TOTAL_POP, t.d / TOTAL_POP);
  s.nextFlavorDay = s.day + Math.round(range(s, 8, 15));
  // Before anyone has noticed, mix in the world going about its business.
  const list = FLAVOR[stage === 1 && chance(s, 0.3) ? 0 : stage];
  const fresh = list.filter((line) => (s.flavorSeen[line] ?? -999) < s.day - 120);
  if (!fresh.length) return;
  const line = pick(s, fresh);
  s.flavorSeen[line] = s.day;

  const reached: number[] = [];
  for (let k = 0; k < s.countries.length; k++) if (s.countries[k].i > 0) reached.push(k);
  const anywhere = Math.floor(random(s) * COUNTRIES.length);
  const home = reached.length ? pick(s, reached) : anywhere;
  const text = line.replaceAll('{c}', name(home)).replaceAll('{r}', name(anywhere)).replaceAll('{d}', () => s.name);
  pushNews(s, text, 0, line.includes('{c}') ? home : undefined);
}
