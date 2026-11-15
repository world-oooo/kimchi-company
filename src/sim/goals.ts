// "이번 분기 할 일": while the tutorial runs, two small goals at a time sit beside the map, each with a
// little research money for finishing it, so a new chief executive always knows one next step (the
// way management games keep an objectives list). They come in the order a company usually grows and
// are checked every day; one done is paid at once and the next takes its place. Off with the tutorial,
// so the bots and anyone who has played before see none of it.
import { KIMCHIS } from '../data/kimchis';
import { hasProduct } from './market';
import { gainRp } from './skills';
import type { GameState } from './types';

export interface GoalDef {
  id: string;
  /** What to do, as a line on the map. */
  text: string;
  /** Where to start, for the tooltip. */
  how: string;
  /** How far along, and how far to go. */
  progress: (s: GameState) => number;
  target: number;
  /** Research points for finishing it (before difficulty). */
  reward: number;
}

const abroad = (s: GameState) => s.countries.filter((c, k) => k !== s.startCountry && c.mode !== 'none').length;
const kimchis = (s: GameState) => KIMCHIS.filter((p) => hasProduct(s, p.id)).length;
const sites = (s: GameState, kind: string, away = false) => s.sites.filter((x) => x.kind === kind && x.readyOn <= s.day && (!away || x.country !== s.startCountry)).length;

export const GOALS: GoalDef[] = [
  { id: 'coins', text: '지도의 동전 모으기', how: '김치가 팔리는 나라에 뜬 동전을 누르거나 오른쪽 아래 "전체 수확"(H)을 눌러요.', progress: (s) => (s.rpFrom.coins > 0 ? 1 : 0), target: 1, reward: 2 },
  { id: 'skill', text: '첫 스킬 배우기', how: '아래 "스킬"(K)에서 빛나는 스킬을 골라 배워요.', progress: (s) => Math.min(1, Object.keys(s.done).length), target: 1, reward: 3 },
  { id: 'informant', text: '정보원 보내기', how: '지도에서 나라를 누르고 시장 카드에서 정보원을 보내요. 보고서가 오면 그 나라가 좋아하는 김치를 알 수 있어요.', progress: (s) => (s.informants.length > 0 || s.countries.some((c, k) => k !== s.startCountry && !!c.intel) ? 1 : 0), target: 1, reward: 3 },
  { id: 'export', text: '첫 수출 시작하기', how: '나라 카드에서 수입상과 계약하면 수출이 시작돼요. 보고서 없이도 할 수 있어요.', progress: (s) => Math.min(1, abroad(s)), target: 1, reward: 4 },
  { id: 'recipe', text: '새 김치 개발하기', how: '스킬 트리의 김치 가지에서 새 김치를 배우고, 그 김치를 좋아하는 나라에 올려요.', progress: (s) => Math.min(1, kimchis(s) - 1), target: 1, reward: 4 },
  { id: 'markets', text: '해외 3개국 진출', how: '가까운 나라부터 정보원을 보내고 그 나라가 좋아하는 김치로 진출해요.', progress: (s) => Math.min(3, abroad(s)), target: 3, reward: 4 },
  { id: 'lab', text: '연구소 짓기', how: '스킬 트리 화면이나 본사 김치연구소에서 지어요. 매달 연구 포인트가 들어와요.', progress: (s) => Math.min(1, sites(s, 'lab')), target: 1, reward: 5 },
  { id: 'exec', text: '본부장 영입하기', how: '본사 인사실에서 영입해요. 본부장이 생기면 그 부서가 알아서 기안을 올려요.', progress: (s) => Math.min(1, s.people.execs.length), target: 1, reward: 4 },
  { id: 'branch', text: '판매법인 세우기', how: '수출이 잘되는 나라의 시장 카드에서 판매법인으로 올려요. 매장과 값, 광고를 직접 정할 수 있어요.', progress: (s) => (s.countries.some((c, k) => k !== s.startCountry && (c.mode === 'branch' || c.mode === 'jv')) ? 1 : 0), target: 1, reward: 5 },
  { id: 'factory', text: '해외 공장 짓기', how: '많이 팔리는 나라에 공장을 지으면 관세와 운임이 사라지고 이웃 나라에도 보내요. 본사 생산본부에서 지어요.', progress: (s) => Math.min(1, sites(s, 'factory', true)), target: 1, reward: 6 },
  { id: 'ten', text: '해외 10개국 진출', how: '권역마다 거점을 하나씩 잡으면 이웃 나라로 퍼지기 쉬워요.', progress: (s) => Math.min(10, abroad(s)), target: 10, reward: 6 },
  { id: 'crowd', text: '세계 고객 1,000만 명', how: '나라마다 좋아하는 김치를 올리고, 판매법인에서 광고를 하면 고객이 빨리 늘어요.', progress: (s) => Math.min(10_000_000, Math.round(s.totals.i + s.totals.d)), target: 10_000_000, reward: 8 },
];

/** How many goals show at once. */
const SHOWN = 2;

const goalsOf = (s: GameState) => s.goals ?? [];

/** The goals on the map now: the first ones not yet done. */
export function currentGoals(s: GameState): GoalDef[] {
  if (!s.tutorial || s.status !== 'playing') return [];
  const done = goalsOf(s);
  return GOALS.filter((g) => !done.includes(g.id)).slice(0, SHOWN);
}

/** Daily while the tutorial runs: a goal finished is paid and the next one shows. */
export function stepGoals(s: GameState) {
  if (!s.tutorial) return;
  for (const g of currentGoals(s)) {
    if (g.progress(s) < g.target) continue;
    s.goals = [...goalsOf(s), g.id];
    const got = gainRp(s, g.reward, 'firsts');
    s.feed.push({ t: 'toast', text: `할 일 완료: ${g.text}${got > 0 ? ` · 연구 포인트 +${got}` : ''}`, tone: 'good' });
  }
}
