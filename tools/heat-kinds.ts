// The four kinds of bot from npm run balance, at one difficulty.   npx tsx tools/heat-kinds.ts <difficulty> [games]
import { playBot } from './bot';
import type { Difficulty } from '../src/sim/types';

const difficulty = Number(process.argv[2] ?? 3) as Difficulty;
const games = Number(process.argv[3] ?? 6);
const KINDS = [
  { label: '보고서 읽고 운영', o: {} },
  { label: '정보원 없이 배추김치만', o: { blind: true } },
  { label: '투자는 다 받음', o: { greedy: true } },
  { label: '임원 기안 다 승인', o: { trusting: true } },
];
for (const k of KINDS) {
  const rs = Array.from({ length: games }, (_, i) => playBot({ seed: 3000 + i * 71, difficulty, ...k.o }, 360 * 10));
  const wins = rs.filter((r) => r.won);
  const reasons = [...new Set(rs.map((r) => r.reason))].map((x) => `${x} ${rs.filter((r) => r.reason === x).length}`).join(', ');
  console.log(`${k.label}: ${wins.length}/${games}, ${wins.length ? (wins.reduce((a, r) => a + r.day, 0) / wins.length / 360).toFixed(2) + '년' : '-'} (${reasons})`);
}
