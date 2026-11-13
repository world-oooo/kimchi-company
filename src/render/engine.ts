import {
  Application,
  BufferImageSource,
  Container,
  Geometry,
  GlProgram,
  ImageSource,
  Mesh,
  Shader,
  Sprite,
  Text,
  Texture,
  UniformGroup,
} from 'pixi.js';
import { COUNTRIES, COUNTRY_COUNT, MAP_ASPECT, WORLD } from '../data/world';
import { Graphics } from 'pixi.js';
import { rivalBase } from '../sim/spy';
import type { Coin, GameState, Transit } from '../sim/types';
import { MAP_FRAGMENT, MAP_VERTEX } from './mapShader';
import { buildSeaGrid, routeLengths, seaRoute } from './sea';
import { siteBadgeTexture, airportBadge, pinTexture, pixelTexture, planeTexture, portBadge, ringTexture, shipTexture } from './sprites';

const CAPTION_LIFE = 2.6;
const W = WORLD.width;
const H = WORLD.height;
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

async function loadImage(path: string, mipmaps: boolean): Promise<ImageSource> {
  const res = await fetch(asset(path));
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  return new ImageSource({
    resource: bitmap,
    alphaMode: 'no-premultiply-alpha',
    autoGenerateMipmaps: mipmaps,
    scaleMode: 'linear',
    mipmapFilter: 'linear',
    addressModeU: 'repeat',
    addressModeV: 'clamp-to-edge',
  });
}

async function loadIds(): Promise<Uint8Array> {
  const res = await fetch(asset('map/ids.bin'));
  const data = new Uint8Array(await res.arrayBuffer());
  const width = data[0] | (data[1] << 8);
  const height = data[2] | (data[3] << 8);
  const out = new Uint8Array(width * height);
  let o = 0;
  let i = 4;
  while (i < data.length) {
    const value = data[i++];
    let run = 0;
    let shift = 0;
    while (true) {
      const b = data[i++];
      run |= (b & 127) << shift;
      if (b < 128) break;
      shift += 7;
    }
    out.fill(value, o, o + run);
    o += run;
  }
  return out;
}

interface TransitView {
  sprite: Sprite;
  route?: Float32Array;
  lengths?: Float32Array;
  a: [number, number];
  b: [number, number];
}

/** The red line an customers journey leaves behind. It stays for a while after arrival. */
interface Trace {
  line: Sprite | Graphics;
  until: number;
  isLine: boolean;
}
const TRACE_DAYS = 320;
const MAX_TRACES = 170;


interface Effect {
  sprite: Sprite | Text;
  age: number;
  life: number;
  update: (e: Effect, t: number) => void;
}

export interface EngineEvents {
  onClickCountry?: (k: number, u: number, v: number) => void;
  onHoverCountry?: (k: number) => void;
  onClickCoin?: (id: number) => void;
}

/** A coin on the map: a pin whose tip marks the spot, with what it is worth on a tag. */
interface CoinView {
  pin: Sprite;
  tag: Text;
  born: number;
  value: number;
  u: number;
  v: number;
}

type PinKind = 'orange' | 'red' | 'blue';
const PIN_OF: Record<Coin['kind'], PinKind> = { sales: 'orange', milestone: 'red', gift: 'red', report: 'blue', secret: 'blue' };
/** Pin texture: 128 by 160, the ball centred 92 pixels above the tip and 53 across. */
const PIN = { height: 160, ball: 92, radius: 53 };

type SiteMark = 'hq' | 'lab' | 'factory' | 'corp';

/** Pixi lives outside React and survives remounts: one canvas, one WebGL context for the whole session. */
export class MapEngine {
  app = new Application();
  private ready: Promise<void> | null = null;
  private host: HTMLElement | null = null;
  private world = new Container();
  private transports = new Container();
  private markers = new Container();
  private labels = new Container();
  private fx = new Container();

  private ids!: Uint8Array;
  private dataBuf = new Float32Array((COUNTRY_COUNT + 1) * 2 * 4);
  private dataSource!: BufferImageSource;
  private uniforms!: UniformGroup;

  private planeTex!: Texture;
  private shipTex!: Texture;
  private pixelTex!: Texture;
  private ringTex!: Texture;
  private badgeTex!: { air: Texture; airClosed: Texture; sea: Texture; seaClosed: Texture };
  private informantTex!: Texture;
  private informantViews = new Map<number, Sprite>();
  private spyTex!: Texture;
  private spyViews = new Map<number, Sprite>();
  private pinTex!: Record<PinKind, Texture>;
  private coinViews = new Map<number, CoinView>();
  private coins = new Container();
  private hoverCoin = -1;
  private siteTex!: Record<SiteMark, Texture>;
  private siteViews = new Map<string, Sprite>();
  private traces: Trace[] = [];
  private traceLayer = new Container();
  private knownTransits = new Set<number>();

  private transitViews = new Map<number, TransitView>();
  private effects: Effect[] = [];
  private markerSprites: { sprite: Sprite; country: number; kind: 'air' | 'sea' }[] = [];
  private labelViews = new Map<number, Text>();

  private zoom = 1;
  private targetZoom = 1;
  private x = 0;
  private y = 0;
  private targetX = 0;
  private targetY = 0;
  private velX = 0;
  private velY = 0;
  private dragging = false;
  private pointerDown = false;
  private moved = 0;
  private lastPointer: [number, number] = [0, 0];
  private pinch = new Map<number, [number, number]>();
  private pinchDist = 0;

  private elapsed = 0;
  private selected = -1;
  private hover = -1;
  private lastLabelZoom = -1;

  events: EngineEvents = {};
  getGame: () => GameState | null = () => null;
  getDayFloat: () => number = () => 0;

  init(): Promise<void> {
    this.ready ??= this.setup();
    return this.ready;
  }

  private async setup() {
    await this.app.init({
      background: 0x04070d,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      preference: 'webgl',
      powerPreference: 'high-performance',
      autoStart: false,
      width: window.innerWidth,
      height: window.innerHeight,
    });

    const [earth, lines, ids] = await Promise.all([loadImage('map/earth.webp', true), loadImage('map/lines.png', true), loadIds()]);
    this.ids = ids;
    buildSeaGrid(ids, W, H);

    const idSource = new BufferImageSource({
      resource: ids,
      width: W,
      height: H,
      format: 'r8unorm',
      alphaMode: 'no-premultiply-alpha',
      scaleMode: 'nearest',
      addressModeU: 'repeat',
      addressModeV: 'clamp-to-edge',
    });
    this.dataSource = new BufferImageSource({
      resource: this.dataBuf,
      width: COUNTRY_COUNT + 1,
      height: 2,
      format: 'rgba32float',
      alphaMode: 'no-premultiply-alpha',
      scaleMode: 'nearest',
    });

    this.uniforms = new UniformGroup({
      uTime: { value: 0, type: 'f32' },
      uPixel: { value: 1, type: 'f32' },
      uHover: { value: 0, type: 'f32' },
      uSelected: { value: 0, type: 'f32' },
      uMapSize: { value: new Float32Array([W, H]), type: 'vec2<f32>' },
    });

    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer: new Float32Array([0, 0, W, 0, W, H, 0, H]), format: 'float32x2' },
        aUV: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' },
      },
      indexBuffer: new Uint16Array([0, 1, 2, 0, 2, 3]),
    });
    const shader = new Shader({
      glProgram: GlProgram.from({ vertex: MAP_VERTEX, fragment: MAP_FRAGMENT, name: 'world-map' }),
      resources: {
        uEarth: earth,
        uLines: lines,
        uIds: idSource,
        uData: this.dataSource,
        mapUniforms: this.uniforms,
      },
    });
    const mesh = new Mesh({ geometry, shader });
    this.world.addChild(mesh, this.traceLayer, this.markers, this.transports, this.labels, this.coins, this.fx);
    this.app.stage.addChild(this.world);

    this.planeTex = planeTexture();
    this.shipTex = shipTexture();
    this.pixelTex = pixelTexture();
    this.ringTex = ringTexture();
    const glyph = (name: string) => fetch(asset(`icons/${name}.webp`)).then((r) => r.blob()).then(createImageBitmap);
    const [informant, hq, lab, factory, corp, spy, chili, report] = await Promise.all(['informant', 'hq', 'lab', 'factory', 'corp', 'briefcase', 'chili', 'report'].map(glyph));
    this.informantTex = siteBadgeTexture(informant, '#ffffff');
    this.spyTex = siteBadgeTexture(spy, '#a98bff');
    this.pinTex = { orange: pinTexture('orange'), red: pinTexture('red', chili), blue: pinTexture('blue', report) };
    this.siteTex = { hq: siteBadgeTexture(hq, '#ffe08a'), lab: siteBadgeTexture(lab, '#7fd4ff'), factory: siteBadgeTexture(factory, '#c9d4dc'), corp: siteBadgeTexture(corp, '#ff8d7d') };
    this.badgeTex = { air: airportBadge(false), airClosed: airportBadge(true), sea: portBadge(false), seaClosed: portBadge(true) };
    this.buildMarkers();

    this.bindInput();
    this.app.ticker.add((ticker) => this.frame(ticker.deltaMS / 1000));
    window.addEventListener('resize', () => this.resize());
  }

  // -------------------------------------------------------------------------------------------
  // Mounting
  // -------------------------------------------------------------------------------------------
  attach(host: HTMLElement) {
    this.host = host;
    host.appendChild(this.app.canvas);
    this.resize(true);
    this.app.start();
  }

  detach(host: HTMLElement) {
    if (this.host !== host) return;
    this.host = null;
    this.app.stop();
    this.app.canvas.remove();
  }

  private viewport() {
    return { w: this.app.screen.width, h: this.app.screen.height };
  }

  /** The map always covers the whole window, like a poster. */
  private minZoom() {
    const { w, h } = this.viewport();
    return Math.max(w / W, h / H);
  }

  /** Sprites keep the same size relative to the window, so a small window is not cluttered. */
  private uiScale() {
    return Math.max(0.62, Math.min(1.25, this.viewport().w / 1920));
  }

  private resize(reset = false) {
    const box = this.host?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    this.app.renderer.resize(box.width, box.height);
    if (reset || this.zoom < this.minZoom()) this.frameWorld();
    else this.clampTarget();
  }

  /** Shows the whole world, centred. */
  frameWorld() {
    this.zoom = this.targetZoom = this.minZoom();
    const { w, h } = this.viewport();
    this.x = this.targetX = (w - W * this.zoom) / 2;
    this.y = this.targetY = (h - H * this.zoom) / 2;
    this.velX = this.velY = 0;
  }

  private clampTarget() {
    const { w, h } = this.viewport();
    this.targetZoom = Math.max(this.minZoom(), Math.min(this.minZoom() * 7, this.targetZoom));
    this.targetX = Math.min(0, Math.max(w - W * this.targetZoom, this.targetX));
    this.targetY = Math.min(0, Math.max(h - H * this.targetZoom, this.targetY));
  }

  focusCountry(k: number, zoomFactor = 2.4) {
    const [u, v] = COUNTRIES[k].label;
    const { w, h } = this.viewport();
    this.targetZoom = this.minZoom() * zoomFactor;
    this.targetX = w / 2 - u * W * this.targetZoom;
    this.targetY = h / 2 - v * H * this.targetZoom;
    this.clampTarget();
  }

  setSelected(k: number) {
    this.selected = k;
  }

  // -------------------------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------------------------
  private toMap(sx: number, sy: number): [number, number] {
    return [(sx - this.x) / this.zoom, (sy - this.y) / this.zoom];
  }

  private local(e: PointerEvent | WheelEvent): [number, number] {
    const box = this.app.canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  }

  /** Country under a map position. Tiny islands are forgiving: nearby land counts. */
  countryAt(mx: number, my: number): number {
    const at = (x: number, y: number) => {
      if (y < 0 || y >= H) return 0;
      const id = this.ids[Math.floor(y) * W + ((Math.floor(x) % W) + W) % W];
      return id > 0 && id < 255 ? id : 0;
    };
    const direct = at(mx, my);
    if (direct) return direct - 1;
    const reach = 5 / this.zoom;
    for (let r = reach / 3; r <= reach; r += reach / 3) {
      for (let a = 0; a < 8; a++) {
        const id = at(mx + Math.cos((a / 8) * 6.283) * r, my + Math.sin((a / 8) * 6.283) * r);
        if (id) return id - 1;
      }
    }
    return -1;
  }

  /** Where a map position is on the screen, in CSS pixels from the corner of the window. */
  toScreen(u: number, v: number): [number, number] {
    const box = this.app.canvas.getBoundingClientRect();
    return [box.left + this.x + u * W * this.zoom, box.top + this.y + v * H * this.zoom];
  }

  /** The middle of a coin's ball on the screen, or null once it is gone. */
  coinScreen(id: number): [number, number] | null {
    const view = this.coinViews.get(id);
    if (!view) return null;
    const [x, y] = this.toScreen(view.u, view.v);
    return [x, y - PIN.ball * this.pinScale() * this.zoom];
  }

  /** Pins keep their size on the screen however far the map is zoomed. */
  private pinScale() {
    return (0.34 * this.uiScale() * Math.pow(this.zoom / this.minZoom(), 0.12)) / this.zoom;
  }

  /** The coin under a point of the canvas, or -1. The newest wins where two overlap. */
  private coinAt(sx: number, sy: number): number {
    const k = this.pinScale() * this.zoom;
    let hit = -1;
    for (const [id, view] of this.coinViews) {
      const cx = this.x + view.u * W * this.zoom;
      const cy = this.y + view.v * H * this.zoom - PIN.ball * k;
      // A generous target: the ball and most of the tail.
      if (Math.hypot(sx - cx, sy - cy) <= PIN.radius * k * 1.15 || (Math.abs(sx - cx) < PIN.radius * k * 0.5 && sy > cy && sy < cy + PIN.ball * k)) hit = id;
    }
    return hit;
  }

  private bindInput() {
    const el = this.app.canvas;
    el.style.touchAction = 'none';
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [sx, sy] = this.local(e);
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016));
      this.zoomAt(sx, sy, factor);
    }, { passive: false });

    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const p = this.local(e);
      this.pinch.set(e.pointerId, p);
      if (this.pinch.size === 2) {
        const [a, b] = [...this.pinch.values()];
        this.pinchDist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        return;
      }
      this.pointerDown = true;
      this.dragging = false;
      this.moved = 0;
      this.lastPointer = p;
      this.velX = this.velY = 0;
    });

    el.addEventListener('pointermove', (e) => {
      const p = this.local(e);
      if (this.pinch.has(e.pointerId)) this.pinch.set(e.pointerId, p);
      if (this.pinch.size === 2) {
        const [a, b] = [...this.pinch.values()];
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (this.pinchDist > 0) this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dist / this.pinchDist);
        this.pinchDist = dist;
        return;
      }
      if (this.pointerDown) {
        const dx = p[0] - this.lastPointer[0];
        const dy = p[1] - this.lastPointer[1];
        this.moved += Math.hypot(dx, dy);
        if (this.moved > 5) this.dragging = true;
        if (this.dragging) {
          this.targetX += dx;
          this.targetY += dy;
          this.velX = dx;
          this.velY = dy;
          this.clampTarget();
        }
        this.lastPointer = p;
        return;
      }
      if (e.pointerType === 'mouse') {
        this.hoverCoin = this.coinAt(p[0], p[1]);
        const [mx, my] = this.toMap(p[0], p[1]);
        const k = this.hoverCoin >= 0 ? -1 : this.countryAt(mx, my);
        if (k !== this.hover) {
          this.hover = k;
          this.events.onHoverCountry?.(k);
        }
        el.style.cursor = k >= 0 || this.hoverCoin >= 0 ? 'pointer' : 'grab';
      }
    });

    const release = (e: PointerEvent) => {
      this.pinch.delete(e.pointerId);
      if (this.pinch.size > 0) return;
      if (!this.pointerDown) return;
      this.pointerDown = false;
      if (!this.dragging) {
        const [sx, sy] = this.local(e);
        const coin = this.coinAt(sx, sy);
        if (coin >= 0 && this.events.onClickCoin) this.events.onClickCoin(coin);
        else {
          const [mx, my] = this.toMap(sx, sy);
          const k = this.countryAt(mx, my);
          this.events.onClickCountry?.(k, mx / W, my / H);
        }
      }
      this.dragging = false;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', (e) => {
      this.pinch.delete(e.pointerId);
      this.pointerDown = false;
      this.dragging = false;
    });
    el.addEventListener('pointerleave', () => {
      this.hoverCoin = -1;
      if (this.hover !== -1) {
        this.hover = -1;
        this.events.onHoverCountry?.(-1);
      }
    });
  }

  private zoomAt(sx: number, sy: number, factor: number) {
    const before = this.targetZoom;
    const min = this.minZoom();
    const next = Math.max(min, Math.min(min * 7, before * factor));
    const k = next / before;
    this.targetX = sx - (sx - this.targetX) * k;
    this.targetY = sy - (sy - this.targetY) * k;
    this.targetZoom = next;
    this.clampTarget();
  }

  zoomBy(factor: number) {
    const { w, h } = this.viewport();
    this.zoomAt(w / 2, h / 2, factor);
  }

  // -------------------------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------------------------
  private frame(dt: number) {
    this.elapsed += dt;
    const ease = 1 - Math.pow(0.0008, dt);
    if (!this.pointerDown && (Math.abs(this.velX) > 0.1 || Math.abs(this.velY) > 0.1)) {
      this.targetX += this.velX;
      this.targetY += this.velY;
      this.velX *= 0.9;
      this.velY *= 0.9;
      this.clampTarget();
    }
    this.zoom += (this.targetZoom - this.zoom) * ease;
    this.x += (this.targetX - this.x) * ease;
    this.y += (this.targetY - this.y) * ease;
    this.world.scale.set(this.zoom);
    this.world.position.set(this.x, this.y);

    const res = this.app.renderer.resolution;
    const u = this.uniforms.uniforms as Record<string, unknown>;
    u.uTime = this.elapsed;
    u.uPixel = 1 / (this.zoom * res);
    u.uHover = this.hover + 1;
    u.uSelected = this.selected + 1;

    const game = this.getGame();
    this.updateCountryData(game);
    this.updateTransits(game);
    this.updateTraces(game);
    this.updateInformants(game);
    this.updateSpies(game);
    this.updateCoins(game);
    this.updateSites(game);
    this.updateMarkers(game);
    this.updateLabels();
    this.updateEffects(dt);
  }

  private updateCountryData(game: GameState | null) {
    const buf = this.dataBuf;
    const step = 0.12;
    const row = COUNTRY_COUNT + 1;
    for (let k = 0; k < COUNTRY_COUNT; k++) {
      const id = k + 1;
      const c = game?.countries[k];
      const pop = COUNTRIES[k].pop;
      let buzz = 0;
      let loyal = 0;
      let switched = 0;
      if (c) {
        const touched = c.i + c.d;
        // Our own reach only. A tenth of a country buying already reads as a real presence on the map.
        buzz = touched > 0 ? Math.max(0.02, Math.pow(touched / pop, 0.42)) : 0;
        loyal = c.d > 0 ? Math.pow(c.d / pop, 0.6) : 0;
        switched = c.c > 0 ? Math.pow(c.c / pop, 0.6) : 0;
        buf[(row + id) * 4] = c.seedU;
        buf[(row + id) * 4 + 1] = c.seedV;
        buf[(row + id) * 4 + 2] = c.seedR;
      }
      buf[id * 4] += (buzz - buf[id * 4]) * (buzz < buf[id * 4] ? 1 : step);
      buf[id * 4 + 1] += (loyal - buf[id * 4 + 1]) * step;
      buf[(row + id) * 4 + 3] += (switched - buf[(row + id) * 4 + 3]) * step;
    }
    this.dataSource.update();
  }

  // -------------------------------------------------------------------------------------------
  // Planes and ships. Planes fly loyal straight; customers journeys leave a red line behind them.
  // -------------------------------------------------------------------------------------------
  private makeTransitView(t: Transit): TransitView {
    const air = t.kind === 'air';
    const a = (air ? COUNTRIES[t.from].airports : COUNTRIES[t.from].ports)[t.fromPt];
    const b = (air ? COUNTRIES[t.to].airports : COUNTRIES[t.to].ports)[t.toPt];
    const sprite = new Sprite(air ? this.planeTex : this.shipTex);
    sprite.anchor.set(0.5);
    sprite.tint = !air && t.customers ? 0xe5121f : 0xffffff;
    this.transports.addChild(sprite);
    const view: TransitView = { sprite, a, b };
    if (!air) {
      view.route = seaRoute(`${t.from}.${t.fromPt}-${t.to}.${t.toPt}`, a, b);
      view.lengths = routeLengths(view.route, MAP_ASPECT);
    }
    if (t.customers && !this.knownTransits.has(t.id)) this.addTrace(t, view);
    this.knownTransits.add(t.id);
    return view;
  }

  private addTrace(t: Transit, view: TransitView) {
    let line: Sprite | Graphics;
    if (view.route) {
      line = this.dashedLine(view.route, view.lengths!);
    } else {
      const sprite = new Sprite(this.pixelTex);
      sprite.anchor.set(0, 0.5);
      const ax = view.a[0] * W;
      const ay = view.a[1] * H;
      const bx = view.b[0] * W;
      const by = view.b[1] * H;
      sprite.position.set(ax, ay);
      sprite.rotation = Math.atan2(by - ay, bx - ax);
      sprite.scale.x = Math.hypot(bx - ax, by - ay) / 4;
      sprite.tint = 0xe5121f;
      line = sprite;
    }
    this.traceLayer.addChild(line);
    this.traces.push({ line, until: t.arrive + TRACE_DAYS, isLine: !view.route });
    while (this.traces.length > MAX_TRACES) this.traces.shift()!.line.destroy();
  }

  /** The dotted red track a ship leaves. Built once per voyage, as it never changes. */
  private dashedLine(route: Float32Array, lengths: Float32Array): Graphics {
    const g = new Graphics();
    const total = lengths[lengths.length - 1];
    const stepOn = 0.0034;
    const stepOff = 0.0044;
    const at = (d: number): [number, number] => {
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < d) i++;
      const f = (d - lengths[i - 1]) / Math.max(1e-6, lengths[i] - lengths[i - 1]);
      const u = route[(i - 1) * 2] + (route[i * 2] - route[(i - 1) * 2]) * f;
      const v = route[(i - 1) * 2 + 1] + (route[i * 2 + 1] - route[(i - 1) * 2 + 1]) * f;
      return [((u % 1) + 1) % 1, v];
    };
    for (let d = 0; d < total; d += stepOn + stepOff) {
      const [u0, v0] = at(d);
      const [u1, v1] = at(Math.min(total, d + stepOn));
      if (Math.abs(u1 - u0) > 0.5) continue;
      g.moveTo(u0 * W, v0 * H);
      g.lineTo(u1 * W, v1 * H);
    }
    g.stroke({ width: 2.6, color: 0xe5121f, alpha: 0.85, cap: 'round' });
    return g;
  }

  private updateTraces(game: GameState | null) {
    const now = game ? this.getDayFloat() : 0;
    const thick = (1.5 * this.uiScale() + 0.3) / this.zoom / 4;
    for (let i = this.traces.length - 1; i >= 0; i--) {
      const t = this.traces[i];
      const left = t.until - now;
      if (left <= 0 || !game) {
        t.line.destroy();
        this.traces.splice(i, 1);
        continue;
      }
      t.line.alpha = Math.min(1, left / 40) * 0.6;
      if (t.isLine) t.line.scale.y = thick;
    }
  }

  /** Head office, laboratories, factories and local companies stand side by side at the middle of their country. */
  private updateSites(game: GameState | null) {
    const seen = new Set<string>();
    if (game) {
      const scale = (0.4 * this.uiScale() * Math.pow(this.zoom / this.minZoom(), 0.25)) / this.zoom;
      const place = (k: number, marks: { kind: SiteMark; ready: boolean }[]) => {
        const [u, v] = COUNTRIES[k].label;
        marks.forEach((mark, i) => {
          const key = `${mark.kind}:${k}`;
          seen.add(key);
          let sprite = this.siteViews.get(key);
          if (!sprite) {
            sprite = new Sprite(this.siteTex[mark.kind]);
            sprite.anchor.set(0.5);
            this.markers.addChild(sprite);
            this.siteViews.set(key, sprite);
          }
          const width = 86 * scale;
          sprite.position.set(u * W + (i - (marks.length - 1) / 2) * width, v * H);
          sprite.scale.set(scale);
          sprite.alpha = mark.ready ? 1 : 0.5;
        });
      };
      const byCountry = new Map<number, { kind: SiteMark; ready: boolean }[]>();
      const add = (k: number, kind: SiteMark, ready: boolean) => {
        const list = byCountry.get(k);
        if (list) list.push({ kind, ready });
        else byCountry.set(k, [{ kind, ready }]);
      };
      add(game.startCountry, 'hq', true);
      for (const site of game.sites) {
        // Head office doubles as the first factory, so that one needs no mark of its own.
        if (site.kind === 'factory' && site.country === game.startCountry) continue;
        add(site.country, site.kind, site.readyOn <= game.day);
      }
      for (const c of game.countries.keys()) if (c !== game.startCountry && (game.countries[c].mode === 'branch' || game.countries[c].mode === 'jv')) add(c, 'corp', true);
      for (const [k, marks] of byCountry) place(k, marks);
    }
    for (const [key, sprite] of this.siteViews) {
      if (!seen.has(key)) {
        sprite.destroy();
        this.siteViews.delete(key);
      }
    }
  }

  /** Informants fly from head office and then stay put at the middle of the country. */
  private updateInformants(game: GameState | null) {
    const seen = new Set<number>();
    if (game) {
      const now = this.getDayFloat();
      const scale = (0.42 * this.uiScale() * Math.pow(this.zoom / this.minZoom(), 0.25)) / this.zoom;
      const [hu, hv] = COUNTRIES[game.startCountry].label;
      for (const a of game.informants) {
        seen.add(a.id);
        let sprite = this.informantViews.get(a.id);
        if (!sprite) {
          sprite = new Sprite(this.informantTex);
          sprite.anchor.set(0.5);
          this.transports.addChild(sprite);
          this.informantViews.set(a.id, sprite);
        }
        const [u, v] = COUNTRIES[a.country].label;
        const t = Math.max(0, Math.min(1, (now - a.depart) / Math.max(0.5, a.arrive - a.depart)));
        sprite.position.set((hu + (u - hu) * t) * W, (hv + (v - hv) * t) * H);
        sprite.scale.set(scale);
      }
    }
    for (const [id, sprite] of this.informantViews) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.informantViews.delete(id);
      }
    }
  }

  /** Spies travel from head office to where the rival keeps its secrets, and wait there. */
  private updateSpies(game: GameState | null) {
    const seen = new Set<number>();
    if (game) {
      const now = this.getDayFloat();
      const scale = (0.42 * this.uiScale() * Math.pow(this.zoom / this.minZoom(), 0.25)) / this.zoom;
      const [hu, hv] = COUNTRIES[game.startCountry].label;
      for (const spy of game.spies) {
        const rival = game.rivals[spy.rival];
        if (!rival) continue;
        seen.add(spy.id);
        let sprite = this.spyViews.get(spy.id);
        if (!sprite) {
          sprite = new Sprite(this.spyTex);
          sprite.anchor.set(0.5);
          this.transports.addChild(sprite);
          this.spyViews.set(spy.id, sprite);
        }
        const base = rivalBase(game, rival);
        const [u, v, r] = COUNTRIES[base].label;
        // A third of the job is the journey. At home the spy just steps a little aside from head office.
        const t = Math.max(0, Math.min(1, (now - spy.start) / Math.max(1, (spy.done - spy.start) * 0.3)));
        const aside = base === game.startCountry ? (r * 0.9) / W : 0;
        sprite.position.set((hu + (u + aside - hu) * t) * W, (hv + (v - hv) * t) * H);
        sprite.scale.set(scale);
      }
    }
    for (const [id, sprite] of this.spyViews) {
      if (!seen.has(id)) {
        sprite.destroy();
        this.spyViews.delete(id);
      }
    }
  }

  /** Research points waiting on the map. A new coin pops in; all of them bob so they catch the eye. */
  private updateCoins(game: GameState | null) {
    const seen = new Set<number>();
    if (game) {
      const scale = this.pinScale();
      for (const coin of game.coins) {
        seen.add(coin.id);
        let view = this.coinViews.get(coin.id);
        if (!view) {
          const pin = new Sprite(this.pinTex[PIN_OF[coin.kind]]);
          pin.anchor.set(0.5, 154 / PIN.height);
          const tag = new Text({
            text: '',
            style: { fontFamily: 'IBM Plex Sans KR', fontSize: 46, fontWeight: '700', fill: 0xfff3c9, stroke: { color: 0x10141c, width: 11, join: 'round' } },
            resolution: 2,
          });
          tag.anchor.set(0, 0.5);
          tag.position.set(34, -PIN.ball - 40);
          pin.addChild(tag);
          this.coins.addChild(pin);
          view = { pin, tag, born: this.elapsed, value: -1, u: coin.u, v: coin.v };
          this.coinViews.set(coin.id, view);
        }
        if (view.value !== coin.value) {
          // A pile that grew gives a little jump.
          if (view.value >= 0) view.born = this.elapsed - 0.18;
          view.value = coin.value;
          view.tag.text = `+${coin.value}`;
        }
        const age = this.elapsed - view.born;
        const pop = age < 0.35 ? 1 + 0.35 * Math.sin((age / 0.35) * Math.PI) - (1 - Math.min(1, age / 0.12)) : 1;
        const bob = Math.sin(this.elapsed * 2.6 + coin.id) * 2.2;
        const hover = this.hoverCoin === coin.id ? 1.14 : 1;
        view.pin.position.set(coin.u * W, coin.v * H - (bob * scale) / 0.34);
        view.pin.scale.set(Math.max(0.01, scale * pop * hover));
      }
    }
    for (const [id, view] of this.coinViews) {
      if (seen.has(id)) continue;
      view.pin.destroy({ children: true });
      this.coinViews.delete(id);
      if (this.hoverCoin === id) this.hoverCoin = -1;
    }
  }

  /** A burst of gold where a coin was picked up. */
  sparkle(u: number, v: number) {
    this.ring(u, v, 0xffd27a, 46, 0.5);
    this.ring(u, v, 0xffffff, 26, 0.35);
  }

  private transitPoint(view: TransitView, t: number): [number, number] {
    if (view.route) {
      const lengths = view.lengths!;
      const total = lengths[lengths.length - 1];
      const target = t * total;
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < target) i++;
      const f = (target - lengths[i - 1]) / Math.max(1e-6, lengths[i] - lengths[i - 1]);
      return [view.route[(i - 1) * 2] + (view.route[i * 2] - view.route[(i - 1) * 2]) * f, view.route[(i - 1) * 2 + 1] + (view.route[i * 2 + 1] - view.route[(i - 1) * 2 + 1]) * f];
    }
    return [view.a[0] + (view.b[0] - view.a[0]) * t, view.a[1] + (view.b[1] - view.a[1]) * t];
  }

  private updateTransits(game: GameState | null) {
    const seen = new Set<number>();
    if (game) {
      const now = this.getDayFloat();
      const scale = (this.uiScale() * Math.pow(this.zoom / this.minZoom(), 0.25)) / this.zoom;
      for (const t of game.transits) {
        seen.add(t.id);
        let view = this.transitViews.get(t.id);
        if (!view) {
          view = this.makeTransitView(t);
          this.transitViews.set(t.id, view);
        }
        const progress = Math.max(0, Math.min(1, (now - t.depart) / Math.max(0.5, t.arrive - t.depart)));
        const p = this.transitPoint(view, progress);
        const q = this.transitPoint(view, Math.min(1, progress + 0.01));
        const prev = this.transitPoint(view, Math.max(0, progress - 0.01));
        const s = view.sprite;
        s.position.set((((p[0] % 1) + 1) % 1) * W, p[1] * H);
        s.rotation = Math.atan2((q[1] - prev[1]) * H, (q[0] - prev[0]) * W);
        s.scale.set((t.kind === 'air' ? 0.44 : 0.4) * scale);
        s.alpha = Math.min(1, Math.min(progress, 1 - progress) * 14 + 0.15);
      }
    }
    for (const [id, view] of this.transitViews) {
      if (!seen.has(id)) {
        view.sprite.destroy();
        this.transitViews.delete(id);
        this.knownTransits.delete(id);
      }
    }
  }

  // -------------------------------------------------------------------------------------------
  // Airport and port dots, which turn red and dim when closed
  // -------------------------------------------------------------------------------------------
  private buildMarkers() {
    COUNTRIES.forEach((c, k) => {
      for (const [u, v] of c.airports) this.addMarker(u, v, k, 'air');
      for (const [u, v] of c.ports) this.addMarker(u, v, k, 'sea');
    });
  }

  private addMarker(u: number, v: number, country: number, kind: 'air' | 'sea') {
    const sprite = new Sprite(kind === 'air' ? this.badgeTex.air : this.badgeTex.sea);
    sprite.anchor.set(0.5);
    sprite.position.set(u * W, v * H);
    this.markers.addChild(sprite);
    this.markerSprites.push({ sprite, country, kind });
  }

  private updateMarkers(game: GameState | null) {
    const scale = (0.3 * this.uiScale() * Math.pow(this.zoom / this.minZoom(), 0.3)) / this.zoom;
    for (const m of this.markerSprites) {
      const c = game?.countries[m.country];
      // The main screen is the Earth: only markets the company is in show their ports.
      m.sprite.visible = !!c && c.mode !== 'none';
      const closed = !!c && !!game && c.banUntil > game.day;
      const tex = m.kind === 'air' ? (closed ? this.badgeTex.airClosed : this.badgeTex.air) : closed ? this.badgeTex.seaClosed : this.badgeTex.sea;
      if (m.sprite.texture !== tex) m.sprite.texture = tex;
      m.sprite.scale.set(scale);
    }
  }

  // -------------------------------------------------------------------------------------------
  // Country names appear as you zoom in
  // -------------------------------------------------------------------------------------------
  private updateLabels() {
    if (Math.abs(this.zoom - this.lastLabelZoom) < this.zoom * 0.002) return;
    this.lastLabelZoom = this.zoom;
    const min = this.minZoom();
    const zoomRatio = this.zoom / min;
    COUNTRIES.forEach((c, k) => {
      const onScreenRadius = c.label[2] * this.zoom;
      const show = zoomRatio > 1.35 && onScreenRadius > 15;
      let text = this.labelViews.get(k);
      if (show && !text) {
        text = new Text({
          text: c.name,
          style: { fontFamily: 'IBM Plex Sans KR', fontSize: 13, fontWeight: '500', fill: 0xf2ece0, stroke: { color: 0x05080e, width: 3 }, letterSpacing: 0.2 },
          resolution: 2,
        });
        text.anchor.set(0.5);
        text.position.set(c.label[0] * W, c.label[1] * H);
        this.labels.addChild(text);
        this.labelViews.set(k, text);
      }
      if (text) {
        text.visible = show;
        text.scale.set(1 / this.zoom);
        text.alpha = Math.min(0.9, (onScreenRadius - 15) / 12 + 0.25);
      }
    });
  }

  // -------------------------------------------------------------------------------------------
  // One-shot effects
  // -------------------------------------------------------------------------------------------
  private addEffect(sprite: Sprite | Text, life: number, update: Effect['update']) {
    this.fx.addChild(sprite);
    this.effects.push({ sprite, age: 0, life, update });
  }

  private updateEffects(dt: number) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      const t = e.age / e.life;
      if (t >= 1) {
        e.sprite.destroy();
        this.effects.splice(i, 1);
        continue;
      }
      e.update(e, t);
    }
  }

  ring(u: number, v: number, color: number, size = 70, life = 1.3) {
    const sprite = new Sprite(this.ringTex);
    sprite.anchor.set(0.5);
    sprite.tint = color;
    sprite.position.set(u * W, v * H);
    this.addEffect(sprite, life, (e, t) => {
      const eased = 1 - Math.pow(1 - t, 3);
      e.sprite.scale.set(((size * eased) / 64 + 0.05) / this.zoom);
      e.sprite.alpha = (1 - t) * 0.9;
    });
  }

  /** A short floating caption at a country, used for import bans and new markets. */
  caption(k: number, text: string, color: number) {
    // Words on the map are the exception. Late in a game this would otherwise bury everything.
    if (this.effects.filter((e) => e.life === CAPTION_LIFE).length >= 2) return;
    const [u, v] = COUNTRIES[k].label;
    const label = new Text({
      text,
      style: { fontFamily: 'IBM Plex Sans KR', fontSize: 14, fontWeight: '700', fill: color, stroke: { color: 0x05080e, width: 4 } },
      resolution: 2,
    });
    label.anchor.set(0.5);
    label.position.set(u * W, v * H);
    this.addEffect(label, CAPTION_LIFE, (e, t) => {
      e.sprite.position.y = v * H - (24 * Math.min(1, t * 3)) / this.zoom;
      e.sprite.scale.set(1 / this.zoom);
      e.sprite.alpha = t < 0.12 ? t / 0.12 : t > 0.75 ? (1 - t) / 0.25 : 1;
    });
  }

  getIds(): Uint8Array | null {
    return this.ids ?? null;
  }

  /** Drop every game sprite, used when a new game starts or a save is loaded. */
  resetForNewGame() {
    for (const v of this.transitViews.values()) v.sprite.destroy();
    this.transitViews.clear();
    for (const sprite of this.informantViews.values()) sprite.destroy();
    this.informantViews.clear();
    for (const sprite of this.spyViews.values()) sprite.destroy();
    this.spyViews.clear();
    for (const view of this.coinViews.values()) view.pin.destroy({ children: true });
    this.coinViews.clear();
    this.hoverCoin = -1;
    for (const sprite of this.siteViews.values()) sprite.destroy();
    this.siteViews.clear();
    this.knownTransits.clear();
    for (const t of this.traces) t.line.destroy();
    this.traces.length = 0;
    for (const e of this.effects) e.sprite.destroy();
    this.effects.length = 0;
    this.dataBuf.fill(0);
    this.selected = -1;
    this.hover = -1;
    this.frameWorld();
  }
}

export const engine = new MapEngine();
