// npm run balance: plays whole games with four kinds of chief executive and prints how they went.
import { playBot, type BotResult } from './bot';

const games = Number(process.argv[2] ?? 8);
const years = Number(process.argv[3] ?? 12);
const KINDS = [
  { key: 'good', label: '보고서 읽고 운영', o: {} },
  { key: 'blind', label: '정보원 없이 배추김치만', o: { blind: true } },
  { key: 'greedy', label: '투자는 다 받고 지분은 신경 안 씀', o: { greedy: true } },
  { key: 'trust', label: '임원 기안은 다 승인', o: { trusting: true } },
] as const;

for (const kind of KINDS) {
  const results: BotResult[] = [];
  for (let i = 0; i < games; i++) results.push(playBot({ seed: 1000 + i * 37, ...kind.o }, 360 * years));
  const wins = results.filter((r) => r.won);
  const avg = (f: (r: BotResult) => number) => results.reduce((sum, r) => sum + f(r), 0) / results.length;
  const reasons = [...new Set(results.map((r) => r.reason))].map((x) => `${x} ${results.filter((r) => r.reason === x).length}`).join(', ');
  console.log(`\n${kind.label}: ${wins.length}/${games} 달성${wins.length ? `, 달성까지 평균 ${(wins.reduce((a, r) => a + r.day, 0) / wins.length / 360).toFixed(1)}년` : ''}`);
  console.log(`  끝: ${reasons}`);
  console.log(`  마지막 해 매출 ${Math.round(avg((r) => r.revenue))}억, 순익 ${Math.round(avg((r) => r.net))}억, 나라 ${Math.round(avg((r) => r.countries))}, 고객 ${Math.round(avg((r) => r.customers) / 1e6)}M, 공장 ${Math.round(avg((r) => r.factories))}곳 ${Math.round(avg((r) => r.tons))}t/일, 창업자 ${Math.round(avg((r) => r.founder) * 100)}%`);
  console.log(`  연구 포인트 출처: ${Object.keys(results[0].rpFrom).map((k) => `${k} ${Math.round(avg((r) => r.rpFrom[k]))}`).join(', ')}`);
  console.log(`  스킬 ${avg((r) => r.skills).toFixed(1)}개, 연구 포인트 ${Math.round(avg((r) => r.rp))}, 스파이 ${avg((r) => r.stats.spies).toFixed(1)}번 (발각 ${avg((r) => r.stats.caught).toFixed(1)}), 호재·악재 카드 ${avg((r) => r.stats.cards).toFixed(1)}장`);
  const st = (k: keyof BotResult['stats']) => (results.reduce((a, r) => a + Number(r.stats[k]), 0) / results.length).toFixed(1);
  console.log(`  한 판 평균: 투자 유치 ${st('rounds')}번, 주총 ${st('agms')}, 실적 발표 ${st('earnings')}, 파업 ${st('strikes')}, 식품 사고 ${st('incidents')}, 경영권 공격 ${st('raids')}, 결재 승인 ${st('approved')} 반려 ${st('rejected')}, 서류 최대 ${Math.max(...results.map((r) => r.maxDesk))}건`);
  const listedAt = results.filter((r) => r.stats.listedDay > 0).map((r) => r.stats.listedDay / 360);
  if (listedAt.length) console.log(`  상장 ${listedAt.length}/${games}판, 평균 ${(listedAt.reduce((a, b) => a + b, 0) / listedAt.length).toFixed(1)}년째`);
  for (const line of results[0].years) console.log('   ', line);
}
