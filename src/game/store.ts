import { useSyncExternalStore } from 'react';
import { audio } from '../audio/audio';
import { PROJECT } from '../data/rnd';
import { COUNTRIES, countryIndex } from '../data/world';
import { engine } from '../render/engine';
import { newGame } from '../sim/init';
import { applyAction, keepGoing, stepDay } from '../sim/step';
import type { FeedEvent, GameAction, GameState, MomentData, MomentId, NewsItem } from '../sim/types';

export type Screen = 'title' | 'name' | 'pick' | 'play' | 'end';
export type Panel = null | 'office' | 'settings';
export type OfficeTab = 'home' | 'global' | 'sales' | 'ops' | 'rnd' | 'people' | 'finance' | 'stock' | 'rivals' | 'news';
export type Speed = 1 | 2 | 3;

export const DAYS_PER_SECOND: Record<Speed, number> = { 1: 1.5, 2: 4, 3: 10 };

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
  /** Head office. A kimchi company starts in Korea unless told otherwise. */
  hq: number;
  hqAt: [number, number] | null;
}

export interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
}

export interface Moment {
  id: MomentId;
  country?: number;
  project?: string;
  data?: MomentData;
}

const SAVE_KEY = 'kimchi-company/save/v4';
const PROFILE_KEY = 'kimchi-company/profile/v4';
const MOMENTS_KEY = 'kimchi-company/moments/v4';
const SETTINGS_KEY = 'kimchi-company/settings/v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

class GameStore {
  screen: Screen = 'title';
  panel: Panel = null;
  setup: Setup = { name: '', hq: countryIndex.get('KOR')!, hqAt: null };
  officeTab: OfficeTab = 'home';
  /** A report opened again from the market card. New reports come from the game's own queue. */
  reading: number | null = null;
  game: GameState | null = null;
  speed: Speed = 1;
  paused = false;
  selected = -1;
  hover = -1;
  pickAt: [number, number] | null = null;
  moments: Moment[] = [];
  toasts: Toast[] = [];
  ticker: NewsItem[] = [];
  /** Bumped when the CASH counter should jump. */
  cashPulse = 0;
  settings: Settings = readJson(SETTINGS_KEY, { sfx: 0.8, music: 0.55, tips: true });
  profile: Profile = readJson(PROFILE_KEY, { best: null, tipsSeen: [] });

  private accumulator = 0;
  private listeners = new Set<() => void>();
  private version = 0;
  private lastFrame = 0;
  private lastSaveDay = 0;
  private toastId = 1;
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
    return this.screen === 'play' && !this.paused && !this.panel && this.moments.length === 0 && this.reading === null && !!g && g.desk.length === 0 && g.reportQueue.length === 0 && g.status === 'playing';
  }

  start() {
    engine.getGame = () => this.game;
    engine.getDayFloat = this.dayFloat;
    engine.events.onHoverCountry = (k) => {
      this.hover = k;
      if (this.screen === 'pick') this.notify();
    };
    engine.events.onClickCountry = (k, u, v) => this.clickCountry(k, u, v);
    audio.setVolumes(this.settings.sfx, this.settings.music);
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.lastFrame) / 1000 || 0);
      this.lastFrame = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('pagehide', () => this.save());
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
        this.moments.push({ id: ev.id, country: ev.country, project: ev.project, data: ev.data });
        break;
      case 'stamp':
        audio.sfx('combo');
        break;
      case 'toast':
        this.toast(ev.text, ev.tone);
        break;
      case 'entered': {
        const c = this.game!.countries[ev.country];
        engine.ring(c.seedU, c.seedV, 0xff3b30, 70, 1.4);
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
      case 'developed':
        this.toast(`개발 완료: ${PROJECT[ev.project].name}`, 'good');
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
  // Navigation
  // -------------------------------------------------------------------------------------------
  go(screen: Screen) {
    this.screen = screen;
    this.notify();
  }

  /** Moving head office is optional; the name is all a new company needs. */
  beginPick() {
    this.selected = this.setup.hq;
    this.pickAt = this.setup.hqAt;
    this.game = null;
    engine.setSelected(this.selected);
    this.go('pick');
  }

  confirmPick() {
    if (this.selected < 0) return;
    this.setup = { ...this.setup, hq: this.selected, hqAt: this.pickAt };
    this.selected = -1;
    engine.setSelected(-1);
    this.go('name');
  }

  openOffice(tab: OfficeTab) {
    this.officeTab = tab;
    this.setPanel('office');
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

  private clickCountry(k: number, u: number, v: number) {
    if (this.screen === 'pick') {
      if (k < 0) return;
      this.selected = k;
      this.pickAt = [u, v];
      engine.setSelected(k);
      audio.sfx('click');
      this.notify();
      return;
    }
    if (this.screen === 'play') {
      this.selected = k === this.selected ? -1 : k;
      engine.setSelected(this.selected);
      if (k >= 0) audio.sfx('click');
      this.notify();
    }
  }

  foundCompany() {
    const name = this.setup.name.trim();
    if (!name) return;
    const game = newGame({ name, startCountry: this.setup.hq, seed: (Math.random() * 2 ** 31) | 0, startAt: this.setup.hqAt ?? undefined });
    this.loadGame(game);
    const c = game.countries[game.startCountry];
    engine.ring(c.seedU, c.seedV, 0xff3b30, 120, 1.8);
    audio.sfx('enter');
  }

  private loadGame(game: GameState) {
    engine.resetForNewGame();
    this.game = game;
    this.accumulator = 0;
    this.lastSaveDay = game.day;
    this.speed = 1;
    this.paused = false;
    this.panel = null;
    this.moments = [];
    this.toasts = [];
    this.ticker = [];
    this.selected = -1;
    this.reading = null;
    this.officeTab = 'home';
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
    this.moments = [];
    this.go('end');
  }

  quitToTitle() {
    this.save();
    this.panel = null;
    this.moments = [];
    this.game = null;
    audio.stopMusic();
    this.go('title');
  }

  newGameFlow() {
    this.game = null;
    this.moments = [];
    this.panel = null;
    // A new game gets a new name, chosen on the name screen.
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
      localStorage.setItem(MOMENTS_KEY, JSON.stringify(this.moments));
    } catch {
      this.toast('저장 공간이 부족해 자동 저장에 실패했어요', 'info');
    }
  }

  savedSummary(): { name: string; day: number } | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const g = JSON.parse(raw) as GameState;
      return { name: g.name, day: g.day };
    } catch {
      return null;
    }
  }

  continueGame() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    try {
      const game = JSON.parse(raw) as GameState;
      game.feed = [];
      this.loadGame(game);
      try {
        const pending: unknown = JSON.parse(localStorage.getItem(MOMENTS_KEY) ?? '[]');
        this.moments = Array.isArray(pending) ? (pending as Moment[]) : [];
      } catch {
        this.moments = [];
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

  dismissMoment() {
    this.moments.shift();
    audio.sfx('click');
    this.notify();
  }

  private onKey(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    if (this.screen !== 'play') return;
    if (this.moments.length) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        this.dismissMoment();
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
