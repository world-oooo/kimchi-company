import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { TOTAL_POP } from '../data/world';
import { store, TAB_FEATURE, useStore, type Flight, type OfficeTab, type Speed } from '../game/store';
import { companyValue, listed, marketCap, priceChange } from '../sim/equity';
import { netOf, trailing } from '../sim/finance';
import { affordable, coinsWaiting } from '../sim/skills';
import { FEATURE } from '../sim/unlock';
import type { GameState, NewsItem } from '../sim/types';
import { BriefModal, EventModal, UnlockModal } from './Cards';
import { DocModal } from './DocModal';
import { Icon } from './Icon';
import { MarketSheet } from './MarketSheet';
import { MomentModal } from './MomentModal';
import { agenda } from './office/Home';
import { OFFICE_TABS, Office } from './office/Office';
import { ReportModal } from './ReportModal';
import { SettingsPanel } from './SettingsPanel';
import { SkillTree } from './SkillTree';
import { Tips } from './Tips';
import { asset, dateOf, eok, people, percent, won } from './util';

const SCROLL_PX_PER_SEC = 120;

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
      <button className="news-tab" onClick={() => store.openOffice('news')} title="소식 보기" style={{ backgroundImage: `linear-gradient(rgba(5, 40, 30, 0.2), rgba(5, 40, 30, 0.55)), url(${asset('map/earth.webp')})` }}>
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

/** Research points, with a nudge when something on the tree can be learnt. Coins fly here when collected. */
function ResearchChip({ game }: { game: GameState }) {
  const s = useStore();
  const ready = affordable(game).length;
  return (
    <button id="rp-chip" className={`ticker rp ${ready ? 'ready' : ''}`} onClick={() => s.openSkills()} title="스킬 트리 열기 (K)">
      <i className="rp-gem" key={s.rpPulse} />
      연구 포인트
      <b key={`n${s.rpPulse}`}>{game.rp}</b>
      {ready > 0 && <em>배울 수 있어요 {ready}</em>}
    </button>
  );
}

function TimeBox({ game }: { game: GameState }) {
  const s = useStore();
  const change = priceChange(game);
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
      <ResearchChip game={game} />
      <button className={`ticker ${game.cash < 0 ? 'down' : 'up'}`} onClick={() => s.openOffice('finance')} title="재무실 열기">
        <Icon name="coins" size="1.2em" />
        현금
        <b>{eok(game.cash)}</b>
      </button>
      <button className={`ticker ${change >= 0 ? 'up' : 'down'}`} onClick={() => s.openOffice('stock')} title="주식·IR 열기">
        <Icon name="candles" size="1.2em" />
        {listed(game) ? '주가' : '기업가치'}
        <b>{listed(game) ? won(game.equity.price) : eok(companyValue(game))}</b>
        {listed(game) && (
          <em>
            {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(1)}%
          </em>
        )}
      </button>
    </div>
  );
}

/** Nothing on the main screen but the Earth, this strip and the way into head office. */
function WorldStrip({ game }: { game: GameState }) {
  const s = useStore();
  const t = game.totals;
  const year = trailing(game);
  const next = agenda(game)[0];
  return (
    <div className="world-strip">
      <nav className="hq-dock" aria-label="본사">
        {OFFICE_TABS.filter((x) => x.id !== 'news').map((x) => {
          const feature = TAB_FEATURE[x.id];
          const open = s.tabOpen(x.id);
          const skills = x.id === 'rnd';
          const ready = skills ? affordable(game).length : 0;
          return (
            <button
              key={x.id}
              className={`${open ? '' : 'locked'} ${open && feature && s.fresh.includes(feature) ? 'fresh' : ''}`}
              onClick={() => (skills && open ? s.openSkills() : s.openOffice(x.id))}
              title={open ? (skills ? '스킬 트리 (K)' : x.label) : `${x.label}: ${feature ? FEATURE[feature].hint : ''}`}
            >
              <Icon name={open ? x.icon : 'lock'} size="1.5em" />
              <span>{skills ? '스킬' : x.short}</span>
              {x.id === 'home' && game.inbox.length > 0 && <i className="dock-badge">{game.inbox.length}</i>}
              {skills && open && ready > 0 && <i className="dock-badge gold">{ready}</i>}
            </button>
          );
        })}
      </nav>
      <div className="world-read">
        <div className="wr-nums">
          <span>
            세계 고객 <b>{people(t.i + t.d)}명</b>
          </span>
          <span>
            진출 <b>{t.active}개국</b>
          </span>
          <span>
            최근 1년 매출 <b>{eok(year.revenue)}</b>
          </span>
          <span className={netOf(year) < 0 ? 'neg' : ''}>
            순이익 <b>{eok(netOf(year))}</b>
          </span>
          {listed(game) && (
            <span>
              시총 <b>{eok(marketCap(game))}</b>
            </span>
          )}
        </div>
        <div className="wr-bar" title="세계 인구 중 김치를 사 먹는 사람">
          <i className="wr-loyal" style={{ width: percent(t.d / TOTAL_POP, 2) }} />
          <i className="wr-cust" style={{ width: percent(t.i / TOTAL_POP, 2) }} />
          <i className="wr-rival" style={{ width: percent(t.c / TOTAL_POP, 2) }} />
        </div>
        <div className="wr-legend">
          <i className="k-loyal" />
          우리 단골
          <i className="k-cust" />
          우리 고객
          <i className="k-rival" />
          경쟁사 고객
          {next && (
            <button className="wr-next" onClick={() => s.openOffice('home')}>
              <Icon name={next.icon} size="1.1em" />
              {next.text} <b>D-{Math.max(0, next.day - game.day)}</b>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** The coin button: one press picks up every coin on the map. */
function Harvest({ game }: { game: GameState }) {
  const s = useStore();
  const n = game.coins.length;
  const worth = Math.floor(coinsWaiting(game));
  return (
    <button className={`harvest ${n ? 'on' : ''} ${s.selected >= 0 && !s.panel ? 'aside' : ''}`} disabled={!n} onClick={() => s.harvestAll()} title="지도의 동전을 한 번에 모아요 (H)">
      <span className="harvest-coin" aria-hidden>
        <i />
      </span>
      <span className="harvest-text">
        <b>전체 수확</b>
        <small>{n ? `동전 ${n}개 · 연구 포인트 +${worth}` : '모을 동전이 없어요'}</small>
      </span>
      {n > 0 && <i className="harvest-count">{n}</i>}
    </button>
  );
}

/** Coins on their way from the map to the research counter. */
function Flights({ flights }: { flights: Flight[] }) {
  if (!flights.length) return null;
  const chip = document.getElementById('rp-chip')?.getBoundingClientRect();
  const tx = chip ? chip.left + 18 : window.innerWidth - 120;
  const ty = chip ? chip.top + chip.height / 2 : 90;
  return (
    <div className="flights" aria-hidden>
      {flights.map((f) => (
        <i key={f.id} style={{ left: f.x, top: f.y, '--dx': `${tx - f.x}px`, '--dy': `${ty - f.y}px`, animationDelay: `${f.delay}ms` } as CSSProperties} />
      ))}
    </div>
  );
}

export function PlayScreen() {
  const s = useStore();
  const game = s.game!;
  const reportCountry = s.reading ?? game.reportQueue[0];
  const card = s.cards[0];
  return (
    <>
      <div className="hud">
        <NewsBar game={game} />
        <TimeBox game={game} />
        <div className="toasts" aria-live="polite">
          {s.toasts.map((x) => (
            <div key={x.id} className={`toast ${x.tone}`}>
              {x.text}
            </div>
          ))}
        </div>
        <Tips game={game} />
        {s.selected >= 0 && !s.panel && <MarketSheet k={s.selected} game={game} />}
        <Harvest game={game} />
        <WorldStrip game={game} />
      </div>
      <Flights flights={s.flights} />
      {s.panel === 'office' && <Office game={game} tab={s.officeTab as OfficeTab} />}
      {s.panel === 'skills' && <SkillTree game={game} />}
      {s.panel === 'settings' && <SettingsPanel inGame onClose={() => s.setPanel(null)} />}
      {card?.type === 'brief' && <BriefModal game={game} />}
      {card?.type === 'unlock' && <UnlockModal key={card.feature} feature={card.feature} />}
      {card?.type === 'event' && <EventModal key={card.card.id} card={card.card} game={game} />}
      {card?.type === 'moment' && <MomentModal moment={card} game={game} />}
      {!card && game.desk.length > 0 && <DocModal key={game.desk[0].id} doc={game.desk[0]} game={game} />}
      {!card && game.desk.length === 0 && reportCountry !== undefined && <ReportModal k={reportCountry} game={game} />}
      {game.status === 'ended' && <div className="ending-veil" />}
    </>
  );
}
