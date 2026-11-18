// The competition: who they are, where they are strong, what they are worth, what secrets they
// keep, and whether we can buy them or send a spy in.
import { REGION_NAMES } from '../../data/markets';
import { RIVAL_DEFS } from '../../data/rivals';
import { useStore } from '../../game/store';
import { COUNTRIES } from '../../data/world';
import { EQUITY, OFFENSE, RIVAL, SPY } from '../../sim/constants';
import { marketCap } from '../../sim/equity';
import { MARKETS, regionName } from '../../sim/market';
import { copyHit, COUNTER_NAME, counterBlock, defendCost, offensivesOf, OFFENSE_NAME, patentCost, priceHit, strikeCost } from '../../sim/offensive';
import { canBuyRival, homeShareWith, rivalCustomers, rivalPrice, rivalSharePrice } from '../../sim/rivals';
import { has } from '../../sim/skills';
import { canSpy, spyBlock, spySlots, spyTerms, vaultMax } from '../../sim/spy';
import type { CounterKind, GameState, Offensive, Rival } from '../../sim/types';
import { Icon } from '../Icon';
import { eok, people, percent, won } from '../util';
import { Meter } from './parts';
import { RaceBoard } from './RaceBoard';

const STYLE = { incumbent: '국내 1위', global: '글로벌 식품 그룹', value: '저가 수입 김치' };

const where = (o: Offensive) => (o.kind === 'copycat' ? `${regionName(o.country)} 전체` : COUNTRIES[o.country].name);

/** What the offensive will do at full power, in a line. */
function threat(game: GameState, o: Offensive): string {
  const days = OFFENSE.days[o.kind];
  switch (o.kind) {
    case 'price':
      return `값을 크게 내려 ${where(o)}에서 매대에 남으려면 우리도 ${days}일 동안 값을 최대 ${percent(priceHit(game))} 낮춰야 해요. 공장이 다 차 있어도 kg마다 덜 받아요.`;
    case 'shelf':
      return `대형 매장 자리를 사들여 ${where(o)}에서 우리 매장 도달이 ${days}일 동안 최대 ${percent(OFFENSE.shelf)} 줄어요.`;
    case 'copycat':
      return `우리 김치를 닮은 제품을 깔아 ${where(o)} 취향 점수가 ${days}일 동안 ${(copyHit(game) * 100).toFixed(1).replace(/\.0$/, '')}점 떨어져요.`;
    case 'blitz':
      return `광고를 쏟아부어 ${where(o)}에서 우리 인지도가 ${days}일에 걸쳐 ${percent(OFFENSE.blitz)}쯤 깎여요.`;
  }
}

/** What an answer costs and does, for the button. */
function answerNote(game: GameState, o: Offensive, how: CounterKind): string {
  const r = game.rivals[o.rival];
  switch (how) {
    case 'defend':
      return `${eok(defendCost(game, o))}. 피해의 ${percent(1 - OFFENSE.defendLeft)}를 막아요`;
    case 'patent':
      return `연구 포인트 ${patentCost(game)}. 공세를 법으로 막아 무산시켜요`;
    case 'strike':
      return `${eok(strikeCost(game, o))}. 피해는 ${percent(1 - OFFENSE.strikeLeft)}만 줄지만 ${r.name} 안방을 흔들고 1년 동안 공세를 멈추게 해요`;
    case 'ignore':
      return '돈은 안 들어요. 피해를 그대로 받아요';
  }
}

function OffenseCard({ o, game }: { o: Offensive; game: GameState }) {
  const s = useStore();
  const r = game.rivals[o.rival];
  const before = game.day < o.start;
  const over = game.day >= o.end;
  const answered = o.counter ? `대응: ${COUNTER_NAME[o.kind][o.counter]} · 남은 위력 ${percent(o.power)}` : '';
  return (
    <div className={`off-card ${o.kind} ${over ? 'over' : before ? 'soon' : 'live'} ${s.pickedOffense === o.id ? 'picked' : ''}`}>
      <header>
        <b>
          {r?.name} · {OFFENSE_NAME[o.kind]}
        </b>
        <span className="off-where">{where(o)}</span>
        <em className="off-when">{over ? '끝났어요' : before ? `D-${o.start - game.day}` : `남은 ${o.end - game.day}일`}</em>
      </header>
      <p>
        {over ? `${OFFENSE_NAME[o.kind]}가 끝났어요.` : `${threat(game, o)} 막지 못하면 끝날 때 손님 ${percent(OFFENSE.defect[o.kind])}가 경쟁사에 남아요.`} {answered}
      </p>
      {!o.counter && !over && (
        <div className="short-fixes">
          {(['defend', 'patent', 'strike', 'ignore'] as CounterKind[]).map((how) => {
            const block = counterBlock(game, o, how);
            return (
              <button key={how} className={`short-fix off-${how}`} disabled={!!block} title={block ?? undefined} onClick={() => s.dispatch({ type: 'counter', id: o.id, how })}>
                <b>{COUNTER_NAME[o.kind][how]}</b>
                <small>{block ?? answerNote(game, o, how)}</small>
              </button>
            );
          })}
        </div>
      )}
      {o.lost >= 0.05 && (
        <small className="dim">
          {over ? '잃은 매출' : '지금까지 잃은 매출'} 약 {eok(o.lost)}
          {over && (o.defected ?? 0) >= 1 && ` · 경쟁사로 넘어간 손님 ${people(o.defected ?? 0)}명`}
        </small>
      )}
    </div>
  );
}

/** The rivals' offensives: heard of, running, and lately over. */
function Offensives({ game }: { game: GameState }) {
  const list = offensivesOf(game)
    .slice()
    .sort((a, b) => Number(a.end <= game.day) - Number(b.end <= game.day) || a.start - b.start);
  return (
    <section className="box full offensives">
      <h3>
        경쟁사 공세{' '}
        <em className="h-note">{list.some((o) => o.end > game.day) ? '시작 전에 대응하면 피해를 처음부터 막아요' : '지금은 조용해요. 우리가 앞설수록 경쟁사가 자주 공세를 펴요'}</em>
      </h3>
      {list.length ? (
        <div className="off-list">
          {list.map((o) => (
            <OffenseCard key={o.id} o={o} game={game} />
          ))}
        </div>
      ) : (
        <p className="dim">
          경쟁사는 우리가 많이 가져간 시장, 자기가 강한 곳, 자기 안방 가까운 곳부터 노려요. 소문은 시작 {OFFENSE.lead}일쯤 전에 돌고, 경쟁사 분석팀이나 그 회사에 들어간 스파이가 있으면 더 일찍 알아요.
        </p>
      )}
    </section>
  );
}

/** One of the two jobs a spy can be sent on, with the odds shown before the money is spent. */
function Job({ r, deep, game }: { r: Rival; deep: boolean; game: GameState }) {
  const s = useStore();
  const t = spyTerms(game, r.id, deep);
  const job = deep ? SPY.deep : SPY.light;
  const block = spyBlock(game, r.id, deep);
  return (
    <button className={`spy-job ${deep ? 'deep' : ''}`} disabled={!canSpy(game, r.id, deep)} onClick={() => s.dispatch({ type: 'spy', rival: r.id, deep })} title={block ?? undefined}>
      <b>{job.name}</b>
      <span className="spy-haul">
        <i className="rp-gem" />
        {t.low === t.high ? `+${t.high}` : `+${t.low}~${t.high}`}
      </span>
      <span className="spy-odds">
        <em className="up">성공 {percent(t.chance)}</em>
        <em className="down">발각 {percent(t.caught)}</em>
      </span>
      <small>
        공작금 {eok(t.cost)} · {t.days}일
      </small>
    </button>
  );
}

function Espionage({ r, game }: { r: Rival; game: GameState }) {
  const s = useStore();
  const inside = game.spies.find((x) => x.rival === r.id);
  const vault = vaultMax(r);
  return (
    <div className="spy-box">
      <div className="goal-row">
        <span>기밀 창고</span>
        <Meter v={r.secrets / vault} />
        <em>약 {Math.floor(r.secrets)} 포인트</em>
      </div>
      <div className="goal-row">
        <span>보안 경계</span>
        <Meter v={r.guard} tone={r.guard > 0.5 ? 'bad' : 'warn'} />
        <em>{r.guard > 0.5 ? '삼엄해요' : r.guard > 0.15 ? '높아졌어요' : '평소 수준'}</em>
      </div>
      {!has(game, 'spy') ? (
        <button className="ms-link block" onClick={() => s.openSkills('spy')}>
          스킬 트리에서 산업 스파이를 배우면 기밀을 빼 올 수 있어요
        </button>
      ) : inside ? (
        <p className="spy-inside">
          <Icon name="briefcase" size="1.2em" /> 스파이가 {inside.deep ? SPY.deep.name : SPY.light.name} 중이에요 · {Math.max(0, inside.done - game.day)}일 뒤 결과
        </p>
      ) : (
        <>
          <div className="spy-jobs">
            <Job r={r} deep={false} game={game} />
            <Job r={r} deep game={game} />
          </div>
          {spyBlock(game, r.id, false) && <small className="dim">{spyBlock(game, r.id, false)}</small>}
        </>
      )}
    </div>
  );
}

function RivalCard({ r, game }: { r: Rival; game: GameState }) {
  const s = useStore();
  const regions = Object.entries(r.presence)
    .filter(([, v]) => v > 0.005)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const customers = game.countries.reduce((sum, _, k) => sum + rivalCustomers(game, r, k), 0);
  const price = rivalPrice(game, r);
  const blocked = r.style === 'incumbent' && homeShareWith(game, r) > RIVAL.antitrust;
  return (
    <section className={`rival ${r.acquired ? 'gone' : ''}`}>
      <header>
        <h4>{r.name}</h4>
        <small>
          {STYLE[r.style]} · 근거지 {REGION_NAMES[r.region as keyof typeof REGION_NAMES]}
        </small>
      </header>
      {r.acquired ? (
        <p className="dim">우리가 인수했어요.</p>
      ) : (
        <>
          <p className="dim">{RIVAL_DEFS[r.id].note}</p>
          <div className="rival-nums">
            <span>
              주가 <b>{won(rivalSharePrice(r))}</b>
            </span>
            <span>
              시가총액 <b>{eok(r.value)}</b>
            </span>
            <span>
              연 매출 <b>{eok(r.revenue)}</b>
            </span>
            <span>
              김치 고객 <b>{people(customers)}명</b>
            </span>
          </div>
          {regions.map(([g, v]) => (
            <div className="goal-row" key={g}>
              <span>{REGION_NAMES[g as keyof typeof REGION_NAMES]}</span>
              <Meter v={v / RIVAL.cap} tone="warn" />
              <em>{g === r.focus ? '공략 중' : ''}</em>
            </div>
          ))}
          {(r.truce ?? 0) > game.day && <p className="rival-truce">본거지 역공 뒤 {(r.truce ?? 0) - game.day}일 동안 공세를 멈췄어요</p>}
          <Espionage r={r} game={game} />
          <div className="rival-buy">
            <button className="btn ghost small" disabled={!canBuyRival(game, r.id)} onClick={() => s.dispatch({ type: 'buyRival', rival: r.id })}>
              인수 {eok(price)}
            </button>
            <small className="dim">
              {blocked
                ? '본국 점유율이 너무 높아 공정위가 막을 거예요'
                : game.equity.confidence < EQUITY.approve
                  ? '이사회 신임이 낮아 승인받지 못해요'
                  : price > game.cash
                    ? `현금이 ${eok(price - game.cash)} 모자라요`
                    : '고객 절반과 공장 하나가 넘어와요'}
            </small>
          </div>
        </>
      )}
    </section>
  );
}

export function Rivals({ game }: { game: GameState }) {
  // Our share of kimchi buyers in each region against everyone else.
  const regions: Record<string, { ours: number; all: number }> = {};
  game.countries.forEach((c, k) => {
    const r = MARKETS[k].region;
    regions[r] = regions[r] ?? { ours: 0, all: 0 };
    regions[r].ours += c.i + c.d;
    regions[r].all += c.i + c.d + c.c;
  });
  const ours = game.totals.i + game.totals.d;
  const all = ours + game.totals.c;
  const armed = has(game, 'spy');
  return (
    <>
      <RaceBoard game={game} />
      <Offensives game={game} />
      <section className="box full">
        <h3>
          세계 김치 시장 점유율 <em className="h-note">우리 {percent(all > 0 ? ours / all : 0, 1)} · 시가총액 {eok(marketCap(game))}</em>
        </h3>
        <div className="share-grid">
          {Object.entries(regions)
            .filter(([, v]) => v.all > 0)
            .sort((a, b) => b[1].all - a[1].all)
            .map(([r, v]) => (
              <div className="goal-row" key={r}>
                <span>{REGION_NAMES[r as keyof typeof REGION_NAMES]}</span>
                <Meter v={v.ours / v.all} />
                <em>
                  {percent(v.ours / v.all)} · {people(v.all)}명
                </em>
              </div>
            ))}
        </div>
      </section>
      <section className="box full spy-brief">
        <Icon name="briefcase" size="2em" />
        <div>
          <h3>
            산업 스파이{' '}
            <em className="h-note">
              {armed ? `잠입 중 ${game.spies.length} / ${spySlots(game)}명` : '스킬 트리에서 배우면 쓸 수 있어요'}
              {game.rpFrom.spies > 0 && ` · 지금까지 빼 온 연구 포인트 ${Math.round(game.rpFrom.spies)}`}
            </em>
          </h3>
          <p className="dim">
            경쟁사마다 기밀 창고가 있어요. 스파이가 성공하면 창고에 든 만큼 연구 포인트를 들고 와요. 가벼운 정보 수집은 안전하지만 적게, 핵심 기밀 탈취는 크게 얻는 대신 자주 들켜요. 들키면 벌금을 물고 주가와 이사회 신임이 떨어지고, 상대가 값을 내려
            보복하기도 해요. 한 번 다녀온 회사는 한동안 경계가 높아져요.
          </p>
        </div>
      </section>
      <div className="rivals">
        {game.rivals.map((r) => (
          <RivalCard key={r.id} r={r} game={game} />
        ))}
      </div>
    </>
  );
}
