// npm run strategy [games] [years]: the sensible bot making at home and shipping (wide) against setting
// up companies and plants abroad early (deep), at each difficulty: the way of growing each difficulty
// favours should differ (constants.ts DIFFICULTY: tariffs, customs stops, freight, plants abroad).
import { playBot, type BotResult } from './bot';
import { DIFFICULTY } from '../src/sim/constants';
import type { Difficulty } from '../src/sim/types';

const games = Number(process.argv[2] ?? 8);
const years = Number(process.argv[3] ?? 10);
const STYLES = [
  { label: '수출 중심 (본국 공장에서 보내기)', style: 'wide' as const },
  { label: '현지화 (법인·현지 공장 일찍)', style: 'deep' as const },
];
const sum = (rs: BotResult[]) => {
  const wins = rs.filter((r) => r.won);
  const avg = wins.length ? (wins.reduce((a, r) => a + r.day, 0) / wins.length / 360).toFixed(2) : '-';
  const reasons = [...new Set(rs.map((r) => r.reason))].map((x) => `${x} ${rs.filter((r) => r.reason === x).length}`).join(', ');
  const worth = Math.round(rs.reduce((a, r) => a + r.revenue, 0) / rs.length);
  return `${wins.length}/${rs.length} 달성, 평균 ${avg}년, 마지막 해 매출 평균 ${worth}억 (${reasons})`;
};
for (const d of [0, 1, 2, 3] as Difficulty[]) {
  console.log(`
${DIFFICULTY[d].name}`);
  for (const st of STYLES) {
    const rs = Array.from({ length: games }, (_, i) => playBot({ seed: 4000 + i * 61, difficulty: d, style: st.style }, 360 * years));
    console.log(`  ${st.label}: ${sum(rs)}`);
  }
}
