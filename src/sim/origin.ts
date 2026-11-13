// Three questions before the company is founded. The answers decide what the founder starts with:
// where the skill came from, where the money came from, and what the first plan is. Nothing here is
// better or worse overall; each answer trades one head start for another.
import { COUNTRIES, countryIndex } from '../data/world';
import { INFORMANT } from './constants';
import { makeSite } from './ops';
import { random } from './rng';
import type { GameState, Origin } from './types';

export interface OriginOption {
  name: string;
  /** What the founder says. */
  line: string;
  icon: string;
  /** What it gives, and what it costs, in the game's own terms. */
  perks: string[];
  apply: (s: GameState) => void;
}

export interface OriginQuestion {
  key: keyof Origin;
  title: string;
  sub: string;
  image: string;
  options: OriginOption[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** A report already in the drawer on the first day. */
function knownMarket(s: GameState, iso: string) {
  const k = countryIndex.get(iso);
  if (k === undefined || k === s.startCountry) return;
  const c = s.countries[k];
  const noise = INFORMANT.levels[2].noise;
  c.intel = { level: 2, day: 0, est: c.prefs.map((v) => clamp01(v + (random(s) + random(s) - 1) * noise)) };
}

export const QUESTIONS: OriginQuestion[] = [
  {
    key: 'roots',
    title: '김치와는 어떻게 만났나요?',
    sub: '창업자가 가장 잘하는 일을 정해요.',
    image: 'hq',
    options: [
      {
        name: '3대째 내려온 손맛',
        line: '"할머니 김칫독 옆에서 컸어요. 맛은 자신 있어요."',
        icon: 'hangari',
        perks: ['본국 단골 1만 2천 명 → 2만 6천 명', '배추김치 맛 평판이 높아요', '연구 포인트 +6'],
        apply: (s) => {
          const home = s.countries[s.startCountry];
          home.h -= 14000;
          home.d += 14000;
          home.prefs[0] = Math.max(home.prefs[0], 0.9);
          s.rp += 6;
        },
      },
      {
        name: '식품회사 영업 15년',
        line: '"마트 바이어 전화번호는 다 외워요."',
        icon: 'supermarket',
        perks: ['본국 창고형·편의점에 입점한 채로 시작', '본국 브랜드 인지도 4% → 12%'],
        apply: (s) => {
          const home = s.countries[s.startCountry];
          if (!home.channels.includes('club')) home.channels = [...home.channels, 'club'];
          home.brand = Math.max(home.brand, 0.12);
        },
      },
      {
        name: '발효를 연구하던 공학도',
        line: '"유산균은 거짓말을 안 해요."',
        icon: 'microscope',
        perks: ['본사 연구소를 가진 채로 시작 (매달 연구 포인트)', '연구 포인트 +8'],
        apply: (s) => {
          // The bench and the instruments come out of the founder's own pocket, on top of the capital.
          s.sites.push(makeSite('lab', s.startCountry, 0, 0, 12));
          s.finance.capital += 12;
          s.equity.holders[0].cost += 12;
          s.rp += 8;
        },
      },
    ],
  },
  {
    key: 'money',
    title: '창업 자금은 어디서 났나요?',
    sub: '돈과 경영권 사이에서 골라요.',
    image: 'vc',
    options: [
      {
        name: '모아 둔 돈과 퇴직금',
        line: '"남의 돈은 안 써요. 내 회사니까요."',
        icon: 'coins',
        perks: ['지분 100%, 빚 없음', '이사회 신임 70 → 82'],
        apply: (s) => {
          s.equity.confidence = 82;
        },
      },
      {
        name: '엔젤 투자자를 설득했다',
        line: '"첫 발표에서 수표를 받았어요."',
        icon: 'handshake',
        perks: ['현금 +60억', '엔젤 투자자가 지분 15%를 가져요 (창업자 85%)'],
        apply: (s) => {
          const e = s.equity;
          const fresh = (e.shares * 0.15) / 0.85;
          e.shares += fresh;
          s.cash += 60;
          s.finance.capital += 60;
          e.holders.push({ id: s.nextId++, kind: 'vc', name: '한솥밥 엔젤클럽', shares: fresh, cost: 60, day: 0, seat: false, deadline: -1, lockup: 0, rival: -1 });
        },
      },
      {
        name: '은행 대출을 끝까지 당겼다',
        line: '"집도 담보로 넣었어요. 물러설 데가 없어요."',
        icon: 'bank',
        perks: ['현금 +50억', '은행 빚 50억으로 시작 (매달 이자)', '지분은 100% 그대로'],
        apply: (s) => {
          s.cash += 50;
          s.finance.debt += 50;
        },
      },
    ],
  },
  {
    key: 'plan',
    title: '처음 3년은 어떻게 보낼 건가요?',
    sub: '첫 사업 계획이에요.',
    image: 'dept_market',
    options: [
      {
        name: '안방부터 꽉 잡는다',
        line: '"평양에서 부산까지, 7,800만 밥상이 먼저예요."',
        icon: 'factory',
        perks: ['첫 공장 하루 6톤 → 10톤', '본국 고객 +3만 명', '공장에 돈이 묶여 현금 -22억'],
        apply: (s) => {
          const site = s.sites.find((x) => x.kind === 'factory' && x.country === s.startCountry);
          if (site) {
            site.cap += 4;
            site.value += 22;
            s.cash -= 22;
          }
          const home = s.countries[s.startCountry];
          home.h -= 30000;
          home.i += 30000;
        },
      },
      {
        name: '처음부터 세계로 나간다',
        line: '"여권에 도장 찍을 자리가 없어요."',
        icon: 'globe',
        perks: ['조사팀 +1 (정보원 3명)', '미국·일본·중국 현장 조사 보고서를 가진 채로 시작'],
        apply: (s) => {
          s.teams += 1;
          for (const iso of ['USA', 'JPN', 'CHN']) knownMarket(s, iso);
        },
      },
      {
        name: '기술에 건다',
        line: '"맛은 기본이고, 멀리 보내는 게 실력이에요."',
        icon: 'coldbox',
        perks: ['콜드체인 관리와 HACCP 위생 강화를 배운 채로 시작'],
        apply: (s) => {
          s.done.coldchain = true;
          s.done.haccp = true;
        },
      },
    ],
  },
];

export const DEFAULT_ORIGIN: Origin = { roots: 0, money: 0, plan: 0 };

/** Out-of-range answers fall back to the first one, so an old save or a typo cannot break a game. */
export function optionOf(q: OriginQuestion, origin: Origin): OriginOption {
  return q.options[origin[q.key]] ?? q.options[0];
}

export function applyOrigin(s: GameState, origin: Origin) {
  for (const q of QUESTIONS) optionOf(q, origin).apply(s);
}

const KINDS = ['손맛으로 승부하는 장인', '발로 뛰는 영업통', '실험실에서 온 연구자'];
const MONEY = ['내 돈으로 시작', '엔젤 투자 유치', '은행 대출'];
const PLANS = ['내수 먼저', '수출 먼저', '기술 먼저'];

/** What kind of founder the three answers make. */
export function founderTitle(origin: Origin): { title: string; tags: string[] } {
  return { title: KINDS[origin.roots] ?? KINDS[0], tags: [MONEY[origin.money] ?? MONEY[0], PLANS[origin.plan] ?? PLANS[0]] };
}

export const homeName = () => COUNTRIES[countryIndex.get('KOR')!].name;
