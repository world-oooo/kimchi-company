// The skill tree: six branches growing out of the cabbage kimchi in the middle. Each skill is a
// medallion on one of four rings; lines join a skill to what it needs and light up as the company
// learns. The card on the right says what a skill does, what it costs and why it cannot be learnt yet.
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { BRANCH, BRANCHES, CHILDREN, SKILL, SKILLS, type Branch, type Skill } from '../data/skills';
import { store, useStore } from '../game/store';
import { launchVars } from './motion';
import { RESEARCH } from '../sim/constants';
import { canBuild, siteCost } from '../sim/ops';
import { affordable, branchProgress, canLearn, coinRate, coinsWaiting, labMonthly, labsMonthly, learntIn, skillBlock, skillCost, skillOpen } from '../sim/skills';
import type { GameState, RpSource } from '../sim/types';
import { Cutout, Icon } from './Icon';
import { eok } from './util';
import { useDialogFocus } from './focus';
import { PHONE_QUERY, useMedia } from '../game/phone';

// The stage is drawn big and roomy, like a star chart. A camera fits it to the window and lets the
// player zoom in with the wheel and look around by dragging.
const STAGE = { w: 2800, h: 1680, cx: 1400, cy: 840 };
/** Vertical radius of each ring. Rings are ellipses, much wider than tall, to fill a wide window. */
const RING = [0, 265, 420, 565, 680];
const STRETCH = 1.85;
const ROOT_R = 70;
const NODE_R = 38;
const CAP_R = 46;
/** The astrolabe's graduated outer band, round everything. */
const RIM = { rx: 1250, ry: 790 };
/** Name plates grow on the stage when the tree is shown small, so they stay readable; this is the most they grow. */
const LPX_MAX = 25;
/**
 * How far toward even spacing by length the skills are moved. All the way (1) would give every
 * medallion the same room, but the skills at the top and bottom carry their names underneath and
 * need more room side by side than the ones at the left and right, whose names sit beside them.
 */
const EVEN = 0.3;

/**
 * Equal angles should mean roughly equal room. On an ellipse much wider than tall a degree at the left
 * and right is far shorter than a degree at the top, which crowded the skills at the sides together.
 * So an angle is turned partly into a distance along the ring, and the skill is placed that far round.
 */
const ARC = (() => {
  const steps = 1440;
  const len = new Float64Array(steps + 1);
  const d = (2 * Math.PI) / steps;
  for (let i = 1; i <= steps; i++) {
    const p = (i - 0.5) * d;
    len[i] = len[i - 1] + Math.hypot(STRETCH * Math.cos(p), Math.sin(p)) * d;
  }
  return len;
})();
const phiCache = new Map<number, number>();
/** The point on the ring, as an ellipse angle in radians, that lies `angle` degrees of the way round by length. */
function phiOf(angle: number): number {
  const hit = phiCache.get(angle);
  if (hit !== undefined) return hit;
  const steps = ARC.length - 1;
  const turn = Math.floor(angle / 360);
  const target = ((angle - turn * 360) / 360) * ARC[steps];
  let lo = 0;
  let hi = steps;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ARC[mid] <= target) lo = mid;
    else hi = mid;
  }
  const even = ((lo + (target - ARC[lo]) / (ARC[hi] - ARC[lo])) / steps + turn) * 2 * Math.PI;
  const plain = (angle * Math.PI) / 180;
  const phi = plain + EVEN * (even - plain);
  phiCache.set(angle, phi);
  return phi;
}
const at = (radius: number, angle: number): [number, number] => {
  const p = phiOf(angle);
  return [STAGE.cx + radius * STRETCH * Math.sin(p), STAGE.cy - radius * Math.cos(p)];
};
/** Where the ray from the middle at this angle meets the rim, or a band `inset` inside it. */
function rimAt(angle: number, inset = 0): [number, number] {
  const p = phiOf(angle);
  const dx = STRETCH * Math.sin(p);
  const dy = -Math.cos(p);
  const s = 1 / Math.hypot(dx / (RIM.rx - inset), dy / (RIM.ry - inset));
  return [STAGE.cx + dx * s, STAGE.cy + dy * s];
}
const spot = (x: Skill) => at(RING[x.ring], x.angle);
const radiusOf = (x: Skill) => (x.capstone ? CAP_R : NODE_R);
/** About how wide a name plate is at its largest: Hangul is a full em, everything else a little over half. */
const plateWidth = (text: string) => ([...text].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 1 : 0.55), 0) + 1.4) * LPX_MAX;

/** Name plates that would land on a neighbour where the rule below puts them. */
const SIDE: Record<string, 'below' | 'right' | 'left'> = { k_master: 'right', raider: 'left', double: 'right' };

/** Where the label goes so it never lands on the next medallion: beside it at the sides of the tree, under it elsewhere. */
function sideOf(x: Skill): 'below' | 'right' | 'left' {
  if (SIDE[x.id]) return SIDE[x.id];
  const a = ((x.angle % 360) + 360) % 360;
  if (a > 48 && a < 128) return 'right';
  if (a > 232 && a < 312) return 'left';
  return 'below';
}

/** Where each branch's sector begins and ends, and where its name sits: an open patch near the rim of its sector (angle, radius). */
const SECTOR: Record<string, { from: number; to: number; title: [number, number] }> = {
  kimchi: { from: -45, to: 45, title: [-24, 630] },
  tech: { from: 45, to: 112.5, title: [70, 585] },
  hq: { from: 112.5, to: 157.5, title: [148, 600] },
  rival: { from: 157.5, to: 202.5, title: [180, 655] },
  star: { from: 202.5, to: 247.5, title: [235, 600] },
  local: { from: 247.5, to: 315, title: [302, 600] },
};

/** The part of the stage the tree, its name plates and the rim take up: what "show everything" fits to the window. */
const BOX = (() => {
  let x0 = STAGE.cx - RIM.rx - 4;
  let x1 = STAGE.cx + RIM.rx + 4;
  let y0 = STAGE.cy - RIM.ry - 4;
  let y1 = STAGE.cy + RIM.ry + 4;
  for (const x of SKILLS) {
    const [px, py] = spot(x);
    const r = radiusOf(x);
    const side = sideOf(x);
    const w = plateWidth(x.short ?? x.name);
    x0 = Math.min(x0, px - (side === 'left' ? r + 12 + w : side === 'below' ? w / 2 : r));
    x1 = Math.max(x1, px + (side === 'right' ? r + 12 + w : side === 'below' ? w / 2 : r));
    y1 = Math.max(y1, py + r + (side === 'below' ? 12 + LPX_MAX * 1.6 : 0));
  }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
})();

/** Words on the tree's screen that are not in the skill data. */
const TREE_WORDS =
  '스킬 트리 연구 포인트로 여섯 갈래의 길을 넓혀요 여기 있는 동안 시간이 멈춰요 배운 닫기 전체 보기 휠로 확대 끌어서 둘러보기 배추김치 모든 것이 여기서 자라요 ' +
  '김치가 팔리면 지도에 동전이 뜨고 떠 있는 수확 속도 한 달에 약 개 연구소 짓는 중이에요 아직 없어요 짓기 지금까지 얻은 곳 지금 배울 수 있는 스킬 ' +
  '조금 더 필요해요 모으거나 지으세요 가지에서 비싸져요 깊이 팔지 넓게 펼지는 대표가 정해요 효과 먼저 배워야 해요 배우면 열려요 배웠어요 ' +
  '모으면 잠겨 계약금 계약하기 배우기 이미 배운 만큼 완성 계약 배움 잠김 부족 시장 보고서 산업 스파이 호재 첫 성과 모자라요';

/**
 * The letters the tree uses, fetched while the player is on the map. The fonts come in many small
 * files, one per block of Hangul, and fetching them as the tree first opened made the browser lay the
 * whole tree out again each time one arrived.
 */
export function preloadTreeFonts() {
  if (!document.fonts) return;
  const names = ['스킬 트리 배추김치', ...BRANCHES.map((b) => b.name), ...SKILLS.map((x) => x.name)].join('');
  const all = [...new Set([TREE_WORDS, ...BRANCHES.flatMap((b) => [b.name, b.line]), ...SKILLS.flatMap((x) => [x.name, x.short ?? '', x.desc, ...x.effects])].join(''))].join('');
  const faces: [string, string][] = [
    ['600 20px "Noto Serif KR"', names],
    ['400 20px "IBM Plex Sans KR"', all],
    ['500 20px "IBM Plex Sans KR"', all],
    ['700 20px "IBM Plex Sans KR"', all],
  ];
  for (const [face, text] of faces) document.fonts.load(face, text).catch(() => {});
}

type State = 'done' | 'ready' | 'open' | 'locked';

function stateOf(game: GameState, x: Skill): State {
  if (game.done[x.id]) return 'done';
  if (!skillOpen(game, x.id)) return 'locked';
  return canLearn(game, x.id) ? 'ready' : 'open';
}

const pt = ([x, y]: [number, number]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/**
 * A line of light from one medallion to another, as a gentle S that leaves along the parent's spoke
 * and arrives along the child's, the way constellations are drawn on old star charts. From the middle
 * it is a straight ray. Ends sit at the medallions' centres, under their discs.
 */
function curve(r1: number, a1: number, r2: number, a2: number): string {
  if (r1 === 0) return `M${pt(at(0, a2))} L${pt(at(r2, a2))}`;
  const mid = (r1 + r2) / 2;
  return `M${pt(at(r1, a1))} C${pt(at(mid, a1))} ${pt(at(mid, a2))} ${pt(at(r2, a2))}`;
}

/** How wide the graduated band inside the rim is. */
const BAND = 30;

/** A branch's slice of the dial, from the middle out to the inside of the graduated band. */
function wedge(from: number, to: number): string {
  return `M${STAGE.cx} ${STAGE.cy} L${pt(rimAt(from, BAND))} A${RIM.rx - BAND} ${RIM.ry - BAND} 0 0 1 ${pt(rimAt(to, BAND))} Z`;
}

/** A small diamond, the jewels set into the band where the branches meet. */
const diamond = ([x, y]: [number, number], r: number) => `M${(x).toFixed(1)} ${(y - r).toFixed(1)} L${(x + r).toFixed(1)} ${y.toFixed(1)} L${x.toFixed(1)} ${(y + r).toFixed(1)} L${(x - r).toFixed(1)} ${y.toFixed(1)} Z`;

/** The band's tick marks, evenly spaced by length all round: a long one every tenth, a middling one every other. */
const TICKS = (() => {
  const { rx: a, ry: b } = RIM;
  const n = 2400;
  const xs = new Float64Array(n + 1);
  const ys = new Float64Array(n + 1);
  const len = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI;
    xs[i] = a * Math.sin(t);
    ys[i] = -b * Math.cos(t);
    if (i) len[i] = len[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  }
  const count = 160;
  let short = '';
  let long = '';
  let j = 0;
  for (let k = 0; k < count; k++) {
    const want = (k / count) * len[n];
    while (len[j + 1] < want) j++;
    const x = xs[j];
    const y = ys[j];
    // The inward normal of the ellipse, so every tick points at the middle of the band.
    const nx = -x / (a * a);
    const ny = -y / (b * b);
    const nl = Math.hypot(nx, ny);
    const size = k % 10 === 0 ? 22 : k % 2 === 0 ? 11 : 6;
    const seg = `M${(STAGE.cx + x).toFixed(1)} ${(STAGE.cy + y).toFixed(1)} l${((nx / nl) * size).toFixed(1)} ${((ny / nl) * size).toFixed(1)}`;
    if (k % 10 === 0) long += seg;
    else short += seg;
  }
  return { short, long };
})();

/** The ring of tick marks round the cabbage kimchi, which turns very slowly like a dial. */
const DIAL = (() => {
  let d = '';
  for (let i = 0; i < 72; i++) {
    const t = (i / 72) * 2 * Math.PI;
    const r0 = i % 6 === 0 ? 92 : 97;
    d += `M${(Math.sin(t) * r0).toFixed(1)} ${(-Math.cos(t) * r0).toFixed(1)} L${(Math.sin(t) * 103).toFixed(1)} ${(-Math.cos(t) * 103).toFixed(1)}`;
  }
  return d;
})();

interface Camera {
  /** Shown now: how far the middle of the tree sits from the middle of the view, and the zoom. */
  x: number;
  y: number;
  k: number;
  /** Where it is easing to. */
  tx: number;
  ty: number;
  tk: number;
  /** The zoom that shows the whole tree, and the size of the view. */
  fit: number;
  w: number;
  h: number;
  raf: number;
  last: number;
}

/**
 * A camera over the stage: it opens showing the whole tree, the wheel zooms toward the pointer,
 * dragging the background looks around, and focus() glides to a skill. It writes the stage's
 * transform directly, so moving it never re-renders the tree.
 */
function useCamera() {
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cam = useRef<Camera>({ x: 0, y: 0, k: 0.6, tx: 0, ty: 0, tk: 0.6, fit: 0.6, w: 0, h: 0, raf: 0, last: 0 });
  const api = useRef<{ zoomBy: (f: number) => void; fit: () => void; focus: (id: string) => void } | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    const st = stage.current;
    if (!el || !st) return;
    const c = cam.current;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const kMin = () => c.fit * 0.85;
    const kMax = () => Math.max(1.5, c.fit * 2.6);
    const apply = () => {
      st.style.transform = `translate(${c.w / 2 + c.x}px, ${c.h / 2 + c.y}px) scale(${c.k}) translate(${-BOX.cx}px, ${-BOX.cy}px)`;
    };
    /** Keeps at least part of the tree in view, however far it is dragged. */
    const clamp = () => {
      c.tk = Math.min(kMax(), Math.max(kMin(), c.tk));
      const lx = Math.max(0, (BOX.w * c.tk - c.w) / 2) + c.w * 0.3;
      const ly = Math.max(0, (BOX.h * c.tk - c.h) / 2) + c.h * 0.3;
      c.tx = Math.min(lx, Math.max(-lx, c.tx));
      c.ty = Math.min(ly, Math.max(-ly, c.ty));
    };
    const step = (now: number) => {
      const dt = c.last ? Math.min(0.05, (now - c.last) / 1000) : 1 / 60;
      c.last = now;
      // A player who asked the system for less motion gets the new view at once.
      const ease = still ? 1 : 1 - Math.pow(0.0004, dt);
      c.k += (c.tk - c.k) * ease;
      c.x += (c.tx - c.x) * ease;
      c.y += (c.ty - c.y) * ease;
      const done = Math.abs(c.tk - c.k) < c.k * 5e-4 && Math.abs(c.tx - c.x) < 0.4 && Math.abs(c.ty - c.y) < 0.4;
      if (done) {
        c.k = c.tk;
        c.x = c.tx;
        c.y = c.ty;
      }
      apply();
      if (done) {
        c.raf = 0;
        c.last = 0;
        // Settled: let the browser draw the text sharp at the new size.
        st.classList.remove('moving');
      } else c.raf = requestAnimationFrame(step);
    };
    const kick = () => {
      st.classList.add('moving');
      if (!c.raf) c.raf = requestAnimationFrame(step);
    };
    /** Zooms by f around a point given relative to the middle of the view. */
    const zoomAt = (px: number, py: number, f: number) => {
      const k0 = c.tk;
      c.tk = k0 * f;
      clamp();
      const r = c.tk / k0;
      c.tx = px - (px - c.tx) * r;
      c.ty = py - (py - c.ty) * r;
      clamp();
      kick();
    };
    const measure = () => {
      const wasFit = Math.abs(c.tk - c.fit) < 1e-3 && c.tx === 0 && c.ty === 0;
      // The layout size, not the drawn one: the tree opens by growing from a speck, and a measurement
      // taken mid-growth would fit the tree to a box a twentieth of its size.
      c.w = el.clientWidth;
      c.h = el.clientHeight;
      c.fit = Math.min(c.w / BOX.w, c.h / BOX.h) * 0.98;
      // Name plates are sized once for the whole-tree view, about 12.5 px on screen there, and simply
      // grow with everything else when zoomed in. Changing them on every frame of a zoom would make
      // the browser lay out and repaint the whole tree each frame.
      st.style.setProperty('--lpx', `${Math.min(LPX_MAX, Math.max(15, 12.5 / c.fit)).toFixed(2)}px`);
      if (wasFit) {
        c.k = c.tk = c.fit;
        c.x = c.tx = 0;
        c.y = c.ty = 0;
      }
      clamp();
      apply();
      // The tree is laid out only now, at its real size: had it been laid out for the measurement
      // above, the browser would have had to lay all of it out a second time for the new name size.
      st.classList.add('ready');
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(e.clientX - box.left - c.w / 2, e.clientY - box.top - c.h / 2, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    // Dragging the background looks around; a press on a medallion stays a click.
    let drag: { id: number; x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.classList.add('grabbing');
      st.classList.add('moving');
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      c.tx += e.clientX - drag.x;
      c.ty += e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      clamp();
      if (!c.raf) {
        c.x = c.tx;
        c.y = c.ty;
        apply();
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      el.classList.remove('grabbing');
      if (!c.raf) st.classList.remove('moving');
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    api.current = {
      zoomBy: (f) => zoomAt(0, 0, f),
      fit: () => {
        c.tk = c.fit;
        c.tx = 0;
        c.ty = 0;
        kick();
      },
      // Glides to a skill, coming closer if the whole tree is showing.
      focus: (id) => {
        const x = SKILL[id];
        if (!x) return;
        const [sx, sy] = spot(x);
        c.tk = Math.max(c.tk, Math.min(1, c.fit * 1.45));
        c.tx = -(sx - BOX.cx) * c.tk;
        c.ty = -(sy - BOX.cy) * c.tk;
        clamp();
        kick();
      },
    };
    return () => {
      watch.disconnect();
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      cancelAnimationFrame(c.raf);
      c.raf = 0;
    };
  }, []);

  const zoomIn = useCallback(() => api.current?.zoomBy(1.35), []);
  const zoomOut = useCallback(() => api.current?.zoomBy(1 / 1.35), []);
  const fit = useCallback(() => api.current?.fit(), []);
  const focus = useCallback((id: string) => api.current?.focus(id), []);
  return { wrap, stage, zoomIn, zoomOut, fit, focus };
}

/**
 * The tree's lines in two layers. Everything that stands still is one picture that is painted once;
 * the dashes that flow toward the next skills to learn sit on a layer of their own, so their
 * animation never makes the browser repaint the rest. Learnt lines glow with a wide faint stroke
 * underneath rather than an SVG blur filter, which had to be recomputed for every line on every frame.
 * `sig` changes whenever any skill changes state; nothing else here needs a redraw.
 */
const Lines = memo(function Lines({ game }: { game: GameState; sig: string }) {
  const paths: { d: string; cls: string; color: string; key: string }[] = [];
  for (const x of SKILLS) {
    const color = BRANCH[x.branch].color;
    const done = !!game.done[x.id];
    const open = skillOpen(game, x.id);
    if (!x.needs.length) paths.push({ key: `root-${x.id}`, d: curve(0, x.angle, RING[x.ring], x.angle), cls: done ? 'done' : 'open', color });
    for (const n of x.needs) {
      const parent = SKILL[n];
      // Lit once learnt, flowing when this is the next thing to learn, faint while its parent is still unknown.
      const cls = done ? 'done' : open ? 'open' : game.done[n] ? 'half' : 'locked';
      paths.push({ key: `${n}-${x.id}`, d: curve(RING[parent.ring], parent.angle, RING[x.ring], x.angle), cls, color });
    }
  }
  // Learnt lines are drawn last so they sit on top of the faint ones.
  const rank = { locked: 0, half: 1, open: 2, done: 3 } as Record<string, number>;
  paths.sort((a, b) => rank[a.cls] - rank[b.cls]);
  const faint = paths.filter((p) => p.cls === 'locked' || p.cls === 'half');
  const learnt = paths.filter((p) => p.cls === 'done');
  const flowing = paths.filter((p) => p.cls === 'open');
  const { cx, cy } = STAGE;
  return (
    <>
      <svg className="st-lines" viewBox={`0 0 ${STAGE.w} ${STAGE.h}`} aria-hidden>
        <defs>
          <radialGradient id="st-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff6a5c" stopOpacity="0.3" />
            <stop offset="45%" stopColor="#c2283a" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#c2283a" stopOpacity="0" />
          </radialGradient>
          {/* Each slice of the dial glows faintly in its branch's colour, brighter toward the rim. */}
          {BRANCHES.map((b) => (
            <radialGradient key={b.id} id={`st-w-${b.id}`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={RIM.ry} gradientTransform={`translate(${cx} ${cy}) scale(${(RIM.rx / RIM.ry).toFixed(4)} 1) translate(${-cx} ${-cy})`}>
              <stop offset="0.1" stopColor={b.color} stopOpacity="0" />
              <stop offset="0.6" stopColor={b.color} stopOpacity="0.045" />
              <stop offset="0.97" stopColor={b.color} stopOpacity="0.13" />
            </radialGradient>
          ))}
        </defs>
        <ellipse className="st-face" cx={cx} cy={cy} rx={RIM.rx} ry={RIM.ry} />
        {BRANCHES.map((b) => (
          <path key={b.id} d={wedge(SECTOR[b.id].from, SECTOR[b.id].to)} fill={`url(#st-w-${b.id})`} />
        ))}
        <ellipse cx={cx} cy={cy} rx={460} ry={290} fill="url(#st-core)" />
        {RING.slice(1, 4).map((r, i) => (
          <ellipse key={r} cx={cx} cy={cy} rx={r * STRETCH} ry={r} className={`st-ring ${i === 2 ? 'outer' : ''}`} />
        ))}
        <ellipse className="st-rim" cx={cx} cy={cy} rx={RIM.rx} ry={RIM.ry} />
        <ellipse className="st-rim inner" cx={cx} cy={cy} rx={RIM.rx - BAND} ry={RIM.ry - BAND} />
        <path className="st-tick" d={TICKS.short} />
        <path className="st-tick long" d={TICKS.long} />
        {BRANCHES.map((b) => {
          const from = SECTOR[b.id].from;
          const [x0, y0] = at(122, from);
          const [x1, y1] = rimAt(from, BAND);
          return (
            <g key={b.id}>
              <line x1={x0} y1={y0} x2={x1} y2={y1} className="st-spoke" />
              <path d={diamond(rimAt(from, BAND / 2), 9)} className="st-jewel" />
            </g>
          );
        })}
        {faint.map((p) => (
          <path key={p.key} d={p.d} className={`st-link ${p.cls}`} style={{ stroke: p.cls === 'locked' ? undefined : p.color }} />
        ))}
        {learnt.map((p) => (
          <g key={p.key} className="st-lit" style={{ stroke: p.color }}>
            <path d={p.d} className="st-glow wide" />
            <path d={p.d} className="st-glow" />
            <path d={p.d} className="st-link done" />
            <path d={p.d} className="st-core-line" />
          </g>
        ))}
      </svg>
      <svg className="st-lines st-flowing" viewBox={`0 0 ${STAGE.w} ${STAGE.h}`} aria-hidden>
        {flowing.map((p) => (
          <path key={p.key} d={p.d} className="st-link open" style={{ stroke: p.color }} />
        ))}
      </svg>
    </>
  );
});

interface NodeProps {
  x: Skill;
  state: State;
  cost: number;
  selected: boolean;
  fresh: boolean;
  onPick: (id: string) => void;
  onLearn: (id: string) => void;
  onHover: (id: string | null) => void;
  /** The brass bezel of art.css, on computer screens only (phones keep their look). */
  bezel: boolean;
}

/** One medallion. Plain props only, so hovering one skill does not redraw the other 47. */
const Node = memo(function Node({ x, state, cost, selected, fresh, onPick, onLearn, onHover, bezel }: NodeProps) {
  const [px, py] = spot(x);
  const side = sideOf(x);
  const r = radiusOf(x);
  // --ring times the medallion's entrance: the inner ring pops first and the rest ripple outward.
  const style = { left: px, top: py, '--b': BRANCH[x.branch].color, '--r': `${r}px`, '--ring': x.ring } as CSSProperties;
  return (
    <button
      className={`st-node ${state} ${side} ${x.capstone ? 'cap' : ''} ${selected ? 'sel' : ''} ${fresh ? 'just' : ''}`}
      style={style}
      onClick={() => onPick(x.id)}
      onDoubleClick={() => onLearn(x.id)}
      onMouseEnter={() => onHover(x.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(x.id)}
      onBlur={() => onHover(null)}
      aria-label={`${x.name}, ${state === 'done' ? '배움' : state === 'locked' ? '잠김' : `연구 포인트 ${cost}`}`}
    >
      {x.capstone && <i className="st-frame" />}
      <span className="st-disc">
        <Icon name={x.icon} size="56%" />
      </span>
      {/* The brass bezel (a flaming gold frame for a capstone), drawn over the disc's edge: see art.css. */}
      {bezel && <i className="st-bezel" aria-hidden />}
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
});

function BranchTitle({ b, game }: { b: Branch; game: GameState }) {
  const p = branchProgress(game, b.id);
  const [x, y] = at(SECTOR[b.id].title[1], SECTOR[b.id].title[0]);
  return (
    <div className="st-branch" style={{ left: x, top: y, '--b': b.color } as CSSProperties}>
      <span className="st-branch-name">
        <Icon name={b.icon} size="1.05em" />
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

export function SkillTree({ game, leaving, inert }: { game: GameState; leaving?: boolean; inert?: boolean }) {
  const s = useStore();
  const [picked, setPicked] = useState<string | null>(s.skillFocus);
  const [hover, setHover] = useState<string | null>(null);
  const [just, setJust] = useState<string | null>(null);
  const { wrap, stage, zoomIn, zoomOut, fit, focus } = useCamera();
  const box = useDialogFocus<HTMLDivElement>();
  const phone = useMedia(PHONE_QUERY);
  const shown = hover ?? picked;
  const skill = shown ? SKILL[shown] : null;
  const states = SKILLS.map((x) => stateOf(game, x));

  useEffect(() => {
    if (!just) return;
    const id = window.setTimeout(() => setJust(null), 900);
    return () => window.clearTimeout(id);
  }, [just]);

  // Opened on a particular skill (from head office, say): glide to it once the tree has come up.
  useEffect(() => {
    const first = store.skillFocus;
    if (!first) return;
    const id = window.setTimeout(() => focus(first), 420);
    return () => window.clearTimeout(id);
  }, [focus]);

  const learn = useCallback((id: string) => {
    if (!store.dispatch({ type: 'skill', id })) return;
    setJust(id);
    setPicked(id);
  }, []);

  /** Picking from the card's lists may name a skill off screen, so the camera follows; the whole-tree choice shows it all. */
  const goTo = useCallback(
    (id: string | null) => {
      setPicked(id);
      if (id) focus(id);
      else fit();
    },
    [focus, fit],
  );

  return (
    <div className={`skilltree launch ${leaving ? 'leaving' : ''}`} style={launchVars()} role="dialog" aria-modal="true" aria-label="스킬 트리" inert={inert} ref={box} tabIndex={-1}>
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
          <div className="st-stage" ref={stage} style={{ width: STAGE.w, height: STAGE.h }}>
            <Lines game={game} sig={states.join()} />
            {BRANCHES.map((b) => (
              <BranchTitle key={b.id} b={b} game={game} />
            ))}
            <button className={`st-root ${picked === null ? 'sel' : ''}`} style={{ left: STAGE.cx, top: STAGE.cy, '--r': `${ROOT_R}px` } as CSSProperties} onClick={() => goTo(null)} aria-label="배추김치, 전체 보기">
              <svg className="st-dial" viewBox="-110 -110 220 220" aria-hidden>
                <circle r="106" />
                <circle r="86" className="faint" />
                <path d={DIAL} />
              </svg>
              <span className="st-root-disc">
                <Cutout kimchi="baechu" />
              </span>
              <b>배추김치</b>
            </button>
            {SKILLS.map((x, i) => (
              <Node key={x.id} x={x} state={states[i]} cost={skillCost(game, x.id)} selected={picked === x.id} fresh={just === x.id} onPick={setPicked} onLearn={learn} onHover={setHover} bezel={!phone} />
            ))}
          </div>
          <div className="st-zoom" role="group" aria-label="보기">
            <button onClick={zoomOut} aria-label="축소" title="축소">
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
                <path d="M1.5 6 H10.5" />
              </svg>
            </button>
            <button className="st-fit" onClick={fit} title="나무 전체를 한 화면에 보여요">
              전체 보기
            </button>
            <button onClick={zoomIn} aria-label="확대" title="확대">
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
                <path d="M1.5 6 H10.5 M6 1.5 V10.5" />
              </svg>
            </button>
            <span className="st-hint">휠로 확대 · 끌어서 둘러보기</span>
          </div>
        </div>
        <aside className="st-side">
          {skill ? <Detail key={skill.id} x={skill} game={game} onPick={goTo} onLearn={learn} /> : <Overview game={game} onPick={goTo} />}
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
