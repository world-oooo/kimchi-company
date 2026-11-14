import { useSyncExternalStore } from 'react';
import { audio } from '../audio/audio';
import { SKILL } from '../data/skills';
import { COUNTRIES, countryIndex } from '../data/world';
import { engine } from '../render/engine';
import { newGame } from '../sim/init';
import { applyAction, keepGoing, stepDay } from '../sim/step';
import { FEATURE, isOpen } from '../sim/unlock';
import type { Difficulty, EventCard, FeatureId, FeedEvent, GameAction, GameState, MomentData, MomentId, NewsItem, Origin } from '../sim/types';

export type Screen = 'title' | 'name' | 'setup' | 'play' | 'end';
export type Panel = null | 'office' | 'settings' | 'skills';
export type OfficeTab = 'home' | 'global' | 'sales' | 'ops' | 'rnd' | 'people' | 'finance' | 'stock' | 'rivals' | 'news';
export type Speed = 1 | 2 | 3;

export const DAYS_PER_SECOND: Record<Speed, number> = { 1: 1.5, 2: 4, 3: 10 };

/** Which lock keeps each room of head office shut while the tutorial runs. The chief executive's own room and the news are always open. */
export const TAB_FEATURE: Partial<Record<OfficeTab, FeatureId>> = { global: 'global', sales: 'sales', ops: 'ops', rnd: 'skills', people: 'people', finance: 'finance', stock: 'stock', rivals: 'rivals' };

export interface Settings {
  sfx: number;
  music: number;
  tips: boolean;
}

export interface Record1 {
  wins: number;
  stars: number;
  bestDay: number;
  score: number;
}

export interface Profile {
  best: Record1 | null;
  tipsSeen: string[];
}

export interface Setup {
  name: string;
  difficulty: Difficulty;
  origin: Origin;
  /** Open head office one department at a time, with a card for each. */
  tutorial: boolean;
}

export interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
  /** Sliding out: set a moment before the toast is removed, so it can animate away. */
  leaving?: boolean;
}

/** Something that stops the clock until the chief executive has read it. */
export type Card =
  | { type: 'moment'; id: MomentId; country?: number; project?: string; data?: MomentData }
  | { type: 'event'; card: EventCard }
  | { type: 'unlock'; feature: FeatureId }
  | { type: 'brief' };

/** For the pieces that only know moments. */
export type Moment = Extract<Card, { type: 'moment' }>;

/** A coin on its way from the map to the counter. */
export interface Flight {
  id: number;
  x: number;
  y: number;
  delay: number;
}

const SAVE_KEY = 'kimchi-company/save/v5';
const PROFILE_KEY = 'kimchi-company/profile/v4';
const CARDS_KEY = 'kimchi-company/cards/v5';
const SETTINGS_KEY = 'kimchi-company/settings/v1';
/** Saves from before the peninsula was one country. Their country numbers no longer fit the map. */
const OLD_KEYS = ['kimchi-company/save/v4', 'kimchi-company/moments/v4'];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

const HOME = countryIndex.get('KOR')!;

class GameStore {
  screen: Screen = 'title';
  panel: Panel = null;
  setup: Setup = { name: '', difficulty: 1, origin: { roots: 0, money: 0, plan: 0 }, tutorial: true };
  officeTab: OfficeTab = 'home';
  /** A report opened again from the market card. New reports come from the game's own queue. */
  reading: number | null = null;
  game: GameState | null = null;
  /** Counts the games loaded in this tab, so the map screen starts afresh for each and only then. */
  gameKey = 0;
  speed: Speed = 1;
  paused = false;
  selected = -1;
  hover = -1;
  /** Cards waiting to be read, first one on screen. */
  cards: Card[] = [];
  toasts: Toast[] = [];
  ticker: NewsItem[] = [];
  flights: Flight[] = [];
  /** Bumped when research points land, so the counter can jump. */
  rpPulse = 0;
  /** The skill the tree should open on, if any. */
  skillFocus: string | null = null;
  /** Departments that opened and have not been looked at yet. */
  fresh: FeatureId[] = [];
  /** Where the panel now open was opened from, in window pixels: it grows out of this point and shrinks back into it. */
  launch = { x: 0, y: 0 };
  private lastPress = { x: 0, y: 0, at: -1e9 };
  settings: Settings = readJson(SETTINGS_KEY, { sfx: 0.8, music: 0.55, tips: true });
  profile: Profile = readJson(PROFILE_KEY, { best: null, tipsSeen: [] });

  private accumulator = 0;
  private listeners = new Set<() => void>();
  private version = 0;
  private lastFrame = 0;
  private lastSaveDay = 0;
  private toastId = 1;
  private flightId = 1;
  private lastProposal = 0;
  private endTimer = 0;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  notify() {
    this.version++;
    for (const fn of this.listeners) fn();
  }

  dayFloat = () => (this.game ? this.game.day + this.accumulator : 0);

  /** Time stands still while a decision is on screen. */
  get timeRunning() {
    const g = this.game;
    return this.screen === 'play' && !this.paused && !this.panel && this.cards.length === 0 && this.reading === null && !!g && g.desk.length === 0 && g.reportQueue.length === 0 && g.status === 'playing';
  }

  start() {
    engine.getGame = () => this.game;
    engine.getDayFloat = this.dayFloat;
    engine.getVersion = this.getVersion;
    // Head office and the skill tree are opaque and fill the window: no point drawing the map under them.
    engine.isCovered = () => this.screen === 'play' && (this.panel === 'office' || this.panel === 'skills');
    engine.events.onHoverCountry = (k) => {
      this.hover = k;
    };
    engine.events.onClickCountry = (k) => this.clickCountry(k);
    engine.events.onClickCoin = (id) => this.collectCoin(id);
    audio.setVolumes(this.settings.sfx, this.settings.music);
    for (const key of OLD_KEYS) localStorage.removeItem(key);
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.lastFrame) / 1000 || 0);
      this.lastFrame = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('pagehide', () => this.save());
    // The last press on the screen, so a panel it opens can grow out of that spot.
    window.addEventListener(
      'pointerdown',
      (e) => {
        this.lastPress = { x: e.clientX, y: e.clientY, at: performance.now() };
      },
      { capture: true },
    );
  }

  /**
   * Remembers where something is being opened from: the spot just pressed, or for a keyboard
   * shortcut the matching button on the dock (or the given element), else the bottom of the window.
   */
  markLaunch(fallback?: string) {
    if (performance.now() - this.lastPress.at < 800) {
      this.launch = { x: this.lastPress.x, y: this.lastPress.y };
      return;
    }
    const el = fallback ? document.querySelector(fallback) : null;
    const r = el?.getBoundingClientRect();
    this.launch = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight };
  }

  private frame(dt: number) {
    const game = this.game;
    if (!game) return;
    let changed = false;
    if (this.timeRunning) {
      this.accumulator += dt * DAYS_PER_SECOND[this.speed];
      let guard = 0;
      while (this.accumulator >= 1 && guard++ < 6 && game.status === 'playing' && this.timeRunning) {
        this.accumulator -= 1;
        stepDay(game);
        changed = true;
        audio.setTension(game.totals.i, game.totals.d);
        if (game.feed.length) for (const ev of game.feed.splice(0)) this.handleFeed(ev);
        if (game.day - this.lastSaveDay >= 25) this.save();
      }
    }
    if (game.feed.length) {
      for (const ev of game.feed.splice(0)) this.handleFeed(ev);
      changed = true;
    }
    if (game.inbox.length && game.inbox[game.inbox.length - 1].id !== this.lastProposal) {
      const p = game.inbox[game.inbox.length - 1];
      if (p.id > this.lastProposal) this.toast(`결재함에 기안이 올라왔어요: ${p.title}`, 'info');
      this.lastProposal = p.id;
    }
    if (game.status === 'ended' && this.screen === 'play') {
      this.endTimer += dt;
      if (this.endTimer > 1.2) this.finishGame();
    }
    if (changed) this.notify();
  }

  private handleFeed(ev: FeedEvent) {
    switch (ev.t) {
      case 'news':
        this.pushTicker(ev.item);
        if (ev.item.level === 2) audio.sfx('major');
        break;
      case 'moment':
        this.cards.push({ type: 'moment', id: ev.id, country: ev.country, project: ev.project, data: ev.data });
        break;
      case 'event':
        this.cards.push({ type: 'event', card: ev.card });
        audio.sfx(ev.card.tone === 'good' ? 'combo' : 'major');
        break;
      case 'unlock':
        this.cards.push({ type: 'unlock', feature: ev.feature });
        if (!this.fresh.includes(ev.feature)) this.fresh.push(ev.feature);
        audio.sfx('open');
        break;
      case 'rp':
        this.rpPulse++;
        break;
      case 'stamp':
        audio.sfx('combo');
        break;
      case 'toast':
        this.toast(ev.text, ev.tone);
        break;
      case 'entered': {
        // The ring goes up over the region the market fills in from (a big city near the way in).
        const c = this.game!.countries[ev.country];
        const [u, v] = engine.entryPoint(ev.country, c.seedU, c.seedV);
        engine.ring(u, v, 0xff3b30, 70, 1.4);
        audio.sfx('enter');
        break;
      }
      case 'informantArrived': {
        const [u, v] = COUNTRIES[ev.country].label;
        engine.ring(u, v, 0xffffff, 40, 0.9);
        audio.sfx('open');
        break;
      }
      case 'report': {
        const [u, v] = COUNTRIES[ev.country].label;
        engine.ring(u, v, 0xffe08a, 90, 1.4);
        audio.sfx('combo');
        break;
      }
      case 'built':
        this.toast(`${COUNTRIES[ev.country].name} ${ev.kind === 'lab' ? '연구소가 문을 열었어요' : '공장이 돌아가기 시작했어요'}`, 'good');
        audio.sfx('combo');
        break;
      case 'skill':
        this.toast(`배웠어요: ${SKILL[ev.id]?.name ?? ev.id}`, 'good');
        audio.sfx('evolve');
        break;
      case 'stock':
        audio.sfx(ev.up ? 'combo' : 'close');
        break;
    }
  }

  private pushTicker(item: NewsItem) {
    // Flavour never gets in front of real news, and old flavour is dropped when news piles up.
    if (item.level === 2) this.ticker.unshift(item);
    else if (item.level === 1) {
      const i = this.ticker.findIndex((x) => x.level === 0);
      if (i < 0) this.ticker.push(item);
      else this.ticker.splice(i, 0, item);
    } else if (this.ticker.length < 3) this.ticker.push(item);
    if (this.ticker.length > 8) this.ticker.length = 8;
  }

  nextHeadline(): NewsItem | undefined {
    const item = this.ticker.shift();
    if (item) this.notify();
    return item;
  }

  toast(text: string, tone: Toast['tone']) {
    const id = this.toastId++;
    this.toasts.push({ id, text, tone });
    if (this.toasts.length > 4) this.toasts.shift();
    window.setTimeout(() => {
      const t = this.toasts.find((x) => x.id === id);
      if (!t) return;
      t.leaving = true;
      this.notify();
    }, 4880);
    window.setTimeout(() => {
      this.toasts = this.toasts.filter((t) => t.id !== id);
      this.notify();
    }, 5200);
    this.notify();
  }

  dispatch(a: GameAction): boolean {
    const game = this.game;
    if (!game) return false;
    const ok = applyAction(game, a);
    if (ok) {
      if (game.feed.length) for (const ev of game.feed.splice(0)) this.handleFeed(ev);
      this.notify();
    } else audio.sfx('deny');
    return ok;
  }

  // -------------------------------------------------------------------------------------------
  // Coins
  // -------------------------------------------------------------------------------------------
  /** Sends coins flying from where they lay to the research counter. */
  private fly(points: [number, number][]) {
    points.forEach(([x, y], i) => {
      const id = this.flightId++;
      this.flights.push({ id, x, y, delay: Math.min(i * 55, 600) });
      window.setTimeout(
        () => {
          this.flights = this.flights.filter((f) => f.id !== id);
          this.notify();
        },
        900 + Math.min(i * 55, 600),
      );
    });
  }

  collectCoin(id: number) {
    const game = this.game;
    if (!game || this.screen !== 'play' || this.cards.length || game.desk.length) return;
    const coin = game.coins.find((c) => c.id === id);
    const at = engine.coinScreen(id);
    if (!coin || !this.dispatch({ type: 'collect', coin: id })) return;
    engine.sparkle(coin.u, coin.v);
    if (at) this.fly([at]);
    audio.sfx('combo');
    this.notify();
  }

  /** The coin button: everything on the map at once. */
  harvestAll() {
    const game = this.game;
    if (!game || !game.coins.length) return;
    const coins = [...game.coins];
    const spots = coins.map((c) => engine.coinScreen(c.id)).filter((p): p is [number, number] => !!p);
    if (!this.dispatch({ type: 'collectAll' })) return;
    for (const c of coins) engine.sparkle(c.u, c.v);
    this.fly(spots);
    audio.sfx('evolve');
    this.notify();
  }

  // -------------------------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------------------------
  go(screen: Screen) {
    this.screen = screen;
    this.notify();
  }

  setSetup(patch: Partial<Setup>) {
    this.setup = { ...this.setup, ...patch };
    this.notify();
  }

  /** A room of head office is open unless the tutorial still has it locked. */
  tabOpen(tab: OfficeTab): boolean {
    const feature = TAB_FEATURE[tab];
    return !feature || !this.game || isOpen(this.game, feature);
  }

  private seen(feature: FeatureId | undefined) {
    if (feature && this.fresh.includes(feature)) this.fresh = this.fresh.filter((f) => f !== feature);
  }

  openOffice(tab: OfficeTab) {
    if (!this.tabOpen(tab)) {
      const feature = TAB_FEATURE[tab]!;
      this.toast(`${FEATURE[feature].name}: ${FEATURE[feature].hint}`, 'info');
      return;
    }
    this.seen(TAB_FEATURE[tab]);
    this.officeTab = tab;
    this.setPanel('office');
  }

  openSkills(focus: string | null = null) {
    this.seen('skills');
    this.skillFocus = focus;
    this.setPanel('skills');
  }

  /** After winning the player can go on running the company. */
  continueAfterGoal() {
    const game = this.game;
    if (!game) return;
    keepGoing(game);
    this.endTimer = 0;
    this.go('play');
  }

  /** Leaves head office and opens a country's sheet on the map. */
  showCountry(k: number) {
    this.panel = null;
    this.selected = k;
    engine.setSelected(k);
    engine.focusCountry(k);
    audio.sfx('click');
    this.notify();
  }

  openReport(k: number) {
    this.reading = k;
    audio.sfx('open');
    this.notify();
  }

  closeReport() {
    if (this.reading !== null) this.reading = null;
    else if (this.game?.reportQueue.length) applyAction(this.game, { type: 'closeReport' });
    audio.sfx('close2');
    this.notify();
  }

  private clickCountry(k: number) {
    if (this.screen !== 'play') return;
    this.selected = k === this.selected ? -1 : k;
    engine.setSelected(this.selected);
    if (k >= 0) audio.sfx('click');
    this.notify();
  }

  foundCompany() {
    const name = this.setup.name.trim();
    if (!name) return;
    const game = newGame({ name, startCountry: HOME, seed: (Math.random() * 2 ** 31) | 0, difficulty: this.setup.difficulty, origin: this.setup.origin, tutorial: this.setup.tutorial });
    this.loadGame(game);
    // The rules first, then the one thing that is open on the first day.
    this.cards = this.setup.tutorial ? [{ type: 'brief' }, { type: 'unlock', feature: 'skills' }] : [{ type: 'brief' }];
    this.fresh = ['skills'];
    const c = game.countries[game.startCountry];
    const [u, v] = engine.entryPoint(game.startCountry, c.seedU, c.seedV);
    engine.ring(u, v, 0xff3b30, 120, 1.8);
    // The map opens on the peninsula, once it is on screen and has found its size.
    window.setTimeout(() => engine.focusCountry(game.startCountry, 2.4), 450);
    audio.sfx('enter');
    this.notify();
  }

  private loadGame(game: GameState) {
    engine.resetForNewGame();
    this.game = game;
    this.gameKey++;
    this.accumulator = 0;
    this.lastSaveDay = game.day;
    this.speed = 1;
    this.paused = false;
    this.panel = null;
    this.cards = [];
    this.toasts = [];
    this.ticker = [];
    this.flights = [];
    this.fresh = [];
    this.selected = -1;
    this.reading = null;
    this.officeTab = 'home';
    this.skillFocus = null;
    this.endTimer = 0;
    this.lastProposal = game.inbox.reduce((m, p) => Math.max(m, p.id), 0);
    audio.startMusic();
    audio.setTension(game.totals.i, game.totals.d);
    this.go('play');
  }

  private finishGame() {
    const game = this.game!;
    const end = game.end!;
    if (end.won) {
      const prev = this.profile.best;
      this.profile.best = {
        wins: (prev?.wins ?? 0) + 1,
        stars: Math.max(prev?.stars ?? 0, end.stars),
        bestDay: Math.min(prev?.bestDay ?? Infinity, end.day),
        score: Math.max(prev?.score ?? 0, end.score),
      };
      this.saveProfile();
    }
    localStorage.removeItem(SAVE_KEY);
    audio.endMusic(end.won);
    this.panel = null;
    this.cards = [];
    this.go('end');
  }

  quitToTitle() {
    this.save();
    this.panel = null;
    this.cards = [];
    this.game = null;
    audio.stopMusic();
    this.go('title');
  }

  newGameFlow() {
    this.game = null;
    this.cards = [];
    this.panel = null;
    // A new game gets a new name, chosen on the name screen. The rest of the last setup is kept.
    this.setup = { ...this.setup, name: '' };
    this.go('name');
  }

  // -------------------------------------------------------------------------------------------
  // Saves
  // -------------------------------------------------------------------------------------------
  save() {
    const game = this.game;
    if (!game || game.status !== 'playing') return;
    this.lastSaveDay = game.day;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...game, feed: [] }));
      localStorage.setItem(CARDS_KEY, JSON.stringify({ cards: this.cards, fresh: this.fresh }));
    } catch {
      this.toast('저장 공간이 부족해 자동 저장에 실패했어요', 'info');
    }
  }

  savedSummary(): { name: string; day: number } | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const g = JSON.parse(raw) as GameState;
      return g.version === 5 ? { name: g.name, day: g.day } : null;
    } catch {
      return null;
    }
  }

  continueGame() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    try {
      const game = JSON.parse(raw) as GameState;
      if (game.version !== 5) throw new Error('old save');
      game.feed = [];
      this.loadGame(game);
      try {
        const pending = JSON.parse(localStorage.getItem(CARDS_KEY) ?? '{}') as { cards?: Card[]; fresh?: FeatureId[] };
        this.cards = Array.isArray(pending.cards) ? pending.cards : [];
        this.fresh = Array.isArray(pending.fresh) ? pending.fresh : [];
      } catch {
        this.cards = [];
      }
      this.notify();
    } catch {
      localStorage.removeItem(SAVE_KEY);
      this.toast('저장된 게임을 읽지 못했어요', 'info');
      this.notify();
    }
  }

  // -------------------------------------------------------------------------------------------
  // Profile and settings
  // -------------------------------------------------------------------------------------------
  saveProfile() {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(this.profile));
  }

  updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    audio.setVolumes(this.settings.sfx, this.settings.music);
    this.notify();
  }

  dismissTip(id: string) {
    if (!this.profile.tipsSeen.includes(id)) {
      this.profile.tipsSeen.push(id);
      this.saveProfile();
      this.notify();
    }
  }

  // -------------------------------------------------------------------------------------------
  // Controls
  // -------------------------------------------------------------------------------------------
  setPanel(panel: Panel) {
    if (panel && panel !== this.panel) this.markLaunch(panel === 'skills' ? '.hq-dock [data-tab="rnd"]' : panel === 'office' ? `.hq-dock [data-tab="${this.officeTab}"]` : '.menu-x');
    this.panel = panel;
    audio.sfx(panel ? 'open' : 'close2');
    this.notify();
  }

  setSpeed(speed: Speed) {
    this.speed = speed;
    this.paused = false;
    audio.sfx('click');
    this.notify();
  }

  togglePause() {
    this.paused = !this.paused;
    audio.sfx('click');
    this.notify();
  }

  dismissCard() {
    this.cards.shift();
    audio.sfx('click');
    this.notify();
  }

  private onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    if (this.screen !== 'play') return;
    // A card's own button takes Enter and the space bar; the briefing turns its own pages.
    if (this.cards.length) {
      if (e.key === 'Escape' && this.cards[0].type !== 'brief') {
        e.preventDefault();
        this.dismissCard();
      }
      return;
    }
    // A paper waits for an answer; its own buttons take the keyboard.
    if (this.game?.desk.length) return;
    if (this.reading !== null || this.game?.reportQueue.length) {
      if (e.key === 'Escape') this.closeReport();
      return;
    }
    switch (e.key) {
      case ' ':
        e.preventDefault();
        if (!this.panel) this.togglePause();
        break;
      case '1':
      case '2':
      case '3':
        this.setSpeed(Number(e.key) as Speed);
        break;
      case 'e':
      case 'E':
      case 'ㄷ':
        if (this.panel === 'office') this.setPanel(null);
        else this.openOffice('home');
        break;
      case 'k':
      case 'K':
      case 'ㅏ':
        if (this.panel === 'skills') this.setPanel(null);
        else this.openSkills();
        break;
      case 'h':
      case 'H':
      case 'ㅗ':
        if (!this.panel) this.harvestAll();
        break;
      case 'Escape':
        this.setPanel(this.panel ? null : 'settings');
        break;
      case '+':
      case '=':
        engine.zoomBy(1.3);
        break;
      case '-':
        engine.zoomBy(1 / 1.3);
        break;
    }
  }
}

export const store = new GameStore();
// Lets a test or the console reach the running game. Stripped from production builds.
if (import.meta.env.DEV) Object.assign(window, { store });

/** Re-renders the component whenever anything in the store changes. */
export function useStore() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
