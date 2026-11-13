// Shares and investor relations: the price, the listing, who owns the company, the board, results
// against expectations, and what can be done with the capital.
import { josa } from '../../data/korean';
import { useStore } from '../../game/store';
import { CREDIT_NAMES, EARNINGS, EQUITY, OPINIONS } from '../../sim/constants';
import { planFor, yearOf } from '../../sim/earnings';
import {
  buybackCost,
  canKospi,
  canRights,
  companyValue,
  floatShares,
  founderVote,
  holderById,
  ipoReady,
  listed,
  marketCap,
  priceChange,
  rightsAmount,
  roundName,
} from '../../sim/equity';
import { equity, preTax, trailing } from '../../sim/finance';
import type { Director, GameState, HolderKind } from '../../sim/types';
import { Icon } from '../Icon';
import { eok, percent, won } from '../util';
import { Face, Meter } from './parts';

const HOLDER_KIND: Record<HolderKind, string> = { founder: '창업자', vc: '벤처캐피털', raider: '행동주의 펀드', ally: '우호 기업', rival: '경쟁사' };
const DIRECTOR_KIND: Record<Director['kind'], string> = { ceo: '대표이사', inside: '사내이사', vc: '기타비상무이사 (투자사)', outside: '사외이사', raider: '주주 추천 이사', rival: '경쟁사 측 이사' };
const LISTING = { private: '비상장', kosdaq: '코스닥 상장', kospi: '코스피 상장' };

/** Daily closes since listing, Korean colours: red when above the offer price. */
function Tape({ game }: { game: GameState }) {
  const t = game.equity.tape;
  if (t.length < 3) return <div className="graph-empty tape-empty">상장하면 매일 종가가 여기에 그려져요</div>;
  const W = 720;
  const H = 150;
  const lo = Math.min(...t) * 0.95;
  const hi = Math.max(...t) * 1.04;
  const x = (i: number) => (i / (t.length - 1)) * W;
  const y = (v: number) => H - ((v - lo) / Math.max(1, hi - lo)) * H;
  const line = t.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const offer = game.equity.offerPrice;
  const up = t[t.length - 1] >= t[0];
  return (
    <svg className={`tape ${up ? 'up' : 'down'}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="주가 흐름">
      <path d={`${line}L${W},${H}L0,${H}Z`} className="tape-area" />
      {offer > lo && offer < hi && <line x1={0} x2={W} y1={y(offer)} y2={y(offer)} className="tape-offer" />}
      <path d={line} className="tape-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={ok ? 'ok' : ''}>
      <span>{ok ? '✓' : '·'}</span>
      {children}
    </li>
  );
}

function Listing({ game }: { game: GameState }) {
  const s = useStore();
  const e = game.equity;
  const y = trailing(game);
  const v = companyValue(game);
  if (e.ipo)
    return (
      <section className="box">
        <h3>상장 진행 중</h3>
        <p>
          {e.ipo.stage === 'review' ? `거래소 심사 중이에요. ${e.ipo.ready - game.day}일 뒤 결과가 나오면 기관 수요예측을 해요.` : '수요예측이 끝났어요. 결재 서류에서 공모 규모를 정하세요.'} 주관사는 {e.ipo.big ? '대형' : '중소형'} 증권사예요.
        </p>
      </section>
    );
  if (e.listing === 'private') {
    const months = game.finance.ledgers.length;
    return (
      <section className="box">
        <h3>코스닥 상장 요건</h3>
        <ul className="checks">
          <Check ok={months >= EQUITY.ipo.months}>
            장부 {EQUITY.ipo.months}개월 이상 (지금 {months}개월)
          </Check>
          <Check ok={equity(game) > 0}>자본잠식이 아닐 것</Check>
          <Check ok={preTax(y) >= EQUITY.ipo.profit && v >= EQUITY.ipo.value}>
            이익 요건: 최근 1년 세전이익 {EQUITY.ipo.profit}억 이상 ({eok(preTax(y))}), 기업가치 {EQUITY.ipo.value}억 이상
          </Check>
          <Check ok={y.revenue >= EQUITY.ipo.revenueAlt && v >= EQUITY.ipo.valueAlt}>
            또는 성장 요건: 매출 {EQUITY.ipo.revenueAlt}억 이상 ({eok(y.revenue)}), 기업가치 {EQUITY.ipo.valueAlt}억 이상
          </Check>
        </ul>
        <p className="dim">준비비 {EQUITY.ipo.prep}억, 심사 {EQUITY.ipo.reviewDays}일. 대형 증권사는 수수료 3%에 수요가 더 붙고, 중소형은 2%예요.</p>
        <div className="row-wrap">
          <button className="btn primary small" disabled={!ipoReady(game) || game.cash < EQUITY.ipo.prep} onClick={() => s.dispatch({ type: 'ipo', big: true })}>
            대형 증권사와 상장 추진
          </button>
          <button className="btn ghost small" disabled={!ipoReady(game) || game.cash < EQUITY.ipo.prep} onClick={() => s.dispatch({ type: 'ipo', big: false })}>
            중소형 증권사와
          </button>
        </div>
        {game.day < e.ipoRetry && <p className="ms-warn">상장을 철회해서 {e.ipoRetry - game.day}일 뒤에 다시 할 수 있어요.</p>}
      </section>
    );
  }
  return (
    <section className="box">
      <h3>{LISTING[e.listing]}</h3>
      <p className="dim">
        공모가 {won(e.offerPrice)} · 지금 {won(e.price)} ({e.offerPrice > 0 ? `${e.price >= e.offerPrice ? '+' : ''}${Math.round((e.price / e.offerPrice - 1) * 100)}%` : ''})
      </p>
      {e.listing === 'kosdaq' && (
        <>
          <p className="dim">
            시가총액 {eok(EQUITY.kospi.cap)}, 연 매출 {eok(EQUITY.kospi.revenue)}을 넘으면 코스피로 옮길 수 있어요. 기관 돈이 들어오고 주가가 덜 흔들려요.
          </p>
          <button className="btn ghost small" disabled={!canKospi(game)} onClick={() => s.dispatch({ type: 'kospi' })}>
            {e.kospiOn > 0 ? `이전 상장 중 ${e.kospiOn - game.day}일` : `코스피 이전 상장 (${EQUITY.kospi.cost}억)`}
          </button>
        </>
      )}
    </section>
  );
}

function Results({ game }: { game: GameState }) {
  const e = game.earnings;
  const year = yearOf(game.day);
  const plan = planFor(game, year);
  const next = planFor(game, year + 1);
  const qs = [...e.quarters].reverse().slice(0, 8);
  return (
    <section className="box wide">
      <h3>
        실적과 기대 <em className="h-note">시장이 가이던스를 믿는 정도 {percent(e.credibility)}</em>
      </h3>
      <div className="row-wrap guide">
        <span>
          올해 계획: {plan ? `매출 ${eok(plan.revenue)} · 영업이익 ${eok(plan.op)} (${EARNINGS.levelNames[plan.level]})` : '없어요. 12월에 내년 계획을 정해요'}
        </span>
        {next && <span>내년 계획: 매출 {eok(next.revenue)}</span>}
        {e.cons && listed(game) && (
          <span>
            이번 분기 컨센서스: 매출 {eok(e.cons.rev)} · 영업이익 {eok(e.cons.op)}
          </span>
        )}
      </div>
      <table className="tbl">
        <thead>
          <tr>
            <th>분기</th>
            <th className="num">매출</th>
            <th className="num">예상</th>
            <th className="num">영업이익</th>
            <th className="num">예상</th>
            <th className="num">주가 반응</th>
          </tr>
        </thead>
        <tbody>
          {qs.map((q) => (
            <tr key={q.n}>
              <td>
                {yearOf(q.day - 1) + 2027}년 {(q.n % 4) + 1}분기
              </td>
              <td className="num">{eok(q.revenue)}</td>
              <td className="num dim">{q.consRev ? eok(q.consRev) : '-'}</td>
              <td className={`num ${q.op < 0 ? 'neg' : ''}`}>{eok(q.op)}</td>
              <td className="num dim">{q.consOp ? eok(q.consOp) : '-'}</td>
              <td className={`num ${q.reaction > 0 ? 'up' : q.reaction < 0 ? 'down' : ''}`}>{q.released ? (q.reaction ? `${q.reaction > 0 ? '▲' : '▼'} ${Math.abs(q.reaction * 100).toFixed(1)}%` : '비상장') : '발표 전'}</td>
            </tr>
          ))}
          {qs.length === 0 && (
            <tr>
              <td colSpan={6} className="dim">
                첫 분기가 끝나면 나와요.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

export function Stock({ game }: { game: GameState }) {
  const s = useStore();
  const e = game.equity;
  const change = priceChange(game);
  const raid = e.raid;
  const raider = raid ? holderById(game, raid.holder) : undefined;
  const agm = e.lastAgm;
  return (
    <>
      <div className="kpis">
        <div className={`kpi ${listed(game) ? (change >= 0 ? 'up' : 'down') : ''}`}>
          <span>{listed(game) ? '주가' : '주당 가치 (비상장)'}</span>
          <b>{won(e.price)}</b>
          {listed(game) && (
            <small>
              {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(1)}% · 한 달
            </small>
          )}
        </div>
        <div className="kpi">
          <span>{listed(game) ? '시가총액' : '기업가치'}</span>
          <b>{eok(listed(game) ? marketCap(game) : companyValue(game))}</b>
          <small>
            발행주식 {Math.round(e.shares).toLocaleString('ko-KR')}만 주 · {LISTING[e.listing]}
          </small>
        </div>
        <div className="kpi">
          <span>{e.listing === 'kospi' ? '코스피' : '코스닥'} 지수</span>
          <b>{Math.round(e.index * (e.listing === 'kospi' ? 2600 : 870)).toLocaleString('ko-KR')}</b>
          <small>증시 분위기 {e.index >= e.indexAvg ? '좋아요' : '나빠요'}</small>
        </div>
        <div className="kpi">
          <span>증권가 의견</span>
          <b>{listed(game) ? OPINIONS[e.opinion] : '-'}</b>
          <small>신용등급 {CREDIT_NAMES[e.credit]}</small>
        </div>
      </div>
      <section className="box full">
        <Tape game={game} />
      </section>
      <div className="office-cols">
        <Listing game={game} />
        <section className="box">
          <h3>주주 명부</h3>
          <table className="tbl">
            <tbody>
              {e.holders.map((h) => (
                <tr key={h.id}>
                  <td>
                    {h.name} <small className="dim">{HOLDER_KIND[h.kind]}</small>
                  </td>
                  <td className="num">{percent(h.shares / e.shares, 1)}</td>
                  <td className="num dim">{eok((h.shares * e.price) / 10000)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  일반 주주 <small className="dim">기관·외국인·개인</small>
                </td>
                <td className="num">{percent(floatShares(game) / e.shares, 1)}</td>
                <td className="num dim">{eok((floatShares(game) * e.price) / 10000)}</td>
              </tr>
            </tbody>
          </table>
          <p className={founderVote(game) < 0.5 ? 'ms-warn' : 'dim'}>
            창업자 쪽 의결권 {percent(founderVote(game), 1)}. {founderVote(game) < 0.5 ? '과반이 아니라 이사회가 해임할 수 있고, 지분을 모은 상대에게 질 수 있어요.' : '과반이라 해임되거나 경영권을 뺏기지 않아요.'}
          </p>
          {e.rounds.length > 0 && <p className="dim">받은 투자: {e.rounds.map(roundName).join(', ')}</p>}
        </section>
        <section className="box">
          <h3>이사회</h3>
          <ul className="board">
            {e.board.map((d) => (
              <li key={d.id}>
                <Face face={d.face} size="2.4em" />
                <span>
                  <b>{d.name}</b>
                  <small>{DIRECTOR_KIND[d.kind]}</small>
                </span>
              </li>
            ))}
          </ul>
          <div className="goal-row">
            <span>신임</span>
            <Meter v={e.confidence / 100} tone={e.confidence < EQUITY.confidence.ultimatum ? 'bad' : e.confidence < EQUITY.confidence.warn ? 'warn' : 'good'} />
            <em>{Math.round(e.confidence)}</em>
          </div>
          <p className="dim">큰 결정(경쟁사 인수, 유상증자)은 이사회 승인이 필요해요. 신임이 낮으면 막혀요.</p>
        </section>
        <section className="box">
          <h3>자본 거래</h3>
          <div className="row-line">
            <Icon name="invest" size="1.3em" />
            <span>유상증자: 할인된 값에 새 주식을 팔아요. 주가가 떨어지고 지분이 희석돼요.</span>
          </div>
          <div className="row-wrap">
            {EQUITY.rights.shares.map((x) => (
              <button key={x} className="btn ghost small" disabled={!canRights(game)} onClick={() => s.dispatch({ type: 'rights', share: x })}>
                {percent(x)} 증자 (+{eok(rightsAmount(game, x))})
              </button>
            ))}
          </div>
          {listed(game) && !canRights(game) && <small className="dim">{EQUITY.rights.gap}일에 한 번, 관리종목이 아니고 이사회 신임 {EQUITY.rights.approve} 이상일 때만 돼요.</small>}
          <div className="row-line">
            <Icon name="buyback" size="1.3em" />
            <span>자사주 매입·소각: 주가가 오르고 남은 주주의 몫이 커져요.</span>
          </div>
          <div className="row-wrap">
            {EQUITY.buyback.shares.map((x) => (
              <button key={x} className="btn ghost small" disabled={!listed(game) || buybackCost(game, x) > game.cash} onClick={() => s.dispatch({ type: 'buyback', share: x })}>
                {percent(x)} 매입 ({eok(buybackCost(game, x))})
              </button>
            ))}
          </div>
          <div className="row-line">
            <Icon name="dividend" size="1.3em" />
            <span>배당 정책: 3월 주총에서 지난 1년 순이익의 이만큼을 나눠요.</span>
          </div>
          <div className="seg" role="group" aria-label="배당성향">
            {EQUITY.payouts.map((x) => (
              <button key={x} className={e.payout === x ? 'on' : ''} onClick={() => s.dispatch({ type: 'payout', ratio: x })}>
                {x === 0 ? '무배당' : percent(x)}
              </button>
            ))}
          </div>
        </section>
        {raid && raider && (
          <section className="box alert">
            <h3>경영권 분쟁</h3>
            <p>
              {josa(raider.name, '이', '가')} 지분 {percent(raider.shares / e.shares, 1)}를 갖고 있어요. {raid.stage === 'egm' ? `임시주총까지 ${raid.egm - game.day}일.` : `${percent(EQUITY.raid.egmAt)}를 넘으면 임시주총을 청구해요.`}
            </p>
            <div className="row-wrap">
              <button className="btn ghost small" disabled={e.holders.some((h) => h.kind === 'ally')} onClick={() => s.dispatch({ type: 'defend', how: 'knight' })}>
                백기사 찾기 (신주 10%)
              </button>
              <button className="btn ghost small" disabled={game.cash < EQUITY.persuadeCost} onClick={() => s.dispatch({ type: 'defend', how: 'persuade' })}>
                기관 설득 ({EQUITY.persuadeCost}억)
              </button>
            </div>
          </section>
        )}
        {agm && (
          <section className="box">
            <h3>
              지난 정기 주주총회 <em className="h-note">{agm.year + 2027}년 3월</em>
            </h3>
            <ul className="agm-items">
              {agm.items.map((it) => (
                <li key={it.title} className={it.passed ? 'pass' : 'fail'}>
                  <b>{it.passed ? '가결' : '부결'}</b>
                  <span>{it.title}</span>
                  <em>찬성 {percent(it.yes)}</em>
                </li>
              ))}
            </ul>
          </section>
        )}
        <Results game={game} />
      </div>
    </>
  );
}
