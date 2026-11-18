import { useSyncExternalStore } from 'react';
import { audio } from '../audio/audio';
import { SKILL } from '../data/skills';
import { COUNTRIES, countryIndex } from '../data/world';
import { engine, type PanDir } from '../render/engine';
import { newGame } from '../sim/init';
import { GOALS, stepGoals } from '../sim/goals';
import { applyAction, keepGoing, stepDay } from '../sim/step';
import { DOCS } from '../sim/desk';
import { EVENTS } from '../sim/events';
import { FEATURE, isOpen } from '../sim/unlock';
import type { CustomSetup, Difficulty, EndReason, EventCard, ExecRole, FeatureId, FeedEvent, GameAction, GameState, MomentData, MomentId, NewsItem, Origin, ScenarioId, SiteKind } from '../sim/types';
import { shortageById } from '../sim/supply';
import { ACHIEVEMENTS, newlyEarned } from './achievements';
import { dailyFor, today } from './daily';

export { dailyFor, today };
import { MAX_NOTES, momentGroup, stopsFor, type NoteGroup } from './notify';
import { isPhone } from './phone';
import { BACKUP_EVERY, CARDS_KEY, migrateSave, readShelf, SAVE_KEY, shelve, summaryOf, takeFromShelf, wouldDrop, type ShelfEntry } from './saves';

export type Screen = 'title' | 'name' | 'setup' | 'play' | 'end';
export type Panel = null | 'office' | 'settings' | 'skills';
export type OfficeTab = 'home' | 'global' | 'sales' | 'ops' | 'rnd' | 'people' | 'finance' | 'stock' | 'rivals' | 'news';
export type Speed = 1 | 2 | 3;

export const DAYS_PER_SECOND: Record<Speed, number> = { 1: 1.5, 2: 4, 3: 10 };

/** Keys that move the map, by physical position so a Korean keyboard layout works the same. */
const PAN_KEYS: Record<string, PanDir> = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

/** What the map is coloured by: customers (the plain map) or one of the lenses in ui/Lens.tsx. */
export type LensId = 'share' | 'taste' | 'profit' | 'rival' | 'intel' | 'supply';
const LENS_ORDER: LensId[] = ['share', 'taste', 'profit', 'rival', 'intel', 'supply'];

/** Which lock keeps each room of head office shut while the tutorial runs. The chief executive's own room and the news are always open. */
export const TAB_FEATURE: Partial<Record<OfficeTab, FeatureId>> = { global: 'global', sales: 'sales', ops: 'ops', rnd: 'skills', people: 'people', finance: 'finance', stock: 'stock', rivals: 'rivals' };

/** What a kind of news does when it arrives: a note beside the map, a card that stops the clock, or nothing. */
export type NotifyMode = 'note' | 'stop' | 'off';
export type NotifyKind = 'reports' | 'events' | 'results' | 'spies';

export interface Settings {
  sfx: number;
  music: number;
  tips: boolean;
  /** How big the screen's buttons and writing are on a computer, 1 is as designed. */
  ui: number;
  notify: Record<NotifyKind, NotifyMode>;
  /** What time does while a country card is open. Missing: stop on a touch screen, run otherwise. */
  sheetTime?: SheetTime;
}

/** While a country card is open: time runs as set, slows to 1x, or stops. */
export type SheetTime = 'run' | 'slow' | 'pause';

/** A screen pressed with a finger rather than pointed at with a mouse. */
const COARSE = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

export const DEFAULT_NOTIFY: Record<NotifyKind, NotifyMode> = { reports: 'note', events: 'note', results: 'note', spies: 'note' };

export interface Record1 {
  wins: number;
  stars: number;
  bestDay: number;
  score: number;
}

/** One finished game, for the records. */
export interface PastGame {
  name: string;
  day: number;
  won: boolean;
  reason: EndReason;
  stars: number;
  score: number;
  difficulty: Difficulty;
  scenario: ScenarioId;
  daily?: string;
  /** Played on settings picked one by one (세부 설정). */
  custom?: boolean;
  /** When it ended, in milliseconds since 1970. */
  at: number;
}

export interface DailyBest {
  name: string;
  score: number;
  won: boolean;
  day: number;
}

export interface Profile {
  best: Record1 | null;
  tipsSeen: string[];
  /** Every game finished, won or lost. Missing in profiles from before they were counted. */
  played?: number;
  losses?: number;
  /** The last games, newest first. */
  history?: PastGame[];
  /** Achievement id, and when it was earned. */
  achievements?: Record<string, number>;
  /** Today's challenge: the best result for each date played. */
  daily?: Record<string, DailyBest>;
}

/** Games kept in the records list. */
const HISTORY_KEEP = 20;

export interface Setup {
  name: string;
  difficulty: Difficulty;
  origin: Origin;
  /** Open head office one department at a time, with a card for each. */
  tutorial: boolean;
  scenario: ScenarioId;
  /** Set for today's challenge: its date. */
  daily?: string;
  /** Settings picked one by one (세부 설정); null keeps the difficulty's own. */
  custom?: CustomSetup | null;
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

/**
 * Something noted beside the map instead of stopping the clock (see notify.ts). Opening one shows the
 * same card or report as before; reports and spy results that arrive close together share one note.
 */
export type Note =
  | { id: number; kind: 'report'; day: number; countries: number[] }
  | { id: number; kind: 'moments'; day: number; group: NoteGroup; moments: Moment[] }
  | { id: number; kind: 'event'; day: number; card: EventCard }
  /** Shelves running short (open cases), and shelves full again (closed cases), each gathered in one note. */
  | { id: number; kind: 'shortage'; day: number; cases: number[] }
  | { id: number; kind: 'solved'; day: number; cases: number[] }
  /** Routine drafts the executives signed alone. */
  | { id: number; kind: 'delegated'; day: number; items: DelegatedNoteItem[] }
  /** A plant or laboratory opened, or a month on: what it did. */
  | { id: number; kind: 'review'; day: number; site: SiteKind; country: number; title: string; lines: string[]; good: boolean }
  /** A rival's offensive: heard of, started or over. One note per offensive, brought up again as it moves on. */
  | { id: number; kind: 'offensive'; day: number; offensive: number }
  /** What the treasury did on its own, gathered in one note. */
  | { id: number; kind: 'treasury'; day: number; items: { text: string; amount: number }[] };

export interface DelegatedNoteItem {
  role: ExecRole;
  title: string;
  cost: number;
}

/** A note before it has an id. */
type NewNote = Note extends infer N ? (N extends { id: number } ? Omit<N, 'id'> : never) : never;

/** A coin on its way from the map to the counter. */
export interface Flight {
  id: number;
  x: number;
  y: number;
  delay: number;
}

const PROFILE_KEY = 'kimchi-company/profile/v4';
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

/** A card the screen knows how to draw. One that is not (a kind a later version removed) is dropped, not left to stop the clock. */
const knownCard = (card: Card | undefined): boolean => {
  if (!card || typeof card !== 'object') return false;
  switch (card.type) {
    case 'event':
      return !!card.card && card.card.kind in EVENTS;
    case 'unlock':
      return card.feature in FEATURE;
    case 'moment':
      return typeof card.id === 'string';
    case 'brief':
      return true;
    default:
      return false;
  }
};

const knownNote = (note: Note | undefined): boolean => {
  if (!note || typeof note !== 'object' || typeof note.id !== 'number') return false;
  if (note.kind === 'event') return !!note.card && note.card.kind in EVENTS;
  if (note.kind === 'moments') return Array.isArray(note.moments) && note.moments.length > 0;
  if (note.kind === 'shortage' || note.kind === 'solved') return Array.isArray(note.cases) && note.cases.length > 0;
  if (note.kind === 'delegated') return Array.isArray(note.items) && note.items.length > 0;
  if (note.kind === 'review') return Array.isArray(note.lines) && typeof note.title === 'string';
  if (note.kind === 'offensive') return typeof note.offensive === 'number';
  if (note.kind === 'treasury') return Array.isArray(note.items) && note.items.length > 0;
  return note.kind === 'report' && Array.isArray(note.countries) && note.countries.length > 0;
};

class GameStore {
  screen: Screen = 'title';
  panel: Panel = null;
  setup: Setup = { name: '', difficulty: 1, origin: { roots: 0, money: 0, plan: 0 }, tutorial: true, scenario: 'classic' };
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
  /** Things to read when the chief executive likes, newest first. They never stop the clock. */
  notes: Note[] = [];
  toasts: Toast[] = [];
  ticker: NewsItem[] = [];
  flights: Flight[] = [];
  /** Bumped when research points land, so the counter can jump. */
  rpPulse = 0;
  /** The country search box under the news bar is open. */
  finding = false;
  lens: LensId = 'share';
    /** The skill the tree should open on, if any. */
  skillFocus: string | null = null;
  /** Departments that opened and have not been looked at yet. */
  fresh: FeatureId[] = [];
  /** The production room opens with this plant's row and shortage case picked out (from a note). */
  opsFocus: { plant: number | null; shortage: number | null; at: number } | null = null;
  /** The offensive picked out on the competition page, when a note brought the player there. */
  pickedOffense: number | null = null;
  /** A part of the market card to light up once when it opens (the shelf, after a shortage note). */
  flash: { what: 'supply'; at: number } | null = null;
  /** A press on the screen (not the map) is under way: the clock waits for it. */
  pressing = false;
  /** A button to light up for a moment, where a goal of the tutorial is done (see Goals.tsx). */
  pulse: { selector: string; at: number } | null = null;
  /** Where the panel now open was opened from, in window pixels: it grows out of this point and shrinks back into it. */
  launch = { x: 0, y: 0 };
  private lastPress = { x: 0, y: 0, at: -1e9 };
  settings: Settings = readJson(SETTINGS_KEY, { sfx: 0.8, music: 0.55, tips: true, ui: 1, notify: DEFAULT_NOTIFY });
  profile: Profile = readJson(PROFILE_KEY, { best: null, tipsSeen: [] });
  /** A line for the title screen: why a save could not be opened, and that it was kept. */
  notice: string | null = null;
  /** Waiting for the map before a game can open. */
  busy = false;
  /** The map's pictures and data have arrived. */
  mapLoaded = false;

  private accumulator = 0;
  private listeners = new Set<() => void>();
  private version = 0;
  private lastFrame = 0;
  private lastSaveDay = 0;
  private toastId = 1;
  private noteId = 1;
  private flightId = 1;
  private lastProposal = 0;
  private endTimer = 0;
  /** One extra history entry while inside the game, so the browser's back button (or a mouse's back
   *  button) closes what is open, one step at a time, instead of leaving the page. */
  private guarded = false;
  private ignorePop = false;
  private backArmedAt = -1e9;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  notify() {
    this.version++;
    this.syncHistory();
    for (const fn of this.listeners) fn();
  }

  /** Keeps one history entry of our own while away from the title screen, and gives it back on the title. */
  private syncHistory() {
    // Computers only: on a phone the back gesture works as it always has.
    const want = this.screen !== 'title' && !isPhone();
    if (want && !this.guarded) {
      history.pushState({ kimchi: true }, '');
      this.guarded = true;
    } else if (!want && this.guarded) {
      this.guarded = false;
      this.ignorePop = true;
      history.back();
    }
  }

  /** The browser went back: close the topmost thing, or go up one screen. Leaving the map takes two presses. */
  private goBack() {
    switch (this.screen) {
      case 'name':
        this.go('title');
        return;
      case 'setup':
        this.go('name');
        return;
      case 'end':
        this.game = null;
        this.go('title');
        return;
      case 'play':
        break;
      default:
        return;
    }
    if (this.cards.length) {
      if (this.cards[0].type !== 'brief') this.dismissCard();
      return;
    }
    if (this.game?.desk.length) {
      this.toast('결재 서류는 답을 하나 골라야 닫혀요', 'info');
      return;
    }
    if (this.reading !== null || this.game?.reportQueue.length) {
      this.closeReport();
      return;
    }
    if (this.panel) {
      this.setPanel(null);
      return;
    }
    if (this.selected >= 0) {
      this.selected = -1;
      engine.setSelected(-1);
      return;
    }
    const now = performance.now();
    if (now - this.backArmedAt < 2500) {
      this.quitToTitle();
      return;
    }
    this.backArmedAt = now;
    this.toast('뒤로 가기를 한 번 더 누르면 저장하고 제목으로 나가요', 'info');
  }

  dayFloat = () => (this.game ? this.game.day + this.accumulator : 0);

  /** Time stands still while a decision is on screen. */
  get timeRunning() {
    const g = this.game;
    return this.screen === 'play' && !this.paused && !this.panel && !this.pressing && !this.sheetHolds && this.cards.length === 0 && this.reading === null && !!g && g.desk.length === 0 && g.reportQueue.length === 0 && g.status === 'playing';
  }

  /** What time does while a country card is open: the setting, or on a touch screen stop by default. */
  get sheetTime(): SheetTime {
    return this.settings.sheetTime ?? (COARSE ? 'pause' : 'run');
  }

  /** A country card is open and the setting stops the clock for it. */
  get sheetHolds(): boolean {
    return this.selected >= 0 && !this.panel && this.sheetTime === 'pause';
  }

  /** The speed time actually runs at: a country card open on 'slow' holds it to 1x. */
  get runSpeed(): Speed {
    return this.selected >= 0 && !this.panel && this.sheetTime === 'slow' ? 1 : this.speed;
  }

  start() {
    engine.getGame = () => this.game;
    engine.getDayFloat = this.dayFloat;
    engine.getVersion = this.getVersion;
    // Head office and the skill tree are opaque and fill the window: no point drawing the map under them.
    engine.isCovered = () => this.screen === 'play' && (this.panel === 'office' || this.panel === 'skills');
    engine.isPhone = isPhone;
    engine.events.onHoverCountry = (k) => {
      this.hover = k;
    };
    engine.events.onClickCountry = (k) => this.clickCountry(k);
    engine.events.onClickCoin = (id) => this.collectCoin(id);
    audio.setVolumes(this.settings.sfx, this.settings.music);
    this.applyUi();
    for (const key of OLD_KEYS) localStorage.removeItem(key);
    engine.init().then(
      () => {
        this.mapLoaded = true;
        this.notify();
      },
      () => {},
    );
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.lastFrame) / 1000 || 0);
      this.lastFrame = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    // A key let go while another window had the focus never reports it: drop them all.
    window.addEventListener('blur', () => engine.clearPan());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) engine.clearPan();
    });
    window.addEventListener('popstate', () => {
      if (this.ignorePop) {
        this.ignorePop = false;
        return;
      }
      if (!this.guarded) return;
      this.guarded = false;
      this.goBack();
      this.notify();
    });
    window.addEventListener('pagehide', () => this.save());
    // The last press on the screen, so a panel it opens can grow out of that spot.
    window.addEventListener(
      'pointerdown',
      (e) => {
        this.lastPress = { x: e.clientX, y: e.clientY, at: performance.now() };
        // A press on a button holds the clock until it is let go, so nothing new (a paper, a card)
        // can come up under the finger and swallow it. Dragging the map is not held.
        if ((e.target as Element | null)?.tagName !== 'CANVAS') this.pressing = true;
      },
      { capture: true },
    );
    const letGo = () => {
      if (!this.pressing) return;
      // The click fires after pointerup: let it land before the days move on.
      window.setTimeout(() => {
        this.pressing = false;
      }, 0);
    };
    window.addEventListener('pointerup', letGo, { capture: true });
    window.addEventListener('pointercancel', letGo, { capture: true });
    window.addEventListener('blur', letGo);
    // Let go outside the window: the next move shows no button held.
    window.addEventListener('pointermove', (e) => e.buttons === 0 && letGo(), { capture: true, passive: true });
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
    // A card or panel that came up while a movement key was held takes the map from the keyboard.
    if (engine.panning && (this.screen !== 'play' || this.panel || !this.mapInteractive)) engine.clearPan();
    let changed = false;
    // Nothing the screen cannot draw may hold the clock: such a card or paper is set aside.
    while (this.cards.length && !knownCard(this.cards[0])) {
      this.cards.shift();
      changed = true;
    }
    while (game.desk.length && !(game.desk[0].kind in DOCS)) {
      game.desk.shift();
      changed = true;
    }
    if (this.timeRunning) {
      this.accumulator += dt * DAYS_PER_SECOND[this.runSpeed];
      let guard = 0;
      while (this.accumulator >= 1 && guard++ < 6 && game.status === 'playing' && this.timeRunning) {
        this.accumulator -= 1;
        stepDay(game);
        changed = true;
        audio.setTension(game.totals.i, game.totals.d);
        if (game.feed.length) for (const ev of game.feed.splice(0)) this.handleFeed(ev);
        if (game.reportQueue.length && this.notifyMode('reports') !== 'stop') this.noteReports();
        if (game.day - this.lastSaveDay >= 25) this.save();
        if (game.day % 10 === 0) this.earn(game, false);
      }
    }
    if (game.feed.length) {
      for (const ev of game.feed.splice(0)) this.handleFeed(ev);
      changed = true;
    }
    if (game.reportQueue.length && this.notifyMode('reports') !== 'stop') {
      this.noteReports();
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
      case 'moment': {
        const card: Moment = { type: 'moment', id: ev.id, country: ev.country, project: ev.project, data: ev.data };
        const group = momentGroup(ev.id);
        // Danger and first times always stop the clock; the rest follow the notification settings.
        const mode = stopsFor(ev.id) ? 'stop' : this.notifyMode(group === 'spy' ? 'spies' : 'results');
        if (mode === 'stop') this.cards.push(card);
        else if (mode === 'note') this.addNote({ kind: 'moments', day: this.game!.day, group, moments: [card] });
        break;
      }
      case 'event': {
        const mode = this.notifyMode('events');
        if (mode === 'stop') this.cards.push({ type: 'event', card: ev.card });
        else if (mode === 'note') this.addNote({ kind: 'event', day: this.game!.day, card: ev.card });
        audio.sfx(ev.card.tone === 'good' ? 'combo' : 'major');
        break;
      }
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
      case 'built': {
        // What it does is said in the note that comes with it (reviews.ts); the map shows where.
        const [u, v] = COUNTRIES[ev.country].label;
        engine.ring(u, v, ev.kind === 'lab' ? 0x7fd4ff : 0xffe08a, 90, 1.5);
        const site = this.game!.sites.find((x) => x.kind === ev.kind && x.country === ev.country);
        engine.caption(ev.country, ev.kind === 'lab' ? '연구소 개소' : `공장 가동 +${site?.cap ?? 0}톤/일`, ev.kind === 'lab' ? 0x7fd4ff : 0xffe08a);
        audio.sfx('combo');
        break;
      }
      case 'review':
        this.addNote({ kind: 'review', day: this.game!.day, site: ev.kind, country: ev.country, title: ev.title, lines: ev.lines, good: ev.good });
        break;
      case 'shortage':
        if (ev.opened) this.addNote({ kind: 'shortage', day: this.game!.day, cases: [ev.id] });
        else {
          this.dropOpenCase(ev.id);
          this.addNote({ kind: 'solved', day: this.game!.day, cases: [ev.id] });
        }
        break;
      case 'delegated':
        this.addNote({ kind: 'delegated', day: this.game!.day, items: [{ role: ev.role, title: ev.title, cost: ev.cost }] });
        break;
      case 'offensive':
        this.addNote({ kind: 'offensive', day: this.game!.day, offensive: ev.id });
        break;
      case 'treasury':
        this.addNote({ kind: 'treasury', day: this.game!.day, items: [{ text: ev.text, amount: ev.amount }] });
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
      // A goal done by this action is paid now, not on the next day.
      stepGoals(game);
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
    // A phone's country card rises over the lower half of the map, so the country goes above it.
    engine.focusCountry(k, 2.4, isPhone() ? 0.3 : 0.5);
    audio.sfx('click');
    this.notify();
  }

  setLens(lens: LensId) {
    this.lens = lens;
    audio.sfx('click');
    this.notify();
  }

    openFind() {
    if (this.screen !== 'play' || this.panel || this.cards.length || this.game?.desk.length || isPhone()) return;
    this.finding = true;
    this.notify();
  }

  closeFind() {
    if (!this.finding) return;
    this.finding = false;
    this.notify();
  }

    openReport(k: number) {
    this.reading = k;
    audio.sfx('open');
    this.notify();
  }

  /** New informant reports leave the game's queue for one note, so they no longer stop the clock. */
  private noteReports() {
    const game = this.game!;
    const countries: number[] = [];
    while (game.reportQueue.length) {
      const k = game.reportQueue[0];
      applyAction(game, { type: 'closeReport' });
      if (!countries.includes(k)) countries.push(k);
    }
    // Set to off: the report is still kept on the country's card, only no note is made.
    if (this.notifyMode('reports') !== 'off') this.addNote({ kind: 'report', day: game.day, countries });
  }

  /** Puts a note on top, gathering reports into the waiting report note and spy results into the spy note. */
  private addNote(note: NewNote) {
    if (note.kind === 'report') {
      const same = this.notes.find((n): n is Extract<Note, { kind: 'report' }> => n.kind === 'report');
      if (same) {
        for (const k of note.countries) if (!same.countries.includes(k)) same.countries.push(k);
        same.day = note.day;
        this.notes = [same, ...this.notes.filter((n) => n !== same)];
        return;
      }
    } else if (note.kind === 'moments' && note.group) {
      const same = this.notes.find((n): n is Extract<Note, { kind: 'moments' }> => n.kind === 'moments' && n.group === note.group);
      if (same) {
        same.moments.push(...note.moments);
        same.day = note.day;
        this.notes = [same, ...this.notes.filter((n) => n !== same)];
        return;
      }
    } else if (note.kind === 'shortage' || note.kind === 'solved') {
      const same = this.notes.find((n): n is Extract<Note, { kind: 'shortage' | 'solved' }> => n.kind === note.kind);
      if (same) {
        for (const id of note.cases) if (!same.cases.includes(id)) same.cases.push(id);
        same.day = note.day;
        this.notes = [same, ...this.notes.filter((n) => n !== same)];
        return;
      }
    } else if (note.kind === 'delegated') {
      const same = this.notes.find((n): n is Extract<Note, { kind: 'delegated' }> => n.kind === 'delegated');
      if (same) {
        same.items.push(...note.items);
        same.day = note.day;
        this.notes = [same, ...this.notes.filter((n) => n !== same)];
        return;
      }
    } else if (note.kind === 'treasury') {
      const same = this.notes.find((n): n is Extract<Note, { kind: 'treasury' }> => n.kind === 'treasury');
      if (same) {
        same.items.push(...note.items);
        same.day = note.day;
        this.notes = [same, ...this.notes.filter((n) => n !== same)];
        return;
      }
    } else if (note.kind === 'offensive') {
      // The same offensive moving on (started, over) replaces its note at the top.
      const same = this.notes.find((n) => n.kind === 'offensive' && n.offensive === note.offensive);
      if (same) {
        same.day = note.day;
        this.notes = [same, ...this.notes.filter((n) => n !== same)];
        return;
      }
    }
    this.notes = [{ ...note, id: this.noteId++ } as Note, ...this.notes].slice(0, MAX_NOTES);
  }

  /** A shortage closed: it leaves the note of open ones (which goes when it is empty). */
  private dropOpenCase(id: number) {
    this.notes = this.notes.flatMap((n) => {
      if (n.kind !== 'shortage' || !n.cases.includes(id)) return [n];
      const cases = n.cases.filter((x) => x !== id);
      return cases.length ? [{ ...n, cases }] : [];
    });
  }

  /** Opens a note: the report or the cards it stands for, which stop the clock while they are read;
   *  a shortage, a plant or a laboratory opens the room of head office where it is dealt with. */
  openNote(id: number, country?: number) {
    const note = this.notes.find((n) => n.id === id);
    if (!note || !this.game) return;
    if (note.kind === 'report') {
      const k = country ?? note.countries[0];
      const rest = note.countries.filter((x) => x !== k);
      this.notes = rest.length ? this.notes.map((n) => (n === note ? { ...note, countries: rest } : n)) : this.notes.filter((n) => n !== note);
      this.openReport(k);
      return;
    }
    this.notes = this.notes.filter((n) => n !== note);
    switch (note.kind) {
      case 'event':
        this.cards.push({ type: 'event', card: note.card });
        break;
      case 'moments':
        this.cards.push(...note.moments);
        break;
      case 'shortage':
      case 'solved':
        this.showShortagePlant(note.cases[0]);
        return;
      case 'delegated':
        this.openOffice('home');
        return;
      case 'offensive':
        this.showOffense(note.offensive);
        return;
      case 'treasury':
        this.openOffice('finance');
        return;
      case 'review':
        if (note.site === 'lab' && this.tabOpen('rnd')) this.openOffice('rnd');
        else if (note.site === 'factory' && this.tabOpen('ops')) this.focusOps(note.country, null);
        else this.showCountry(note.country);
        return;
    }
    audio.sfx('open');
    this.notify();
  }

  /** Head office's production room, with a plant's row and (or) a shortage case picked out. */
  focusOps(plant: number | null, shortage: number | null) {
    this.opsFocus = { plant, shortage, at: performance.now() };
    if (this.tabOpen('ops')) this.openOffice('ops');
    else if (plant !== null && plant >= 0) this.showCountry(plant);
  }

  /** An offensive on the competition page, picked out; the market it aims at while that page is still locked. */
  showOffense(id: number) {
    const o = this.game?.offensives?.find((x) => x.id === id);
    if (!o) return;
    this.pickedOffense = id;
    if (this.tabOpen('rivals')) this.openOffice('rivals');
    else this.showCountry(o.country);
  }

  /** Lights up the button a goal points at, once it is on screen. */
  pulseAt(selector: string) {
    this.pulse = { selector, at: performance.now() };
    this.notify();
  }

  /** From a shortage to the market that is short: the map goes there and opens its card. */
  showShortageMarket(id: number) {
    const x = this.game && shortageById(this.game, id);
    if (!x) return;
    this.flash = { what: 'supply', at: performance.now() };
    this.showCountry(x.country);
  }

  /** From a shortage to the plant that supplies the market, in the production room. */
  showShortagePlant(id: number) {
    const x = this.game && shortageById(this.game, id);
    if (!x) return;
    this.focusOps(x.plant >= 0 ? x.plant : null, id);
  }

  dismissNote(id: number) {
    this.notes = this.notes.filter((n) => n.id !== id);
    audio.sfx('close2');
    this.notify();
  }

  clearNotes() {
    this.notes = [];
    audio.sfx('close2');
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
    if (this.selected >= 0 && isPhone()) engine.keepAbove(this.selected, 0.42);
    if (k >= 0) audio.sfx('click');
    this.notify();
  }

  /**
   * Waits for the map before a game opens: the map engine sizes and frames the world as a game loads,
   * and pressing a button before it had arrived used to fail inside the load and lose the save.
   */
  private async mapReady(): Promise<boolean> {
    if (this.mapLoaded) return true;
    this.busy = true;
    this.notice = null;
    this.notify();
    try {
      await engine.init();
      this.mapLoaded = true;
      return true;
    } catch (err) {
      console.error(err);
      this.notice = '이 브라우저에서 지도를 그리지 못해 게임을 열 수 없어요. 저장은 그대로 있어요.';
      return false;
    } finally {
      this.busy = false;
      this.notify();
    }
  }

  /** The company now in the save slot moves to the shelf (or, if it cannot be read, is kept there as it is). */
  private setAsideCurrent() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const sum = summaryOf(raw);
    shelve(sum ? 'company' : 'broken', raw, localStorage.getItem(CARDS_KEY), sum?.name ?? '읽지 못한 저장', sum?.day ?? 0);
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(CARDS_KEY);
  }

  async foundCompany() {
    const name = this.setup.name.trim();
    if (!name || this.busy) return;
    if (!(await this.mapReady())) return;
    // The company being played is kept on the shelf, not overwritten.
    this.setAsideCurrent();
    const daily = this.setup.daily ? dailyFor(this.setup.daily) : null;
    const game = daily
      ? newGame({ name, startCountry: HOME, seed: daily.seed, difficulty: daily.difficulty, origin: daily.origin, tutorial: false, scenario: daily.scenario, daily: this.setup.daily })
      : newGame({ name, startCountry: HOME, seed: (Math.random() * 2 ** 31) | 0, difficulty: this.setup.difficulty, origin: this.setup.origin, tutorial: this.setup.tutorial, scenario: this.setup.scenario, custom: this.setup.custom ?? undefined });
    // The goals beside the map are drawn on computer screens only; a company founded on a phone plays as before.
    if (isPhone()) game.goals = GOALS.map((g) => g.id);
    this.loadGame(game);
    // The rules first, then the one thing that is open on the first day.
    this.cards = game.tutorial ? [{ type: 'brief' }, { type: 'unlock', feature: 'skills' }] : [{ type: 'brief' }];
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
    this.notes = [];
    this.toasts = [];
    this.ticker = [];
    this.flights = [];
    this.fresh = [];
    this.selected = -1;
    this.reading = null;
    this.officeTab = 'home';
    this.skillFocus = null;
    this.finding = false;
    this.endTimer = 0;
    this.lastProposal = game.inbox.reduce((m, p) => Math.max(m, p.id), 0);
    audio.startMusic();
    audio.setTension(game.totals.i, game.totals.d);
    this.go('play');
  }

  private finishGame() {
    const game = this.game!;
    const end = game.end!;
    this.recordGame(game);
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

  /** A finished game goes into the records: the list of past games, the counts, today's best, and achievements. */
  private recordGame(game: GameState) {
    const end = game.end!;
    const p = this.profile;
    // Winning and going on running the company ends a second time later; count the game once.
    if (game.goalDone && end.won) return;
    p.played = (p.played ?? 0) + 1;
    if (!end.won) p.losses = (p.losses ?? 0) + 1;
    const past: PastGame = { name: game.name, day: end.day, won: end.won, reason: end.reason, stars: end.stars, score: end.score, difficulty: game.difficulty, scenario: game.scenario ?? 'classic', at: Date.now(), ...(game.daily ? { daily: game.daily } : {}), ...(game.custom ? { custom: true } : {}) };
    p.history = [past, ...(p.history ?? [])].slice(0, HISTORY_KEEP);
    if (game.daily) {
      const was = p.daily?.[game.daily];
      const better = !was || Number(end.won) > Number(was.won) || (end.won === was.won && end.score > was.score);
      if (better) {
        const keep = Object.entries(p.daily ?? {})
          .sort((a, b) => b[0].localeCompare(a[0]))
          .slice(0, 29);
        p.daily = { ...Object.fromEntries(keep), [game.daily]: { name: game.name, score: end.score, won: end.won, day: end.day } };
      }
    }
    this.earn(game, true);
    this.saveProfile();
  }

  /** Achievements the game has just earned: kept in the profile, with a toast for each. */
  private earn(game: GameState, ended: boolean) {
    // Achievements are for computer screens for now; a phone plays as before.
    if (isPhone()) return;
    const have = (this.profile.achievements ??= {});
    const fresh = newlyEarned(game, have, ended);
    if (!fresh.length) return;
    for (const a of fresh) {
      have[a.id] = Date.now();
      this.toast(`업적 달성: ${a.name}${a.opens ? ` · ${a.opens}이(가) 열렸어요` : ''}`, 'good');
    }
    this.saveProfile();
  }

  /** Whether an achievement is in the profile (some open harder ways to play). */
  hasAchievement(id: string): boolean {
    return !!this.profile.achievements?.[id];
  }

  achievementList() {
    return ACHIEVEMENTS.map((a) => ({ ...a, at: this.profile.achievements?.[a.id] ?? 0 }));
  }

  /** Today's challenge: everything but the company's name is set by the date. */
  dailyFlow() {
    const date = today();
    const d = dailyFor(date);
    this.game = null;
    this.cards = [];
    this.panel = null;
    this.setup = { ...this.setup, name: '', daily: date, difficulty: d.difficulty, origin: d.origin, scenario: d.scenario, tutorial: false };
    this.go('name');
  }

  quitToTitle() {
    this.save();
    this.panel = null;
    this.cards = [];
    this.game = null;
    audio.stopMusic();
    this.go('title');
  }

  /**
   * 바로 시작: a company with the given name on the default settings (보통맛, the first answers to the
   * founding questions, the tutorial on, the plain start), founded at once.
   */
  async quickStart(name: string) {
    if (this.busy) return;
    this.game = null;
    this.cards = [];
    this.panel = null;
    this.setup = { name, difficulty: 1, origin: { roots: 0, money: 0, plan: 0 }, tutorial: true, scenario: 'classic', custom: null };
    await this.foundCompany();
  }

  newGameFlow() {
    this.game = null;
    this.cards = [];
    this.panel = null;
    // A new game gets a new name, chosen on the name screen. The rest of the last setup is kept, but not today's challenge.
    const daily = !!this.setup.daily;
    this.setup = { ...this.setup, name: '', daily: undefined, ...(daily ? { scenario: 'classic' as ScenarioId, tutorial: true } : {}) };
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
      const json = JSON.stringify({ ...game, feed: [] });
      const cards = JSON.stringify({ cards: this.cards, fresh: this.fresh, notes: this.notes });
      localStorage.setItem(SAVE_KEY, json);
      localStorage.setItem(CARDS_KEY, cards);
      this.backUp(game, json, cards);
    } catch {
      this.toast('저장 공간이 부족해 자동 저장에 실패했어요', 'info');
    }
  }

  /** Every few months of game time a copy of the save goes on the shelf, two kept, so a broken or regretted save can be rolled back. */
  private backUp(game: GameState, json: string, cards: string) {
    if (game.day < 60) return;
    const last = readShelf()
      .filter((e) => e.kind === 'auto' && e.name === game.name && e.day <= game.day)
      .sort((a, b) => b.day - a.day)[0];
    if (last && game.day - last.day < BACKUP_EVERY) return;
    shelve('auto', json, cards, game.name, game.day);
  }

  savedSummary(): { name: string; day: number } | null {
    return summaryOf(localStorage.getItem(SAVE_KEY));
  }

  /** What is on the shelf, newest first. */
  shelf(): ShelfEntry[] {
    return readShelf().sort((a, b) => b.at - a.at);
  }

  /** The companies the shelf would lose if one more were set aside now. */
  shelfWouldDrop(): ShelfEntry[] {
    return wouldDrop('company');
  }

  /** Opens a save from the shelf; the company now in the save slot takes its place on the shelf. */
  async restoreShelf(id: string) {
    if (this.busy) return;
    const entry = readShelf().find((e) => e.id === id);
    if (!entry || entry.kind === 'broken') return;
    if (!(await this.mapReady())) return;
    const data = takeFromShelf(id);
    if (!data) {
      this.notice = '이 저장을 꺼내지 못했어요.';
      this.notify();
      return;
    }
    this.setAsideCurrent();
    localStorage.setItem(SAVE_KEY, data.game);
    if (data.cards) localStorage.setItem(CARDS_KEY, data.cards);
    else localStorage.removeItem(CARDS_KEY);
    await this.continueGame();
  }

  async continueGame() {
    if (this.busy) return;
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    let game: GameState;
    try {
      game = migrateSave(JSON.parse(raw));
    } catch {
      // Never thrown away: an unreadable save is kept on the shelf as it was.
      this.setAsideCurrent();
      this.notice = '저장된 게임을 읽지 못했어요. 지우지 않고 "저장 불러오기"에 따로 보관했어요.';
      this.notify();
      return;
    }
    if (!(await this.mapReady())) return;
    try {
      this.loadGame(game);
      try {
        const pending = JSON.parse(localStorage.getItem(CARDS_KEY) ?? '{}') as { cards?: Card[]; fresh?: FeatureId[]; notes?: Note[] };
        this.cards = Array.isArray(pending.cards) ? pending.cards.filter(knownCard) : [];
        this.fresh = Array.isArray(pending.fresh) ? pending.fresh.filter((f) => f in FEATURE) : [];
        this.notes = Array.isArray(pending.notes) ? pending.notes.filter(knownNote).slice(0, MAX_NOTES) : [];
        this.noteId = this.notes.reduce((m, n) => Math.max(m, n.id), 0) + 1;
      } catch {
        this.cards = [];
      }
      // A save from before the notes may still hold reports waiting in the game's queue.
      if (game.reportQueue.length && this.notifyMode('reports') !== 'stop') this.noteReports();
      game.desk = game.desk.filter((d) => d.kind in DOCS);
      this.notify();
    } catch (err) {
      // Something in the save trips the game up: back to the title with the save untouched.
      console.error(err);
      this.game = null;
      this.cards = [];
      this.notes = [];
      audio.stopMusic();
      this.notice = '게임을 여는 중에 문제가 생겼어요. 저장은 그대로 있어요.';
      this.go('title');
    }
  }

  /** A card the screen failed to draw: it is set aside so the clock can go on. */
  dropCard(card: Card) {
    const i = this.cards.indexOf(card);
    if (i >= 0) this.cards.splice(i, 1);
    this.toast('표시하지 못한 카드가 있어 넘겼어요', 'info');
    this.notify();
  }

  /** A paper the screen failed to draw: it is withdrawn so the clock can go on. */
  dropDoc(id: number) {
    const game = this.game;
    if (!game) return;
    game.desk = game.desk.filter((d) => d.id !== id);
    this.toast('표시하지 못한 서류가 있어 넘겼어요', 'info');
    this.notify();
  }

  /** A room of head office, the skill tree or the menu failed to draw: it closes, and the game goes on. */
  panelFailed() {
    this.panel = null;
    this.toast('이 화면을 여는 중에 문제가 생겨 닫았어요', 'info');
    this.notify();
  }

  clearNotice() {
    if (this.notice === null) return;
    this.notice = null;
    this.notify();
  }

  // -------------------------------------------------------------------------------------------
  // Profile and settings
  // -------------------------------------------------------------------------------------------
  saveProfile() {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(this.profile));
  }

  updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch, notify: { ...DEFAULT_NOTIFY, ...this.settings.notify, ...patch.notify } };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // Settings still apply for this visit.
    }
    audio.setVolumes(this.settings.sfx, this.settings.music);
    this.applyUi();
    this.notify();
  }

  /** The screen size setting, read by the stylesheet (computers only; phones keep their own layout). */
  private applyUi() {
    const ui = [0.9, 1, 1.12].includes(this.settings.ui) ? this.settings.ui : 1;
    document.documentElement.style.setProperty('--ui-scale', String(ui));
  }

  /** What a kind of news is set to do. */
  notifyMode(kind: NotifyKind): NotifyMode {
    return this.settings.notify?.[kind] ?? 'note';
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

  /**
   * The map can be moved by keyboard: on the map screen with nothing in front of it that waits for an
   * answer or covers it. Typing never moves it; on a slider the arrows stay the slider's own.
   */
  private canPan(target: HTMLElement, code: string): boolean {
    if (this.screen !== 'play' || this.finding || this.panel || !this.mapInteractive) return false;
    if (target.isContentEditable || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return false;
    if (target.tagName === 'INPUT') {
      const type = (target as HTMLInputElement).type;
      if (type !== 'range' && type !== 'checkbox' && type !== 'radio' && type !== 'button') return false;
      if (type === 'range' && code.startsWith('Arrow')) return false;
    }
    return true;
  }

  /** Nothing on top of the map waits for an answer: no card, paper or report. */
  get mapInteractive(): boolean {
    const g = this.game;
    return !!g && this.cards.length === 0 && this.reading === null && g.desk.length === 0 && g.reportQueue.length === 0;
  }

  private onKeyUp(e: KeyboardEvent) {
    const dir = PAN_KEYS[e.code];
    if (dir) engine.setPan(dir, false, e.shiftKey);
    else if (e.key === 'Shift') engine.setPanFast(false);
  }

  private onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (e.key === 'Shift') engine.setPanFast(true);
    const dir = PAN_KEYS[e.code];
    if (dir && !e.ctrlKey && !e.metaKey && !e.altKey && this.canPan(target, e.code)) {
      // The arrows would otherwise scroll whatever list has the focus.
      if (e.code.startsWith('Arrow')) e.preventDefault();
      engine.setPan(dir, true, e.shiftKey);
      return;
    }
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    if (this.screen !== 'play') return;
    // The country search box takes the keyboard while it is open.
    if (this.finding) return;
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
      case 'l':
      case 'L':
      case 'ㅣ':
        if (!this.panel && !isPhone()) this.setLens(LENS_ORDER[(LENS_ORDER.indexOf(this.lens) + (e.shiftKey ? LENS_ORDER.length - 1 : 1)) % LENS_ORDER.length]);
        break;
      case 'f':
      case 'F':
      case 'ㄹ':
      case '/':
        if (!this.panel && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          this.openFind();
        }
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
if (import.meta.env.DEV) Object.assign(window, { store, engine, countryIndex });

/** Re-renders the component whenever anything in the store changes. */
export function useStore() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
