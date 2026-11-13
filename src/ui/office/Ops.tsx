// Production: the plants, the cold stores, the plan, raw material and food safety.
import { COUNTRIES } from '../../data/world';
import { useStore } from '../../game/store';
import { RAW, STORE } from '../../sim/constants';
import { materialIndex, seasonal, stockDays, stockKg, storeLife, utilization } from '../../sim/production';
import { canBuild, canExpand, expandCost, expandStep, siteCost } from '../../sim/ops';
import type { GameState, Site } from '../../sim/types';
import { Icon } from '../Icon';
import { eok, percent } from '../util';
import { HeadOf, Meter } from './parts';

const PLANS: { v: 'auto' | number; label: string }[] = [
  { v: 'auto', label: '자동' },
  { v: 0.5, label: '50%' },
  { v: 0.75, label: '75%' },
  { v: 1, label: '100%' },
];
const MONTHS = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];

function Plant({ site, game }: { site: Site; game: GameState }) {
  const s = useStore();
  const ready = site.readyOn <= game.day;
  const u = utilization(site);
  const days = stockDays(game, site);
  return (
    <tr>
      <td>
        <b>{COUNTRIES[site.country].name}</b>
        {site.country === game.startCountry && <small className="dim"> 본사</small>}
      </td>
      <td className="num">{site.cap}t</td>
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
          <button className="btn ghost small" disabled={!canExpand(game, site.country)} onClick={() => s.dispatch({ type: 'expand', country: site.country })}>
            +{expandStep(game, site.country)}t {eok(expandCost(game, site.country))}
          </button>
        )}
      </td>
    </tr>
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

export function Ops({ game }: { game: GameState }) {
  const s = useStore();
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
  return (
    <>
      <HeadOf role="ops" game={game} />
      <div className="kpis">
        <div className="kpi">
          <span>생산 능력</span>
          <b>하루 {cap}t</b>
          <small>오늘 {made.toFixed(1)}t 생산</small>
        </div>
        <div className={`kpi ${flow > cap * 0.95 ? 'bad' : ''}`}>
          <span>주문량</span>
          <b>하루 {flow.toFixed(1)}t</b>
          <small>가동률 {percent(cap > 0 ? flow / cap : 0)}</small>
        </div>
        <div className="kpi">
          <span>냉장 창고 재고</span>
          <b>{Math.round(stock)}t</b>
          <small>{flow > 0 ? `${(stock / flow).toFixed(1)}일치` : ''} · 보관 {storeLife(game)}일</small>
        </div>
        <div className={`kpi ${o.wasteLast > 0.05 ? 'bad' : ''}`}>
          <span>지난달 폐기율</span>
          <b>{percent(o.wasteLast, 1)}</b>
          <small>시어서 버린 김치</small>
        </div>
        <div className={`kpi ${game.people.strikeUntil > game.day ? 'bad' : ''}`}>
          <span>식품 사고</span>
          <b>{o.incidents}건</b>
          <small>{game.done.haccp ? 'HACCP 강화 완료' : '스킬 트리에서 HACCP 강화 가능'}</small>
        </div>
      </div>
      <section className="box full">
        <h3>공장 {factories.length}곳</h3>
        <table className="tbl big">
          <thead>
            <tr>
              <th>나라</th>
              <th className="num">능력</th>
              <th className="num">오늘 생산</th>
              <th className="num">가동률</th>
              <th className="num">재고</th>
              <th>생산 계획</th>
              <th className="num">증설</th>
            </tr>
          </thead>
          <tbody>
            {factories.map((f) => (
              <Plant key={f.country} site={f} game={game} />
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
