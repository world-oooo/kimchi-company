// What came with the fixes from the 2026-11-15 review: saves that survive, the tutorial's pacing and
// goals, the papers' odds, why a game was lost, the starting conditions and 아주 매운맛.
import { describe, expect, it } from 'vitest';
import { countryIndex } from '../src/data/world';
import { GLOSSARY, TERM_RE, termOf } from '../src/data/glossary';
import { dailyFor } from '../src/game/daily';
import { migrateSave, summaryOf } from '../src/game/saves';
import { EQUITY, GOAL } from '../src/sim/constants';
import { DOCS, pushDoc } from '../src/sim/desk';
import { checkBooks } from '../src/sim/finance';
import { currentGoals, GOALS, stepGoals } from '../src/sim/goals';
import { newGame } from '../src/sim/init';
import { postmortem } from '../src/sim/postmortem';
import { SCENARIOS } from '../src/sim/scenarios';
import { applyAction, stepDay } from '../src/sim/step';
import { FEATURES } from '../src/sim/unlock';
import type { GameState } from '../src/sim/types';

const KOR = countryIndex.get('KOR')!;
const JPN = countryIndex.get('JPN')!;
const start = (over: Partial<Parameters<typeof newGame>[0]> = {}): GameState => newGame({ name: '테스트', startCountry: KOR, seed: 42, ...over });
const run = (s: GameState, days: number) => {
  for (let i = 0; i < days && s.status === 'playing'; i++) {
    stepDay(s);
    s.feed.length = 0;
    s.reportQueue.length = 0;
  }
};

describe('saves', () => {
  it('fills in what an older save does not have, and changes nothing that is there', () => {
    const s = start({ tutorial: true });
    run(s, 40);
    const old = JSON.parse(JSON.stringify({ ...s, feed: [] }));
    delete old.goals;
    delete old.scenario;
    delete old.finance.hedged;
    delete old.countries[5].brand;
    old.cash = 123.4;
    const g = migrateSave(old);
    expect(g.goals).toEqual([]);
    expect(g.scenario).toBe('classic');
    expect(g.finance.hedged).toBe(false);
    expect(typeof g.countries[5].brand).toBe('number');
    expect(g.cash).toBe(123.4);
    expect(g.day).toBe(s.day);
    expect(g.feed).toEqual([]);
  });
  it('refuses what is not a save of this format, so it is shelved rather than half loaded', () => {
    expect(() => migrateSave({ version: 4, name: 'x', countries: [] })).toThrow();
    expect(() => migrateSave('nonsense')).toThrow();
    expect(() => migrateSave(null)).toThrow();
    expect(summaryOf('{"version":5,"name":"a","day":3')).toBeNull();
    expect(summaryOf(JSON.stringify({ version: 5, name: '김치', day: 12 }))).toEqual({ name: '김치', day: 12 });
  });
});

describe('the first months', () => {
  it('opens few departments for someone who does nothing, and the rest on what the player does', () => {
    const s = start({ tutorial: true });
    run(s, 140);
    const open = FEATURES.filter((f) => s.unlocked[f.id] !== undefined).map((f) => f.id);
    // Skills on the first day, overseas business as a safety net; nothing done, so nothing else yet.
    expect(open.length).toBeLessThanOrEqual(3);
    expect(open).toContain('skills');
    const gaps = Object.values(s.unlocked)
      .map(Number)
      .sort((a, b) => a - b);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i] - gaps[i - 1]).toBeGreaterThanOrEqual(12);
  });
  it('opens sales as soon as the first export starts', () => {
    const s = start({ tutorial: true });
    s.cash += 200;
    s.finance.capital += 200;
    run(s, 61);
    expect(applyAction(s, { type: 'enter', country: JPN, mode: 'importer' })).toBe(true);
    run(s, 20);
    expect(s.unlocked.sales).toBeDefined();
    expect(s.unlocked.sales!).toBeLessThan(150);
  });
  it('rests about a year after a term sheet is turned down', () => {
    const s = start();
    run(s, 10);
    const doc = pushDoc(s, 'termsheet', { round: 'A', investor: '테스트벤처스', amount: 30, pre: 200, seat: 0, haggled: 0 });
    const options = DOCS.termsheet.options(s, doc);
    const no = options.findIndex((o) => o.label === '거절한다');
    expect(applyAction(s, { type: 'answer', id: doc.id, choice: no })).toBe(true);
    expect(s.equity.nextOffer - s.day).toBe(EQUITY.declineWait);
    expect(EQUITY.declineWait).toBeGreaterThanOrEqual(300);
  });
  it('shows two goals at a time while the tutorial runs, and pays a finished one once', () => {
    const s = start({ tutorial: true });
    expect(currentGoals(s).map((g) => g.id)).toEqual(['coins', 'skill']);
    s.rpFrom.coins = 1;
    const rp = s.rp;
    stepGoals(s);
    expect(s.goals).toContain('coins');
    expect(s.rp).toBeGreaterThan(rp);
    const after = s.rp;
    stepGoals(s);
    expect(s.rp).toBe(after);
    expect(currentGoals(s).map((g) => g.id)).toEqual(['skill', 'informant']);
    expect(currentGoals(start({ tutorial: false }))).toEqual([]);
    expect(new Set(GOALS.map((g) => g.id)).size).toBe(GOALS.length);
  });
});

describe('papers and words', () => {
  it('puts a number on every gamble whose odds are fixed', () => {
    const s = start();
    const wage = pushDoc(s, 'wage', { demand: 6 });
    const odds = DOCS.wage.options(s, wage).map((o) => o.odds?.p ?? 0);
    expect(odds).toEqual([0, 0.4, 0.7]);
    const sheet = pushDoc(s, 'termsheet', { round: 'A', investor: 'x', amount: 30, pre: 200, seat: 0, haggled: 0 });
    const haggle = DOCS.termsheet.options(s, sheet)[1];
    expect(haggle.odds?.good).toBe(true);
    expect(haggle.odds!.p).toBeGreaterThan(0.2);
    expect(haggle.odds!.p).toBeLessThan(1);
  });
  it('finds the business words in a sentence, longest first', () => {
    const parts = '임시주주총회에서 자본잠식과 컨센서스를 봐요'.split(TERM_RE);
    const found = parts.filter((_, i) => i % 2).map((w) => termOf(w)?.word);
    expect(found).toEqual(['임시주주총회', '자본잠식', '컨센서스']);
    expect(new Set(GLOSSARY.map((t) => t.word)).size).toBe(GLOSSARY.length);
  });
});

describe('the end', () => {
  it('says why a company went bankrupt, with something to try next time', () => {
    const s = start();
    run(s, 200);
    s.cash = -9000;
    s.finance.brokeDays = 999;
    run(s, 5);
    expect(s.status).toBe('ended');
    expect(s.end?.reason).toBe('bankrupt');
    const p = postmortem(s);
    expect(p.facts.length).toBeGreaterThan(0);
    expect(p.advice.length).toBeGreaterThan(0);
    expect(p.facts[0]).toContain('신용한도');
  });
  it('has nothing to explain after a win', () => {
    const s = start();
    s.status = 'ended';
    s.end = { won: true, reason: 'goal', day: 900, stars: 3, score: 10 };
    expect(postmortem(s)).toEqual({ facts: [], advice: [] });
  });
  it('gives 아주 매운맛 a deadline: the board replaces a chief executive who is not there in time', () => {
    const s = start({ difficulty: 3 });
    s.day = GOAL.veryHotDays - 2;
    s.day -= s.day % 30;
    run(s, 40);
    expect(s.status).toBe('ended');
    expect(s.end?.reason).toBe('deadline');
    expect(postmortem(s).advice.length).toBeGreaterThan(0);
    const plain = start({ difficulty: 2 });
    plain.day = GOAL.veryHotDays - 2;
    plain.day -= plain.day % 30;
    run(plain, 40);
    expect(plain.end?.reason).not.toBe('deadline');
  });
});

describe('starting conditions', () => {
  it('starts with less money when it is tight, and the books balance in every one', () => {
    const classic = start({ scenario: 'classic' });
    const tight = start({ scenario: 'tight' });
    expect(classic.cash - tight.cash).toBeCloseTo(-SCENARIOS.find((x) => x.id === 'tight')!.cash, 5);
    for (const x of SCENARIOS) {
      const s = start({ scenario: x.id });
      run(s, 60);
      expect(checkBooks(s), x.id).toBeLessThan(0.01);
    }
  });
  it('starts the Japanese bridgehead with an importer and a report in Japan', () => {
    const s = start({ scenario: 'bridgehead' });
    expect(s.countries[JPN].mode).toBe('importer');
    expect(s.countries[JPN].intel?.level).toBe(2);
    expect(s.scenario).toBe('bridgehead');
  });
  it('gives everyone the same challenge on the same day, and a different one the next day', () => {
    expect(dailyFor('2026-11-15')).toEqual(dailyFor('2026-11-15'));
    expect(dailyFor('2026-11-15').seed).not.toBe(dailyFor('2026-11-16').seed);
    const days = Array.from({ length: 40 }, (_, i) => dailyFor(`2026-12-${String(i + 1).padStart(2, '0')}`).scenario);
    expect(new Set(days).size).toBeGreaterThan(1);
  });
});
