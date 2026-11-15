// Everything that has happened: the good and bad news cards, which can be read again, and the news log.
import { useStore } from '../../game/store';
import { EVENTS } from '../../sim/events';
import type { GameState } from '../../sim/types';
import { dateOf } from '../util';
import { Trends } from './Trends';
import { PHONE_QUERY, useMedia } from '../../game/phone';

export function News({ game }: { game: GameState }) {
  const s = useStore();
  const phone = useMedia(PHONE_QUERY);
  const cards = [...game.events].reverse();
  return (
    <div className="office-cols">
      {!phone && (
        <section className="box trends-box">
          <h3>추세</h3>
          <Trends game={game} />
        </section>
      )}
      <section className="box">
        <h3>
          호재와 악재 <em className="h-note">{cards.length}건</em>
        </h3>
        <ul className="event-log">
          {cards.map((card) => {
            const def = EVENTS[card.kind];
            if (!def) return null;
            return (
              <li key={card.id}>
                <button
                  className={card.tone}
                  onClick={() => {
                    s.cards.push({ type: 'event', card });
                    s.setPanel(null);
                  }}
                >
                  <b>{card.tone === 'good' ? '호재' : '악재'}</b>
                  <span>{def.title(game, card.data)}</span>
                  <time>{dateOf(card.day)}</time>
                </button>
              </li>
            );
          })}
          {cards.length === 0 && <li className="dim">아직 큰 소식이 없어요. 한두 달에 한 번, 좋은 소식이나 나쁜 소식이 와요.</li>}
        </ul>
      </section>
      <section className="box">
        <h3>뉴스</h3>
        <ul className="news-list">
          {[...game.newsLog].reverse().map((n) => (
            <li key={n.id} className={`level-${n.level}`}>
              <time>{dateOf(n.day)}</time>
              {n.text}
            </li>
          ))}
          {game.newsLog.length === 0 && <li className="dim">아직 소식이 없어요</li>}
        </ul>
      </section>
    </div>
  );
}
