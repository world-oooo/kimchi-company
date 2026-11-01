import { useStore } from '../game/store';
import { DECISION } from '../sim/company';
import type { GameState } from '../sim/types';
import { asset } from './util';

/** A paper on the CEO's desk. Time waits until it is signed. */
export function DecisionModal({ id, game }: { id: string; game: GameState }) {
  const s = useStore();
  const d = DECISION[id];
  const text = (v: string | ((g: GameState) => string)) => (typeof v === 'function' ? v(game) : v);
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="decision-title">
      <div className="moment decision">
        <img src={asset(`images/moments/${d.image}.webp`)} alt="" />
        <div className="moment-text">
          <p className="decision-tag">대표님 결재 서류</p>
          <h2 id="decision-title">{text(d.title)}</h2>
          <p>{text(d.body)}</p>
          <div className="decision-options">
            {d.options.map((o, i) => {
              const cost = o.cost?.(game) ?? 0;
              const short = cost > game.cash;
              return (
                <button key={o.label} className="decision-option" disabled={short} onClick={() => s.dispatch({ type: 'decide', id, choice: i })}>
                  <strong>{o.label}</strong>
                  <span>{short ? `자금이 ${cost - game.cash}억 모자라요` : text(o.note)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
