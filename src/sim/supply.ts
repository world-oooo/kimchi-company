// Shortages, followed one market at a time from the first empty shelf until the shelf is full again.
// The same empty shelf can come from three different places, and each wants a different answer:
//   capacity  the plants make all their lines can and it is not enough: expand, build, ration by price
//             or put this market first;
//   stock     the lines have time to spare but the cold store ran dry, because the plan is held low or
//             the stock target is too thin for a market that grew: raise the plan or the target;
//   shipping  there is kimchi but it cannot reach this shelf: customs are shut, or a market with its own
//             plant takes nothing from the others' stores.
// Each case remembers what was done about it and the shelf at that moment, so the effect can be shown
// once the fix has had time to work, and it closes itself after a week of full shelves.
import { SHORT } from './constants';
import { shippingDays } from './market';
import { readyFactories, stockKg, utilization } from './production';
import type { FixKind, GameAction, GameState, ShortCause, Shortage, Site } from './types';

export interface Diagnosis {
  cause: ShortCause;
  why: string;
  /** The plant to look at: the market's own, the nearest that ships to it, or one held back by its plan. */
  plant: number;
}

/** A plant makes (nearly) everything its line can. */
const flatOut = (site: Site) => site.made >= site.cap * 1000 * SHORT.flatOut;
/** More is asked of a plant today than its line could make, plan or no plan. */
const overAsked = (site: Site) => (site.asked ?? site.flow) >= site.cap * 1000 * SHORT.flatOut;
const heldBack = (site: Site) => typeof site.plan === 'number' && site.plan < 1 && !flatOut(site);

/** Why market k is short today. What is asked of the plants decides between capacity and stock: a
 *  plan still catching up with a sudden rush is a stock problem only if the line could cover the rush. */
export function diagnose(s: GameState, k: number): Diagnosis {
  const c = s.countries[k];
  const plants = readyFactories(s);
  const strike = s.people.strikeUntil > s.day;
  const own = plants.find((x) => x.country === k);
  if (own) {
    if (strike && k === s.startCountry) return { cause: 'capacity', why: 'strike', plant: k };
    if (heldBack(own) && !overAsked(own)) return { cause: 'stock', why: 'plan', plant: k };
    if (flatOut(own) || overAsked(own) || utilization(own) >= SHORT.flatOut) {
      // This plant cannot make more, but the others could cover a day of what is missing, from their
      // stores or their idle lines, and this market takes nothing from them.
      let spare = 0;
      for (const x of plants) if (x !== own && !(strike && x.country === s.startCountry)) spare += stockKg(x) + Math.max(0, x.cap * 1000 - x.made);
      if (!c.topUp && c.banUntil <= s.day && spare >= Math.max(SHORT.minGap, c.gap ?? 0)) return { cause: 'shipping', why: 'route', plant: k };
      return { cause: 'capacity', why: 'local', plant: k };
    }
    return { cause: 'stock', why: 'target', plant: k };
  }
  const near = [...plants].sort((a, b) => shippingDays(a.country, k) - shippingDays(b.country, k));
  if (c.banUntil > s.day) return { cause: 'shipping', why: 'ban', plant: near[0]?.country ?? -1 };
  if (!plants.length) return { cause: 'capacity', why: 'none', plant: -1 };
  // Everyone without a plant of their own shares what the plants have left after their home markets.
  if (strike && plants.some((x) => x.country === s.startCountry)) return { cause: 'capacity', why: 'strike', plant: s.startCountry };
  let made = 0;
  let asked = 0;
  let cap = 0;
  for (const x of plants) {
    made += x.made;
    asked += x.asked ?? x.flow;
    cap += x.cap * 1000;
  }
  const full = made >= cap * SHORT.flatOut || asked >= cap * SHORT.flatOut;
  const held = near.find(heldBack);
  if (held && !full) return { cause: 'stock', why: 'plan', plant: held.country };
  if (full) return { cause: 'capacity', why: 'pool', plant: near[0].country };
  return { cause: 'stock', why: 'target', plant: (near.find((x) => !flatOut(x)) ?? near[0]).country };
}

/** Does this kind of fix go at this cause at all? */
export function fixFits(cause: ShortCause, why: string, kind: FixKind): boolean {
  if (cause === 'capacity') return kind === 'expand' || kind === 'build' || kind === 'tier' || kind === 'priority';
  if (cause === 'stock') return kind === 'plan' || kind === 'target';
  return why === 'ban' ? kind === 'build' : kind === 'topUp';
}

export const openShortages = (s: GameState): Shortage[] => (s.shortages ?? []).filter((x) => x.closed < 0);
export const shortageById = (s: GameState, id: number): Shortage | undefined => s.shortages?.find((x) => x.id === id);

/** Daily, after the sales: smooths every market's fill, opens a case for a shelf running short,
 *  follows the open ones and closes those that have been full for a week. */
export function stepShortages(s: GameState) {
  const list = (s.shortages ??= []);
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    const live = c.mode !== 'none' && c.mode !== 'license' && (c.i > 0 || c.d > 0);
    let open: Shortage | undefined;
    for (const x of list) if (x.country === k && x.closed < 0) open = x;
    if (!live) {
      if (c.fillAvg !== undefined) c.fillAvg = 1;
      // The market was left or sold off: there is nothing more to follow, and nothing to tell.
      if (open) open.closed = s.day;
      continue;
    }
    const gap = c.gap ?? 0;
    const avg = (c.fillAvg ?? c.fill) * (1 - SHORT.smooth) + c.fill * SHORT.smooth;
    c.fillAvg = avg;
    if (open) {
      // A full shelf says nothing about why it was empty: the diagnosis stays as it was while it holds.
      if (c.fill < SHORT.closeAt) {
        const d = diagnose(s, k);
        open.cause = d.cause;
        open.why = d.why;
        open.plant = d.plant;
      }
      open.fill = avg;
      open.worst = Math.min(open.worst, avg);
      open.gap = open.gap * (1 - SHORT.smooth) + gap * SHORT.smooth;
      open.lost += gap;
      open.okDays = avg >= SHORT.closeAt ? open.okDays + 1 : 0;
      if (open.okDays >= SHORT.okDays) {
        open.closed = s.day;
        s.feed.push({ t: 'shortage', id: open.id, opened: false });
      }
    } else if (avg < SHORT.open && gap >= SHORT.minGap) {
      const d = diagnose(s, k);
      const x: Shortage = { id: s.nextId++, country: k, plant: d.plant, cause: d.cause, cause0: d.cause, why: d.why, start: s.day, fill0: avg, worst: avg, fill: avg, gap, lost: gap, fixes: [], okDays: 0, closed: -1 };
      list.push(x);
      s.feed.push({ t: 'shortage', id: x.id, opened: true });
    }
  }
  // Closed cases are kept for a while for the record; the oldest go.
  let closed = 0;
  for (let i = list.length - 1; i >= 0; i--) if (list[i].closed >= 0 && ++closed > SHORT.keepClosed) list.splice(i, 1);
}

/** After an action went through: if it answers an open shortage, the case writes down what was done. */
export function noteFix(s: GameState, a: GameAction) {
  if (!s.shortages?.length) return;
  const open = openShortages(s);
  if (!open.length) return;
  const add = (x: Shortage, kind: FixKind, ready = s.day) => {
    x.fixes.push({ kind, cause: x.cause, day: s.day, fill: x.fill, gap: x.gap, ready });
    if (x.fixes.length > SHORT.maxFixes) x.fixes.shift();
  };
  const plantAt = (k: number) => s.sites.find((f) => f.kind === 'factory' && f.country === k);
  switch (a.type) {
    case 'expand':
    case 'expandAll': {
      const ks = a.type === 'expand' ? [a.country] : a.countries;
      const ready = Math.max(...ks.map((k) => plantAt(k)?.addOn ?? s.day));
      // Every plant ships its leftovers to the markets without one, so any new line helps those.
      for (const x of open) if (ks.includes(x.plant) || ks.includes(x.country) || x.why === 'pool') add(x, 'expand', ready);
      return;
    }
    case 'build': {
      if (a.kind !== 'factory') return;
      const ready = plantAt(a.country)?.readyOn ?? s.day;
      for (const x of open) if (x.country === a.country || x.why === 'pool') add(x, 'build', ready);
      return;
    }
    case 'output':
      for (const x of open) if (x.plant === a.country) add(x, 'plan');
      return;
    case 'target':
      for (const x of open) add(x, 'target');
      return;
    case 'tier':
      for (const x of open) if (x.country === a.country) add(x, 'tier');
      return;
    case 'priority':
    case 'topUp':
      if (!a.on) return;
      for (const x of open) if (x.country === a.country) add(x, a.type);
      return;
  }
}

/** Puts a market first in line for the shared kimchi, or back among the rest. */
export function setPriority(s: GameState, k: number, on: boolean): boolean {
  const c = s.countries[k];
  if (!c || c.mode === 'none' || c.mode === 'license') return false;
  if (on) c.priority = true;
  else delete c.priority;
  return true;
}

/** Lets a market with its own plant take the other plants' leftovers when its plant runs short. */
export function setTopUp(s: GameState, k: number, on: boolean): boolean {
  const c = s.countries[k];
  if (!c || c.mode === 'none' || c.mode === 'license') return false;
  if (!s.sites.some((x) => x.kind === 'factory' && x.country === k)) return false;
  if (on) c.topUp = true;
  else delete c.topUp;
  return true;
}
