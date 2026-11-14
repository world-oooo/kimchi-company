// npm run race: how the race with the rivals goes. The balance bot plays whole games; every month we
// compare our kimchi sales with the best-selling rival's and count how often first place changes hands.
//   npx tsx tools/race.ts [games per difficulty] [style: good|trust|blind|greedy] [years] [-v]
import { raceBoard, racePush, raceRatio, raceTarget } from '../src/sim/rivals';
import type { Difficulty, GameState } from '../src/sim/types';
import { playBotWatching, type BotOptions } from './bot';

const args = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const games = Number(args[0] ?? 4);
const style = args[1] ?? 'good';
const years = Number(args[2] ?? 8);
const verbose = process.argv.includes('-v');

interface Sample {
  day: number;
  ratio: number;
  ours: number;
  top: number;
  topName: string;
  push: number;
  target: number;
  rank: number;
}

function sample(s: GameState): Sample {
  const board = raceBoard(s);
  const top = board.find((x) => x.id >= 0);
  return {
    day: s.day,
    ratio: raceRatio(s, board),
    ours: board.find((x) => x.id < 0)!.pace,
    top: top?.pace ?? 0,
    topName: top?.name ?? '-',
    push: racePush(s, board),
    target: raceTarget(s),
    rank: s.race?.rank ?? 0,
  };
}

const styleOpts: Record<string, Partial<BotOptions>> = { good: {}, trust: { trusting: true }, blind: { blind: true }, greedy: { greedy: true } };
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;

for (let d = 0; d < 3; d++) {
  const firsts: number[] = [];
  const swaps: number[] = [];
  const ahead: number[] = [];
  const ratios: Record<string, number[]> = { '1년': [], '2년': [], '3년': [], 끝: [] };
  const ends: string[] = [];
  for (let g = 0; g < games; g++) {
    const seed = 7000 + g * 53;
    const samples: Sample[] = [];
    const s = playBotWatching({ seed, difficulty: d as Difficulty, origin: { roots: 0, money: 0, plan: 0 }, ...styleOpts[style] }, 360 * years, (x) => {
      if (x.day % 30 === 0) samples.push(sample(x));
    });
    const race = s.race!;
    // When we first took first place, how often it changed hands, and the share of months we held it.
    const took = samples.find((x) => x.rank === 1);
    firsts.push(took ? took.day / 360 : -1);
    swaps.push(race.firsts + race.losses);
    ahead.push(samples.filter((x) => x.rank === 1).length / Math.max(1, samples.length));
    const at = (day: number) => samples.find((x) => x.day >= day) ?? samples[samples.length - 1];
    ratios['1년'].push(at(360).ratio);
    ratios['2년'].push(at(720).ratio);
    ratios['3년'].push(at(1080).ratio);
    ratios['끝'].push(samples[samples.length - 1].ratio);
    ends.push(`${s.end?.reason === 'goal' ? '달성' : (s.end?.reason ?? '시간끝')} ${(s.day / 360).toFixed(1)}`);
    if (verbose) {
      console.log(`\n난이도 ${d} 시드 ${seed}: ${s.end?.reason ?? 'timeout'} ${(s.day / 360).toFixed(2)}년 · 1위 차지 ${race.firsts}번, 빼앗김 ${race.losses}번`);
      for (const x of samples.filter((_, i) => i % 2 === 1))
        console.log(
          `  ${(x.day / 360).toFixed(2)}년  ${x.rank}위  우리 ${Math.round(x.ours)}억 / ${x.topName} ${Math.round(x.top)}억  비 ${x.ratio.toFixed(2)}  목표 ${x.target.toFixed(2)}  압박 ${x.push.toFixed(2)}`,
        );
    }
  }
  const fmt = (a: number[]) => med(a).toFixed(2);
  console.log(
    `난이도 ${d}: 첫 1위 ${firsts.map((x) => (x < 0 ? '-' : x.toFixed(1))).join(', ')}년 · 1위 주인 바뀜 평균 ${avg(swaps).toFixed(1)}번 · 1위였던 달 ${Math.round(avg(ahead) * 100)}% · 우리/1위 경쟁사 1년 ${fmt(ratios['1년'])}, 2년 ${fmt(ratios['2년'])}, 3년 ${fmt(ratios['3년'])}, 끝 ${fmt(ratios['끝'])} · ${ends.join(', ')}`,
  );
}
