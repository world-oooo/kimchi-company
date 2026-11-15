// npm run heat [games] [years]: the sensible bot at each difficulty and each starting condition, to see
// that the harder ways to play are harder (more years to the goal, some games lost).
import { playBot, type BotResult } from './bot';
import type { Difficulty, ScenarioId } from '../src/sim/types';

const games = Number(process.argv[2] ?? 8);
const years = Number(process.argv[3] ?? 10);
const CASES: { label: string; difficulty: Difficulty; scenario: ScenarioId }[] = [
  { label: '보통맛', difficulty: 1, scenario: 'classic' },
  { label: '불맛', difficulty: 2, scenario: 'classic' },
  { label: '아주 매운맛', difficulty: 3, scenario: 'classic' },
  { label: '보통맛 · 빠듯한 창업', difficulty: 1, scenario: 'tight' },
  { label: '보통맛 · 일본 교두보', difficulty: 1, scenario: 'bridgehead' },
  { label: '보통맛 · 경쟁사의 공세', difficulty: 1, scenario: 'rivals' },
  { label: '불맛 · 경쟁사의 공세', difficulty: 2, scenario: 'rivals' },
];
const only = process.argv[4];
for (const c of CASES.filter((x) => !only || x.label.includes(only))) {
  const results: BotResult[] = [];
  for (let i = 0; i < games; i++) results.push(playBot({ seed: 2000 + i * 53, difficulty: c.difficulty, scenario: c.scenario }, 360 * years));
  const wins = results.filter((r) => r.won);
  const reasons = [...new Set(results.map((r) => r.reason))].map((x) => `${x} ${results.filter((r) => r.reason === x).length}`).join(', ');
  const avgYears = wins.length ? (wins.reduce((a, r) => a + r.day, 0) / wins.length / 360).toFixed(2) : '-';
  console.log(`${c.label}: ${wins.length}/${games} 달성, 평균 ${avgYears}년 (${reasons})`);
}
