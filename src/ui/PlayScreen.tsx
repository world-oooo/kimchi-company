import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TRAITS, ALL_TRAITS } from '../data/traits';
import { COUNTRIES, TOTAL_POP } from '../data/world';
import { store, useStore, type Speed } from '../game/store';
import { engine } from '../render/engine';
import { isOverheated, priceChange } from '../sim/company';
import { OPINIONS, RATINGS } from '../sim/constants';
import { informantLimit } from '../sim/market';
import { canEvolve, evolveCost, isUnlocked, rivalFraction } from '../sim/stats';
import type { GameState, NewsItem } from '../sim/types';
import { countryTags, PopulationBar, RatingChip, Routes, StatusChips } from './CountryFacts';
import { DecisionModal } from './DecisionModal';
import { EvolvePanel } from './EvolvePanel';
import { Icon } from './Icon';
import { MarketCard } from './MarketCard';
import { MomentModal } from './MomentModal';
import { ReportModal } from './ReportModal';
import { SettingsPanel } from './SettingsPanel';
import { Tips } from './Tips';
import { asset, dateOf, people, percent, won } from './util';
import { WorldPanel } from './WorldPanel';

const SCROLL_PX_PER_SEC = 120;

/** Headlines scroll across the top like a news crawl. The next one starts when this one has passed. */
function NewsBar({ game }: { game: GameState }) {
  const [item, setItem] = useState<NewsItem | null>(null);
  const [open, setOpen] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const showing = useRef(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (showing.current) return;
      const next = store.nextHeadline();
      if (next) {
        showing.current = true;
        setItem(next);
      }
    }, 300);
    return () => window.clearInterval(id);
  }, []);

  useLayoutEffect(() => {
    const el = text.current;
    const box = track.current;
    if (!el || !box || !item) return;
    const distance = box.clientWidth + el.offsetWidth;
    const animation = el.animate([{ transform: `translateX(${box.clientWidth}px)` }, { transform: `translateX(${-el.offsetWidth}px)` }], {
      duration: (distance / SCROLL_PX_PER_SEC) * 1000,
      easing: 'linear',
      fill: 'forwards',
    });
    animation.onfinish = () => {
      showing.current = false;
      setItem(null);
    };
    return () => animation.cancel();
  }, [item]);

  return (
    <div className="news-bar">
      <button className="news-tab" onClick={() => store.openWorld('news')} title="소식 보기" style={{ backgroundImage: `linear-gradient(rgba(5, 40, 30, 0.2), rgba(5, 40, 30, 0.55)), url(${asset('map/earth.webp')})` }}>
        뉴스
      </button>
      <div className="news-track" ref={track}>
        {item && (
          <span ref={text} key={item.id} className={`crawl level-${item.level}`}>
            {item.level === 2 && <b>속보</b>}
            {item.text}
          </span>
        )}
      </div>
      <button className={`news-more ${open ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-label="지난 뉴스" aria-expanded={open}>
        <svg viewBox="0 0 16 10" width="20" height="12" aria-hidden>
          <path d="M1.5 2 L8 8 L14.5 2" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul className="news-drop">
          {[...game.newsLog]
            .reverse()
            .slice(0, 8)
            .map((n) => (
              <li key={n.id} className={`level-${n.level}`}>
                <time>{dateOf(n.day)}</time>
                {n.text}
              </li>
            ))}
          {game.newsLog.length === 0 && <li className="dim">아직 소식이 없어요</li>}
        </ul>
      )}
    </div>
  );
}

const SPEEDS: { v: Speed; label: string }[] = [
  { v: 1, label: '1배속' },
  { v: 2, label: '2배속' },
  { v: 3, label: '3배속' },
];

/** What the exchange and analysts are saying about the company right now. */
export function companyLabel(game: GameState): { label: string; rating: number; title: string } {
  if (game.company.watch >= 0) return { label: '관리종목', rating: 0, title: '상장폐지 위기예요' };
  if (isOverheated(game)) return { label: '과열', rating: 1, title: '단기간에 너무 올라 거래소가 투자경고를 냈어요' };
  return { label: RATINGS[game.company.rating], rating: game.company.rating, title: `증권가 투자의견: ${OPINIONS[game.company.rating]}` };
}

function TimeBox({ game }: { game: GameState }) {
  const s = useStore();
  const change = priceChange(game);
  const label = companyLabel(game);
  return (
    <div className="time-box">
      <div className="time-top">
        <strong>{dateOf(game.day)}</strong>
        <button className="menu-x" onClick={() => s.setPanel('settings')} aria-label="설정" title="설정 (Esc)">
          <svg viewBox="0 0 12 12" width="14" height="14" aria-hidden>
            <path d="M1 1 L11 11 M11 1 L1 11" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      </div>
      <div className="speed" role="group" aria-label="시간 속도">
        <button className={s.paused ? 'on' : ''} onClick={() => s.togglePause()} aria-label="일시정지" title="일시정지 (스페이스)">
          <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden>
            <rect x="1.5" y="1" width="2.6" height="8" fill="currentColor" />
            <rect x="5.9" y="1" width="2.6" height="8" fill="currentColor" />
          </svg>
        </button>
        {SPEEDS.map(({ v, label: name }) => (
          <button key={v} className={!s.paused && s.speed === v ? 'on' : ''} onClick={() => s.setSpeed(v)} aria-label={name} title={`${name} (${v})`}>
            <svg viewBox={`0 0 ${v * 6 + 2} 10`} height="12" width={(v * 6 + 2) * 1.2} aria-hidden>
              {Array.from({ length: v }, (_, i) => (
                <path key={i} d={`M${i * 6 + 0.5} 1 L${i * 6 + 6.5} 5 L${i * 6 + 0.5} 9 Z`} fill="currentColor" />
              ))}
            </svg>
          </button>
        ))}
      </div>
      <button className={`ticker ${change >= 0 ? 'up' : 'down'}`} onClick={() => s.openWorld('stock')} title={label.title}>
        <Icon name="stock" size="1.2em" />
        주가
        <b>{won(game.company.price)}</b>
        <em>
          {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(1)}%
        </em>
        <RatingChip rating={label.rating} label={label.label} />
      </button>
    </div>
  );
}

function KimchiBox({ game }: { game: GameState }) {
  const s = useStore();
  const options = ALL_TRAITS.filter((t) => !game.traits[t.id] && !game.devs.some((d) => d.trait === t.id) && isUnlocked(game, t));
  const cheapest = options.length ? Math.min(...options.map((t) => evolveCost(game, t))) : 0;
  const affordable = options.filter((t) => canEvolve(game, t)).length;
  const fill = cheapest > 0 ? Math.min(1, game.cash / cheapest) : 1;
  const last = useRef(game.cash);
  const [gain, setGain] = useState<{ id: number; n: number } | null>(null);
  useEffect(() => {
    const delta = game.cash - last.current;
    last.current = game.cash;
    if (delta > 0) setGain({ id: performance.now(), n: delta });
  }, [game.cash]);
  return (
    <button className={`hud-corner kimchi-box ${affordable > 0 ? 'ready' : ''}`} onClick={() => s.setPanel('evolve')} title="김치 개량 (E)">
      <span className="corner-head">
        김치
        <span className="corner-tag red">
          <Icon name="chili" size="1.15em" />
        </span>
        {affordable > 0 && <em>{affordable}개 개량 가능</em>}
      </span>
      <span className="corner-bar red">
        <i style={{ width: `${fill * 100}%` }} />
        <span className="corner-value">
          <Icon name="coins" size="1.2em" />
          <b>{game.cash}억</b>
          {gain && (
            <small key={gain.id} className="plus">
              +{gain.n}억
            </small>
          )}
        </span>
      </span>
    </button>
  );
}

function RivalBox({ game }: { game: GameState }) {
  const s = useStore();
  const rival = rivalFraction(game);
  return (
    <button className={`hud-corner rival-box-mini ${game.rivalDeployed ? 'done' : ''}`} onClick={() => s.openWorld('stats')} title="세계 시장 (W)">
      <span className="corner-head">
        세계
        <span className="corner-tag blue">
          <Icon name="jar" size="1.15em" />
        </span>
        <em>{game.rivalDeployed ? '경쟁사 대항마 출시' : game.rivalStarted ? '경쟁사 대항마 개발 중' : game.detected ? '곧 개발 시작' : '아직 아무도 신경 안 써요'}</em>
      </span>
      <span className="corner-bar blue">
        <i style={{ width: percent(rival, 1) }} />
        <span className="corner-value">
          <Icon name="jar" size="1.1em" />
          <b>{percent(rival)}</b>
        </span>
      </span>
    </button>
  );
}

/** The street market changes as kimchi takes it over. */
function marketFor(customers: number, loyal: number, population: number): string {
  const reached = (customers + loyal) / population;
  const name = reached > 0.55 ? 'market_full' : reached > 0.08 ? 'market_mid' : 'market_new';
  return asset(`images/thumbs/${name}.webp`);
}

function CenterBox({ game }: { game: GameState }) {
  const s = useStore();
  const k = s.selected;
  const t = game.totals;
  const row = k >= 0 ? game.countries[k] : { h: t.h, i: t.i, d: t.d, c: t.c };
  const population = k >= 0 ? COUNTRIES[k].pop : TOTAL_POP;
  const name = k >= 0 ? COUNTRIES[k].name : '세계 시장';
  // Three columns of full ten-digit counts do not fit, so they shorten once the switched column appears.
  const count = (n: number) => (row.c > 0 ? people(n) : Math.round(n).toLocaleString('ko-KR'));
  return (
    <div className="center-box">
      <img className="city" src={marketFor(row.i, row.d, population)} alt="" draggable={false} />
      <div className="center-body">
        <div className="center-title">
          <h3>{name}</h3>
          {k >= 0 ? (
            <>
              <span className="center-tags">{countryTags(k).join(' · ')}</span>
              <Routes k={k} game={game} />
              <button
                className="center-close"
                aria-label="세계 시장 보기"
                onClick={() => {
                  s.selected = -1;
                  engine.setSelected(-1);
                  s.notify();
                }}
              >
                ×
              </button>
            </>
          ) : (
            <span className="center-tags">진출 {t.active}개국 / 전체 {COUNTRIES.length}개국</span>
          )}
          <button className="center-more" onClick={() => s.openWorld('stats')} aria-label="세계 시장 열기" title="세계 시장">
            •••
          </button>
        </div>
        <div className="center-stats">
          <div className="big-stat">
            <Icon name="customer" size="1.7em" />
            <div>
              <span>고객</span>
              <b>{count(row.i)}</b>
            </div>
          </div>
          <div className="big-stat">
            <Icon name="loyal" size="1.7em" />
            <div>
              <span>단골</span>
              <b>{count(row.d)}</b>
            </div>
          </div>
          {row.c > 0 && (
            <div className="big-stat rival">
              <Icon name="jar" size="1.6em" />
              <div>
                <span>이탈</span>
                <b>{count(row.c)}</b>
              </div>
            </div>
          )}
        </div>
        {k >= 0 && <StatusChips k={k} game={game} />}
        <PopulationBar h={row.h} i={row.i} d={row.d} c={row.c} />
      </div>
    </div>
  );
}

/** Who is out in the field and what is on the bench. */
function SideList({ game }: { game: GameState }) {
  const s = useStore();
  const select = (k: number) => {
    s.selected = k;
    engine.setSelected(k);
    engine.focusCountry(k);
    s.notify();
  };
  const hasLab = game.sites.some((x) => x.kind === 'lab');
  return (
    <div className="actives">
      <p>
        정보원 {game.informants.length}/{informantLimit(game)}
      </p>
      {game.informants.map((a) => (
        <button key={a.id} className={`agent-row ${game.day >= a.arrive ? 'on' : ''}`} onClick={() => select(a.country)}>
          <Icon name="informant" size="1.4em" />
          <span>
            {COUNTRIES[a.country].name}
            <small>{a.reportOn - game.day}일 뒤 보고</small>
          </span>
        </button>
      ))}
      {game.informants.length === 0 && <span className="agent-hint">나라를 누르면 정보원을 보낼 수 있어요</span>}
      <p>연구소</p>
      {!hasLab && <span className="agent-hint">아직 없어요. 나라를 눌러 연구소를 지으면 새 김치를 개발해요</span>}
      {game.sites
        .filter((x) => x.kind === 'lab' && x.readyOn > game.day)
        .map((x) => (
          <span key={x.country} className="agent-hint">
            {COUNTRIES[x.country].name} 연구소 짓는 중 · {x.readyOn - game.day}일
          </span>
        ))}
      {game.devs.map((d) => (
        <button key={d.trait} className="agent-row on" onClick={() => s.setPanel('evolve')}>
          <Icon name={TRAITS[d.trait].icon} size="1.4em" />
          <span>
            {TRAITS[d.trait].name.replace(' 개발', '')}
            <small>{d.done - game.day}일 남음</small>
          </span>
        </button>
      ))}
      {hasLab && game.devs.length === 0 && game.sites.some((x) => x.kind === 'lab' && x.readyOn <= game.day) && (
        <button className="agent-row" onClick={() => s.setPanel('evolve')}>
          <Icon name="lab" size="1.4em" />
          <span>
            비어 있어요
            <small>새 김치 개발하기</small>
          </span>
        </button>
      )}
    </div>
  );
}

export function PlayScreen() {
  const s = useStore();
  const game = s.game!;
  const reportCountry = s.reading ?? game.reportQueue[0];
  return (
    <>
      <div className="hud">
        <NewsBar game={game} />
        <TimeBox game={game} />
        <SideList game={game} />
        <div className="toasts" aria-live="polite">
          {s.toasts.map((x) => (
            <div key={x.id} className={`toast ${x.tone}`}>
              {x.text}
            </div>
          ))}
        </div>
        <Tips game={game} />
        <KimchiBox game={game} />
        {s.selected >= 0 && <MarketCard k={s.selected} game={game} />}
        <CenterBox game={game} />
        <RivalBox game={game} />
      </div>
      {s.panel === 'evolve' && <EvolvePanel game={game} />}
      {s.panel === 'world' && <WorldPanel game={game} />}
      {s.panel === 'settings' && <SettingsPanel inGame onClose={() => s.setPanel(null)} />}
      {s.moments.length > 0 && <MomentModal moment={s.moments[0]} game={game} />}
      {s.moments.length === 0 && game.decision && <DecisionModal id={game.decision} game={game} />}
      {s.moments.length === 0 && !game.decision && reportCountry !== undefined && <ReportModal k={reportCountry} game={game} />}
      {game.status === 'ended' && <div className="ending-veil" />}
    </>
  );
}
