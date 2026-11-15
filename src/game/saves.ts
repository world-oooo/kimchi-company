// Saves that are never thrown away by accident. The game itself sits in one slot; beside it a small
// shelf keeps what would otherwise be lost: two automatic backups of the company being played (taken
// every few months of game time), up to three companies set aside when a new one was founded over
// them, and one save the game could not read, kept as it was. Loading anything from the shelf puts the
// company being played on the shelf in its place, so every step can be undone.
import { newGame } from '../sim/init';
import type { GameState } from '../sim/types';

export const SAVE_KEY = 'kimchi-company/save/v5';
export const CARDS_KEY = 'kimchi-company/cards/v5';
const SHELF_KEY = 'kimchi-company/shelf/v1';
const shelfKey = (id: string) => `kimchi-company/shelf/${id}`;

export type ShelfKind = 'auto' | 'company' | 'broken';

export interface ShelfEntry {
  id: string;
  kind: ShelfKind;
  name: string;
  day: number;
  /** When it was put on the shelf, in milliseconds since 1970. */
  at: number;
}

/** How many of each kind are kept; past this the oldest goes. */
const LIMIT: Record<ShelfKind, number> = { auto: 2, company: 3, broken: 1 };

/** Game days between two automatic backups of the same company. */
export const BACKUP_EVERY = 120;

export function readShelf(): ShelfEntry[] {
  try {
    const list = JSON.parse(localStorage.getItem(SHELF_KEY) ?? '[]') as ShelfEntry[];
    return Array.isArray(list) ? list.filter((e) => e && typeof e.id === 'string') : [];
  } catch {
    return [];
  }
}

function writeShelf(list: ShelfEntry[]) {
  localStorage.setItem(SHELF_KEY, JSON.stringify(list));
}

function drop(list: ShelfEntry[], entry: ShelfEntry): ShelfEntry[] {
  localStorage.removeItem(shelfKey(entry.id));
  return list.filter((e) => e !== entry);
}

/** The entries of one kind that would be pushed out by one more. */
export function wouldDrop(kind: ShelfKind): ShelfEntry[] {
  const same = readShelf()
    .filter((e) => e.kind === kind)
    .sort((a, b) => a.at - b.at);
  return same.slice(0, Math.max(0, same.length - LIMIT[kind] + 1));
}

/**
 * Puts a save on the shelf. When the browser's storage is full the oldest automatic backup makes room,
 * and if that is not enough the save is not shelved (false).
 */
export function shelve(kind: ShelfKind, game: string, cards: string | null, name: string, day: number): boolean {
  let list = readShelf();
  for (const old of wouldDrop(kind)) list = drop(list, old);
  const entry: ShelfEntry = { id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, kind, name, day, at: Date.now() };
  const data = JSON.stringify({ game, cards });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      localStorage.setItem(shelfKey(entry.id), data);
      writeShelf([...list, entry]);
      return true;
    } catch {
      const oldest = list.filter((e) => e.kind === 'auto').sort((a, b) => a.at - b.at)[0];
      if (!oldest) break;
      list = drop(list, oldest);
      writeShelf(list);
    }
  }
  localStorage.removeItem(shelfKey(entry.id));
  return false;
}

/** Takes a save off the shelf. */
export function takeFromShelf(id: string): { game: string; cards: string | null } | null {
  const list = readShelf();
  const entry = list.find((e) => e.id === id);
  if (!entry) return null;
  try {
    const data = JSON.parse(localStorage.getItem(shelfKey(id)) ?? 'null') as { game: string; cards: string | null } | null;
    if (!data || typeof data.game !== 'string') return null;
    writeShelf(drop(list, entry));
    return data;
  } catch {
    return null;
  }
}

/** The name and day of a save, or null when it cannot be read. */
export function summaryOf(raw: string | null): { name: string; day: number } | null {
  if (!raw) return null;
  try {
    const g = JSON.parse(raw) as GameState;
    return g && g.version === 5 && typeof g.name === 'string' ? { name: g.name, day: g.day } : null;
  } catch {
    return null;
  }
}

const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Fills in, from a fresh game, every field an older save does not have yet. Nothing that is there is changed. */
function fill(into: Record<string, unknown>, from: Record<string, unknown>) {
  for (const [key, value] of Object.entries(from)) {
    const have = into[key];
    if (have === undefined) {
      if (value !== undefined) into[key] = structuredClone(value);
    } else if (plain(have) && plain(value)) fill(have, value);
    else if (Array.isArray(have) && Array.isArray(value) && have.length === value.length) {
      for (let i = 0; i < have.length; i++) if (plain(have[i]) && plain(value[i])) fill(have[i] as Record<string, unknown>, value[i] as Record<string, unknown>);
    }
  }
}

/**
 * A save made by this version of the game, or by an earlier one of the same save format: fields added
 * since are filled in with what a new company starts with. Throws when it is not a game at all, or a save
 * from before the peninsula was one country (its country numbers no longer fit the map).
 */
export function migrateSave(data: unknown): GameState {
  if (!plain(data) || data.version !== 5 || typeof data.name !== 'string' || !Array.isArray(data.countries)) throw new Error('not a save this game can read');
  const g = data as unknown as GameState;
  const template = newGame({ name: g.name, startCountry: g.startCountry, seed: 1, difficulty: g.difficulty, origin: g.origin ?? undefined, tutorial: g.tutorial });
  fill(data, template as unknown as Record<string, unknown>);
  g.feed = [];
  return g;
}
