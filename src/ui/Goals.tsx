// "이번 분기 할 일" under the counters while the tutorial runs (see sim/goals.ts): one or two next steps,
// how far along each is, and the research points it pays. Pressing one opens the place to do it.
import { store, useStore, type OfficeTab } from '../game/store';
import { currentGoals, type GoalDef } from '../sim/goals';
import { DIFFICULTY } from '../sim/constants';
import type { GameState } from '../sim/types';
import { people } from './util';
import { PHONE_QUERY, useMedia } from '../game/phone';

/** Where each goal is done, when there is one place for it: the skill tree, or a room of head office. */
const PLACE: Partial<Record<string, 'tree' | OfficeTab>> = { skill: 'tree', recipe: 'tree', lab: 'rnd', exec: 'people', factory: 'ops' };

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
          const ready = place === 'tree' || (!!place && s.tabOpen(place));
          const go = () => {
            if (place === 'tree') store.openSkills();
            else if (place && ready) store.openOffice(place);
          };
          return (
            <li key={g.id}>
              <button className={`goal ${ready ? 'go' : ''}`} onClick={go} title={g.how}>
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
