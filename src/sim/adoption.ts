// Adoption (Bass 1969): new buyers come from advertising and from people who already buy. Rivals grow
// in every market toward their own share, whether we are there or not.
import { COUNTRIES } from '../data/world';
import { DIFFUSION, PACE, RACE } from './constants';
import { MARKETS, refreshMarket, regionRival } from './market';
import type { GameState } from './types';

/** Regions where a signed idol group makes people talk. */
const IDOL = ['eastasia', 'seasia', 'latam'];

/** A day of the market, as a share of a year of the published curves. */
const DAY = PACE / 360;

export function stepAdoption(s: GameState) {
  const talk = s.done.ambassador ? 1.1 : 1;
  // The race for first place (RACE): while we lead by more than the rivals put up with they sign more
  // shops and sign them faster; while they are far ahead they coast.
  const push = s.race?.push ?? 1;
  const reach = Math.max(RACE.poolLow, Math.min(RACE.poolHigh, push));
  const fill = DIFFUSION.rival * DAY * Math.max(RACE.poolLow, Math.min(RACE.high, push));
  // Where we already hold much of a market there is less left for them, unless they fight for it.
  const squeeze = 0.55 / Math.max(1, Math.sqrt(push));
  for (let k = 0; k < s.countries.length; k++) {
    const c = s.countries[k];
    refreshMarket(s, k);
    const pop = COUNTRIES[k].pop;

    const rivalTarget = pop * 0.42 * reach * Math.min(1, c.comp * 0.18 + regionRival(s, MARKETS[k].region) * 0.6) * (1 - squeeze * Math.min(1, (c.i + c.d) / Math.max(1, pop * 0.5)));
    if (c.c < rivalTarget) {
      const move = Math.min(c.h, (rivalTarget - c.c) * fill);
      c.c += move;
      c.h -= move;
    } else {
      const move = (c.c - rivalTarget) * DIFFUSION.rival * DAY;
      c.c -= move;
      c.h += move;
    }

    const held = c.i + c.d;
    const m = c.potential;
    if (m > held) {
      const p = DIFFUSION.p + DIFFUSION.pBrand * c.brand;
      const q = DIFFUSION.q * talk * (s.done.idol && IDOL.includes(MARKETS[k].region) ? 1.15 : 1);
      // Nobody starts buying what is not on the shelf.
      const flow = Math.min(m - held, (p + (q * held) / Math.max(1, m)) * (m - held) * DAY * c.fill);
      const fromH = Math.min(c.h, flow);
      c.h -= fromH;
      c.i += fromH;
      // Past the people nobody sells to, the rest come over from the competition.
      const fromC = Math.min(c.c, flow - fromH);
      c.c -= fromC;
      c.i += fromC;
    } else if (held > 0) {
      const lost = (held - m) * DIFFUSION.shrink;
      const fromI = Math.min(c.i, lost);
      c.i -= fromI;
      c.h += fromI;
      const fromD = Math.min(c.d, lost - fromI);
      c.d -= fromD;
      c.h += fromD;
    }

    if (c.i > 0) {
      const churn = c.i * (DIFFUSION.churn + 1.2 * (1 - c.fill)) * DAY;
      c.i -= churn;
      c.h += churn;
      const loyal = c.i * DIFFUSION.loyalRate * c.appeal * c.appeal * c.fill * DAY;
      c.i -= loyal;
      c.d += loyal;
    }
    if (c.d > 0) {
      // Empty shelves teach regulars to buy something else.
      const away = c.d * (0.03 + 0.5 * (1 - c.fill)) * DAY;
      c.d -= away;
      c.i += away;
    }
    if (c.i < DIFFUSION.dust) {
      c.h += c.i;
      c.i = 0;
    }
  }
  const t = s.totals;
  t.h = t.i = t.d = t.c = t.active = 0;
  for (const c of s.countries) {
    t.h += c.h;
    t.i += c.i;
    t.d += c.d;
    t.c += c.c;
    if (c.mode !== 'none') t.active++;
  }
}
