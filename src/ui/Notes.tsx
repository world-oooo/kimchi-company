// The notes beside the map: informant reports, spy results, quarterly results, meetings and the good
// and bad news that no longer stop the clock (see game/notify.ts). Each says what happened in a line;
// pressing it opens the full card or report, which does stop the clock while it is read.
// On a phone, or a screen too short for the list, they fold into one line under the counters with the
// newest note's title showing, until pressed.
import { useState } from 'react';
import { COUNTRIES } from '../data/world';
import { FOLD_QUERY, useMedia } from '../game/phone';
import { useStore, type Note } from '../game/store';
import { EVENTS } from '../sim/events';
import { reportHeadline } from '../sim/ops';
import type { GameState } from '../sim/types';
import { Icon } from './Icon';
import { momentLine, spyLine, type NoteLine } from './MomentModal';

/** Notes shown before "더 보기". */
const VISIBLE = 4;

function lineOf(game: GameState, note: Note): NoteLine {
  if (note.kind === 'report') {
    const names = note.countries.map((k) => COUNTRIES[k].name);
    if (names.length === 1) return { title: `정보원 보고서: ${names[0]}`, sub: reportHeadline(game, note.countries[0]), tone: 'info', icon: 'informant' };
    return { title: `정보원 보고서 ${names.length}건`, sub: names.slice(0, 4).join(' · ') + (names.length > 4 ? ` 외 ${names.length - 4}곳` : ''), tone: 'info', icon: 'informant' };
  }
  if (note.kind === 'event') {
    const def = EVENTS[note.card.kind];
    const good = note.card.tone === 'good';
    const first = def?.lines(game, note.card.data)[0];
    return { title: def ? def.title(game, note.card.data) : '소식', sub: first ? `${first.good ? '▲' : '▼'} ${first.text}` : '', tone: good ? 'good' : 'bad', icon: good ? 'thumbup' : 'warn' };
  }
  return note.group === 'spy' ? spyLine(game, note.moments) : momentLine(game, note.moments[0]);
}

export function NoteTray({ game }: { game: GameState }) {
  const s = useStore();
  const foldable = useMedia(FOLD_QUERY);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const notes = s.notes;
  if (!notes.length) return null;
  const folded = foldable && !open;
  const shown = all ? notes : notes.slice(0, VISIBLE);
  const count = (
    <>
      알림 <b>{notes.length}</b>
    </>
  );
  return (
    <section className={`notes ${foldable ? 'foldable' : ''} ${folded ? 'folded' : ''}`} aria-label="알림">
      <header className="notes-head">
        {foldable ? (
          <button className="notes-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
            <span className="notes-count">{count}</span>
            {folded && (
              <span key={notes[0].id} className="notes-latest">
                {lineOf(game, notes[0]).title}
              </span>
            )}
            <i className="notes-caret" aria-hidden />
          </button>
        ) : (
          <span>{count}</span>
        )}
        {!folded && notes.length > 1 && (
          <button onClick={() => s.clearNotes()} title="알림을 모두 지워요. 보고서는 나라 카드에, 소식은 회사 소식에 남아요">
            모두 지우기
          </button>
        )}
      </header>
      {!folded && (
        <ul>
          {shown.map((n) => {
            const line = lineOf(game, n);
            return (
              <li key={n.id} className={`note ${line.tone}`}>
                <button className="note-open" onClick={() => s.openNote(n.id)}>
                  <span className="note-ico" aria-hidden>
                    <Icon name={line.icon} />
                  </span>
                  <span className="note-text">
                    <b>{line.title}</b>
                    {line.sub && <small>{line.sub}</small>}
                  </span>
                </button>
                <button className="note-x" onClick={() => s.dismissNote(n.id)} aria-label="알림 지우기">
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!folded && notes.length > VISIBLE && (
        <button className="notes-more" onClick={() => setAll(!all)}>
          {all ? '접기' : `${notes.length - VISIBLE}건 더 보기`}
        </button>
      )}
    </section>
  );
}
