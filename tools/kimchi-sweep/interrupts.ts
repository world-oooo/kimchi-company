// One-off for the 2026-11-14 review: how often a game stops the player with something to read or
// answer (cards, papers on the desk, informant reports) and how many notes and news lines pass by.
// Run from the repo:  npx tsx tools/kimchi-sweep/interrupts.ts [games] [difficulty]
import { playBotWatching } from '../bot';
import type { Difficulty } from '../../src/sim/types';
import { stopsFor } from '../../src/game/notify';

const games = Number(process.argv[2] ?? 4);
const d = Number(process.argv[3] ?? 1) as Difficulty;
const DAYS_PER_SECOND = { 1: 1.5, 2: 4, 3: 10 };

interface Tally {
  /** Moments that still stop the clock, and the ones that now go to the notes. */
  stopMoments: number;
  noteMoments: number;
  cards: number;
  moments: Record<string, number>;
  events: number;
  unlocks: number;
  docs: number;
  reports: number;
  toasts: number;
  news: number;
  days: number;
  stops: number[];
}

const all: Tally[] = [];
for (let g = 0; g < games; g++) {
  const t: Tally = { stopMoments: 0, noteMoments: 0, cards: 0, moments: {}, events: 0, unlocks: 0, docs: 0, reports: 0, toasts: 0, news: 0, days: 0, stops: [] };
  const seenDocs = new Set<number>();
  let reportsBefore = 0;
  const s = playBotWatching({ seed: 4100 + g * 31, difficulty: d, origin: { roots: 0, money: 0, plan: 0 } }, 360 * 8, (x) => {
    let stop = false;
    for (const ev of x.feed) {
      if (ev.t === 'moment') {
        t.moments[ev.id] = (t.moments[ev.id] ?? 0) + 1;
        // Since the notes (2026-11-15) only some moments stop the clock; reports and news cards never do.
        if (stopsFor(ev.id)) {
          t.stopMoments++;
          stop = true;
        } else t.noteMoments++;
      } else if (ev.t === 'event') {
        t.events++;
      } else if (ev.t === 'unlock') {
        t.unlocks++;
        stop = true;
      } else if (ev.t === 'toast') t.toasts++;
      else if (ev.t === 'news') t.news++;
    }
    for (const doc of x.desk)
      if (!seenDocs.has(doc.id)) {
        seenDocs.add(doc.id);
        t.docs++;
        stop = true;
      }
    if (x.reportQueue.length > reportsBefore) t.reports += x.reportQueue.length - reportsBefore;
    reportsBefore = 0;
    if (stop) t.stops.push(x.day);
  });
  t.days = s.day;
  all.push(t);
}

const avg = (f: (t: Tally) => number) => all.reduce((a, t) => a + f(t), 0) / all.length;
const momentTotal = (t: Tally) => Object.values(t.moments).reduce((a, b) => a + b, 0);
const years = avg((t) => t.days / 360);
console.log(`난이도 ${d}, ${games}판, 한 판 평균 ${years.toFixed(1)}년`);
console.log(`멈추는 일 한 판 평균: 큰 순간 카드 ${avg((t) => t.stopMoments).toFixed(1)}, 부서 열림 ${avg((t) => t.unlocks).toFixed(0)}, 결재 서류 ${avg((t) => t.docs).toFixed(0)}`);
console.log(`알림으로 간 것 한 판 평균: 큰 순간 ${avg((t) => t.noteMoments).toFixed(0)}, 호재·악재 ${avg((t) => t.events).toFixed(0)}, 조사 보고서 ${avg((t) => t.reports).toFixed(0)} (모두 ${avg(momentTotal).toFixed(0)}개의 큰 순간 중)`);
console.log(`멈춘 날 한 판 평균 ${avg((t) => t.stops.length).toFixed(0)}일 → 게임 속 ${(avg((t) => t.days) / avg((t) => t.stops.length)).toFixed(1)}일마다 한 번`);
const gap = avg((t) => t.days) / avg((t) => t.stops.length);
for (const v of [1, 2, 3] as const) console.log(`  ${v}배속이면 실제 ${(gap / DAYS_PER_SECOND[v]).toFixed(1)}초마다 창이 떠요`);
console.log(`알림 ${avg((t) => t.toasts).toFixed(0)}개, 뉴스 ${avg((t) => t.news).toFixed(0)}줄 (게임 속 ${(avg((t) => t.days) / avg((t) => t.toasts)).toFixed(1)}일마다 알림)`);
const ids: Record<string, number> = {};
for (const t of all) for (const [k, v] of Object.entries(t.moments)) ids[k] = (ids[k] ?? 0) + v / all.length;
console.log('큰 순간 종류별:', Object.entries(ids).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', '));
// The busiest stretch: the most stops in any 90 days.
const busiest = Math.max(...all.map((t) => Math.max(...t.stops.map((day) => t.stops.filter((x) => x >= day && x < day + 90).length))));
console.log(`가장 바쁜 90일: 창 ${busiest}번`);
