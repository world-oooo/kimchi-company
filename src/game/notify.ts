// Which happenings stop the clock and which go to the notes beside the map, the way management games
// keep a notification tray: the clock stops for a decision (papers on the desk), for danger that needs
// acting on now, for the end, and the first time something new happens, since those cards say what
// to do next. Informant reports, spy results, quarterly results, meetings and news are noted instead,
// and a run of reports or spy results is gathered into one note. Pure, so the bots can count with it.
import type { MomentId } from '../sim/types';

/** Moments that still open a card and stop the clock. Every other moment becomes a note. */
export const STOP_MOMENTS: ReadonlySet<MomentId> = new Set<MomentId>([
  'goal',
  'cash_short',
  'watchlist',
  'warning',
  'raid',
  'listed',
  'first_export',
  'first_branch',
  'factory_open',
  'new_recipe',
]);

export const stopsFor = (id: MomentId) => STOP_MOMENTS.has(id);

/** Notes that gather while an earlier one of the same group is still waiting to be read. */
export type NoteGroup = 'spy' | null;
export const momentGroup = (id: MomentId): NoteGroup => (id === 'spy_ok' || id === 'spy_caught' ? 'spy' : null);

/** Notes kept at most; past this the oldest goes (reports stay on the country card, news in 회사 소식). */
export const MAX_NOTES = 12;
