// Achievements, kept in the player's profile across games. Some are earned while playing (checked every
// few days), some when a game ends. Two of them open harder ways to play: winning once opens the
// "경쟁사의 공세" start, and winning on 불맛 opens 아주 매운맛.
import { founderVote } from '../sim/equity';
import { eased } from '../sim/init';
import type { GameState } from '../sim/types';

export interface AchievementDef {
  id: string;
  name: string;
  /** How to earn it, shown before it is earned. */
  how: string;
  icon: string;
  /** Earned while playing. */
  during?: (g: GameState) => boolean;
  /** Earned when the game ends. */
  atEnd?: (g: GameState) => boolean;
  /** What it opens, if anything. */
  opens?: string;
}

const abroad = (g: GameState) => g.countries.filter((c, k) => k !== g.startCountry && c.mode !== 'none').length;
const won = (g: GameState) => !!g.end?.won;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_export', name: '첫 수출', how: '해외에 처음으로 김치를 팔아요', icon: 'plane', during: (g) => abroad(g) >= 1 },
  { id: 'first_factory', name: '바다 건너 공장', how: '해외에 공장을 지어요', icon: 'factory', during: (g) => g.sites.some((x) => x.kind === 'factory' && x.country !== g.startCountry && x.readyOn <= g.day) },
  { id: 'ten', name: '열 나라의 식탁', how: '해외 10개국에 진출해요', icon: 'flags', during: (g) => abroad(g) >= 10 },
  { id: 'thirty', name: '서른 나라의 식탁', how: '30개국에 진출해요', icon: 'globe', during: (g) => g.totals.active >= 30 },
  { id: 'crowd', name: '고객 1억 명', how: '세계 고객 1억 명을 모아요', icon: 'customer', during: (g) => g.totals.i + g.totals.d >= 100_000_000 },
  { id: 'listed', name: '상장사', how: '회사를 상장해요', icon: 'candles', during: (g) => g.equity.listing !== 'private' },
  { id: 'bought', name: '경쟁사 인수', how: '경쟁사 하나를 통째로 사들여요', icon: 'merger', during: (g) => g.rivals.some((r) => r.acquired) },
  { id: 'first_place', name: '김치 매출 1위', how: '김치 매출 순위 1위에 올라요', icon: 'medal', during: (g) => g.race?.rank === 1 },
  { id: 'scholar', name: '연구광', how: '스킬 30개를 배워요', icon: 'lab', during: (g) => Object.keys(g.done).length >= 30 },
  { id: 'win', name: '세계 1위', how: '세계 1위 김치 회사가 돼요', icon: 'globemedal', atEnd: won, opens: '출발 조건 "경쟁사의 공세"' },
  { id: 'three_stars', name: '별 셋', how: '4년 안에 세계 1위가 돼요', icon: 'king', atEnd: (g) => won(g) && (g.end?.stars ?? 0) >= 3 },
  { id: 'founder', name: '회사를 지킨 창업자', how: '창업자 쪽 의결권을 절반 넘게 지킨 채 세계 1위가 돼요', icon: 'seal', atEnd: (g) => won(g) && founderVote(g) >= 0.5 },
  { id: 'hot_win', name: '불맛 정복', how: '불맛으로 세계 1위가 돼요', icon: 'flame', atEnd: (g) => won(g) && g.difficulty >= 2 && !eased(g), opens: '난이도 "아주 매운맛"' },
  { id: 'very_hot_win', name: '아주 매운맛 정복', how: '아주 매운맛으로 세계 1위가 돼요', icon: 'chilis', atEnd: (g) => won(g) && g.difficulty === 3 && !eased(g) },
  { id: 'tight_win', name: '빠듯해도 1위', how: '"빠듯한 창업"으로 세계 1위가 돼요', icon: 'coins', atEnd: (g) => won(g) && g.scenario === 'tight' && !eased(g) },
  { id: 'rivals_win', name: '공세를 이겨 내다', how: '"경쟁사의 공세"로 세계 1위가 돼요', icon: 'shield', atEnd: (g) => won(g) && g.scenario === 'rivals' && !eased(g) },
  { id: 'daily', name: '오늘의 도전 달성', how: '오늘의 도전에서 세계 1위가 돼요', icon: 'calendar', atEnd: (g) => won(g) && !!g.daily },
];

/** The ones a game has earned that the profile does not have yet. */
export function newlyEarned(g: GameState, have: Record<string, number>, ended: boolean): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !have[a.id] && ((a.during && a.during(g)) || (ended && a.atEnd && a.atEnd(g))));
}
