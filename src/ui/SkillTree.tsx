// The skill tree: six branches growing out of the cabbage kimchi in the middle. Each skill is a
// medallion on one of four rings; lines join a skill to what it needs and light up as the company
// learns. The card on the right says what a skill does, what it costs and why it cannot be learnt yet.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { BRANCH, BRANCHES, CHILDREN, SKILL, SKILLS, type Branch, type Skill } from '../data/skills';
import { useStore } from '../game/store';
import { RESEARCH } from '../sim/constants';
import { canBuild, siteCost } from '../sim/ops';
import { affordable, branchProgress, canLearn, coinRate, coinsWaiting, labMonthly, labsMonthly, learntIn, skillBlock, skillCost, skillOpen } from '../sim/skills';
import type { GameState, RpSource } from '../sim/types';
import { Cutout, Icon } from './Icon';
import { eok } from './util';

// The stage is drawn at this size and scaled to whatever room there is.
const STAGE = { w: 1400, h: 916, cx: 700, cy: 446 };
/** Vertical radius of each ring. The stage is wider than tall, so the rings are ellipses. */
const RING = [0, 136, 232, 322, 398];
const STRETCH = 1.46;
const ROOT_R = 50;
const NODE_R = 29;
const CAP_R = 35;

const rad = (deg: number) => (deg * Math.PI) / 180;
const at = (radius: number, angle: number): [number, number] => [STAGE.cx + radius * STRETCH * Math.sin(rad(angle)), STAGE.cy - radius * Math.cos(rad(angle))];
const spot = (x: Skill) => at(RING[x.ring], x.angle);
const radiusOf = (x: Skill) => (x.capstone ? CAP_R : NODE_R);

/** Where the label goes so it never lands on the next medallion: beside it at the sides of the tree, under it elsewhere. */
function sideOf(angle: number): 'below' | 'right' | 'left' {
  const a = ((angle % 360) + 360) % 360;
  if (a > 48 && a < 128) return 'right';
  if (a > 232 && a < 312) return 'left';
  return 'below';
}

/** Where each branch's sector begins and ends, and where its name sits on the stage. */
const SECTOR: Record<string, { from: number; to: number; x: number; y: number; align: 'left' | 'right' | 'center' }> = {
  kimchi: { from: -45, to: 45, x: 372, y: 44, align: 'center' },
  tech: { from: 45, to: 112.5, x: 1378, y: 118, align: 'right' },
  hq: { from: 112.5, to: 157.5, x: 1378, y: 790, align: 'right' },
  rival: { from: 157.5, to: 202.5, x: 700, y: 846, align: 'center' },
  star: { from: 202.5, to: 247.5, x: 22, y: 790, align: 'left' },
  local: { from: 247.5, to: 315, x: 22, y: 118, align: 'left' },
};

type State = 'done' | 'ready' | 'open' | 'locked';

function stateOf(game: GameState, x: Skill): State {
  if (game.done[x.id]) return 'done';
  if (!skillOpen(game, x.id)) return 'locked';
  return canLearn(game, x.id) ? 'ready' : 'open';
}

/** A line from one medallion's rim to another's. */
function link(a: [number, number], ra: number, b: [number, number], rb: number): string {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  return `M${(a[0] + ux * ra).toFixed(1)} ${(a[1] + uy * ra).toFixed(1)} L${(b[0] - ux * rb).toFixed(1)} ${(b[1] - uy * rb).toFixed(1)}`;
}

function wedge(from: number, to: number, radius: number): string {
  const [x0, y0] = at(radius, from);
  const [x1, y1] = at(radius, to);
  return `M${STAGE.cx} ${STAGE.cy} L${x0.toFixed(1)} ${y0.toFixed(1)} A${(radius * STRETCH).toFixed(1)} ${radius} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
}

/** Scales the fixed-size stage to fit its box. */
function useFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setK(Math.max(0.3, Math.min(el.clientWidth / STAGE.w, el.clientHeight / STAGE.h)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, k] as const;
}

function Lines({ game }: { game: GameState }) {
  const paths: { d: string; cls: string; color: string; key: string }[] = [];
  for (const x of SKILLS) {
    const to = spot(x);
    const color = BRANCH[x.branch].color;
    const done = !!game.done[x.id];
    const open = skillOpen(game, x.id);
    if (!x.needs.length) paths.push({ key: `root-${x.id}`, d: link([STAGE.cx, STAGE.cy], ROOT_R, to, radiusOf(x)), cls: done ? 'done' : 'open', color });
    for (const n of x.needs) {
      const parent = SKILL[n];
      // Lit once learnt, flowing when this is the next thing to learn, faint while its parent is still unknown.
      const cls = done ? 'done' : open ? 'open' : game.done[n] ? 'half' : 'locked';
      paths.push({ key: `${n}-${x.id}`, d: link(spot(parent), radiusOf(parent), to, radiusOf(x)), cls, color });
    }
  }
  // Learnt lines are drawn last so they sit on top of the faint ones.
  const rank = { locked: 0, half: 1, open: 2, done: 3 } as Record<string, number>;
  paths.sort((a, b) => rank[a.cls] - rank[b.cls]);
  return (
    <svg className="st-lines" viewBox={`0 0 ${STAGE.w} ${STAGE.h}`} aria-hidden>
      <defs>
        <filter id="st-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="st-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff5a66" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#b3122a" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#b3122a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {BRANCHES.map((b) => (
        <path key={b.id} d={wedge(SECTOR[b.id].from, SECTOR[b.id].to, 424)} fill={b.color} className="st-wedge" />
      ))}
      <ellipse cx={STAGE.cx} cy={STAGE.cy} rx={250} ry={172} fill="url(#st-core)" />
      {RING.slice(1).map((r) => (
        <ellipse key={r} cx={STAGE.cx} cy={STAGE.cy} rx={r * STRETCH} ry={r} className="st-ring" />
      ))}
      {BRANCHES.map((b) => {
        const [x, y] = at(424, SECTOR[b.id].from);
        const [x0, y0] = at(70, SECTOR[b.id].from);
        return <line key={b.id} x1={x0} y1={y0} x2={x} y2={y} className="st-spoke" />;
      })}
      {paths.map((p) => (
        <path key={p.key} d={p.d} className={`st-link ${p.cls}`} style={{ stroke: p.cls === 'locked' ? undefined : p.color }} filter={p.cls === 'done' ? 'url(#st-glow)' : undefined} />
      ))}
    </svg>
  );
}

function Node({ x, game, selected, fresh, onPick, onLearn, onHover }: { x: Skill; game: GameState; selected: boolean; fresh: boolean; onPick: () => void; onLearn: () => void; onHover: (on: boolean) => void }) {
  const [px, py] = spot(x);
  const state = stateOf(game, x);
  const side = sideOf(x.angle);
  const r = radiusOf(x);
  const style = { left: px, top: py, '--b': BRANCH[x.branch].color, '--r': `${r}px` } as CSSProperties;
  const cost = skillCost(game, x.id);
  return (
    <button
      className={`st-node ${state} ${side} ${x.capstone ? 'cap' : ''} ${selected ? 'sel' : ''} ${fresh ? 'just' : ''}`}
      style={style}
      onClick={onPick}
      onDoubleClick={onLearn}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      aria-label={`${x.name}, ${state === 'done' ? '배움' : state === 'locked' ? '잠김' : `연구 포인트 ${cost}`}`}
    >
      <span className="st-disc">
        <Icon name={x.icon} size="56%" />
      </span>
      {state === 'done' && <i className="st-check">✓</i>}
      {state === 'locked' && (
        <i className="st-lock">
          <Icon name="lock" size="70%" />
        </i>
      )}
      {state !== 'done' && <em className="st-cost">{cost}</em>}
      <span className="st-label">{x.short ?? x.name}</span>
    </button>
  );
}

function BranchTitle({ b, game }: { b: Branch; game: GameState }) {
  const p = branchProgress(game, b.id);
  const sec = SECTOR[b.id];
  return (
    <div className={`st-branch ${sec.align}`} style={{ left: sec.x, top: sec.y, '--b': b.color } as CSSProperties}>
      <span className="st-branch-name">
        <Icon name={b.icon} size="1.15em" />
        {b.name}
      </span>
      <small>{b.line}</small>
      <span className="st-branch-bar" aria-label={`${p.done} / ${p.total}`}>
        {Array.from({ length: p.total }, (_, i) => (
          <i key={i} className={i < p.done ? 'on' : ''} />
        ))}
      </span>
    </div>
  );
}

const SOURCE_NAME: Record<RpSource, string> = { coins: '동전', labs: '연구소', reports: '시장 보고서', spies: '산업 스파이', news: '호재', firsts: '첫 성과' };

/** With nothing picked, the card says where points come from and what they could buy right now. */
function Overview({ game, onPick }: { game: GameState; onPick: (id: string) => void }) {
  const s = useStore();
  const ready = affordable(game);
  const waiting = Math.floor(coinsWaiting(game));
  const total = Object.values(game.rpFrom).reduce((a, b) => a + b, 0);
  const labs = labsMonthly(game);
  const home = game.startCountry;
  const homeLab = game.sites.some((x) => x.kind === 'lab' && x.country === home);
  return (
    <div className="st-card">
      <header className="st-card-head">
        <span className="st-medal root">
          <Cutout kimchi="baechu" />
        </span>
        <div>
          <h3>배추김치</h3>
          <small>모든 것이 여기서 자라요</small>
        </div>
      </header>
      <p className="st-desc">김치가 팔리면 지도에 동전이 뜨고, 동전은 연구 포인트가 돼요. 포인트로 여섯 갈래의 스킬을 배워 회사를 키워요.</p>
      <dl className="st-income">
        <div>
          <dt>지도에 떠 있는 동전</dt>
          <dd>
            <b>+{waiting}</b>
            <button className="st-mini" disabled={!game.coins.length} onClick={() => s.harvestAll()}>
              전체 수확
            </button>
          </dd>
        </div>
        <div>
          <dt>동전이 뜨는 속도</dt>
          <dd>
            <b>한 달에 약 {(coinRate(game) * 30).toFixed(1)}개</b>
          </dd>
        </div>
        <div>
          <dt>연구소</dt>
          <dd>
            <b>{labs > 0 ? `한 달에 +${labs.toFixed(1)}` : homeLab ? '짓는 중이에요' : '아직 없어요'}</b>
            {!homeLab && (
              <button className="st-mini" disabled={!canBuild(game, 'lab', home)} onClick={() => s.dispatch({ type: 'build', kind: 'lab', country: home })} title={`본사에 연구소를 지어요. 한 달에 연구 포인트 +${labMonthly(game, home).toFixed(1)}`}>
                짓기 {eok(siteCost(game, 'lab', home))}
              </button>
            )}
          </dd>
        </div>
      </dl>
      {total > 0 && (
        <>
          <h4>지금까지 얻은 곳</h4>
          <ul className="st-sources">
            {(Object.keys(SOURCE_NAME) as RpSource[])
              .filter((k) => game.rpFrom[k] > 0)
              .sort((a, b) => game.rpFrom[b] - game.rpFrom[a])
              .map((k) => (
                <li key={k}>
                  <span>{SOURCE_NAME[k]}</span>
                  <i>
                    <b style={{ width: `${(game.rpFrom[k] / total) * 100}%` }} />
                  </i>
                  <em>{Math.round(game.rpFrom[k])}</em>
                </li>
              ))}
          </ul>
        </>
      )}
      <h4>지금 배울 수 있는 스킬 {ready.length}개</h4>
      {ready.length ? (
        <ul className="st-ready">
          {ready.slice(0, 6).map((x) => (
            <li key={x.id}>
              <button onClick={() => onPick(x.id)} style={{ '--b': BRANCH[x.branch].color } as CSSProperties}>
                <Icon name={x.icon} size="1.3em" />
                <span>{x.name}</span>
                <em>{skillCost(game, x.id)}</em>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="st-note">포인트가 조금 더 필요해요. 동전을 모으거나 연구소를 지으세요.</p>
      )}
      <p className="st-note">한 가지에서 스킬을 배울 때마다 그 가지의 나머지가 {RESEARCH.crowd}포인트씩 비싸져요. 깊이 팔지 넓게 펼지는 대표가 정해요.</p>
    </div>
  );
}

function Detail({ x, game, onPick, onLearn }: { x: Skill; game: GameState; onPick: (id: string | null) => void; onLearn: (id: string) => void }) {
  const b = BRANCH[x.branch];
  const state = stateOf(game, x);
  const cost = skillCost(game, x.id);
  const crowd = learntIn(game, x.branch) * RESEARCH.crowd;
  const block = skillBlock(game, x.id);
  const opens = CHILDREN[x.id] ?? [];
  const word = state === 'done' ? '배웠어요' : state === 'ready' ? '지금 배울 수 있어요' : state === 'open' ? '포인트를 모으면 배울 수 있어요' : '아직 잠겨 있어요';
  return (
    <div className={`st-card ${state}`} style={{ '--b': b.color } as CSSProperties}>
      <header className="st-card-head">
        <span className={`st-medal ${x.capstone ? 'cap' : ''}`}>
          <Icon name={x.icon} size="56%" />
        </span>
        <div>
          <span className="st-tag">
            {b.name}
            {x.capstone && ' · 완성 스킬'}
            {x.fee ? ' · 계약' : ''}
          </span>
          <h3>{x.name}</h3>
          <small className="st-state">{word}</small>
        </div>
      </header>
      <p className="st-desc">{x.desc}</p>
      <h4>효과</h4>
      <ul className="st-effects">
        {x.effects.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {x.needs.length > 0 && (
        <>
          <h4>먼저 배워야 해요</h4>
          <ul className="st-needs">
            {x.needs.map((n) => (
              <li key={n} className={game.done[n] ? 'ok' : ''}>
                <button onClick={() => onPick(n)}>
                  <i>{game.done[n] ? '✓' : '○'}</i>
                  {SKILL[n].name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {opens.length > 0 && (
        <>
          <h4>배우면 열려요</h4>
          <ul className="st-needs opens">
            {opens.map((n) => (
              <li key={n} className={game.done[n] ? 'ok' : ''}>
                <button onClick={() => onPick(n)}>
                  <i>{game.done[n] ? '✓' : '→'}</i>
                  {SKILL[n].name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {state !== 'done' && (
        <footer className="st-buy">
          <div className="st-price">
            <span>
              <i className="rp-gem" />
              연구 포인트 <b>{cost}</b>
            </span>
            {crowd > 0 && <small>이 가지에서 이미 배운 만큼 +{crowd}</small>}
            {x.fee ? (
              <span className={x.fee > game.cash ? 'short' : ''}>
                <Icon name="coins" size="1.1em" />
                계약금 <b>{eok(x.fee)}</b>
              </span>
            ) : null}
          </div>
          <button className="st-learn" disabled={!!block} onClick={() => onLearn(x.id)}>
            {x.fee ? '계약하기' : '배우기'}
          </button>
          {block && <p className="st-block">{block}</p>}
        </footer>
      )}
      <button className="st-back" onClick={() => onPick(null)}>
        ← 전체 보기
      </button>
    </div>
  );
}

export function SkillTree({ game }: { game: GameState }) {
  const s = useStore();
  const [picked, setPicked] = useState<string | null>(s.skillFocus);
  const [hover, setHover] = useState<string | null>(null);
  const [just, setJust] = useState<string | null>(null);
  const [wrap, k] = useFit();
  const shown = hover ?? picked;
  const skill = shown ? SKILL[shown] : null;

  useEffect(() => {
    if (!just) return;
    const id = window.setTimeout(() => setJust(null), 900);
    return () => window.clearTimeout(id);
  }, [just]);

  const learn = (id: string) => {
    if (!s.dispatch({ type: 'skill', id })) return;
    setJust(id);
    setPicked(id);
  };

  return (
    <div className="skilltree" role="dialog" aria-modal="true" aria-label="스킬 트리">
      <header className="st-top">
        <div className="st-title">
          <h2>스킬 트리</h2>
          <p>연구 포인트로 여섯 갈래의 길을 넓혀요. 여기 있는 동안 시간이 멈춰요.</p>
        </div>
        <div className="st-wallet" key={s.rpPulse}>
          <i className="rp-gem big" />
          <span>연구 포인트</span>
          <b>{game.rp}</b>
          <small>
            배운 스킬 {Object.keys(game.done).filter((id) => SKILL[id]).length} / {SKILLS.length}
          </small>
        </div>
        <button className="st-close" onClick={() => s.setPanel(null)} aria-label="닫기" title="닫기 (Esc)">
          <svg viewBox="0 0 12 12" width="16" height="16" aria-hidden>
            <path d="M1 1 L11 11 M11 1 L1 11" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      </header>
      <div className="st-body">
        <div className="st-wrap" ref={wrap}>
          <div className="st-stage" style={{ width: STAGE.w, height: STAGE.h, transform: `translate(-50%, -50%) scale(${k})` }}>
            <Lines game={game} />
            {BRANCHES.map((b) => (
              <BranchTitle key={b.id} b={b} game={game} />
            ))}
            <button className={`st-root ${picked === null ? 'sel' : ''}`} style={{ left: STAGE.cx, top: STAGE.cy }} onClick={() => setPicked(null)} aria-label="배추김치, 전체 보기">
              <span>
                <Cutout kimchi="baechu" />
              </span>
              <b>배추김치</b>
            </button>
            {SKILLS.map((x) => (
              <Node key={x.id} x={x} game={game} selected={picked === x.id} fresh={just === x.id} onPick={() => setPicked(x.id)} onLearn={() => learn(x.id)} onHover={(on) => setHover(on ? x.id : null)} />
            ))}
          </div>
        </div>
        <aside className="st-side">
          {skill ? <Detail x={skill} game={game} onPick={setPicked} onLearn={learn} /> : <Overview game={game} onPick={setPicked} />}
          <ul className="st-legend" aria-label="범례">
            <li>
              <i className="done" /> 배움
            </li>
            <li>
              <i className="ready" /> 배울 수 있음
            </li>
            <li>
              <i className="open" /> 포인트 부족
            </li>
            <li>
              <i className="locked" /> 잠김
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
