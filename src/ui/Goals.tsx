// "이번 분기 할 일" under the counters while the tutorial runs (see sim/goals.ts): one or two next steps,
// how far along each is, and the research points it pays. Pressing one takes the chief executive to the
// place to do it (the skill tree, a room of head office, or a country's card) and lights up the button
// to press there, so the next choice is never hidden.
import { KIMCHIS } from '../data/kimchis';
import { COUNTRIES } from '../data/world';
import { store, useStore, type OfficeTab } from '../game/store';
import { currentGoals, type GoalDef } from '../sim/goals';
import { DIFFICULTY } from '../sim/constants';
import { hasProduct, income, MARKETS } from '../sim/market';
import { believedPref, canSendInformant, managed } from '../sim/ops';
import type { GameState } from '../sim/types';
import { people } from './util';
import { PHONE_QUERY, useMedia } from '../game/phone';

/** Where each goal is done when it is one place: the skill tree, or a room of head office. */
const PLACE: Partial<Record<string, 'tree' | OfficeTab>> = { skill: 'tree', recipe: 'tree', lab: 'rnd', exec: 'people' };

const worth = (k: number) => COUNTRIES[k].pop * (0.2 + income(k) ** 2) * (MARKETS[k].unstable ? 0.1 : 1);
const abroad = (g: GameState) => g.countries.map((_, k) => k).filter((k) => k !== g.startCountry);

/** The biggest market nobody has looked at yet, where an informant can go. */
function toStudy(g: GameState): number {
  return abroad(g)
    .filter((k) => !g.countries[k].intel && canSendInformant(g, k, 1))
    .sort((a, b) => worth(b) - worth(a))[0] ?? -1;
}

/** Where to export next: a market the report says likes what we make, else the biggest unknown one. */
function toEnter(g: GameState): number {
  const fit = abroad(g)
    .filter((k) => g.countries[k].mode === 'none' && g.countries[k].intel && !MARKETS[k].unstable)
    .map((k) => ({ k, v: Math.max(0, ...KIMCHIS.map((p, i) => (hasProduct(g, p.id) ? (believedPref(g, k, i) ?? 0) : 0))) }))
    .filter((x) => x.v >= 0.45)
    .sort((a, b) => b.v * worth(b.k) - a.v * worth(a.k))[0];
  if (fit) return fit.k;
  return abroad(g)
    .filter((k) => g.countries[k].mode === 'none' && !MARKETS[k].unstable)
    .sort((a, b) => worth(b) - worth(a))[0] ?? -1;
}

/** The importer market selling best: the one to turn into a company of our own. */
const toUpgrade = (g: GameState) => abroad(g).filter((k) => g.countries[k].mode === 'importer').sort((a, b) => g.countries[b].last.revenue - g.countries[a].last.revenue)[0] ?? -1;
/** Our own company abroad selling most: where a plant or more advertising pays. */
const ownBest = (g: GameState) => abroad(g).filter((k) => managed(g, k)).sort((a, b) => g.countries[b].last.revenue - g.countries[a].last.revenue)[0] ?? -1;

const MODE_BUTTON = '.market-sheet .ms-modes .ms-mode';

/** Takes the chief executive to where goal `id` is done, and lights up the button there. */
function guide(g: GameState, id: string): string | null {
  const show = (k: number, selector: string) => {
    if (k < 0) return null;
    store.showCountry(k);
    store.pulseAt(selector);
    return COUNTRIES[k].name;
  };
  switch (id) {
    case 'coins':
      store.pulseAt('.harvest');
      return null;
    case 'informant':
      return show(toStudy(g), '.market-sheet .ms-research .ms-card');
    case 'export':
    case 'markets':
    case 'ten':
      return show(toEnter(g), `${MODE_BUTTON}:first-child`);
    case 'branch': {
      const k = toUpgrade(g);
      return k >= 0 ? show(k, `${MODE_BUTTON}:nth-child(4)`) : show(toEnter(g), `${MODE_BUTTON}:first-child`);
    }
    case 'factory': {
      const k = ownBest(g);
      return k >= 0 ? show(k, '.market-sheet .ms-assets .ms-card:first-child') : guide(g, 'branch');
    }
    case 'crowd': {
      const k = ownBest(g);
      return k >= 0 ? show(k, '.market-sheet .ms-range') : guide(g, 'branch');
    }
    default:
      return null;
  }
}

function count(g: GoalDef, v: number) {
  return g.target >= 1_000_000 ? `${people(v)}/${people(g.target)}` : `${v}/${g.target}`;
}

export function Goals({ game }: { game: GameState }) {
  const s = useStore();
  // Made for computer screens; the phone layout is left as it was.
  const phone = useMedia(PHONE_QUERY);
  const goals = currentGoals(game);
  if (phone || !goals.length) return null;
  const rp = DIFFICULTY[game.difficulty].rp;
  return (
    <section className="goals" aria-label="이번 분기 할 일">
      <header className="goals-head">이번 분기 할 일</header>
      <ul>
        {goals.map((g) => {
          const v = Math.min(g.target, g.progress(game));
          const place = PLACE[g.id];
          const open = place === 'tree' || (!!place && s.tabOpen(place));
          const go = () => {
            if (place === 'tree') store.openSkills();
            else if (place && open) store.openOffice(place);
            else if (!place) guide(game, g.id);
          };
          return (
            <li key={g.id}>
              <button className="goal go" onClick={go} title={`${g.how} 누르면 할 곳으로 데려가요.`}>
                <i className="goal-box" aria-hidden />
                <span className="goal-text">{g.text}</span>
                <span className="goal-count">{count(g, v)}</span>
                <span className="goal-reward" title="끝내면 받는 연구 포인트">
                  <i className="rp-gem" aria-hidden />+{Math.max(1, Math.floor(g.reward * rp))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
