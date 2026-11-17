import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { TOTAL_POP } from '../data/world';
import { store, TAB_FEATURE, useStore, type Card, type Flight, type OfficeTab, type Speed } from '../game/store';
import { companyValue, listed, marketCap, priceChange } from '../sim/equity';
import { netOf, trailing } from '../sim/finance';
import { affordable, coinsWaiting } from '../sim/skills';
import { FEATURE } from '../sim/unlock';
import type { GameState, NewsItem } from '../sim/types';
import { Boundary } from './Boundary';
import { BriefModal, EventModal, UnlockModal } from './Cards';
import { CountryFind } from './CountryFind';
import { DocModal } from './DocModal';
import { Goals } from './Goals';
import { Icon } from './Icon';
import { LensBar } from './Lens';
import { MarketSheet } from './MarketSheet';
import { MomentModal } from './MomentModal';
import { NoteTray } from './Notes';
import { bounce, dockButton, shake, tabOf, toDockVars, useExit, useMagnify } from './motion';
import { agenda } from './office/Home';
import { OFFICE_TABS, Office } from './office/Office';
import { ReportModal } from './ReportModal';
import { SettingsPanel } from './SettingsPanel';
import { preloadTreeFonts, SkillTree } from './SkillTree';
import { Tips } from './Tips';
import { dateOf, dateParts, eok, people, percent, won } from './util';
import { PHONE_QUERY, useMedia } from '../game/phone';

const SCROLL_PX_PER_SEC = 120;

function NewsBar({ game }: { game: GameState }) {
  const phone = useMedia(PHONE_QUERY);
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
      <button className="news-tab" onClick={() => store.openOffice('news')} title="소식 보기">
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
      {/* Finding a country by name is made for computer screens; the phone layout is left as it was. */}
      {!phone && (
        <button className="news-find" onClick={() => store.openFind()} aria-label="나라 찾기" title="나라 찾기 (F)">
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden>
            <circle cx="6.8" cy="6.8" r="4.6" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <path d="M10.4 10.4 L14.2 14.2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      )}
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
      <span className="tk-medal" aria-hidden>
        <i className="rp-gem" key={s.rpPulse} />
      </span>
      <span className="tk-label">연구 포인트</span>
      <b key={`n${s.rpPulse}`}>{game.rp}</b>
      {ready > 0 && <em>배울 수 있어요 {ready}</em>}
    </button>
  );
}

/** Our place on the kimchi sales board once there is enough to rank. The number pops when it changes. */
function RaceChip({ game }: { game: GameState }) {
  const s = useStore();
  const rank = game.race?.rank ?? 0;
  if (!rank) return null;
  return (
    <button className={`ticker race ${rank === 1 ? 'first' : ''}`} onClick={() => s.openOffice('rivals')} title="김치 매출 순위 보기 (경쟁사 동향)">
      <span className="tk-medal" aria-hidden>
        <Icon name={rank === 1 ? 'medal' : 'pricewar'} />
      </span>
      <span className="tk-label">김치 매출</span>
      <b key={rank}>{rank}위</b>
    </button>
  );
}

/**
 * A change of cash far out of the ordinary floats off the counter: a factory paid for, a loan banked.
 * Daily takings never do; they are measured by a running average of the day-to-day change.
 */
function useCashPop(cash: number) {
  const last = useRef(cash);
  const usual = useRef(0);
  const [pop, setPop] = useState<{ id: number; v: number } | null>(null);
  useEffect(() => {
    const d = cash - last.current;
    last.current = cash;
    if (d === 0) return;
    // The first change after loading only sets what a usual day looks like.
    if (usual.current === 0) {
      usual.current = Math.abs(d);
      return;
    }
    const big = Math.abs(d) >= Math.max(5, Math.abs(cash) * 0.03, usual.current * 5);
    usual.current = usual.current * 0.9 + Math.abs(d) * 0.1;
    if (big) setPop((p) => ({ id: (p?.id ?? 0) + 1, v: d }));
  }, [cash]);
  return pop;
}

/** A desk calendar, the speed buttons and the menu, with the company's numbers hanging below. */
function TimeBox({ game }: { game: GameState }) {
  const s = useStore();
  const change = priceChange(game);
  const d = dateParts(game.day);
  const pop = useCashPop(game.cash);
  return (
    <div className="time-box">
      <div className="time-top">
        <span className="cal" aria-hidden>
          <i>{d.month}월</i>
          <b>{d.date}</b>
        </span>
        <div className="time-mid">
          <strong aria-label={dateOf(game.day)}>
            {d.year}년 <small>{d.quarter}분기</small>
          </strong>
          <div className={`speed ${s.paused ? 'paused' : ''}`} role="group" aria-label="시간 속도">
            <button className={s.paused ? 'on' : ''} onClick={() => s.togglePause()} aria-label="일시정지" title="일시정지 (스페이스)">
              <svg viewBox="0 0 10 10" width="12" height="12" aria-hidden>
                <rect x="1.5" y="1" width="2.6" height="8" rx="0.6" fill="currentColor" />
                <rect x="5.9" y="1" width="2.6" height="8" rx="0.6" fill="currentColor" />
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
        </div>
        <button className="menu-x" onClick={() => s.setPanel('settings')} aria-label="메뉴" title="메뉴 · 설정 (Esc)">
          <svg viewBox="0 0 16 14" width="16" height="14" aria-hidden>
            <rect x="0" y="0.5" width="16" height="2.6" rx="1.3" fill="currentColor" />
            <rect x="0" y="5.7" width="16" height="2.6" rx="1.3" fill="currentColor" />
            <rect x="0" y="10.9" width="16" height="2.6" rx="1.3" fill="currentColor" />
          </svg>
        </button>
      </div>
      <ResearchChip game={game} />
      <button className={`ticker cash ${game.cash < 0 ? 'down' : 'up'}`} onClick={() => s.openOffice('finance')} title="재무실 열기">
        <span className="tk-medal" aria-hidden>
          <Icon name="coins" />
        </span>
        <span className="tk-label">현금</span>
        <b>{eok(game.cash)}</b>
        {pop && (
          <i key={pop.id} className={`cash-pop ${pop.v > 0 ? 'gain' : 'loss'}`} aria-hidden>
            {pop.v > 0 ? '+' : '−'}
            {eok(Math.abs(pop.v))}
          </i>
        )}
      </button>
      <button className={`ticker stock ${change >= 0 ? 'up' : 'down'}`} onClick={() => s.openOffice('stock')} title="주식·IR 열기">
        <span className="tk-medal" aria-hidden>
          <Icon name="candles" />
        </span>
        <span className="tk-label">{listed(game) ? '주가' : '기업가치'}</span>
        <b>{listed(game) ? won(game.equity.price) : eok(companyValue(game))}</b>
        {listed(game) && (
          <em>
            {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(1)}%
          </em>
        )}
      </button>
      <RaceChip game={game} />
      <Goals game={game} />
      <NoteTray game={game} />
    </div>
  );
}

/** Nothing on the main screen but the Earth, this strip and the way into head office. */
function WorldStrip({ game }: { game: GameState }) {
  const s = useStore();
  const phone = useMedia(PHONE_QUERY);
  const t = game.totals;
  const year = trailing(game);
  const next = agenda(game)[0];
  const dock = useRef<HTMLElement>(null);
  useMagnify(dock);
  return (
    <div className="world-strip">
      <nav className="hq-dock" aria-label="본사" ref={dock}>
        {OFFICE_TABS.filter((x) => x.id !== 'news').map((x) => {
          const feature = TAB_FEATURE[x.id];
          const open = s.tabOpen(x.id);
          const skills = x.id === 'rnd';
          const ready = skills ? affordable(game).length : 0;
          return (
            <button
              key={x.id}
              data-tab={x.id}
              className={`${open ? '' : 'locked'} ${open && feature && s.fresh.includes(feature) ? 'fresh' : ''}`}
              onClick={(e) => {
                // Like an app launching from the macOS Dock: the icon jumps as its window grows out of it.
                if (open) bounce(e.currentTarget);
                else shake(e.currentTarget);
                if (skills && open) s.openSkills();
                else s.openOffice(x.id);
              }}
              title={open ? (skills ? '스킬 트리 (K)' : x.label) : `${x.label}: ${feature ? FEATURE[feature].hint : ''}`}
            >
              <span className="dock-ico">
                <Icon name={open ? x.icon : 'lock'} />
              </span>
              <span className="dock-label">{skills ? '스킬' : x.short}</span>
              {/* Keyed by the count, so a badge pops each time its number changes. */}
              {x.id === 'home' && game.inbox.length > 0 && (
                <i key={game.inbox.length} className="dock-badge">
                  {game.inbox.length}
                </i>
              )}
              {skills && open && ready > 0 && (
                <i key={ready} className="dock-badge gold">
                  {ready}
                </i>
              )}
            </button>
          );
        })}
      </nav>
      <div className="world-read">
        <div className="wr-nums" {...(phone ? {} : { role: 'button', tabIndex: 0, onClick: () => s.openOffice('news'), onKeyDown: (e: { key: string }) => e.key === 'Enter' && s.openOffice('news'), title: '추세 그래프 보기 (회사 소식)' })}>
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
        <div className="wr-legend" title="주·도마다 우리 고객과 경쟁사 고객의 비율대로 색이 섞여요. 반반이면 보라색이고, 그 지역 사람이 많이 사 먹을수록 진해져요.">
          <i className="k-loyal" />
          우리 단골
          <i className="k-cust" />
          우리 고객
          <i className="k-mix" />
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

/** A card, paper or report that has just come up ignores presses for a moment, so a tap meant for what
 *  was under it (at 3x they come often) does not answer it by accident. */
const ARM_MS = 450;
function useArmed(key: unknown): boolean {
  const [, redraw] = useState(0);
  const since = useRef<{ key: unknown; at: number }>({ key: undefined, at: 0 });
  if (since.current.key !== key) since.current = { key, at: performance.now() };
  const left = key === null || key === undefined ? 0 : ARM_MS - (performance.now() - since.current.at);
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => redraw((n) => n + 1), left + 10);
    return () => window.clearTimeout(id);
  });
  return left <= 0;
}

/** A stable key for each card in the queue, so a new card always plays its entrance. */
const cardKeys = new WeakMap<Card, number>();
let nextCardKey = 1;
const cardKey = (card: Card) => {
  let key = cardKeys.get(card);
  if (key === undefined) cardKeys.set(card, (key = nextCardKey++));
  return key;
};

export function PlayScreen() {
  const s = useStore();
  const phone = useMedia(PHONE_QUERY);
  const game = s.game!;
  const reportCountry = s.reading ?? game.reportQueue[0];
  const card = s.cards[0];
  // Everything below keeps its last state for a moment after it closes, so it can animate away.
  const [panel, panelLeaving] = useExit(s.panel, 320);
  const [sheet, sheetLeaving] = useExit(s.selected >= 0 && !s.panel ? s.selected : null, 300);
  const [shown, cardLeaving] = useExit(card ?? null, 540);
  const [doc, docLeaving] = useExit(!card && game.desk.length > 0 ? game.desk[0] : null, 280);
  const [report, reportLeaving] = useExit(!card && game.desk.length === 0 && reportCountry !== undefined ? reportCountry : null, 280);
  // A department that just opened: its card folds down into its button on the dock, which then hops.
  const unlockTab = shown?.type === 'unlock' ? tabOf(shown.feature) : null;
  const toDock = cardLeaving && unlockTab ? toDockVars(unlockTab) : null;
  useEffect(() => {
    if (!cardLeaving || !unlockTab) return;
    const id = window.setTimeout(() => bounce(dockButton(unlockTab)), 470);
    return () => window.clearTimeout(id);
  }, [cardLeaving, unlockTab]);
  useEffect(() => {
    const id = window.setTimeout(preloadTreeFonts, 3000);
    return () => window.clearTimeout(id);
  }, []);
  // A goal pressed: once its card or room is drawn, the button to press glows for a few seconds.
  const pulse = s.pulse;
  useEffect(() => {
    if (!pulse) return;
    let el: Element | null = null;
    let tries = 0;
    let frame = 0;
    const find = () => {
      el = document.querySelector(pulse.selector);
      if (!el && tries++ < 40) {
        frame = requestAnimationFrame(find);
        return;
      }
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      el?.classList.add('guide-pulse');
    };
    frame = requestAnimationFrame(find);
    const id = window.setTimeout(() => el?.classList.remove('guide-pulse'), 3600);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(id);
      el?.classList.remove('guide-pulse');
    };
  }, [pulse]);
  // While a card, paper or report is up, everything under it is out of reach of the keyboard (and of
  // screen readers); so is the map screen while head office, the skill tree or the menu covers it.
  const modal = !!shown || !!doc || report !== null;
  const cardArmed = useArmed(shown ? cardKey(shown) : null);
  const docArmed = useArmed(doc ? doc.id : null);
  const reportArmed = useArmed(report);
  const covered = modal || !!panel;
  return (
    <>
      <div className={`hud ${sheet !== null && !sheetLeaving ? 'sheet-open' : ''}`} inert={covered}>
        <NewsBar game={game} />
        {s.finding && !phone && <CountryFind game={game} />}
        <LensBar game={game} />
        <TimeBox game={game} />
        {sheet !== null && <MarketSheet k={sheet} game={game} leaving={sheetLeaving} />}
        {/* On a wide screen each of these lies where its own rule puts it (the box itself is display:
            contents); on a phone they stack up from the bottom edge so none covers another. */}
        <div className="hud-foot">
          {s.paused && !s.panel && (
            <button className="pause-pill" onClick={() => s.togglePause()} title="계속하기 (스페이스)">
              <i className="pause-mark" aria-hidden /> 일시정지
              <kbd>스페이스</kbd>
            </button>
          )}
          {!s.paused && !s.panel && s.selected >= 0 && s.sheetTime !== 'run' && (s.sheetTime === 'pause' || s.speed > 1) && (
            <button className="pause-pill held" onClick={() => s.setPanel('settings')} title="설정에서 바꿀 수 있어요">
              <i className="pause-mark" aria-hidden /> {s.sheetTime === 'pause' ? '나라 카드를 보는 동안 멈춤' : '나라 카드를 보는 동안 1배속'}
            </button>
          )}
          <div className="toasts" aria-live="polite">
            {s.toasts.map((x) => (
              <div key={x.id} className={`toast ${x.tone} ${x.leaving ? 'leaving' : ''}`}>
                {x.text}
              </div>
            ))}
          </div>
          <Tips game={game} />
          <Harvest game={game} />
          <WorldStrip game={game} />
        </div>
      </div>
      <Flights flights={s.flights} />
      <Boundary key={`panel-${panel}`} onError={() => s.panelFailed()}>
        {panel === 'office' && <Office game={game} tab={s.officeTab as OfficeTab} leaving={panelLeaving} inert={modal} />}
        {panel === 'skills' && <SkillTree game={game} leaving={panelLeaving} inert={modal} />}
        {panel === 'settings' && <SettingsPanel inGame leaving={panelLeaving} inert={modal} onClose={() => s.setPanel(null)} />}
      </Boundary>
      {shown && (
        <div key={cardKey(shown)} className={`card-layer ${cardLeaving ? 'leaving' : ''} ${toDock ? 'to-dock' : ''} ${cardArmed ? '' : 'arming'}`} style={toDock ?? undefined}>
          <Boundary onError={() => s.dropCard(shown)}>
            {shown.type === 'brief' && <BriefModal game={game} />}
            {shown.type === 'unlock' && <UnlockModal feature={shown.feature} />}
            {shown.type === 'event' && <EventModal card={shown.card} game={game} />}
            {shown.type === 'moment' && <MomentModal moment={shown} game={game} />}
          </Boundary>
        </div>
      )}
      {doc && (
        <div key={doc.id} className={`card-layer ${docLeaving ? 'leaving' : ''} ${docArmed ? '' : 'arming'}`}>
          <Boundary onError={() => s.dropDoc(doc.id)}>
            <DocModal doc={doc} game={game} />
          </Boundary>
        </div>
      )}
      {report !== null && (
        <div key={`report-${report}`} className={`card-layer ${reportLeaving ? 'leaving' : ''} ${reportArmed ? '' : 'arming'}`}>
          <Boundary onError={() => s.closeReport()}>
            <ReportModal k={report} game={game} />
          </Boundary>
        </div>
      )}
      {game.status === 'ended' && <div className="ending-veil" />}
    </>
  );
}
