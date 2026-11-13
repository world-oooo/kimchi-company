// The people: six executive seats filled from headhunters' lists, and a workforce whose size comes
// from the business itself. Pay, morale and the union move with how the company treats them.
import { EXEC_FACES, FACES, FEMALE, FOREIGN, MALE, ROLES, SURNAMES, type Face } from '../data/people';
import { COUNTRIES } from '../data/world';
import { EXEC_EFFECT, PEOPLE, YEAR } from './constants';
import { execOf, relief, skillOf, traitOf } from './effects';
import { pay, raiseEquity } from './finance';
import { income, MARKETS } from './market';
import { pushNews } from './news';
import { chance, pick, random, range } from './rng';
import { pushDoc } from './desk';
import type { Candidate, ExecRole, GameState, Headcount, TraitId } from './types';

export { execOf, skillOf, traitOf };

export const EXEC_ROLES: ExecRole[] = ['global', 'sales', 'marketing', 'ops', 'rnd', 'finance'];
const TRAIT_IDS: TraitId[] = ['bold', 'careful', 'networker', 'analyst', 'frugal', 'star'];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** What an executive of this skill is paid on the market, 억 a year. */
export const marketSalary = (skill: number) => PEOPLE.salaryLow + (PEOPLE.salaryHigh - PEOPLE.salaryLow) * Math.pow(skill, 1.5);

/** A name that fits the face, and that nobody at the company already has. */
export function personName(s: GameState, face: Face): string {
  const taken = new Set([...s.people.execs.map((e) => e.name), ...s.people.candidates.map((c) => c.name), ...s.equity.board.map((d) => d.name)]);
  let name = '';
  for (let i = 0; i < 6; i++) {
    if (face.origin === 'kr') name = pick(s, SURNAMES) + pick(s, face.female ? FEMALE : MALE);
    else {
      const pool = FOREIGN[face.origin];
      name = pick(s, face.female ? pool.female : pool.male);
    }
    if (!taken.has(name)) break;
  }
  return name;
}

/** 0 for a small private company, 1 for a big listed one. Good people want to join a known name. */
export function prestige(s: GameState): number {
  const value = (s.equity.price * s.equity.shares) / 10000;
  return clamp(Math.log10(Math.max(1, value / 100)) / 2.3 + (s.equity.listing !== 'private' ? 0.1 : 0), 0, 1);
}

function makeCandidate(s: GameState, role: ExecRole): Candidate {
  const used = new Set([...s.people.execs.map((e) => e.face), ...s.people.candidates.map((c) => c.face)]);
  const free = EXEC_FACES.filter((f) => !used.has(f));
  const face = pick(s, free.length ? free : EXEC_FACES);
  const meta = FACES[face];
  const p = prestige(s);
  const skill = clamp(0.18 + random(s) * 0.42 + p * 0.3 + (random(s) < 0.12 ? 0.15 : 0) + (s.done.headhunt ? 0.08 : 0), 0.1, 0.97);
  const trait = pick(s, TRAIT_IDS);
  const salary = Math.round(marketSalary(skill) * (trait === 'star' ? 1.4 : 1) * range(s, 0.9, 1.1) * 10) / 10;
  return {
    id: s.nextId++,
    role,
    name: personName(s, meta),
    face,
    age: meta.age + Math.floor(random(s) * 3) - 1,
    skill,
    trait,
    salary,
    career: pick(s, ROLES[role].careers),
    picky: clamp((skill - 0.55 - p * 0.45) * 1.6, 0, 0.85),
  };
}

export function rollCandidates(s: GameState, role: ExecRole) {
  s.people.candidates = s.people.candidates.filter((c) => c.role !== role);
  for (let i = 0; i < PEOPLE.candidates; i++) s.people.candidates.push(makeCandidate(s, role));
}

/** A company that scouts for itself pays the headhunters half. */
export const hireFee = (s: GameState, salary: number) => salary * PEOPLE.headhunterFee * (s.done.headhunt ? 0.5 : 1);
export const scoutCost = (s: GameState) => PEOPLE.scoutCost * (s.done.headhunt ? 0.5 : 1);

export function canHire(s: GameState, id: number): boolean {
  const c = s.people.candidates.find((x) => x.id === id);
  return !!c && !execOf(s, c.role) && hireFee(s, c.salary) <= s.cash && s.status === 'playing';
}

/** Makes an offer. A candidate may still say no; then nothing is paid and the name leaves the list. */
export function hire(s: GameState, id: number): boolean {
  if (!canHire(s, id)) return false;
  const c = s.people.candidates.find((x) => x.id === id)!;
  s.people.candidates = s.people.candidates.filter((x) => x.id !== id);
  if (chance(s, c.picky)) {
    s.feed.push({ t: 'toast', text: `${c.name} 후보가 제안을 거절했어요. 회사가 더 크면 마음이 바뀔지도 몰라요`, tone: 'bad' });
    return true;
  }
  pay(s, 'overhead', hireFee(s, c.salary));
  s.people.execs.push({ ...c, since: s.day, morale: 0.7, options: 0, strike: 0 });
  if (c.trait === 'star') s.equity.sentiment += 0.03;
  pushNews(s, `${s.name}, ${c.career} ${c.name} ${ROLES[c.role].name} 영입`, c.trait === 'star' ? 1 : 0);
  return true;
}

export function fire(s: GameState, role: ExecRole): boolean {
  const e = execOf(s, role);
  if (!e) return false;
  pay(s, 'officePay', e.salary * PEOPLE.severance);
  s.people.execs = s.people.execs.filter((x) => x !== e);
  for (const x of s.people.execs) x.morale = Math.max(0, x.morale - 0.05);
  pushNews(s, `${s.name} ${ROLES[role].name} ${e.name} 퇴임`, 0);
  return true;
}

export function scout(s: GameState, role: ExecRole): boolean {
  if (scoutCost(s) > s.cash || s.status !== 'playing') return false;
  pay(s, 'overhead', scoutCost(s));
  rollCandidates(s, role);
  return true;
}

/** Stock options keep a good executive. They dilute everyone when exercised two years later. */
export function grantOptions(s: GameState, role: ExecRole): boolean {
  const e = execOf(s, role);
  if (!e || e.options > 0 || s.status !== 'playing') return false;
  e.options = s.equity.shares * PEOPLE.optionGrant;
  e.strike = s.equity.price;
  e.optionDay = s.day;
  e.morale = Math.min(1, e.morale + 0.25);
  return true;
}

export function setWage(s: GameState, level: number): boolean {
  if (!PEOPLE.wages.includes(level)) return false;
  s.people.wage = level;
  return true;
}

// ---------------------------------------------------------------------------------------------
// The workforce
// ---------------------------------------------------------------------------------------------
/** 억 a year for one factory worker here, before the company's own wage level. */
export const workerWage = (k: number) => PEOPLE.workerLow + (PEOPLE.workerHigh - PEOPLE.workerLow) * income(k);
export const officeWage = (k: number) => workerWage(k) * PEOPLE.office;

/** Office staff in a country's sales company. */
export function salesStaff(s: GameState, k: number): number {
  const c = s.countries[k];
  if (k === s.startCountry) return PEOPLE.salesHome + PEOPLE.salesChannel * c.channels.length;
  if (c.mode === 'branch' || c.mode === 'jv') return PEOPLE.salesBranch + PEOPLE.salesChannel * c.channels.length;
  return 0;
}

/** Yearly cost of a country's local sales staff to us (a joint venture partner pays half). */
export function salesPay(s: GameState, k: number): number {
  const c = s.countries[k];
  const share = c.mode === 'jv' ? 0.5 : 1;
  return salesStaff(s, k) * officeWage(k) * share * s.people.wage;
}

export function headcount(s: GameState): Headcount {
  const p = s.people;
  const level = p.wage * p.raise;
  let factory = 0;
  let factoryPay = 0;
  const hands = (s.done.automation ? PEOPLE.automation : 1) * relief(s, 'ops', EXEC_EFFECT.crew);
  for (const site of s.sites) {
    if (site.kind !== 'factory' || site.readyOn > s.day) continue;
    const tons = Math.max(site.cap * PEOPLE.minCrew, Math.min(site.cap, site.flow / 1000));
    const n = Math.round(tons * PEOPLE.workersPerTon * hands);
    factory += n;
    factoryPay += n * workerWage(site.country) * level;
  }
  const home = s.startCountry;
  let sales = 0;
  let officePay = 0;
  for (let k = 0; k < s.countries.length; k++) {
    const n = salesStaff(s, k);
    if (n > 0) {
      sales += n;
      officePay += salesPay(s, k);
    } else if (s.countries[k].mode === 'importer' || s.countries[k].mode === 'license') {
      sales += PEOPLE.salesAgent;
      officePay += PEOPLE.salesAgent * officeWage(home) * p.wage;
    }
  }
  let rnd = 0;
  for (const site of s.sites) {
    if (site.kind !== 'lab' || site.readyOn > s.day) continue;
    rnd += PEOPLE.rndPerLab;
    officePay += PEOPLE.rndPerLab * officeWage(site.country) * PEOPLE.researcher * p.wage;
  }
  const global = PEOPLE.globalBase + PEOPLE.globalPerTeam * s.teams;
  officePay += global * officeWage(home) * p.wage;
  const before = factory + sales + rnd + global;
  const admin = PEOPLE.adminBase + Math.floor(before / PEOPLE.adminPer) + (s.equity.listing !== 'private' ? PEOPLE.listedAdmin : 0);
  officePay += admin * officeWage(home) * p.wage;
  for (const e of p.execs) officePay += e.salary;
  return { factory, sales, rnd, admin, global, total: before + admin + p.execs.length, factoryPay, officePay };
}

/** A day of wages. Sales staff abroad are charged to their country's books for tax. */
export function stepPayroll(s: GameState) {
  const h = headcount(s);
  pay(s, 'factoryPay', h.factoryPay / YEAR);
  pay(s, 'officePay', h.officePay / YEAR);
  for (let k = 0; k < s.countries.length; k++) {
    if (k === s.startCountry) continue;
    const c = s.countries[k];
    if (c.mode === 'branch' || c.mode === 'jv') c.now.profit -= salesPay(s, k) / YEAR;
  }
}

/** Bonuses when the year's plan was met. */
export function payBonus(s: GameState): number {
  let total = 0;
  for (const e of s.people.execs) {
    total += e.salary * PEOPLE.bonus;
    e.morale = Math.min(1, e.morale + 0.1);
  }
  if (total > 0) pay(s, 'officePay', total);
  return total;
}

// ---------------------------------------------------------------------------------------------
// Month by month
// ---------------------------------------------------------------------------------------------
export function stepPeople(s: GameState) {
  const p = s.people;
  if (s.day >= p.refresh) {
    for (const role of EXEC_ROLES) rollCandidates(s, role);
    p.refresh = s.day + PEOPLE.refreshDays;
  }
  if (s.day % 30 !== 0) return;

  // Morale: pay against the market, how hard the lines run, and whether the company is doing well.
  const h = headcount(s);
  const ledgers = s.finance.ledgers;
  const now = ledgers.slice(-3).reduce((a, l) => a + l.revenue, 0);
  const then = ledgers.slice(-15, -12).reduce((a, l) => a + l.revenue, 0);
  const growth = then > 0 ? now / then - 1 : 0;
  let busy = 0;
  let caps = 0;
  for (const site of s.sites) {
    if (site.kind !== 'factory' || site.readyOn > s.day) continue;
    busy += site.flow / 1000;
    caps += site.cap;
  }
  const strain = caps > 0 && busy / caps > 0.95 ? 0.1 : 0;
  const target = 0.55 + 1.2 * (p.wage * p.raise - 1) + (growth > 0.05 ? 0.05 : growth < -0.05 ? -0.08 : 0) - strain - (p.strikeUntil > s.day - 60 ? 0.05 : 0);
  p.morale += (Math.max(0.05, Math.min(0.95, target)) - p.morale) * 0.25;

  // Executives weigh their pay, their options and how the board treats the company.
  for (const e of p.execs) {
    const t = 0.6 + (e.salary / marketSalary(e.skill) - 1) * 0.8 + (e.options > 0 ? 0.1 : 0) + (s.equity.confidence - 50) / 250;
    e.morale += (Math.max(0, Math.min(1, t)) - e.morale) * 0.2;
    // Options vest after two years and are exercised when they are worth something.
    if (e.options > 0 && e.optionDay !== undefined && s.day - e.optionDay >= YEAR * 2 && s.equity.price > e.strike) {
      s.equity.shares += e.options;
      raiseEquity(s, (e.options * e.strike) / 10000);
      e.options = 0;
    }
  }

  // A rival tries to hire one of ours away now and then.
  if (!s.desk.some((d) => d.kind === 'poach') && s.rivals.some((r) => !r.acquired)) {
    for (const e of p.execs) {
      const chanceOf = PEOPLE.poach * e.skill * (1.3 - e.morale) * 2 * (s.done.security ? 0.4 : 1);
      if (chance(s, chanceOf)) {
        const rivals = s.rivals.filter((r) => !r.acquired);
        const r = rivals.reduce((a, b) => (b.value > a.value ? b : a));
        pushDoc(s, 'poach', { role: e.role, rival: s.rivals.indexOf(r) });
        break;
      }
    }
  }

  // Past a certain size the workers organise.
  if (!p.union && h.total >= PEOPLE.unionAt && chance(s, PEOPLE.unionChance * (1.4 - p.morale))) {
    p.union = true;
    pushNews(s, `${s.name} ${COUNTRIES[s.startCountry].name} 공장 노동조합 결성`, 1);
    s.feed.push({ t: 'moment', id: 'union' });
  }
  // Wage talks every spring once there is a union.
  const year = Math.floor(s.day / YEAR);
  if (p.union && s.day % YEAR >= 90 && s.day % YEAR < 120 && p.talksYear < year && !s.desk.some((d) => d.kind === 'wage')) {
    p.talksYear = year;
    const y = ledgers.slice(-12);
    const rev = y.reduce((a, l) => a + l.revenue, 0);
    const margin = rev > 0 ? y.reduce((a, l) => a + l.net, 0) / rev : 0;
    const demand = Math.round((3 + 30 * Math.max(0, Math.min(0.12, margin)) + (1 - p.morale) * 4 + random(s) * 1.5) * 10) / 10;
    pushDoc(s, 'wage', { demand });
  }
  if (p.strikeUntil === s.day) pushNews(s, `${s.name} 파업 종료. 생산 재개`, 1);
}

export function strike(s: GameState, days: number) {
  s.people.strikeUntil = s.day + days;
  s.people.morale = Math.max(0, s.people.morale - 0.1);
  s.equity.sentiment -= 0.03;
  pushNews(s, `${s.name} ${COUNTRIES[s.startCountry].name} 공장 노조 파업. ${days}일간 생산 중단`, 2);
  s.feed.push({ t: 'moment', id: 'strike', data: { days } });
}

/** Where a role's region of work is, for proposals that pick a market. */
export const regionOf = (k: number) => MARKETS[k].region;
