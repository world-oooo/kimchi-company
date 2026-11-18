// The kimchi sales board: us and the rivals, best seller first, and what the rivals are doing about it.
import { josa } from '../../data/korean';
import { OFFENSE } from '../../sim/constants';
import { raceBoard, type RaceRow } from '../../sim/rivals';
import type { GameState } from '../../sim/types';
import { eok, percent } from '../util';

/** How the race stands in a few words: our place and the gap to the one above, or below if we lead. */
export function raceHeadline(game: GameState, rows: RaceRow[] = raceBoard(game)): { rank: number; text: string } {
  const i = rows.findIndex((x) => x.id < 0);
  const ours = rows[i];
  if (rows.length < 2 || ours.pace <= 0) return { rank: i + 1, text: '아직 순위를 매길 만큼 팔지 못했어요' };
  if (i === 0) {
    const next = rows[1];
    const times = next.pace > 0 ? ours.pace / next.pace : 9;
    return { rank: 1, text: times >= 2 ? `2위 ${next.name}의 ${times.toFixed(1)}배예요` : `2위 ${next.name}보다 ${Math.round((times - 1) * 100)}% 앞서요` };
  }
  const top = rows[0];
  const gap = 1 - ours.pace / top.pace;
  return { rank: i + 1, text: `1위 ${josa(top.name, '과', '와')} ${percent(gap)} 차이예요` };
}

/** What the rivals are doing about the race, in a line (the push in RACE, told as a story). */
function rivalsMood(game: GameState, rank: number): string {
  const push = game.race?.push ?? 1;
  if (push >= 1.6) return '우리가 앞서 나가자 경쟁사들이 값을 내리고 매장을 늘리며 바짝 쫓아와요.';
  if (push >= 1.15) return '경쟁사들이 우리를 의식하기 시작했어요. 신제품과 할인이 잦아져요.';
  if (push <= 0.6 && rank > 1) return '앞서가는 경쟁사들이 느긋해요. 따라잡을 기회예요.';
  return rank === 1 ? '1위를 지키는 중이에요. 경쟁사들이 틈을 노려요.' : '엎치락뒤치락하는 중이에요.';
}

export function RaceBoard({ game }: { game: GameState }) {
  const rows = raceBoard(game);
  const top = rows[0]?.pace || 1;
  const head = raceHeadline(game, rows);
  return (
    <section className="box full race">
      <h3>
        김치 매출 순위{' '}
        <em className="h-note">
          우리 {head.rank}위 · {head.text}
        </em>
      </h3>
      <ol className="race-board">
        {rows.map((x, i) => (
          <li key={x.id} className={x.id < 0 ? 'us' : ''}>
            <b>{i + 1}</b>
            <span>
              {x.name}
              {x.id < 0 && <small>우리</small>}
            </span>
            <i className="race-bar">
              <i style={{ width: percent(x.pace / top) }} />
            </i>
            <em>{eok(x.pace)}</em>
          </li>
        ))}
      </ol>
      <p className="dim race-mood">
        {rivalsMood(game, head.rank)} 매출은 최근 석 달을 1년으로 환산했어요.
        {game.race?.rank === 1 && ` 1위 김치라서 유통사가 매대를 먼저 내줘요: 매장 도달 +${Math.round((OFFENSE.leader - 1) * 100)}%.`}
      </p>
    </section>
  );
}

/** One line for head office's front page. */
export function RaceLine({ game }: { game: GameState }) {
  const head = raceHeadline(game);
  return (
    <p className={`race-line ${head.rank === 1 ? 'first' : ''}`}>
      <b>김치 매출 {head.rank}위</b>
      <span>{head.text}</span>
    </p>
  );
}
