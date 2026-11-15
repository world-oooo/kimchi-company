// One-off refactor: x.toLocaleString('ko-KR') -> grouped(x), importing grouped from data/korean.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';

const SUFFIX = ".toLocaleString('ko-KR')";
for (const file of process.argv.slice(2)) {
  let src = readFileSync(file, 'utf8');
  const hits = [];
  for (let i = src.indexOf(SUFFIX); i >= 0; i = src.indexOf(SUFFIX, i + 1)) hits.push(i);
  if (!hits.length) continue;
  for (const i of hits.reverse()) {
    let k = i - 1;
    if (src[k] === ')') {
      let depth = 0;
      for (; k >= 0; k--) {
        if (src[k] === ')') depth++;
        else if (src[k] === '(' && --depth === 0) break;
      }
      k--;
    }
    while (k >= 0 && /[\w.$]/.test(src[k])) k--;
    const start = k + 1;
    src = `${src.slice(0, start)}grouped(${src.slice(start, i)})${src.slice(i + SUFFIX.length)}`;
  }
  let rel = relative(dirname(file), 'src/data/korean').split('\\').join('/');
  if (!rel.startsWith('.')) rel = `./${rel}`;
  const marker = ` from '${rel}';`;
  const lines = src.split('\n');
  const at = lines.findIndex((l) => l.startsWith('import {') && l.endsWith(marker));
  if (at >= 0) {
    const names = lines[at].slice('import {'.length, lines[at].length - marker.length - 1).trim();
    lines[at] = `import { ${names}, grouped }${marker}`;
  } else {
    let last = -1;
    lines.forEach((l, n) => {
      if (/^import .* from '.*';$/.test(l)) last = n;
    });
    lines.splice(last + 1, 0, `import { grouped }${marker}`);
  }
  writeFileSync(file, lines.join('\n'));
  console.log(file, hits.length);
}
