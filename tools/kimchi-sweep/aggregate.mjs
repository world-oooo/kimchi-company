// Sums up starts.jsonl and styles.jsonl from sweep.ts into the tables the README needs.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const load = (f) => readFileSync(join(here, f), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const D = ['순한맛', '보통맛', '불맛'];
const Q = [
  ['손맛', '영업', '공학도'],
  ['내 돈', '엔젤', '대출'],
  ['내수', '수출', '기술'],
];
const yr = (d) => (d / 360).toFixed(1);
const sum = (rows) => {
  const wins = rows.filter((r) => r.won);
  const days = wins.map((r) => r.day);
  const stars = [3, 2, 1].map((n) => wins.filter((r) => r.stars === n).length);
  const reasons = {};
  for (const r of rows) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
  return {
    n: rows.length,
    wins: wins.length,
    avg: days.length ? yr(days.reduce((a, b) => a + b, 0) / days.length) : '-',
    min: days.length ? yr(Math.min(...days)) : '-',
    max: days.length ? yr(Math.max(...days)) : '-',
    stars,
    reasons,
    skills: (rows.reduce((a, r) => a + r.skills, 0) / rows.length).toFixed(1),
    cards: (rows.reduce((a, r) => a + r.cards, 0) / rows.length).toFixed(1),
    good: (rows.reduce((a, r) => a + r.good, 0) / rows.length).toFixed(1),
    countries: (rows.reduce((a, r) => a + r.countries, 0) / rows.length).toFixed(0),
    rp: (rows.reduce((a, r) => a + r.rp, 0) / rows.length).toFixed(0),
    score: Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length),
    ms: Math.round(rows.reduce((a, r) => a + r.ms, 0) / rows.length),
    swaps: (rows.reduce((a, r) => a + (r.swaps ?? 0), 0) / rows.length).toFixed(1),
    firstDay: (() => {
      const f = rows.map((r) => r.firstDay ?? -1).filter((x) => x >= 0).sort((a, b) => a - b);
      return f.length ? yr(f[Math.floor(f.length / 2)]) : '-';
    })(),
    ratio: (() => {
      const f = rows.map((r) => r.ratio ?? 0).sort((a, b) => a - b);
      return f.length ? f[Math.floor(f.length / 2)].toFixed(2) : '-';
    })(),
    ratioLow: Math.min(...rows.map((r) => r.ratio ?? 0)).toFixed(2),
    ratioHigh: Math.max(...rows.map((r) => r.ratio ?? 0)).toFixed(2),
    endFirst: rows.filter((r) => (r.ratio ?? 0) > 1).length,
  };
};
const show = (label, x) => console.log(`${label}\t${x.wins}/${x.n}\tavg ${x.avg}\t${x.min}~${x.max}\tstars ${x.stars.join('/')}\t${JSON.stringify(x.reasons)}\tskills ${x.skills}\tcards ${x.cards} (good ${x.good})\tcountries ${x.countries}\trp ${x.rp}\tscore ${x.score}\tms ${x.ms}\trace: swaps ${x.swaps}, first #1 ${x.firstDay}y, end ratio ${x.ratio} (${x.ratioLow}~${x.ratioHigh}), ended first ${x.endFirst}/${x.n}`);

const starts = load('starts.jsonl');
console.log(`starts: ${starts.length} games`);
show('ALL', sum(starts));
for (let d = 0; d < 3; d++) show(D[d], sum(starts.filter((r) => r.d === d)));
const keys = ['roots', 'money', 'plan'];
for (let q = 0; q < 3; q++) for (let a = 0; a < 3; a++) show(`${keys[q]}=${Q[q][a]}`, sum(starts.filter((r) => r[keys[q]] === a)));
console.log('\n81 combos');
for (let d = 0; d < 3; d++)
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++)
      for (let c = 0; c < 3; c++) show(`${D[d]} ${Q[0][a]}·${Q[1][b]}·${Q[2][c]}`, sum(starts.filter((r) => r.d === d && r.roots === a && r.money === b && r.plan === c)));
const combos = [];
for (let d = 0; d < 3; d++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) {
  const rows = starts.filter((r) => r.d === d && r.roots === a && r.money === b && r.plan === c);
  const wins = rows.filter((r) => r.won);
  combos.push({ label: `${D[d]} ${Q[0][a]}·${Q[1][b]}·${Q[2][c]}`, avg: wins.length ? wins.reduce((s, r) => s + r.day, 0) / wins.length : 1e9, wins: wins.length });
}
combos.sort((x, y) => x.avg - y.avg);
console.log('\nfastest 5', combos.slice(0, 5).map((c) => `${c.label} ${yr(c.avg)}`).join(' | '));
console.log('slowest 5', combos.slice(-5).map((c) => `${c.label} ${c.avg < 1e9 ? yr(c.avg) : 'never'} (${c.wins})`).join(' | '));

const styles = load('styles.jsonl');
console.log(`\nstyles: ${styles.length} games`);
for (const st of ['good', 'blind', 'greedy', 'trust']) for (let d = 0; d < 3; d++) show(`${st} ${D[d]}`, sum(styles.filter((r) => r.style === st && r.d === d)));
