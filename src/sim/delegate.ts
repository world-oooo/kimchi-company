// What the chief executive leaves to the executives. Routine work an executive may sign alone, inside a
// monthly budget: reports, shelves, listings, advertising, prices, stock and production plans, a new line
// in a plant, a skill, an importer deal. Three things always come to the desk first, whatever the budget:
//   - what only the chief executive decides: a new plant or laboratory, a subsidiary, a big contract, a
//     campaign, money and shares;
//   - a change to what was already promised to the shops (기존 납기 변경): less stock or output behind
//     orders taken, a product or a chain dropped, the shared kimchi moved from one market to another;
//   - more than the month's budget has left (예산 초과), or more than the cash at hand.
// The rest is signed at once and written in the log, and the notes beside the map gather it.
import { COUNTRIES } from '../data/world';
import { SKILL } from '../data/skills';
import { sign } from './proposals';
import type { DelegationState, ExecRole, GameAction, GameState, Proposal } from './types';

/** Monthly budgets the chief executive can pick, 억. */
export const DELEGATE_BUDGETS = [1, 5, 20, 100] as const;
/** Entries kept in the log. */
const LOG_KEEP = 30;

export type SealCode = 'ceo' | 'schedule' | 'budget';

export interface Seal {
  code: SealCode;
  /** Why it waits for the chief executive, in a line for the paper. */
  text: string;
}

const won = (v: number) => (v >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${v >= 100 ? Math.round(v).toLocaleString('ko-KR') : v.toFixed(1).replace(/\.0$/, '')}억`);

/** Only the chief executive signs these, whatever the budget. */
function ceoOnly(a: GameAction): string | null {
  switch (a.type) {
    case 'build':
      return a.kind === 'factory' ? '새 공장은 대표가 정해요' : '새 연구소는 대표가 정해요';
    case 'enter':
      return a.mode === 'importer' ? null : '법인 설립은 대표가 정해요';
    case 'campaign':
      return '세계 캠페인은 큰 계약이라 대표가 정해요';
    case 'regionalHq':
      return '지역본부 설치는 대표가 정해요';
    case 'regionDeal':
      return '권역 총판은 여러 나라를 한 번에 여는 큰 계약이라 대표가 정해요';
    case 'contract':
      return '계약재배는 1년 치 큰 계약이라 대표가 정해요';
    case 'skill':
      return (SKILL[a.id]?.fee ?? 0) > 0 ? '유명인 계약은 대표가 정해요' : null;
    case 'borrow':
    case 'repay':
    case 'bond':
    case 'ipo':
    case 'kospi':
    case 'rights':
    case 'buyback':
    case 'payout':
    case 'hedge':
    case 'royalty':
      return '돈과 주식은 대표가 정해요';
    case 'informant':
    case 'lineup':
    case 'channel':
    case 'ad':
    case 'tier':
    case 'target':
    case 'output':
    case 'expand':
    case 'expandAll':
      return null;
    default:
      return '대표가 정해요';
  }
}

/** Does the draft change what was already promised to the shops? Says how, or null. */
function changesPromise(s: GameState, a: GameAction): string | null {
  switch (a.type) {
    case 'target':
      return a.days < s.ops.target ? `재고 목표를 ${s.ops.target}일에서 ${a.days}일로 줄이면 받은 주문을 대기 빠듯해져요` : null;
    case 'output': {
      const site = s.sites.find((x) => x.kind === 'factory' && x.country === a.country);
      if (!site) return null;
      const now = site.plan === 'auto' ? 1 : site.plan;
      const next = a.plan === 'auto' ? 1 : a.plan;
      return next < now ? `${COUNTRIES[a.country].name} 공장 생산을 줄이면 이 공장이 대던 주문이 밀려요` : null;
    }
    case 'lineup':
      return s.countries[a.country]?.lineup.includes(a.kimchi) ? `${COUNTRIES[a.country].name} 매대에서 내리면 매장과 한 납품 약속이 바뀌어요` : null;
    case 'channel':
      return s.countries[a.country]?.channels.includes(a.channel) ? `${COUNTRIES[a.country].name} 매장에서 빠지면 납품 약속이 바뀌어요` : null;
    case 'priority':
      return `${COUNTRIES[a.country].name}에 먼저 보내면 다른 나라로 갈 물량이 줄어요`;
    default:
      return null;
  }
}

/** What a draft takes out of the month's budget: its price, or for advertising the monthly rise. */
export function delegatedCost(s: GameState, p: Proposal): number {
  if (p.action.type === 'ad') return Math.max(0, p.action.amount - (s.countries[p.action.country]?.ad ?? 0));
  return Math.max(0, p.cost);
}

export const budgetOf = (s: GameState, role: ExecRole): number | undefined => s.delegation?.budget[role];
export const spentOf = (s: GameState, role: ExecRole): number => s.delegation?.spent[role] ?? 0;

/** Why a draft has to wait for the chief executive, or null when its executive may sign it alone.
 *  A seat with no budget signs nothing alone: that is not a reason, only the plain way. */
export function sealOf(s: GameState, p: Proposal): Seal | null {
  const only = ceoOnly(p.action);
  if (only) return { code: 'ceo', text: only };
  const promise = changesPromise(s, p.action);
  if (promise) return { code: 'schedule', text: `기존 납기 변경: ${promise}` };
  const budget = budgetOf(s, p.role);
  if (budget === undefined) return null;
  const cost = delegatedCost(s, p);
  const left = Math.max(0, budget - spentOf(s, p.role));
  if (cost > left + 1e-9) return { code: 'budget', text: `예산 초과: 이번 달 위임 예산이 ${won(left)} 남았는데 ${won(cost)}이 들어요` };
  if (p.cost > s.cash) return { code: 'budget', text: '예산 초과: 현금이 모자라 은행에서 빌려야 해요' };
  return null;
}

/** May this draft be signed by its executive alone right now? */
export const delegable = (s: GameState, p: Proposal) => budgetOf(s, p.role) !== undefined && !sealOf(s, p);

/** Sets an executive's monthly budget for signing alone; 0 takes it back. */
export function setDelegation(s: GameState, role: ExecRole, budget: number): boolean {
  if (!(budget === 0 || (DELEGATE_BUDGETS as readonly number[]).includes(budget))) return false;
  const d: DelegationState = (s.delegation ??= { budget: {}, spent: {}, log: [] });
  if (budget === 0) delete d.budget[role];
  else d.budget[role] = budget;
  return true;
}

/** Daily, after the executives have drafted: what they may sign alone is signed. */
export function stepDelegation(s: GameState, run: (a: GameAction) => boolean) {
  const d = s.delegation;
  if (!d || !s.inbox.length) return;
  for (const p of [...s.inbox]) {
    if (!delegable(s, p)) continue;
    const cost = delegatedCost(s, p);
    if (!sign(s, p.id, run, true)) continue;
    d.spent[p.role] = (d.spent[p.role] ?? 0) + cost;
    d.log.push({ day: s.day, role: p.role, title: p.title, cost });
    if (d.log.length > LOG_KEEP) d.log.splice(0, d.log.length - LOG_KEEP);
    s.feed.push({ t: 'delegated', role: p.role, title: p.title, cost });
  }
}

/** Month end: every budget starts again. */
export function resetDelegation(s: GameState) {
  if (s.delegation) s.delegation.spent = {};
}
