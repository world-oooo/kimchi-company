// One-off: how long one simulated day takes for a large late-game company.
//   cd kimchi-company && npx tsx tools/kimchi-sweep/bench-sim.ts
import { readFileSync } from 'node:fs';
import { stepDay } from '../../src/sim/step';
import type { GameState } from '../../src/sim/types';

const raw = readFileSync('node_modules/.perf/late.json', 'utf8');
const runs: number[] = [];
for (let r = 0; r < 5; r++) {
  const s = JSON.parse(raw) as GameState;
  const t = performance.now();
  for (let d = 0; d < 360 && s.status === 'playing'; d++) {
    stepDay(s);
    s.feed.length = 0;
    s.desk.length = 0;
    s.reportQueue.length = 0;
  }
  runs.push((performance.now() - t) / 360);
}
runs.sort((a, b) => a - b);
console.log(`ms per day: best ${runs[0].toFixed(3)}, median ${runs[2].toFixed(3)}`);
