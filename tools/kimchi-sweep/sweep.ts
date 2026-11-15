// One-off: plays the balance bot through every starting combination of 김치 주식회사 and writes one JSON
// line per game. Run from the repo so its tsx and data resolve:
//   cd kimchi-company && npx tsx tools/kimchi-sweep/sweep.ts starts 3 > tools/kimchi-sweep/starts.jsonl
//   cd kimchi-company && npx tsx tools/kimchi-sweep/sweep.ts styles 8 > tools/kimchi-sweep/styles.jsonl
import { SKILLS } from '../../src/data/skills';
import { raceRatio } from '../../src/sim/rivals';
import { playBotState, type BotOptions } from '../bot';
import type { Difficulty, GameState } from '../../src/sim/types';

const mode = process.argv[2] ?? 'starts';
const seeds = Number(process.argv[3] ?? 3);
const maxDays = 360 * 12;

function line(tag: Record<string, unknown>, s: GameState, ms: number) {
  const e = s.end;
  console.log(
    JSON.stringify({
      ...tag,
      won: e?.won ?? false,
      reason: e?.reason ?? 'timeout',
      day: e?.day ?? s.day,
      stars: e?.stars ?? 0,
      score: e?.score ?? 0,
      skills: SKILLS.filter((x) => s.done[x.id]).length,
      rp: s.rpEarned,
      countries: s.totals.active,
      cards: s.events.length,
      good: s.events.filter((x) => x.tone === 'good').length,
      listed: s.equity.listing,
      // The race with the rivals: times first place changed hands, the day we first took it, and our
      // sales over the best rival's at the end.
      swaps: (s.race?.firsts ?? 0) + (s.race?.losses ?? 0),
      firstDay: s.race?.first ?? -1,
      ratio: Math.round(raceRatio(s) * 100) / 100,
      ms,
    }),
  );
}

function play(tag: Record<string, unknown>, o: BotOptions) {
  const t = performance.now();
  const s = playBotState(o, maxDays);
  line(tag, s, Math.round(performance.now() - t));
}

if (mode === 'starts') {
  for (let d = 0; d < 3; d++)
    for (let roots = 0; roots < 3; roots++)
      for (let money = 0; money < 3; money++)
        for (let plan = 0; plan < 3; plan++)
          for (let i = 0; i < seeds; i++) {
            const seed = 5000 + i * 101;
            play({ d, roots, money, plan, seed }, { seed, difficulty: d as Difficulty, origin: { roots, money, plan } });
          }
} else if (mode === 'styles') {
  const styles = { good: {}, blind: { blind: true }, greedy: { greedy: true }, trust: { trusting: true } } as const;
  for (let d = 0; d < 3; d++)
    for (const [style, o] of Object.entries(styles))
      for (let i = 0; i < seeds; i++) {
        const seed = 9000 + i * 37;
        play({ d, style, seed }, { seed, difficulty: d as Difficulty, origin: { roots: 0, money: 0, plan: 0 }, ...o });
      }
} else if (mode === 'one') {
  play({ d: 1, seed: 1 }, { seed: 1, difficulty: 1, origin: { roots: 0, money: 0, plan: 0 } });
}
