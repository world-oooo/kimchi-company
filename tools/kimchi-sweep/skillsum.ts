import { SKILLS, BRANCHES } from '../../src/data/skills';
let base = 0, crowd = 0, fee = 0;
for (const b of BRANCHES) {
  const xs = SKILLS.filter((x) => x.branch === b.id);
  const n = xs.length;
  const c = xs.reduce((a, x) => a + x.cost, 0);
  base += c;
  crowd += (n * (n - 1)) / 2;
  fee += xs.reduce((a, x) => a + (x.fee ?? 0), 0);
  console.log(b.name, n, 'base', c, 'crowd', (n * (n - 1)) / 2, 'caps', xs.filter((x) => x.capstone).map((x) => x.name).join(','), 'roots', xs.filter((x) => !x.needs.length).length);
}
console.log('total', SKILLS.length, 'base', base, 'crowd', crowd, 'all', base + crowd, 'fee', fee);
