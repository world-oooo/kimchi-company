import { josa } from '../data/korean';
import { TOTAL_POP } from '../data/world';
import { useStore } from '../game/store';
import { marketCap } from '../sim/company';
import { hasProduct } from '../sim/market';
import { KIMCHIS } from '../data/kimchis';
import { HistoryGraph } from './Graph';
import { asset, eok, people, won } from './util';

export function EndScreen() {
  const s = useStore();
  const game = s.game!;
  const end = game.end!;
  const t = game.totals;
  const copy = end.won
    ? { title: '세계 김치 제패', body: `주식회사 ${josa(game.name, '이', '가')} ${end.day}일 만에 인류 전부를 단골로 만들었어요. 이제 세계의 식탁에 김치가 없는 날은 없어요.`, image: 'win' }
    : end.reason === 'delisted'
      ? { title: '상장폐지', body: `${end.day}일째, 관리종목에서 벗어나지 못하고 거래가 멈췄어요. 창고에는 팔리지 않은 김치가 남았어요.`, image: 'lose' }
      : end.reason === 'switched'
        ? { title: '대항마에 밀렸어요', body: `${end.day}일째, 마지막 고객까지 경쟁사 제품으로 넘어갔어요. 단골 ${people(t.d)}명만 남아 옛 맛을 그리워해요.`, image: 'lose' }
        : { title: '고객이 사라졌어요', body: `${end.day}일째, 소문을 내 줄 고객이 한 명도 남지 않았어요. 아직 김치를 모르는 사람 ${people(t.h)}명은 끝내 이 맛을 모르게 됐어요.`, image: 'lose' };

  return (
    <div className={`end ${end.won ? 'won' : 'lost'}`}>
      <div className="end-photo" style={{ backgroundImage: `url(${asset(`images/moments/${copy.image}.webp`)})` }} />
      <div className="end-sheet">
        <p className="step-label">주식회사 {game.name}</p>
        <h1>{copy.title}</h1>
        <p className="end-body">{copy.body}</p>
        {end.won && (
          <p className="end-stars" aria-label={`별 ${end.stars}개`}>
            {[1, 2, 3].map((i) => (
              <span key={i} className={i <= end.stars ? 'on' : ''}>
                ★
              </span>
            ))}
          </p>
        )}
        <div className="end-numbers">
          <div>
            <span>걸린 날</span>
            <b>{end.day}일</b>
          </div>
          <div>
            <span>단골</span>
            <b>{people(t.d)}</b>
          </div>
          <div>
            <span>세계 단골 비율</span>
            <b>{Math.round((t.d / TOTAL_POP) * 100)}%</b>
          </div>
          <div>
            <span>최종 주가</span>
            <b>{won(game.company.price)}</b>
          </div>
          <div>
            <span>시가총액</span>
            <b>{eok(marketCap(game))}</b>
          </div>
          <div>
            <span>개발한 김치</span>
            <b>{KIMCHIS.filter((p) => hasProduct(game, p.id)).length}종</b>
          </div>
          <div>
            <span>현지 법인</span>
            <b>{game.corps.length}개</b>
          </div>
          <div>
            <span>점수</span>
            <b>{end.score.toLocaleString('ko-KR')}</b>
          </div>
        </div>
        <HistoryGraph history={game.history} height={150} />
        <div className="end-actions">
          <button className="btn primary" onClick={() => s.newGameFlow()}>
            다시 하기
          </button>
          <button
            className="btn ghost"
            onClick={() => {
              s.game = null;
              s.go('title');
            }}
          >
            제목으로
          </button>
        </div>
      </div>
    </div>
  );
}
