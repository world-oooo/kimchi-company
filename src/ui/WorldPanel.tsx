import { useEffect, useMemo, useRef, useState } from 'react';
import { COUNTRIES, TOTAL_POP } from '../data/world';
import { COMPANY, OPINIONS, RATINGS } from '../sim/constants';
import { useStore, type WorldTab } from '../game/store';
import { engine } from '../render/engine';
import { canDividend, canRaise, dailyRevenue, dividendCost, isOverheated, marketCap, priceChange, raiseAmount } from '../sim/company';
import { canSellStake, canSupport, corpName, corpWorry, stakeValue, supportCost } from '../sim/market';
import { rivalFraction, rivalRequired } from '../sim/stats';
import { FLAG, SITE, type Corp, type EnvKey, type GameState } from '../sim/types';
import { RatingChip } from './CountryFacts';
import { HistoryGraph, PriceChart, Sparkline } from './Graph';
import { Icon } from './Icon';
import { asset, dateOf, eok, people, percent, won } from './util';

function worldStatus(game: GameState): string {
  const t = game.totals;
  const loyal = t.d / TOTAL_POP;
  const reached = (t.i + t.d) / TOTAL_POP;
  if (loyal > 0.9) return '세계가 김치 없이 못 살아요';
  if (loyal > 0.4) return '식탁마다 김치가 올라와요';
  if (loyal > 0.05 || game.fear > 0.35) return '세계가 김치로 들썩여요';
  if (game.detected && reached > 0.05) return '경쟁사들이 초조해해요';
  if (game.detected) return '업계가 눈치채기 시작했어요';
  return '아직 동네 반찬이에요';
}

const FILTERS: { key: EnvKey; icon: string; label: string; test: (k: number) => boolean }[] = [
  { key: 'cold', icon: 'coldroute', label: '추운 나라', test: (k) => COUNTRIES[k].cold > 0.35 },
  { key: 'hot', icon: 'hotbox', label: '더운 나라', test: (k) => COUNTRIES[k].hot > 0.4 },
  { key: 'arid', icon: 'cargoplane', label: '건조한 나라', test: (k) => COUNTRIES[k].arid > 0.4 },
  { key: 'humid', icon: 'containership', label: '습한 나라', test: (k) => COUNTRIES[k].humid > 0.4 },
  { key: 'rich', icon: 'tasting', label: '부유한 나라', test: (k) => COUNTRIES[k].rich > 0.72 },
  { key: 'poor', icon: 'stall', label: '가난한 나라', test: (k) => COUNTRIES[k].rich < 0.3 },
  { key: 'urban', icon: 'store', label: '도시 위주', test: (k) => COUNTRIES[k].urban > 0.68 },
  { key: 'rural', icon: 'truck', label: '농촌 위주', test: (k) => COUNTRIES[k].urban < 0.42 },
];

/** A blue chart of the world where each country is painted by how it is doing. */
function MiniMap({ game, filter }: { game: GameState; filter: EnvKey | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ids = engine.getIds();
    if (!ids) return;
    const W = 640;
    const H = 400;
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d')!;
    const img = g.createImageData(W, H);
    const test = FILTERS.find((f) => f.key === filter)?.test;
    const palette = new Uint32Array(256);
    const rgba = (r: number, gg: number, b: number) => (255 << 24) | (b << 16) | (gg << 8) | r;
    palette[0] = 0;
    palette[255] = rgba(96, 124, 158);
    COUNTRIES.forEach((c, k) => {
      const st = game.countries[k];
      const reached = (st.i + st.d + st.c) / c.pop;
      const loyal = st.d / c.pop;
      let color: number;
      if (test) color = test(k) ? rgba(120, 232, 255) : rgba(70, 92, 124);
      else if (loyal > 0.5) color = rgba(90, 12, 22);
      else if (reached > 0.0005) {
        const t = Math.min(1, Math.pow(reached, 0.45));
        color = rgba(Math.round(132 + 100 * t), Math.round(116 - 94 * t), Math.round(144 - 104 * t));
      } else color = rgba(132, 154, 182);
      palette[k + 1] = color;
    });
    const data = new Uint32Array(img.data.buffer);
    const mapW = 4096;
    const top = 150;
    const usable = 2240;
    for (let y = 0; y < H; y++) {
      const my = top + Math.floor((y / H) * usable);
      for (let x = 0; x < W; x++) {
        const mx = Math.floor((x / W) * mapW);
        data[y * W + x] = palette[ids[my * mapW + mx]];
      }
    }
    g.putImageData(img, 0, 0);
  }, [game.day, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className="mini-map" aria-label="세계 지도" />;
}

/** Not yet reached, customers and regulars as a ring. */
function Donut({ game }: { game: GameState }) {
  const t = game.totals;
  const total = t.h + t.i + t.d + t.c;
  const R = 100;
  const r = 58;
  const parts = [
    { share: (t.h + t.c) / total, cls: 'd-healthy' },
    { share: t.i / total, cls: 'd-buzz' },
    { share: t.d / total, cls: 'd-loyal' },
  ];
  let start = -Math.PI / 2;
  const arcs = parts.map((p) => {
    const sweep = Math.min(p.share, 0.9999) * Math.PI * 2;
    const end = start + sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const d = `M${Math.cos(start) * R} ${Math.sin(start) * R}A${R} ${R} 0 ${large} 1 ${Math.cos(end) * R} ${Math.sin(end) * R}L${Math.cos(end) * r} ${Math.sin(end) * r}A${r} ${r} 0 ${large} 0 ${Math.cos(start) * r} ${Math.sin(start) * r}Z`;
    const mid = start + sweep / 2;
    start = end;
    return { ...p, d, mid };
  });
  return (
    <div className="donut">
      <svg viewBox="-110 -110 220 220" role="img" aria-label={`미개척 ${percent(parts[0].share)}, 고객 ${percent(parts[1].share)}, 단골 ${percent(parts[2].share)}`}>
        {arcs.map((a) => a.share > 0.0005 && <path key={a.cls} d={a.d} className={a.cls} />)}
        {arcs.map(
          (a) =>
            a.share > 0.05 && (
              <text key={a.cls} x={Math.cos(a.mid) * 79} y={Math.sin(a.mid) * 79} className="donut-label">
                {percent(a.share)}
              </text>
            ),
        )}
      </svg>
      <div className="donut-center">
        <span>세계 인구</span>
        <b>{Math.round(total).toLocaleString('ko-KR')}</b>
      </div>
    </div>
  );
}

function StateLists({ game }: { game: GameState }) {
  const s = useStore();
  const columns = useMemo(() => {
    const open: number[] = [];
    const selling: number[] = [];
    const held: number[] = [];
    COUNTRIES.forEach((_, k) => {
      const st = game.countries[k];
      if (st.flags & FLAG.CONQUERED) held.push(k);
      else if (st.i > 0 || st.firstDay >= 0) selling.push(k);
      else open.push(k);
    });
    const byPop = (a: number, b: number) => COUNTRIES[b].pop - COUNTRIES[a].pop;
    return [open.sort(byPop), selling.sort(byPop), held.sort(byPop)];
  }, [game.day]); // eslint-disable-line react-hooks/exhaustive-deps
  const heads = [
    { cls: 'blue', label: '미개척', glyph: <Icon name="flags" size="60%" /> },
    { cls: 'red', label: '진출', glyph: <Icon name="customer" size="60%" /> },
    { cls: 'black', label: '장악', glyph: <Icon name="conquer" size="60%" /> },
  ];
  const go = (k: number) => {
    s.selected = k;
    engine.setSelected(k);
    engine.focusCountry(k);
    s.setPanel(null);
  };
  return (
    <div className="state-lists">
      {columns.map((list, i) => (
        <div key={heads[i].label} className={`state-col ${heads[i].cls}`}>
          <div className="state-head" title={heads[i].label}>
            <span className={`hex-mark ${heads[i].cls}`}>{heads[i].glyph}</span>
            <small>
              {heads[i].label} {list.length}
            </small>
          </div>
          <ul>
            {list.map((k) => (
              <li key={k}>
                <button onClick={() => go(k)}>
                  {COUNTRIES[k].name}
                  {game.countries[k].report >= 0 && <Icon name="report" size="1em" className="row-spy" />}
                  {game.countries[k].sites & SITE.CORP ? <Icon name="corp" size="1em" className="row-spy" /> : null}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Counter({ icon, label, open, shut }: { icon: string; label: string; open: number; shut: number }) {
  return (
    <div className="counter" title={`${label}: 열림 ${open}, 막힘 ${shut}`}>
      <div>
        <Icon name={icon} size="1.4em" />
        <b>{open}</b>
      </div>
      <div className="shut">
        <span className="shut-icon">
          <Icon name={icon} size="1.4em" />
        </span>
        <b>{shut}</b>
      </div>
    </div>
  );
}

function StockBox({ game }: { game: GameState }) {
  const s = useStore();
  const c = game.company;
  const change = priceChange(game);
  const raiseWait = Math.max(0, c.nextRaise - game.day);
  const dividendWait = Math.max(0, c.nextDividend - game.day);
  return (
    <>
      <div className="stock-top">
        <div className="stock-price">
          <b>{won(c.price)}</b>
          <span className={change >= 0 ? 'up' : 'down'}>
            {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(1)}%
          </span>
        </div>
        <dl className="stock-facts">
          <div>
            <dt>시가총액</dt>
            <dd>{eok(marketCap(game))}</dd>
          </div>
          <div>
            <dt>하루 매출</dt>
            <dd>{eok(dailyRevenue(game))}</dd>
          </div>
          <div>
            <dt>최고가</dt>
            <dd>{won(c.peak)}</dd>
          </div>
        </dl>
      </div>
      <PriceChart history={game.history} height={92} />
      <div className="stock-actions">
        <button className="stock-btn" disabled={!canRaise(game)} onClick={() => s.dispatch({ type: 'raise' })}>
          유상증자
          <small>{raiseWait > 0 ? `${raiseWait}일 뒤 가능` : `자금 +${raiseAmount(game)}억, 주가 하락`}</small>
        </button>
        <button className="stock-btn" disabled={!canDividend(game)} onClick={() => s.dispatch({ type: 'dividend' })}>
          배당
          <small>{dividendWait > 0 ? `${dividendWait}일 뒤 가능` : `자금 -${dividendCost(game)}억, 주가 상승`}</small>
        </button>
      </div>
    </>
  );
}

function CorpLine({ corp, game }: { corp: Corp; game: GameState }) {
  const s = useStore();
  const k = corp.country;
  const old = corp.history[Math.max(0, corp.history.length - 8)] ?? corp.price;
  const change = (corp.price - old) / old;
  return (
    <li className="corp-line">
      <button
        className="corp-name"
        onClick={() => {
          s.selected = k;
          engine.setSelected(k);
          engine.focusCountry(k);
          s.setPanel(null);
        }}
      >
        {corpName(game, k)}
        <small>
          지분 {Math.round(corp.stake * 100)}% · {corpWorry(game, corp)}
        </small>
      </button>
      <Sparkline values={corp.history} />
      <span className={`corp-price ${change >= 0 ? 'up' : 'down'}`}>
        {won(corp.price)}
        <small>
          {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(1)}%
        </small>
      </span>
      <RatingChip rating={corp.rating} label={RATINGS[corp.rating]} />
      <button className="corp-act" disabled={!canSupport(game, corp)} onClick={() => s.dispatch({ type: 'support', country: k })} title="돈을 넣어 평가를 끌어올려요">
        증자 {supportCost(game, corp)}억
      </button>
      <button className="corp-act" disabled={!canSellStake(game, corp)} onClick={() => s.dispatch({ type: 'sellStake', country: k })} title="지분 10%를 팔아 자금을 만들어요. 배당이 줄어요">
        매각 +{stakeValue(game, corp)}억
      </button>
    </li>
  );
}

/** The whole group on one board: the parent on top, every local listed company under it. */
function StockBoard({ game }: { game: GameState }) {
  const c = game.company;
  const change = priceChange(game);
  const opinion = c.watch >= 0 ? '관리종목' : isOverheated(game) ? '투자경고' : OPINIONS[c.rating];
  const corps = [...game.corps].sort((a, b) => COUNTRIES[b.country].pop - COUNTRIES[a.country].pop);
  return (
    <div className="stock-board">
      <div className="board-parent">
        <div>
          <span>주식회사 {game.name}</span>
          <b className={change >= 0 ? 'up' : 'down'}>
            {won(c.price)} {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(1)}%
          </b>
        </div>
        <div className="board-opinion">
          <small>증권가 의견</small>
          <RatingChip rating={c.watch >= 0 ? 0 : isOverheated(game) ? 1 : c.rating} label={opinion} />
        </div>
      </div>
      {c.watch >= 0 ? (
        <p className="stock-warn">관리종목이에요. {COMPANY.watchDays - (game.day - c.watch)}일 안에 주가 {won(COMPANY.delistPrice)} 위에서 {COMPANY.recoverDays}일을 버텨야 해요. 지금 {c.recoverDays}일째예요.</p>
      ) : (
        c.price < COMPANY.delistPrice * 1.6 && <p className="stock-warn">주가가 {won(COMPANY.delistPrice)} 아래로 {COMPANY.delistDays}일 머물면 관리종목이 돼요.</p>
      )}
      <h4>현지 법인 {game.corps.length}개</h4>
      {corps.length === 0 ? (
        <p className="board-empty">아직 없어요. 보고서를 받은 나라를 누르면 현지 법인을 세울 수 있어요. 법인마다 주가가 따로 오르내리고, 증권가가 위험과 좋음으로 평가해요.</p>
      ) : (
        <ul className="corp-list">
          {corps.map((corp) => (
            <CorpLine key={corp.country} corp={corp} game={game} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function WorldPanel({ game }: { game: GameState }) {
  const s = useStore();
  const [filter, setFilter] = useState<EnvKey | null>(null);
  const bottom = s.worldTab;
  const setBottom = (tab: WorldTab) => {
    s.worldTab = tab;
    s.notify();
  };
  const t = game.totals;
  const rival = rivalFraction(game);
  const daysLeft = game.rivalRate > 0 ? Math.ceil((rivalRequired(game) - game.rival) / game.rivalRate) : null;

  const counts = useMemo(() => {
    const c = { borderOpen: 0, borderShut: 0, portOpen: 0, portShut: 0, airOpen: 0, airShut: 0 };
    COUNTRIES.forEach((def, k) => {
      const f = game.countries[k].flags;
      if (def.neighbors.length) f & FLAG.BORDER ? c.borderShut++ : c.borderOpen++;
      if (def.ports.length) f & FLAG.PORT ? c.portShut++ : c.portOpen++;
      if (def.airports.length) f & FLAG.AIRPORT ? c.airShut++ : c.airOpen++;
    });
    return c;
  }, [game.day]); // eslint-disable-line react-hooks/exhaustive-deps

  const labs = useMemo(() => {
    return COUNTRIES.map((c, k) => {
      const st = game.countries[k];
      return { k, share: st.flags & FLAG.CONQUERED ? 0 : c.lab * Math.pow((st.h + st.c + st.i * 0.5) / c.pop, 1.2) };
    })
      .sort((a, b) => b.share - a.share)
      .slice(0, 3);
  }, [game.day]); // eslint-disable-line react-hooks/exhaustive-deps

  const priority = game.fear > 0.3 ? '최우선' : game.fear > 0.1 || game.stats.addict > 10 ? '높음' : game.stats.hype > 10 ? '보통' : '낮음';

  return (
    <div className="panel world" style={{ backgroundImage: `url(${asset('images/panels/world.webp')})` }}>
      <button className="ev-close world-close" onClick={() => s.setPanel(null)} aria-label="지도로 돌아가기" title="지도로 돌아가기 (Esc)">
        <svg viewBox="0 0 12 12" width="16" height="16" aria-hidden>
          <path d="M1 1 L11 11 M11 1 L1 11" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </button>

      <div className="w-col">
        <section className="w-box w-map">
          <div className="filters" role="group" aria-label="나라 조건 보기">
            {FILTERS.map((f) => (
              <button key={f.key} className={filter === f.key ? 'on' : ''} onClick={() => setFilter(filter === f.key ? null : f.key)} title={f.label} aria-label={f.label}>
                <Icon name={f.icon} size="1.3em" />
              </button>
            ))}
            <span className="filter-name">{FILTERS.find((f) => f.key === filter)?.label ?? ''}</span>
          </div>
          <MiniMap game={game} filter={filter} />
        </section>
        <section className="w-box w-states">
          <h3>나라 상태</h3>
          <StateLists game={game} />
        </section>
      </div>

      <div className="w-col center">
        <header className="w-title">
          <h2>주식회사 {game.name}</h2>
          <p>{worldStatus(game)}</p>
        </header>
        <section className="w-box w-donut">{bottom === 'stock' ? <StockBoard game={game} /> : <Donut game={game} />}</section>
        <section className="w-box w-stats">
          <div className="w-tabs" role="tablist">
            {(
              [
                ['stats', '통계'],
                ['stock', '주식'],
                ['news', '소식'],
              ] as const
            ).map(([id, name]) => (
              <button key={id} role="tab" aria-selected={bottom === id} className={bottom === id ? 'on' : ''} onClick={() => setBottom(id)}>
                {name}
              </button>
            ))}
          </div>
          {bottom === 'stock' && <StockBox game={game} />}
          {bottom === 'news' && (
            <ul className="w-news">
              {[...game.newsLog].reverse().map((n) => (
                <li key={n.id} className={`level-${n.level}`}>
                  <time>{dateOf(n.day)}</time>
                  {n.text}
                </li>
              ))}
            </ul>
          )}
          {bottom === 'stats' && (
            <>
              <div className="stat-row">
                <span className="hex-mark blue">
                  <Icon name="flags" size="58%" />
                </span>
                <div>
                  <span>미개척</span>
                  <b>{Math.round(t.h).toLocaleString('ko-KR')}</b>
                </div>
              </div>
              <div className="stat-row">
                <span className="hex-mark red">
                  <Icon name="customer" size="58%" />
                </span>
                <div>
                  <span>고객</span>
                  <b>{Math.round(t.i).toLocaleString('ko-KR')}</b>
                </div>
              </div>
              <div className="stat-row">
                <span className="hex-mark black">
                  <Icon name="loyal" size="58%" />
                </span>
                <div>
                  <span>단골</span>
                  <b>{Math.round(t.d).toLocaleString('ko-KR')}</b>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <div className="w-col">
        <section className="w-counters">
          <Counter icon="gate" label="육로 통관" open={counts.borderOpen} shut={counts.borderShut} />
          <Counter icon="ship" label="항구 통관" open={counts.portOpen} shut={counts.portShut} />
          <Counter icon="plane" label="항공 수입" open={counts.airOpen} shut={counts.airShut} />
        </section>
        <section className="w-box w-rival">
          <h3>경쟁사 대항마</h3>
          <div className="rival-top">
            <div className="flask" aria-hidden style={{ maskImage: `url(${asset('icons/jar.webp')})`, WebkitMaskImage: `url(${asset('icons/jar.webp')})` }}>
              <span className="flask-fill" style={{ height: `${Math.min(100, rival * 100)}%` }} />
            </div>
            <div className="rival-lines">
              <p>
                상태: <b>{game.rivalDeployed ? '세계 출시' : game.rivalStarted ? '개발 중' : game.detected ? '개발 준비' : '아직 모름'}</b>
              </p>
              <p className="rival-pct">{percent(rival, 1)}</p>
              {game.rivalStarted && !game.rivalDeployed && daysLeft !== null && (
                <>
                  <p>출시까지 {people(daysLeft)}일</p>
                  <p className="rival-eta">예상 출시일 {dateOf(game.day + daysLeft)}</p>
                </>
              )}
              <span className="rival-bar">
                <i style={{ width: percent(rival, 1) }} />
              </span>
            </div>
          </div>
          <h4>연구를 이끄는 나라</h4>
          <ol className="labs">
            {game.rivalStarted ? labs.map((l) => <li key={l.k}>{COUNTRIES[l.k].name}</li>) : <li className="dim">아직 없어요</li>}
          </ol>
          <h4>업계 경계 수준</h4>
          <p className="priority">{game.rivalStarted ? priority : '없음'}</p>
          <HistoryGraph history={game.history} height={200} />
        </section>
      </div>
    </div>
  );
}
