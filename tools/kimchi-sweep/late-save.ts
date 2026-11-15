// One-off: a late-game company played by the balance bot, saved the way the game saves, so the
// browser can load it with "이어하기" and be measured under a realistic load.
import { writeFileSync } from 'node:fs';
import { playBotState } from '../bot';

const day = Number(process.argv[2] ?? 1100);
const out = process.argv[3] ?? 'node_modules/.perf/late.json';
const s = playBotState({ seed: 5000, difficulty: 1, origin: { roots: 0, money: 0, plan: 0 } }, day);
s.desk = [];
s.reportQueue = [];
s.feed = [];
const json = JSON.stringify(s);
writeFileSync(out, json);
console.log({ day: s.day, status: s.status, countries: s.totals.active, transits: s.transits.length, coins: s.coins.length, sites: s.sites.length, history: s.history.length, bytes: json.length });
