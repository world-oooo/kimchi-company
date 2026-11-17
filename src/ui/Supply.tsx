// Shortages on screen: what each cause means in words and numbers, the answers that fit it, and what
// the last answer did. Used by the production room's 품절 점검, the market card and the notes.
import { COUNTRIES } from '../data/world';
import { useStore } from '../game/store';
import { STORE } from '../sim/constants';
import { canBuild, canExpand, expandCost, expandDays, expandStep, managed, siteCost } from '../sim/ops';
import { readyFactories, stockDays, utilization } from '../sim/production';
import { fixFits } from '../sim/supply';
import type { FixKind, GameAction, GameState, ShortCause, Shortage } from '../sim/types';
import { eok, josa, percent } from './util';

export const CAUSE_NAME: Record<ShortCause, string> = { capacity: '생산능력', stock: '재고', shipping: '출하' };
export const FIX_NAME: Record<FixKind, string> = { expand: '증설', build: '공장 건설', plan: '생산 계획 조정', target: '재고 목표 조정', tier: '가격 조정', priority: '먼저 보내기', topUp: '다른 공장에서 채우기' };
const TIER = ['저가', '표준', '프리미엄'];

const tons = (kg: number) => `${(kg / 1000).toFixed(kg < 10000 ? 1 : 0)}톤`;
const plantOf = (game: GameState, k: number) => game.sites.find((x) => x.kind === 'factory' && x.country === k);

/** Why the shelf is short, in one line with the numbers that show it. */
export function causeLine(game: GameState, x: Shortage): string {
  const name = COUNTRIES[x.country].name;
  const plant = x.plant >= 0 ? COUNTRIES[x.plant].name : '';
  const site = x.plant >= 0 ? plantOf(game, x.plant) : undefined;
  switch (`${x.cause}/${x.why}`) {
    case 'capacity/local':
      return `${plant} 공장이 하루 ${site?.cap ?? 0}톤을 다 만들어도 ${name} 주문을 못 따라가요`;
    case 'capacity/pool': {
      const plants = readyFactories(game);
      const cap = plants.reduce((a, p) => a + p.cap * 1000, 0);
      const made = plants.reduce((a, p) => a + p.made, 0);
      return `${josa(name, '으로', '로')} 보내는 공장들이 꽉 찼어요 (가동률 ${percent(cap ? made / cap : 0)})`;
    }
    case 'capacity/strike':
      return `본사 공장이 파업으로 멈췄어요 (${Math.max(0, game.people.strikeUntil - game.day)}일 남음)`;
    case 'capacity/none':
      return '돌아가는 공장이 없어요';
    case 'stock/plan':
      return `${plant} 공장 생산 계획이 ${percent(typeof site?.plan === 'number' ? site.plan : 1)}로 묶여 있어요. 라인은 남아요`;
    case 'stock/target':
      return `공장 라인은 남는데 냉장 창고가 비었어요. 재고 목표 ${game.ops.target}일이 이 주문엔 빠듯해요`;
    case 'shipping/ban':
      return `통관이 막혀 김치가 들어가지 못해요 (${Math.max(0, game.countries[x.country].banUntil - game.day)}일 남음)`;
    case 'shipping/route':
      return `${josa(name, '은', '는')} 자기 공장 김치만 받아요. 다른 공장엔 남는 김치와 라인이 있어요`;
    default:
      return '';
  }
}

/** The numbers behind the diagnosis: the plant's line, its store, and what the shelf misses. */
export function evidence(game: GameState, x: Shortage): string {
  const out: string[] = [];
  const site = x.plant >= 0 ? plantOf(game, x.plant) : undefined;
  if (site && site.readyOn <= game.day) out.push(`${COUNTRIES[site.country].name} 공장 가동률 ${percent(utilization(site))} · 오늘 ${tons(site.made)} / 능력 ${site.cap}톤 · 재고 ${stockDays(game, site).toFixed(1)}일치`);
  out.push(`못 채운 주문 하루 ${tons(x.gap)}`);
  return out.join(' · ');
}

export interface Remedy {
  key: string;
  label: string;
  sub: string;
  action: GameAction | null;
  disabled?: boolean;
}

/** The answers that fit the cause, best first. A button for each; a line where there is only waiting. */
export function remedies(game: GameState, x: Shortage): Remedy[] {
  const out: Remedy[] = [];
  const k = x.country;
  const c = game.countries[k];
  const name = COUNTRIES[k].name;
  const expandAt = (p: number) => {
    const site = plantOf(game, p);
    if (!site || site.readyOn > game.day) return;
    if (site.adding) out.push({ key: `adding${p}`, label: `${COUNTRIES[p].name} 공장 증설 중`, sub: `${site.addOn! - game.day}일 뒤 하루 +${site.adding}톤`, action: null, disabled: true });
    else out.push({ key: `expand${p}`, label: `${COUNTRIES[p].name} 공장 증설`, sub: `+${expandStep(game, p)}톤 · ${eok(expandCost(game, p))} · ${expandDays(game, p)}일`, action: { type: 'expand', country: p }, disabled: !canExpand(game, p) });
  };
  const buildHere = () => {
    if (k === game.startCountry || plantOf(game, k)) return;
    if (managed(game, k)) out.push({ key: 'build', label: `${name}에 공장 짓기`, sub: `${eok(siteCost(game, 'factory', k))} · 운임·관세가 사라져요`, action: { type: 'build', kind: 'factory', country: k }, disabled: !canBuild(game, 'factory', k) });
    else out.push({ key: 'build', label: `${name}에 공장 짓기`, sub: '판매법인이나 합작법인이 있어야 지어요', action: null, disabled: true });
  };
  const priority = () => {
    if (k === game.startCountry && plantOf(game, k)) return;
    if (c.priority) out.push({ key: 'priority-off', label: `${name} 먼저 보내는 중`, sub: '누르면 다른 나라와 똑같이 나눠요', action: { type: 'priority', country: k, on: false } });
    else out.push({ key: 'priority', label: `${name}에 먼저 보내기`, sub: '다른 나라로 갈 몫이 줄어요', action: { type: 'priority', country: k, on: true } });
  };
  const tierUp = () => {
    if (!managed(game, k) || c.tier >= 2) return;
    out.push({ key: 'tier', label: '값 올려 아껴 팔기', sub: `${TIER[c.tier]} → ${TIER[c.tier + 1]} · 손님이 조금 줄어요`, action: { type: 'tier', country: k, tier: (c.tier + 1) as 1 | 2 } });
  };
  const site = x.plant >= 0 ? plantOf(game, x.plant) : undefined;
  if (x.cause === 'capacity') {
    // A plan held low on top of a full order book: the cheap step first, the line after.
    if (site && typeof site.plan === 'number' && site.plan < 1) out.push({ key: 'full', label: `${COUNTRIES[x.plant].name} 생산 계획 100%`, sub: `지금 ${percent(site.plan)}만 돌려요`, action: { type: 'output', country: x.plant, plan: 1 } });
    if (x.why === 'local' || x.why === 'pool') expandAt(x.plant);
    if (x.why === 'pool' || x.why === 'none') buildHere();
    if (x.why !== 'local') priority();
    tierUp();
  } else if (x.cause === 'stock') {
    if (site && x.why === 'plan') {
      out.push({ key: 'auto', label: `${COUNTRIES[x.plant].name} 생산 계획 자동으로`, sub: '생산본부장이 주문을 보고 만들어요', action: { type: 'output', country: x.plant, plan: 'auto' } });
      out.push({ key: 'full', label: `${COUNTRIES[x.plant].name} 생산 계획 100%`, sub: '라인을 다 돌려요', action: { type: 'output', country: x.plant, plan: 1 } });
    } else {
      const next = STORE.targets[STORE.targets.indexOf(game.ops.target as (typeof STORE.targets)[number]) + 1];
      if (next) out.push({ key: 'target', label: `재고 목표 ${next}일로`, sub: '창고를 넉넉히 채워요 · 시어서 버리는 양이 조금 늘어요', action: { type: 'target', days: next } });
      if (site && site.plan !== 1) out.push({ key: 'full', label: `${COUNTRIES[x.plant].name} 생산 계획 100%`, sub: '라인을 다 돌려 창고를 채워요', action: { type: 'output', country: x.plant, plan: 1 } });
    }
  } else if (x.why === 'ban') {
    buildHere();
    out.push({ key: 'wait', label: '통관 재개 기다리기', sub: `${Math.max(0, c.banUntil - game.day)}일 남음 · 증설해도 이 나라로는 못 보내요`, action: null, disabled: true });
  } else {
    if (c.topUp) out.push({ key: 'topup-off', label: '다른 공장에서 채우는 중', sub: '누르면 자기 공장 김치만 받아요', action: { type: 'topUp', country: k, on: false } });
    else out.push({ key: 'topup', label: '다른 공장 김치로 채우기', sub: '운임과 관세가 들어요', action: { type: 'topUp', country: k, on: true } });
    expandAt(k);
  }
  return out;
}

/** What the last answer did, or what is left to do. */
export function resultLine(game: GameState, x: Shortage): { text: string; warn?: string } {
  if (x.closed >= 0) {
    const f = x.fixes[0];
    return { text: `해결: 매대 채움 ${percent(x.fill0)} → ${percent(x.fill)} · ${x.closed - x.start}일 걸렸어요${f ? ` · ${FIX_NAME[f.kind]}` : ' · 저절로 풀렸어요'} · 놓친 주문 ${tons(x.lost)}` };
  }
  const f = x.fixes[x.fixes.length - 1];
  if (!f) return { text: '아직 손쓴 게 없어요. 원인에 맞는 대응을 골라요.' };
  const warn = fixFits(f.cause, x.why, f.kind) ? undefined : `${FIX_NAME[f.kind]}은 ${CAUSE_NAME[f.cause]} 문제의 답이 아니에요`;
  if (game.day < f.ready) return { text: `${FIX_NAME[f.kind]} ${game.day - f.day}일 전 · ${f.ready - game.day}일 뒤부터 효과가 나요 · 지금 매대 채움 ${percent(x.fill)}`, warn };
  const pp = Math.round((x.fill - f.fill) * 100);
  return { text: `${FIX_NAME[f.kind]} 뒤 매대 채움 ${percent(f.fill)} → ${percent(x.fill)} (${pp >= 0 ? '+' : ''}${pp}%p) · 못 채운 주문 하루 ${tons(f.gap)} → ${tons(x.gap)}`, warn };
}

function RemedyButtons({ game, x, limit }: { game: GameState; x: Shortage; limit?: number }) {
  const s = useStore();
  const list = remedies(game, x).slice(0, limit);
  return (
    <div className="short-fixes">
      {list.map((r) => (
        <button key={r.key} className="short-fix" disabled={r.disabled || !r.action} onClick={() => r.action && s.dispatch(r.action)}>
          <b>{r.label}</b>
          <small>{r.sub}</small>
        </button>
      ))}
    </div>
  );
}

/** One case, the three steps of looking into it: the cause, the answers, the result. */
export function ShortageCard({ game, x, picked }: { game: GameState; x: Shortage; picked?: boolean }) {
  const s = useStore();
  const name = COUNTRIES[x.country].name;
  const result = resultLine(game, x);
  const closed = x.closed >= 0;
  return (
    <article className={`short-card ${x.cause} ${closed ? 'closed' : ''} ${picked ? 'picked' : ''}`} data-case={x.id}>
      <header className="short-head">
        <button className="short-name" onClick={() => s.showShortageMarket(x.id)} title="지도에서 이 나라 시장 카드 열기">
          {name}
        </button>
        <span className="short-fill">
          매대 채움 <em>{percent(x.fill)}</em>
        </span>
        <small>{closed ? `${x.closed - x.start}일 만에 해결` : `최저 ${percent(x.worst)} · ${game.day - x.start}일째`}</small>
        <span className={`short-cause ${x.cause}`}>{CAUSE_NAME[x.cause]}</span>
      </header>
      {!closed && (
        <ol className="short-steps">
          <li>
            <b>원인</b>
            <span>
              {causeLine(game, x)}
              {x.cause0 !== x.cause && <em className="dim"> (처음엔 {CAUSE_NAME[x.cause0]} 문제였어요)</em>}
              <small>{evidence(game, x)}</small>
            </span>
          </li>
          <li>
            <b>대응</b>
            <RemedyButtons game={game} x={x} />
          </li>
          <li>
            <b>결과</b>
            <span>
              {result.text}
              {result.warn && <small className="neg">{result.warn}</small>}
            </span>
          </li>
        </ol>
      )}
      {closed && <p className="short-result">{result.text}</p>}
    </article>
  );
}

/** The short version for the market card: the cause in a line and the two best answers. */
export function SupplyBox({ game, x, flash }: { game: GameState; x: Shortage; flash?: boolean }) {
  const s = useStore();
  return (
    <div className={`ms-supply ${x.cause} ${flash ? 'flash' : ''}`}>
      <p className="ms-supply-head">
        <b>매대 채움 {percent(x.fill)}</b>
        <span className={`short-cause ${x.cause}`}>{CAUSE_NAME[x.cause]}</span>
      </p>
      <p className="ms-supply-why">{causeLine(game, x)}</p>
      <RemedyButtons game={game} x={x} limit={2} />
      <p className="ms-supply-result">{resultLine(game, x).text}</p>
      <button className="ms-link" onClick={() => s.focusOps(x.plant >= 0 ? x.plant : null, x.id)}>
        생산본부에서 자세히 보기
      </button>
    </div>
  );
}
