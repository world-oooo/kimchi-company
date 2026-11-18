// Production: shortages and what to do about them, the plants with their lines, orders and cold
// stores side by side, the plan, raw material and food safety.
import { useEffect, useRef, useState } from 'react';
import { COUNTRIES } from '../../data/world';
import { useStore } from '../../game/store';
import { RAW, SITES, STORE } from '../../sim/constants';
import { nearestFactory } from '../../sim/market';
import { materialIndex, seasonal, stockDays, stockKg, storeLife, utilization } from '../../sim/production';
import { canBuild, canExpand, expandCost, expandDays, expandPlan, expandStep, siteCost } from '../../sim/ops';
import { openShortages } from '../../sim/supply';
import type { GameState, Site } from '../../sim/types';
import { Icon } from '../Icon';
import { CAUSE_NAME, ShortageCard } from '../Supply';
import { eok, percent } from '../util';
import { HeadOf, Kpi, Meter } from './parts';

const PLANS: { v: 'auto' | number; label: string }[] = [
  { v: 'auto', label: '자동' },
  { v: 0.5, label: '50%' },
  { v: 0.75, label: '75%' },
  { v: 1, label: '100%' },
];
const MONTHS = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];

function Plant({ site, game, picked, serves, lines }: { site: Site; game: GameState; picked: boolean; serves: number; lines: number }) {
  const s = useStore();
  const ready = site.readyOn <= game.day;
  const u = utilization(site);
  const days = stockDays(game, site);
  const row = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    if (picked) row.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [picked]);
  return (
    <tr ref={row} className={picked ? 'picked' : ''}>
      <td>
        <b>{COUNTRIES[site.country].name}</b>
        {site.country === game.startCountry && <small className="dim"> 본사</small>}
        {ready && serves > 0 && <small className="dim plant-serves">가까운 시장 {serves}곳에 먼저 보내요</small>}
      </td>
      <td className="num">{site.cap}t</td>
      <td className={`num ${ready && site.flow > site.cap * 1000 * 0.95 ? 'neg' : ''}`}>{ready ? `${(site.flow / 1000).toFixed(1)}t` : '-'}</td>
      <td className="num">{ready ? `${(site.made / 1000).toFixed(1)}t` : '-'}</td>
      <td className={`num ${u > 0.95 ? 'neg' : ''}`}>{ready ? percent(u) : `공사 중 ${site.readyOn - game.day}일`}</td>
      <td className="num">{ready ? `${Math.round(stockKg(site) / 1000)}t · ${days.toFixed(1)}일` : ''}</td>
      <td>
        <div className="seg mini" role="group" aria-label="생산 계획">
          {PLANS.map((p) => (
            <button key={String(p.v)} className={site.plan === p.v ? 'on' : ''} disabled={!ready} onClick={() => s.dispatch({ type: 'output', country: site.country, plan: p.v })}>
              {p.label}
            </button>
          ))}
        </div>
      </td>
      <td className="num">
        {site.adding ? (
          <small>
            +{site.adding}t 증설 중 {site.addOn! - game.day}일
          </small>
        ) : (
          <button className="btn ghost small" disabled={!canExpand(game, site.country, lines)} title={`라인 ${lines}개 · ${expandDays(game, site.country, lines)}일`} onClick={() => s.dispatch({ type: 'expand', country: site.country, lines })}>
            +{expandStep(game, site.country) * lines}t {eok(expandCost(game, site.country, lines))}
          </button>
        )}
      </td>
    </tr>
  );
}

/**
 * 품절 점검: every market running short, emptiest first, each looked into in three steps (the cause,
 * the answers that fit it, what the last answer did), and the cases solved lately with their result.
 */
function Shortages({ game }: { game: GameState }) {
  const s = useStore();
  const [all, setAll] = useState(false);
  const open = openShortages(game).sort((a, b) => a.fill - b.fill);
  const solved = (game.shortages ?? []).filter((x) => x.closed >= 0).sort((a, b) => b.closed - a.closed).slice(0, 3);
  const picked = s.opsFocus?.shortage ?? null;
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (picked !== null) box.current?.querySelector(`[data-case="${picked}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [picked]);
  if (!open.length && !solved.length) return null;
  // The picked case is always among those shown.
  const first = all ? open : open.slice(0, 3);
  const shown = picked !== null && !first.some((x) => x.id === picked) ? [...first, ...open.filter((x) => x.id === picked)] : first;
  const byCause = (['capacity', 'stock', 'shipping'] as const).map((c) => [c, open.filter((x) => x.cause === c).length] as const).filter(([, n]) => n > 0);
  return (
    <section className="box full shortages" ref={box}>
      <h3>
        품절 점검{' '}
        <em>
          {open.length ? `${open.length}곳 · ${byCause.map(([c, n]) => `${CAUSE_NAME[c]} ${n}`).join(' · ')}` : '지금은 모자란 곳이 없어요'}
        </em>
      </h3>
      <p className="dim">같은 품절이라도 원인이 달라요. 공장이 모자라면(생산능력) 증설이나 공장 건설, 라인이 남는데 창고가 비면(재고) 생산 계획과 재고 목표, 김치가 있어도 못 가면(출하) 통관이나 보충 경로를 봐요.</p>
      <div className="short-list">
        {shown.map((x) => (
          <ShortageCard key={x.id} game={game} x={x} picked={x.id === picked} />
        ))}
      </div>
      {open.length > 3 && (
        <button className="notes-more" onClick={() => setAll(!all)}>
          {all ? '접기' : `${open.length - 3}곳 더 보기`}
        </button>
      )}
      {solved.length > 0 && (
        <div className="short-solved">
          <h4>최근 해결</h4>
          {solved.map((x) => (
            <ShortageCard key={x.id} game={game} x={x} picked={x.id === picked} />
          ))}
        </div>
      )}
    </section>
  );
}

/** The year of the cabbage basket at home, with today marked. */
function CabbageYear({ game }: { game: GameState }) {
  const W = 360;
  const H = 70;
  const pts = Array.from({ length: 73 }, (_, i) => i * 5).map((d) => seasonal(RAW.homeMonths, d));
  const lo = 0.7;
  const hi = 1.7;
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const path = pts.map((v, i) => `${i ? 'L' : 'M'}${i * 5},${y(v).toFixed(1)}`).join('');
  const today = game.day % 360;
  return (
    <figure className="cabbage-year">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="배추 시세의 한 해">
        <line x1={0} x2={W} y1={y(1)} y2={y(1)} className="zero" />
        <path d={path} className="season-line" vectorEffect="non-scaling-stroke" />
        <line x1={today} x2={today} y1={0} y2={H} className="today" />
        <circle cx={today} cy={y(game.ops.rawHome * (1 + game.ops.shock))} r={4} className="today-dot" />
      </svg>
      <figcaption>
        {MONTHS.filter((_, i) => i % 2 === 0).map((m) => (
          <span key={m}>{m}</span>
        ))}
      </figcaption>
    </figure>
  );
}

/** Lines a press puts into a plant, remembered while the game is open. */
let lastLines = 1;
/** How much longer a job of `n` lines takes than a job of one. */
const longer = (n: number) => +(1 + SITES.lineDays * (n - 1)).toFixed(2);

/** Over the plants: how many lines a press puts into one plant at once, and 한번에 증설, a job in every
 *  plant that can take one, busiest first, as far as the cash goes. */
function ExpandBar({ game, many, lines, setLines }: { game: GameState; many: boolean; lines: number; setLines: (n: number) => void }) {
  const s = useStore();
  const free = game.sites.filter((x) => x.kind === 'factory' && x.readyOn <= game.day && !x.adding).length;
  const plan = expandPlan(game, lines);
  const cost = plan.reduce((a, k) => a + expandCost(game, k, lines), 0);
  const tons = plan.reduce((a, k) => a + expandStep(game, k) * lines, 0);
  const days = plan.length ? Math.max(...plan.map((k) => expandDays(game, k, lines))) : 0;
  const names = plan.map((k) => COUNTRIES[k].name);
  const counts = Array.from({ length: SITES.maxLines }, (_, i) => i + 1);
  const note = [
    many && plan.length ? `${names.slice(0, 3).join(', ')}${plan.length > 3 ? ` 외 ${plan.length - 3}곳` : ''}에 라인을 ${lines > 1 ? `${lines}개씩 ` : ''}한꺼번에 놓아요.` : '',
    many ? '가동률이 높은 공장부터 가진 돈만큼 골라요.' : '',
    many && plan.length > 0 && free > plan.length ? `돈이 모자라 ${free - plan.length}곳은 빼요.` : '',
    `라인을 여러 개 놓으면 한 번에 그만큼 커지고, 공사는 ${counts.slice(1).map((n) => `${n}개 ${longer(n)}배`).join(', ')}로 길어져요.`,
  ].filter(Boolean);
  return (
    <div className="bulk-expand">
      <div className="expand-lines">
        <span>한 번에 놓을 라인</span>
        <div className="seg mini" role="group" aria-label="한 번에 놓을 라인">
          {counts.map((n) => (
            <button key={n} className={lines === n ? 'on' : ''} onClick={() => setLines(n)}>
              {n}개
            </button>
          ))}
        </div>
      </div>
      {many && (
        <button
          className="short-fix"
          disabled={!plan.length}
          title={names.join(', ')}
          onClick={() => {
            if (s.dispatch({ type: 'expandAll', countries: plan, lines })) s.toast(`공장 ${plan.length}곳 증설 착수${lines > 1 ? `, 라인 ${lines}개씩` : ''}. ${days}일 뒤 하루 +${tons}톤`, 'good');
          }}
        >
          <b>{plan.length ? `공장 ${plan.length}곳 한번에 증설` : '한번에 증설'}</b>
          <small>{plan.length ? `하루 +${tons}t · ${eok(cost)} · ${days}일` : free ? '돈이 모자라요' : '모든 공장이 증설 중이거나 공사 중이에요'}</small>
        </button>
      )}
      <p className="dim">{note.join(' ')}</p>
    </div>
  );
}

export function Ops({ game }: { game: GameState }) {
  const s = useStore();
  const [lines, pickLines] = useState(lastLines);
  const setLines = (n: number) => {
    lastLines = n;
    pickLines(n);
  };
  const factories = game.sites.filter((x) => x.kind === 'factory');
  const ready = factories.filter((x) => x.readyOn <= game.day);
  const cap = ready.reduce((a, x) => a + x.cap, 0);
  const made = ready.reduce((a, x) => a + x.made, 0) / 1000;
  const stock = ready.reduce((a, x) => a + stockKg(x), 0) / 1000;
  const flow = ready.reduce((a, x) => a + x.flow, 0) / 1000;
  const o = game.ops;
  const spot = o.rawHome * (1 + o.shock);
  const home = game.startCountry;
  const month = Math.floor((game.day % 360) / 30);
  // Which plant each market without one of its own is shipped from first.
  const serves = new Map<number, number>();
  if (ready.length)
    game.countries.forEach((c, k) => {
      if (c.mode === 'none' || c.mode === 'license' || c.i + c.d <= 0 || ready.some((x) => x.country === k)) return;
      const from = nearestFactory(game, k);
      serves.set(from, (serves.get(from) ?? 0) + 1);
    });
  return (
    <>
      <HeadOf role="ops" game={game} />
      <div className="kpis">
        <Kpi icon="factorygear" label="생산 능력" value={`하루 ${cap}t`} note={`오늘 ${made.toFixed(1)}t 생산`} />
        <Kpi icon="cart" label="주문량" value={`하루 ${flow.toFixed(1)}t`} bad={flow > cap * 0.95} note={`가동률 ${percent(cap > 0 ? flow / cap : 0)}`} />
        <Kpi icon="coldstore" label="냉장 창고 재고" value={`${Math.round(stock)}t`} note={`${flow > 0 ? `${(stock / flow).toFixed(1)}일치 · ` : ''}보관 ${storeLife(game)}일`} />
        <Kpi icon="recall" label="지난달 폐기율" value={percent(o.wasteLast, 1)} bad={o.wasteLast > 0.05} note="시어서 버린 김치" />
        <Kpi icon="warn" label="식품 사고" value={`${o.incidents}건`} bad={game.people.strikeUntil > game.day} note={game.done.haccp ? 'HACCP 강화 완료' : '스킬 트리에서 HACCP 강화 가능'} />
      </div>
      <Shortages game={game} />
      <section className="box full">
        <h3>공장 {factories.length}곳</h3>
        {factories.length > 0 && <ExpandBar game={game} many={factories.length > 1} lines={lines} setLines={setLines} />}
        <table className="tbl big">
          <thead>
            <tr>
              <th>나라</th>
              <th className="num">능력</th>
              <th className="num" title="이 공장에 걸린 하루 주문, 못 채운 주문까지">주문</th>
              <th className="num">오늘 생산</th>
              <th className="num">가동률</th>
              <th className="num">냉장 재고</th>
              <th>생산 계획</th>
              <th className="num">증설</th>
            </tr>
          </thead>
          <tbody>
            {factories.map((f) => (
              <Plant key={f.country} site={f} game={game} picked={s.opsFocus?.plant === f.country} serves={serves.get(f.country) ?? 0} lines={lines} />
            ))}
          </tbody>
        </table>
        <p className="dim">
          자동이면 생산본부장이 주문을 내다보고 재고 목표만큼 만들어요. 새 공장은 판매법인이 있는 나라의 시장 카드에서 지어요.
          {!factories.some((x) => x.country === home) && canBuild(game, 'factory', home) && ` 본사 공장 ${eok(siteCost(game, 'factory', home))}.`}
        </p>
      </section>
      <div className="office-cols">
        <section className="box">
          <h3>재고 목표</h3>
          <div className="seg" role="group" aria-label="재고 목표">
            {STORE.targets.map((d, i) => (
              <button key={d} className={o.target === d ? 'on' : ''} onClick={() => s.dispatch({ type: 'target', days: d })}>
                {['빠듯하게', '보통', '넉넉하게'][i]} {d}일
              </button>
            ))}
          </div>
          <p className="dim">김치는 창고에서 익어요. 0°C에서 {storeLife(game)}일을 넘기면 버려요. 넉넉하면 품절이 줄지만 시어서 버리는 양이 늘어요.</p>
          <h3 className="spaced">원재료</h3>
          <div className="row-line">
            <Icon name="cabbage" size="1.3em" />
            <span>배추·무 시세 (본국)</span>
            <em className={spot > 1.2 ? 'neg' : ''}>{Math.round(spot * 100)}</em>
          </div>
          <div className="row-line">
            <Icon name="farm" size="1.3em" />
            <span>본국 공장이 실제로 내는 값</span>
            <em>{Math.round(materialIndex(game, home) * 100)}</em>
          </div>
          <div className="row-line">
            <Icon name="containership" size="1.3em" />
            <span>냉장 컨테이너 운임</span>
            <em className={game.freightIndex > 1.2 ? 'neg' : ''}>{Math.round(game.freightIndex * 100)}</em>
          </div>
          <CabbageYear game={game} />
          <p className="dim">고랭지 배추가 귀한 늦여름에 값이 뛰고, 가을배추가 나오는 11월에 떨어져요. 100이 평년이에요.</p>
        </section>
        <section className="box">
          <h3>계약재배</h3>
          <div className="seg" role="group" aria-label="계약재배 비중">
            {[0, 0.2, 0.4, 0.6, 0.8].map((v) => (
              <button key={v} className={(o.contractNext >= 0 ? o.contractNext : o.contract) === v ? 'on' : ''} onClick={() => s.dispatch({ type: 'contract', share: v })}>
                {percent(v)}
              </button>
            ))}
          </div>
          <p className="dim">
            농가와 1년 치 값을 미리 정해요. 계약가는 평년 시세의 {Math.round(RAW.contractPremium * 100)}%라 늦여름 폭등은 피하지만 11월에는 비싸게 사요. 지금 계약 비중 {percent(o.contract)}, 계약가 {Math.round(o.contractPrice * 100)}.
          </p>
          {o.contractNext >= 0 && <p className="ms-warn">내년 1월부터 {percent(o.contractNext)}로 바뀌어요. 계약은 파종 전인 1월에만 바로 바꿀 수 있어요.</p>}
          {month === 0 && <p className="ms-good">1월이라 바꾸면 바로 적용돼요.</p>}
          <h3 className="spaced">품질과 식품 안전</h3>
          <div className="goal-row">
            <span>직원 사기</span>
            <Meter v={game.people.morale} tone={game.people.morale < 0.4 ? 'bad' : 'good'} />
            <em>{percent(game.people.morale)}</em>
          </div>
          <p className="dim">공장이 쉬지 않고 돌고, 직원 사기가 낮고, 생산본부장이 서투를수록 이물질이나 식중독균 같은 사고가 잦아요. 사고가 나면 회수 결재가 올라와요.</p>
        </section>
      </div>
    </>
  );
}
