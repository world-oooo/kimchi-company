// Starting conditions. The company is always founded in Seoul in the year of unification (the story the
// rest of the game tells); a scenario changes what it starts with or what it is up against. Picked on
// the last page before founding; today's challenge picks one by the date.
import { countryIndex } from '../data/world';
import { INFORMANT } from './constants';
import { enter, setupCost } from './ops';
import { random } from './rng';
import type { GameState, ScenarioId } from './types';

export interface ScenarioDef {
  id: ScenarioId;
  name: string;
  /** One line under the name. */
  line: string;
  /** What changes, as short lines. */
  notes: string[];
  /** Start-up money added (or taken away), in 억. */
  cash: number;
  /** How much faster the rivals grow. */
  rival: number;
}

export const SCENARIOS: ScenarioDef[] = [
  { id: 'classic', name: '통일 한국 원년', line: '원래 이야기예요.', notes: ['기본 조건'], cash: 0, rival: 1 },
  { id: 'tight', name: '빠듯한 창업', line: '은행이 돈을 덜 빌려줬어요.', notes: ['시작 자본금 -50억', '첫해부터 현금을 아껴야 해요'], cash: -50, rival: 1 },
  { id: 'bridgehead', name: '일본 교두보', line: '도쿄 수입상과 계약한 채로 시작해요.', notes: ['일본 수입상 계약', '일본 정보원 보고서', '경쟁사 성장 20% 빠름'], cash: 0, rival: 1.2 },
  { id: 'rivals', name: '경쟁사의 공세', line: '다섯 회사가 한꺼번에 세계로 나가요.', notes: ['경쟁사 성장 2배', '세계 1위를 다투는 판'], cash: 0, rival: 2 },
];

export const SCENARIO: Record<ScenarioId, ScenarioDef> = Object.fromEntries(SCENARIOS.map((x) => [x.id, x])) as Record<ScenarioId, ScenarioDef>;

export const scenarioOf = (s: GameState): ScenarioDef => SCENARIO[s.scenario ?? 'classic'] ?? SCENARIO.classic;

/** What a scenario sets up after the company is founded. */
export function applyScenario(s: GameState) {
  if (s.scenario !== 'bridgehead') return;
  const k = countryIndex.get('JPN');
  if (k === undefined || k === s.startCountry) return;
  const c = s.countries[k];
  const noise = INFORMANT.levels[2].noise;
  c.intel = { level: 2, day: 0, est: c.prefs.map((v) => Math.max(0, Math.min(1, v + (random(s) + random(s) - 1) * noise))) };
  // The importer deal comes with the founders' money: the fee is paid in as capital and booked.
  const fee = setupCost(s, k, 'importer');
  s.cash += fee;
  s.finance.capital += fee;
  enter(s, k, 'importer');
}
