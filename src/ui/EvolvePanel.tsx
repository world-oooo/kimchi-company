import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COMBOS, KIMCHI, KIMCHIS } from '../data/kimchis';
import { ALL_TRAITS, CHILDREN, TRAITS } from '../data/traits';
import { COUNTRIES, TOTAL_POP } from '../data/world';
import { useStore } from '../game/store';
import { dailyRevenue } from '../sim/company';
import { fitOf, hasProduct, knowsMarket, regionName } from '../sim/market';
import { canEvolve, devolveCost, evolveCost, freeLab, isHoldingChildren, isUnlocked, labSpeed } from '../sim/stats';
import type { Effects, EnvKey, GameState, Tab, TraitDef } from '../sim/types';
import { Cutout, Icon } from './Icon';
import { Meter } from './MarketCard';
import { asset, dateOf, eok, people, won } from './util';

type View = Tab | 'overview';

const TABS: { id: View; name: string }[] = [
  { id: 'overview', name: '개요' },
  { id: 'product', name: '제품' },
  { id: 'route', name: '유통' },
  { id: 'taste', name: '맛' },
  { id: 'biz', name: '경영' },
];

const BODY: Record<Tab, string> = { product: 'body_prod', route: 'body_trans', taste: 'body_symp', biz: 'body_abil' };

const ENV_NAME: Record<EnvKey, string> = {
  hot: '더운 나라',
  cold: '추운 나라',
  rich: '부유한 나라',
  poor: '가난한 나라',
  urban: '도시',
  rural: '농촌',
  humid: '습한 나라',
  arid: '건조한 나라',
};

interface Chip {
  text: string;
  tone: 'buzz' | 'hype' | 'addict' | 'plain' | 'rival';
}

export function describeEffects(fx: Effects, knock?: number): Chip[] {
  const chips: Chip[] = [];
  const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);
  if (fx.buzz) chips.push({ text: `입소문 ${signed(fx.buzz)}`, tone: 'buzz' });
  if (fx.hype) chips.push({ text: `화제성 ${signed(fx.hype)}`, tone: 'hype' });
  if (fx.addict) chips.push({ text: `중독성 ${signed(fx.addict)}`, tone: 'addict' });
  if (fx.air) chips.push({ text: '비행기 유통 증가', tone: 'plain' });
  if (fx.sea) chips.push({ text: '배 유통 증가', tone: 'plain' });
  if (fx.land) chips.push({ text: '육로 유통 증가', tone: 'plain' });
  if (fx.hop) chips.push({ text: '바다 건너 입소문 증가', tone: 'plain' });
  if (fx.informants) chips.push({ text: `정보원 자리 +${fx.informants}`, tone: 'plain' });
  if (fx.reportSpeed) chips.push({ text: `보고 ${Math.round(fx.reportSpeed * 100)}% 빠르게`, tone: 'plain' });
  if (fx.env) for (const [k, v] of Object.entries(fx.env)) chips.push({ text: `${ENV_NAME[k as EnvKey]} ${v! > 0 ? '+' : ''}${Math.round(v! * 100)}%`, tone: 'plain' });
  if (fx.trend) chips.push({ text: fx.trend > 0 ? '유행 증가' : '유행 감소', tone: 'plain' });
  if (fx.research) chips.push({ text: `경쟁사 연구 ${Math.round(fx.research * 100)}%`, tone: 'rival' });
  if (fx.rivalReq) chips.push({ text: `경쟁사 필요 연구량 +${Math.round(fx.rivalReq * 100)}%`, tone: 'rival' });
  if (knock) chips.push({ text: `경쟁사 진행 -${Math.round(knock * 100)}%`, tone: 'rival' });
  return chips;
}

function StatBar({ label, value, max, tone }: { label: string; value: number; max: number; tone: string }) {
  return (
    <div className={`stat ${tone}`} title={`${label} ${Math.round(value)}`}>
      <span>{label}</span>
      <span className="stat-bar">
        <i style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} />
      </span>
    </div>
  );
}

function Hex({ t, game, x, y, size, selected, flash, onSelect, onEvolve }: { t: TraitDef; game: GameState; x: number; y: number; size: number; selected: boolean; flash: boolean; onSelect: () => void; onEvolve: () => void }) {
  const state = game.traits[t.id];
  const dev = game.devs.find((d) => d.trait === t.id);
  const open = isUnlocked(game, t);
  const cost = evolveCost(game, t);
  const affordable = !state && open && cost <= game.cash;
  const look = state === 'evolved' ? 'evolved' : state === 'trended' ? 'trended' : dev ? 'developing' : open ? (affordable ? 'can' : 'short') : 'locked';
  const cls = ['hex', look, selected ? 'selected' : '', flash ? 'flash' : ''].join(' ');
  return (
    <button className={cls} style={{ left: x, top: y, width: size, height: size * 1.1547 }} onClick={onSelect} onDoubleClick={onEvolve} aria-label={`${t.name}${state ? ', 완료' : dev ? ', 개발 중' : open ? `, ${cost}억` : ', 잠김'}`} aria-pressed={selected}>
      <span className="hex-rim" />
      <span className="hex-face">
        {t.product ? <Cutout kimchi={t.product} className="hex-cutout" /> : <Icon name={t.icon} size={size * 0.56} />}
        {!state && !dev && open && <span className="hex-cost">{cost}</span>}
        {dev && <span className="hex-cost">{dev.done - game.day}일</span>}
      </span>
    </button>
  );
}

function Board({ tab, game, selected, setSelected, flash, evolve }: { tab: Tab; game: GameState; selected: string | null; setSelected: (id: string) => void; flash: string | null; evolve: (t: TraitDef) => void }) {
  const traits = useMemo(() => ALL_TRAITS.filter((t) => t.tab === tab), [tab]);
  const boardRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 900, h: 520 });
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Cells touch, the way a honeycomb does: one width across, three quarters of a height down.
  const layout = useMemo(() => {
    const xs = traits.map((t) => t.q + (t.r % 2 ? 0.5 : 0));
    const ys = traits.map((t) => t.r);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const cols = maxX - minX + 1;
    const rows = maxY - minY;
    const pad = 16;
    const size = Math.min((box.w - pad * 2) / cols, (box.h - pad * 2) / (rows * 0.866 + 1.155), 142);
    const stepX = size;
    const stepY = size * 0.866;
    const totalW = cols * stepX;
    const totalH = rows * stepY + size * 1.1547;
    const ox = (box.w - totalW) / 2;
    const oy = (box.h - totalH) / 2;
    const pos: Record<string, { x: number; y: number }> = {};
    for (const t of traits) pos[t.id] = { x: ox + (t.q + (t.r % 2 ? 0.5 : 0) - minX) * stepX, y: oy + (t.r - minY) * stepY };
    return { size, pos, ox, oy };
  }, [traits, box]);

  // Faint empty cells across the whole board, so the grid reads even where nothing can grow.
  const { size, ox, oy } = layout;
  const ghost = useMemo(() => {
    const h = size * 1.1547;
    const cells: string[] = [];
    const stepY = size * 0.866;
    for (let row = -6; row < 16; row++) {
      for (let col = -8; col < 22; col++) {
        const x = ox + (col + (((row % 2) + 2) % 2 ? 0.5 : 0)) * size;
        const y = oy + row * stepY;
        if (x + size < 0 || y + h < 0 || x > box.w || y > box.h) continue;
        cells.push(`M${x + size / 2} ${y}L${x + size} ${y + h / 4}L${x + size} ${y + (h * 3) / 4}L${x + size / 2} ${y + h}L${x} ${y + (h * 3) / 4}L${x} ${y + h / 4}Z`);
      }
    }
    return cells.join('');
  }, [size, ox, oy, box]);

  return (
    <div className="ev-board" ref={boardRef} style={{ backgroundImage: `url(${asset('images/panels/board.webp')})` }}>
      <svg className="ghost-grid" width={box.w} height={box.h} aria-hidden>
        <path d={ghost} />
        {traits.flatMap((t) =>
          t.parents
            .filter((p) => layout.pos[p] && game.traits[p])
            .map((p) => {
              const a = layout.pos[p];
              const b = layout.pos[t.id];
              const half = size / 2;
              const hh = (size * 1.1547) / 2;
              return <line key={`${p}-${t.id}`} className={game.traits[t.id] ? 'done' : 'open'} x1={a.x + half} y1={a.y + hh} x2={b.x + half} y2={b.y + hh} />;
            }),
        )}
      </svg>
      {traits.map((t) => (
        <Hex key={t.id} t={t} game={game} x={layout.pos[t.id].x} y={layout.pos[t.id].y} size={size} selected={selected === t.id} flash={flash === t.id} onSelect={() => setSelected(t.id)} onEvolve={() => evolve(t)} />
      ))}
    </div>
  );
}

/** What a kimchi is like, and where the reports say it would do well. */
function ProductFacts({ t, game }: { t: TraitDef; game: GameState }) {
  const p = KIMCHI[t.product!];
  const reported = COUNTRIES.map((_, k) => k).filter((k) => knowsMarket(game, k));
  const best = reported
    .map((k) => ({ k, fit: fitOf(game, k, p.id) }))
    .sort((a, b) => b.fit - a.fit)
    .slice(0, 3);
  return (
    <div className="product-facts">
      <span>
        매운맛 <Meter value={p.spice} />
      </span>
      <span>
        신맛 <Meter value={p.sour} />
      </span>
      <span>
        값 <Meter value={p.price} />
      </span>
      <span>{p.jeotgal ? '젓갈 있음' : '젓갈 없음'}</span>
      <span>{p.shelf}일 보관</span>
      {best.length > 0 && (
        <span className="pf-best">
          보고서 기준 잘 맞는 곳: {best.map((x) => `${COUNTRIES[x.k].name} ${Math.round(x.fit * 100)}%`).join(', ')}
        </span>
      )}
    </div>
  );
}

function Info({ t, game, onEvolve }: { t: TraitDef; game: GameState; onEvolve: () => void }) {
  const s = useStore();
  const state = game.traits[t.id];
  const dev = game.devs.find((d) => d.trait === t.id);
  const open = isUnlocked(game, t);
  const cost = evolveCost(game, t);
  const chips = describeEffects(t.fx, t.knock);
  const backCost = devolveCost(game, t);
  const held = isHoldingChildren(game, t, CHILDREN[t.id] ?? []);
  const lab = t.rd ? freeLab(game) : null;
  const anyLab = game.sites.some((x) => x.kind === 'lab');
  return (
    <section className="ev-info">
      <h3>{t.name}</h3>
      <div className="ev-info-body">
        <span className={`info-hex ${state ? 'on' : ''}`}>{t.product ? <Cutout kimchi={t.product} /> : <Icon name={t.icon} size="62%" />}</span>
        <div className="info-text">
          <p>{t.desc}</p>
          {t.product && <ProductFacts t={t} game={game} />}
          <div className="chips">
            {chips.map((c) => (
              <span key={c.text} className={`chip ${c.tone}`}>
                {c.text}
              </span>
            ))}
          </div>
        </div>
        <div className="info-buy">
          {!state && !dev && (
            <>
              <span className="buy-label">{t.rd ? `개발비${lab !== null ? ` · ${Math.ceil(t.rd / labSpeed(lab))}일` : ` · 약 ${t.rd}일`}` : '비용'}</span>
              <b className="buy-cost">{cost}억</b>
              <button className="btn evolve-go" disabled={!canEvolve(game, t)} onClick={onEvolve}>
                <Icon name={t.rd ? 'lab' : 'coins'} size="1.1em" />
                {t.rd ? '개발' : '개량'}
              </button>
              {t.rd && !anyLab && <span className="note">연구소가 먼저 있어야 해요</span>}
              {t.rd && anyLab && lab === null && <span className="note">연구소가 다른 일을 하고 있어요</span>}
              {(!t.rd || lab !== null) && !open && <span className="note">이어진 항목을 먼저 끝내세요</span>}
              {(!t.rd || lab !== null) && open && cost > game.cash && <span className="note">자금 {cost - game.cash}억 부족</span>}
            </>
          )}
          {dev && (
            <>
              <span className="buy-label">{COUNTRIES[dev.lab].name} 연구소</span>
              <b className="buy-cost">{dev.done - game.day}일 남음</b>
            </>
          )}
          {state && t.rd && <span className="buy-label">개발을 마쳤어요</span>}
          {state && !t.rd && (
            <>
              <span className="buy-label">{state === 'trended' ? '유행으로 생겼어요' : '개량했어요'}</span>
              <b className="buy-cost">{backCost}억</b>
              <button className="btn devolve-go" disabled={held || backCost > game.cash} onClick={() => s.dispatch({ type: 'devolve', trait: t.id })}>
                되돌리기
              </button>
              {held && <span className="note">이어진 개량을 먼저 되돌리세요</span>}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function TrendGraph({ game }: { game: GameState }) {
  const W = 400;
  const H = 150;
  const points = game.history;
  if (points.length < 2) return <p className="dim note-center">기록이 쌓이면 그래프가 나타나요</p>;
  const firstDay = points[0].day;
  const span = Math.max(1, points[points.length - 1].day - firstDay);
  const peak = Math.max(20, ...points.map((p) => Math.max(p.buzz, p.hype, p.addict)));
  const line = (key: 'buzz' | 'hype' | 'addict') => points.map((p, i) => `${i ? 'L' : 'M'}${(((p.day - firstDay) / span) * W).toFixed(1)},${(H - (Math.max(0, p[key]) / peak) * H).toFixed(1)}`).join('');
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="입소문, 화제성, 중독성의 변화">
      <path d={line('buzz')} className="t-buzz" vectorEffect="non-scaling-stroke" />
      <path d={line('hype')} className="t-hype" vectorEffect="non-scaling-stroke" />
      <path d={line('addict')} className="t-addict" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The company at a glance: where everything is and what it sells. */
function Overview({ game }: { game: GameState }) {
  const t = game.totals;
  const earned = COMBOS.filter((c) => game.combos.includes(c.id));
  const labs = game.sites.filter((x) => x.kind === 'lab');
  const factories = game.sites.filter((x) => x.kind === 'factory' && x.country !== game.startCountry);
  const listSites = (sites: typeof labs) => (sites.length ? sites.map((x) => `${COUNTRIES[x.country].name}${x.readyOn > game.day ? ' (짓는 중)' : ''}`).join(', ') : '없음');
  const stats: [string, string][] = [
    ['창립일', dateOf(0)],
    ['현재 주가', won(game.company.price)],
    ['하루 매출', eok(dailyRevenue(game))],
    ['쓴 자금', `${Math.max(0, game.cashEarned - game.cash)}억`],
    ['오늘 새 고객', people(t.newI)],
    ['오늘 새 단골', people(t.newD)],
  ];
  return (
    <>
      <main className="ev-left">
        <div className="ev-stage company-stage" style={{ backgroundImage: `url(${asset('images/moments/hq.webp')})` }}>
          <div className="company-card">
            <h3>주식회사 {game.name}</h3>
            <dl>
              <div>
                <dt>
                  <Icon name="hq" size="1.2em" /> 본사
                </dt>
                <dd>
                  {COUNTRIES[game.startCountry].name} · {regionName(game.startCountry)}
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="lab" size="1.2em" /> 연구소
                </dt>
                <dd>{listSites(labs)}</dd>
              </div>
              <div>
                <dt>
                  <Icon name="factory" size="1.2em" /> 해외 공장
                </dt>
                <dd>{listSites(factories)}</dd>
              </div>
              <div>
                <dt>
                  <Icon name="corp" size="1.2em" /> 현지 법인
                </dt>
                <dd>{game.corps.length ? game.corps.map((c) => COUNTRIES[c.country].name).join(', ') : '없음'}</dd>
              </div>
            </dl>
            <h4>파는 김치</h4>
            <div className="range-row">
              {KIMCHIS.filter((p) => hasProduct(game, p.id)).map((p) => (
                <span key={p.id} className="range-item" title={p.tagline}>
                  <Cutout kimchi={p.id} />
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        </div>
        <section className="ev-keystats">
          <h3>핵심 수치</h3>
          <dl>
            {stats.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <aside className="ev-right">
        <section className="ev-history">
          <h3>개량 기록</h3>
          <ol>
            {[...game.evolutionLog].reverse().map((e, i) => (
              <li key={`${e.trait}-${e.day}-${i}`} className={e.how}>
                <span className="mini-hex">
                  <Icon name={TRAITS[e.trait].icon} size="70%" />
                </span>
                <span>
                  {TRAITS[e.trait].name}
                  {e.how === 'trended' && <small> 유행</small>}
                  {e.how === 'devolved' && <small> 되돌림</small>}
                </span>
                <time>{dateOf(e.day)}</time>
              </li>
            ))}
            {game.evolutionLog.length === 0 && <li className="dim">아직 개량하지 않았어요</li>}
          </ol>
          {earned.length > 0 && (
            <p className="combo-line" title={earned.map((c) => c.desc).join('\n')}>
              발견한 조합: {earned.map((c) => c.name).join(', ')}
            </p>
          )}
        </section>
        <section className="ev-trend">
          <h3>추세</h3>
          <TrendGraph game={game} />
          <p className="trend-key">
            <i className="t-buzz" />
            입소문
            <i className="t-hype" />
            화제성
            <i className="t-addict" />
            중독성
          </p>
        </section>
      </aside>
    </>
  );
}

export function EvolvePanel({ game }: { game: GameState }) {
  const s = useStore();
  const [view, setView] = useState<View>(game.sites.some((x) => x.kind === 'lab') ? 'product' : 'route');
  const tab: Tab | null = view === 'overview' ? null : view;
  const traits = useMemo(() => (tab ? ALL_TRAITS.filter((t) => t.tab === tab) : []), [tab]);
  const [selected, setSelected] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!tab) return;
    // Land on something useful: the first thing that can be bought, or else the first open cell.
    const first = traits.find((t) => canEvolve(game, t)) ?? traits.find((t) => !game.traits[t.id] && isUnlocked(game, t)) ?? traits[0];
    setSelected(first?.id ?? null);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = selected ? traits.find((t) => t.id === selected) : undefined;

  const evolve = (t: TraitDef) => {
    if (s.dispatch({ type: 'evolve', trait: t.id })) {
      setFlash(t.id);
      window.setTimeout(() => setFlash(null), 500);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && current && !game.traits[current.id]) evolve(current);
      if (e.key === '[' || e.key === ']') {
        const i = TABS.findIndex((x) => x.id === view);
        setView(TABS[(i + (e.key === ']' ? 1 : TABS.length - 1)) % TABS.length].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const st = game.stats;
  const reached = (game.totals.i + game.totals.d + game.totals.c) / TOTAL_POP;
  const spot = current?.product ?? game.kimchi;
  return (
    <div className={`panel evolve ${tab ? `tab-${tab}` : 'tab-overview'}`}>
      <header className="ev-title">
        <h2>주식회사 {game.name}</h2>
      </header>
      <div className="ev-tools">
        <div className="ev-tabs" role="tablist">
          {TABS.map((x) => (
            <button key={x.id} role="tab" aria-selected={view === x.id} className={view === x.id ? 'on' : ''} onClick={() => setView(x.id)}>
              {x.name}
            </button>
          ))}
        </div>
        <button className="ev-close" onClick={() => s.setPanel(null)} aria-label="지도로 돌아가기" title="지도로 돌아가기 (Esc)">
          <svg viewBox="0 0 12 12" width="16" height="16" aria-hidden>
            <path d="M1 1 L11 11 M11 1 L1 11" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
      </div>

      {tab ? (
        <>
          <main className="ev-left">
            <Board tab={tab} game={game} selected={selected} setSelected={setSelected} flash={flash} evolve={evolve} />
            {current && <Info t={current} game={game} onEvolve={() => evolve(current)} />}
          </main>
          <aside className="ev-right">
            <div className="ev-spot">
              <Cutout kimchi={spot} key={spot} />
            </div>
            <div className="ev-body">
              <img src={asset(`images/panels/${BODY[tab]}.webp`)} alt="" draggable={false} key={tab} />
              <p>{tab === 'product' ? `파는 김치 ${KIMCHIS.filter((p) => hasProduct(game, p.id)).length}종 / 전체 ${KIMCHIS.length}종` : `인류의 ${(reached * 100).toFixed(reached < 0.01 ? 2 : 0)}%가 우리 김치를 먹어 봤어요`}</p>
            </div>
          </aside>
        </>
      ) : (
        <Overview game={game} />
      )}

      <footer className="ev-stats">
        <div className="ev-cash">
          <Icon name="coins" size="1.3em" />
          자금 <b>{game.cash}억</b>
        </div>
        <StatBar label="입소문" value={st.buzz} max={100} tone="buzz" />
        <StatBar label="화제성" value={st.hype} max={100} tone="hype" />
        <StatBar label="중독성" value={st.addict} max={90} tone="addict" />
      </footer>
    </div>
  );
}
