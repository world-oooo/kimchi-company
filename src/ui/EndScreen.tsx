import { grouped, josa } from '../data/korean';
import { KIMCHIS } from '../data/kimchis';
import { SKILLS } from '../data/skills';
import { useStore } from '../game/store';
import { DIFFICULTY } from '../sim/constants';
import { companyValue, founderOf, founderVote, listed, marketCap } from '../sim/equity';
import { netOf, trailing } from '../sim/finance';
import { hasProduct } from '../sim/market';
import { founderTitle } from '../sim/origin';
import type { EndReason, GameState } from '../sim/types';
import { LedgerChart } from './Graph';
import { raceHeadline } from './office/RaceBoard';
import { asset, eok, people, percent } from './util';

function copyOf(game: GameState, reason: EndReason, years: string): { title: string; body: string; image: string } {
  const t = game.totals;
  switch (reason) {
    case 'goal':
      return { title: '세계 1위 김치 기업', body: `주식회사 ${josa(game.name, '이', '가')} ${years}년 만에 ${t.active}개국에서 ${people(t.i + t.d)}명이 사 먹는 다국적 기업이 됐어요.`, image: 'win' };
    case 'delisted':
      return { title: '상장폐지', body: `${years}년째, 자본잠식을 벗어나지 못해 거래가 멈췄어요. 창고에는 팔리지 않은 김치가 남았어요.`, image: 'crash' };
    case 'dismissed':
      return { title: '대표이사 해임', body: `${years}년째, 이사회가 대표를 바꾸기로 의결했어요. 지분이 절반이 안 되니 막을 방법이 없었어요. 회사는 새 대표와 함께 계속 가요.`, image: 'dismissal' };
    case 'takeover':
      return { title: '경영권 상실', body: `${years}년째, 임시주주총회 표 대결에서 졌어요. 새 대주주가 이사회를 바꾸고 회사를 가져갔어요.`, image: 'takeover' };
    default:
      return { title: '부도', body: `${years}년째, 은행이 더는 돈을 빌려주지 않아요. 공장 문이 닫히고 ${people(t.i + t.d)}명의 식탁에서 김치가 사라졌어요.`, image: 'lose' };
  }
}

export function EndScreen() {
  const s = useStore();
  const game = s.game!;
  const end = game.end!;
  const t = game.totals;
  const y = trailing(game);
  const years = (end.day / 360).toFixed(1);
  const copy = copyOf(game, end.reason, years);
  const stake = founderVote(game);
  const worth = (founderOf(game).shares * game.equity.price) / 10000;
  // How the race with the rivals ended, and how often first place changed hands on the way.
  const race = game.race;
  const head = raceHeadline(game);
  return (
    <div className={`end ${end.won ? 'won' : 'lost'}`}>
      <div className="end-photo" style={{ backgroundImage: `url(${asset(`images/moments/${copy.image}.webp`)})` }} />
      <div className="end-sheet">
        <p className="step-label">
          주식회사 {game.name} · {DIFFICULTY[game.difficulty].name}
          {game.origin && ` · ${founderTitle(game.origin).title}`}
        </p>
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
        <p className="end-founder">
          창업자 지분 <b>{percent(stake, 1)}</b> · 평가액 <b>{eok(worth)}</b>
          <small>{stake >= 0.5 ? '경영권을 지킨 채로 끝났어요' : '회사를 키우는 동안 지분 대부분을 내줬어요'}</small>
        </p>
        {race && race.rank > 0 && (
          <p className="end-founder end-race">
            김치 매출 <b>{head.rank}위</b>로 마쳤어요 · {head.text}
            <small>
              {race.firsts + race.losses > 0 ? `경쟁사와 1위 자리를 ${race.firsts + race.losses}번 주고받았어요` : '한 번도 1위 자리가 바뀌지 않았어요'}
              {race.first >= 0 && ` · 처음 1위에 오른 건 ${(race.first / 360).toFixed(1)}년째`}
            </small>
          </p>
        )}
        <div className="end-numbers">
          <div>
            <span>걸린 시간</span>
            <b>{years}년</b>
          </div>
          <div>
            <span>연 매출</span>
            <b>{eok(y.revenue)}</b>
          </div>
          <div>
            <span>연 순이익</span>
            <b>{eok(netOf(y))}</b>
          </div>
          <div>
            <span>{listed(game) ? '시가총액' : '기업가치'}</span>
            <b>{eok(listed(game) ? marketCap(game) : companyValue(game))}</b>
          </div>
          <div>
            <span>진출 국가</span>
            <b>{t.active}개국</b>
          </div>
          <div>
            <span>세계 고객</span>
            <b>{people(t.i + t.d)}</b>
          </div>
          <div>
            <span>공장</span>
            <b>{game.sites.filter((x) => x.kind === 'factory').length}곳</b>
          </div>
          <div>
            <span>개발한 김치</span>
            <b>{KIMCHIS.filter((p) => hasProduct(game, p.id)).length}종</b>
          </div>
          <div>
            <span>배운 스킬</span>
            <b>
              {SKILLS.filter((x) => game.done[x.id]).length} / {SKILLS.length}
            </b>
          </div>
          <div>
            <span>연구 포인트</span>
            <b>{grouped(game.rpEarned)}</b>
          </div>
        </div>
        <LedgerChart ledgers={game.finance.ledgers} height={150} />
        <div className="end-actions">
          {end.won && (
            <button className="btn primary" onClick={() => s.continueAfterGoal()}>
              계속 경영하기
            </button>
          )}
          <button className={`btn ${end.won ? 'ghost' : 'primary'}`} onClick={() => s.newGameFlow()}>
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
