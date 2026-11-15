# One-off patch: route non-critical happenings to notes in the store (see src/game/notify.ts).
import sys

p = sys.argv[1]
s = open(p, encoding='utf-8').read()


def rep(old, new):
    global s
    assert old in s, old[:90]
    s = s.replace(old, new, 1)


rep("""import { FEATURE, isOpen } from '../sim/unlock';
import type { Difficulty, EventCard, FeatureId, FeedEvent, GameAction, GameState, MomentData, MomentId, NewsItem, Origin } from '../sim/types';""",
"""import { FEATURE, isOpen } from '../sim/unlock';
import type { Difficulty, EventCard, FeatureId, FeedEvent, GameAction, GameState, MomentData, MomentId, NewsItem, Origin } from '../sim/types';
import { MAX_NOTES, momentGroup, stopsFor, type NoteGroup } from './notify';""")

rep("""/** For the pieces that only know moments. */
export type Moment = Extract<Card, { type: 'moment' }>;""",
"""/** For the pieces that only know moments. */
export type Moment = Extract<Card, { type: 'moment' }>;

/**
 * Something noted beside the map instead of stopping the clock (see notify.ts). Opening one shows the
 * same card or report as before; reports and spy results that arrive close together share one note.
 */
export type Note =
  | { id: number; kind: 'report'; day: number; countries: number[] }
  | { id: number; kind: 'moments'; day: number; group: NoteGroup; moments: Moment[] }
  | { id: number; kind: 'event'; day: number; card: EventCard };

/** A note before it has an id. */
type NewNote = { kind: 'report'; day: number; countries: number[] } | { kind: 'moments'; day: number; group: NoteGroup; moments: Moment[] } | { kind: 'event'; day: number; card: EventCard };""")

rep("""  /** Cards waiting to be read, first one on screen. */
  cards: Card[] = [];""",
"""  /** Cards waiting to be read, first one on screen. */
  cards: Card[] = [];
  /** Things to read when the chief executive likes, newest first. They never stop the clock. */
  notes: Note[] = [];""")

rep("""  private toastId = 1;""", """  private toastId = 1;
  private noteId = 1;""")

rep("""        stepDay(game);
        changed = true;
        audio.setTension(game.totals.i, game.totals.d);
        if (game.feed.length) for (const ev of game.feed.splice(0)) this.handleFeed(ev);""",
"""        stepDay(game);
        changed = true;
        audio.setTension(game.totals.i, game.totals.d);
        if (game.feed.length) for (const ev of game.feed.splice(0)) this.handleFeed(ev);
        if (game.reportQueue.length) this.noteReports();""")

rep("""    if (game.feed.length) {
      for (const ev of game.feed.splice(0)) this.handleFeed(ev);
      changed = true;
    }""",
"""    if (game.feed.length) {
      for (const ev of game.feed.splice(0)) this.handleFeed(ev);
      changed = true;
    }
    if (game.reportQueue.length) {
      this.noteReports();
      changed = true;
    }""")

rep("""      case 'moment':
        this.cards.push({ type: 'moment', id: ev.id, country: ev.country, project: ev.project, data: ev.data });
        break;
      case 'event':
        this.cards.push({ type: 'event', card: ev.card });
        audio.sfx(ev.card.tone === 'good' ? 'combo' : 'major');
        break;""",
"""      case 'moment': {
        const card: Moment = { type: 'moment', id: ev.id, country: ev.country, project: ev.project, data: ev.data };
        if (stopsFor(ev.id)) this.cards.push(card);
        else this.addNote({ kind: 'moments', day: this.game!.day, group: momentGroup(ev.id), moments: [card] });
        break;
      }
      case 'event':
        this.addNote({ kind: 'event', day: this.game!.day, card: ev.card });
        audio.sfx(ev.card.tone === 'good' ? 'combo' : 'major');
        break;""")

rep("""  closeReport() {""",
"""  /** New informant reports leave the game's queue for one note, so they no longer stop the clock. */
  private noteReports() {
    const game = this.game!;
    const countries: number[] = [];
    while (game.reportQueue.length) {
      const k = game.reportQueue[0];
      applyAction(game, { type: 'closeReport' });
      if (!countries.includes(k)) countries.push(k);
    }
    this.addNote({ kind: 'report', day: game.day, countries });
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
    }
    this.notes = [{ ...note, id: this.noteId++ } as Note, ...this.notes].slice(0, MAX_NOTES);
  }

  /** Opens a note: the report or the cards it stands for, which stop the clock while they are read. */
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
    if (note.kind === 'event') this.cards.push({ type: 'event', card: note.card });
    else this.cards.push(...note.moments);
    audio.sfx('open');
    this.notify();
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

  closeReport() {""")

rep("""      localStorage.setItem(CARDS_KEY, JSON.stringify({ cards: this.cards, fresh: this.fresh }));""",
"""      localStorage.setItem(CARDS_KEY, JSON.stringify({ cards: this.cards, fresh: this.fresh, notes: this.notes }));""")

rep("""        const pending = JSON.parse(localStorage.getItem(CARDS_KEY) ?? '{}') as { cards?: Card[]; fresh?: FeatureId[] };
        this.cards = Array.isArray(pending.cards) ? pending.cards : [];
        this.fresh = Array.isArray(pending.fresh) ? pending.fresh : [];""",
"""        const pending = JSON.parse(localStorage.getItem(CARDS_KEY) ?? '{}') as { cards?: Card[]; fresh?: FeatureId[]; notes?: Note[] };
        this.cards = Array.isArray(pending.cards) ? pending.cards : [];
        this.fresh = Array.isArray(pending.fresh) ? pending.fresh : [];
        this.notes = Array.isArray(pending.notes) ? pending.notes : [];
        this.noteId = this.notes.reduce((m, n) => Math.max(m, n.id), 0) + 1;""")

rep("""      game.feed = [];
      this.loadGame(game);""",
"""      game.feed = [];
      this.loadGame(game);
      // A save from before the notes may still hold reports waiting in the game's queue.
      if (game.reportQueue.length) this.noteReports();""")

open(p, 'w', encoding='utf-8').write(s)
print('patched')
