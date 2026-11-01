// Win rates and pacing, for a CEO who runs the whole company and one who only buys upgrades.
//   npm run balance          30 games each
//   npm run balance -- 100   100 games each
import { playBot, type BotResult } from './bot';

const runs = Number(process.argv[2] ?? 30);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const f = (v: number, w = 6) => String(Math.round(v)).padStart(w);

console.log('style      win   day  win@ detect rival0 all90 loyal1  cash trait rival% loyal%   price rprt prod corp fact  fit%  losses');
for (const plain of [false, true]) {
  const results: BotResult[] = [];
  for (let i = 0; i < runs; i++) results.push(playBot({ seed: 1000 + i * 37, plain }));
  const wins = results.filter((r) => r.won);
  const reasons: Record<string, number> = {};
  for (const r of results) if (!r.won) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
  console.log(
    (plain ? 'upgrades' : 'company').padEnd(8) +
      `${wins.length}/${runs}`.padStart(6) +
      f(avg(results.map((r) => r.day))) +
      f(avg(wins.map((r) => r.day))) +
      f(avg(results.map((r) => r.detectedDay))) +
      f(avg(results.map((r) => r.rivalStartDay))) +
      f(avg(results.map((r) => r.allCustomersDay))) +
      f(avg(results.map((r) => r.firstLoyaltyDay))) +
      f(avg(results.map((r) => r.cashEarned))) +
      f(avg(results.map((r) => r.traits))) +
      f(avg(results.map((r) => r.rivalAtEnd * 100))) +
      f(avg(results.map((r) => r.loyalShare * 100))) +
      f(avg(results.map((r) => r.price)), 8) +
      f(avg(results.map((r) => r.reports)), 5) +
      f(avg(results.map((r) => r.products)), 5) +
      f(avg(results.map((r) => r.corps)), 5) +
      f(avg(results.map((r) => r.factories)), 5) +
      f(avg(results.map((r) => r.fit * 100))) +
      '  ' +
      Object.entries(reasons).map(([k, v]) => `${k}:${v}`).join(' '),
  );
}
