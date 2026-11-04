import type { GameState } from '../../sim/types';
import { dateOf } from '../util';

export function News({ game }: { game: GameState }) {
  return (
    <section className="box full">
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
  );
}
