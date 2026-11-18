// The chief executive's own room: the in-tray, what is coming up, and how the owners feel.
import { josa } from '../../data/korean';
import { COUNTRIES } from '../../data/world';
import { useStore } from '../../game/store';
import { EARNINGS, EQUITY, GOAL, OPINIONS, QUARTER, YEAR } from '../../sim/constants';
import { planFor, yearOf } from '../../sim/earnings';
import { companyValue, founderVote, holderById, listed, marketCap } from '../../sim/equity';
import { borrowings, creditLine, netOf, operatingProfit, trailing } from '../../sim/finance';
import { goalProgress } from '../../sim/step';
import { OFFENSE_NAME } from '../../sim/offensive';
import { openShortages } from '../../sim/supply';
import { CAUSE_NAME } from '../Supply';
import type { GameState } from '../../sim/types';
import { LedgerChart } from '../Graph';
import { Icon } from '../Icon';
import { dateOf, eok, people, percent } from '../util';
import { Delegation } from './Delegation';
import { Kpi, Meter, Progress, ProposalPaper } from './parts';
import { RaceLine } from './RaceBoard';

/** What is coming, nearest first. */
export function agenda(game: GameState): { day: number; text: string; icon: string }[] {
  const out: { day: number; text: string; icon: string }[] = [];
  const e = game.equity;
  const q = game.earnings.quarters.find((x) => !x.released);
  const nextClose = (Math.floor(game.day / QUARTER) + 1) * QUARTER;
  const qName = (n: number) => `${yearOf(n * QUARTER) + 2027}년 ${(n % 4) + 1}분기`;
  if (q) out.push({ day: q.day + EARNINGS.releaseDelay, text: `${qName(q.n)} ${listed(game) ? '실적 발표' : '이사회 보고'}`, icon: 'earnings' });
  else out.push({ day: nextClose + EARNINGS.releaseDelay, text: `${qName(nextClose / QUARTER - 1)} ${listed(game) ? '실적 발표' : '이사회 보고'}`, icon: 'earnings' });
  const planDay = Math.floor(game.day / YEAR) * YEAR + EARNINGS.planDay;
  out.push({ day: planDay >= game.day ? planDay : planDay + YEAR, text: '내년 사업계획 결재', icon: 'target' });
  if (listed(game)) {
    const agm = Math.floor(game.day / YEAR) * YEAR + 90;
    out.push({ day: agm >= game.day ? agm : agm + YEAR, text: '정기 주주총회', icon: 'ballot' });
  }
  if (e.ipo) out.push({ day: e.ipo.ready, text: e.ipo.stage === 'review' ? '상장 심사 결과와 수요예측' : '공모 규모 결정', icon: 'bell' });
  if (e.kospiOn > 0) out.push({ day: e.kospiOn, text: '코스피 이전 상장', icon: 'bell' });
  if (e.raid?.stage === 'egm') out.push({ day: e.raid.egm, text: `임시주주총회 표 대결 (${holderById(game, e.raid.holder)?.name ?? ''})`, icon: 'king' });
  for (const h of e.holders) if (h.kind === 'vc' && h.deadline > game.day && !listed(game)) out.push({ day: h.deadline, text: `${h.name} 상장 기한`, icon: 'hourglass' });
  if (game.people.union && game.people.talksYear < Math.floor(game.day / YEAR)) {
    const talks = Math.floor(game.day / YEAR) * YEAR + 90;
    if (talks >= game.day) out.push({ day: talks, text: '노조 임금 협상', icon: 'fist' });
  }
  if (game.difficulty === 3 && !game.goalDone) out.push({ day: GOAL.veryHotDays, text: '이사회가 정한 세계 1위 기한', icon: 'hourglass' });
  for (const site of game.sites) if (site.readyOn > game.day) out.push({ day: site.readyOn, text: `${COUNTRIES[site.country].name} ${site.kind === 'lab' ? '연구소' : '공장'} 완공`, icon: site.kind === 'lab' ? 'lab' : 'factory' });
  for (const o of game.offensives ?? []) if (o.start > game.day && o.power > 0) out.push({ day: o.start, text: `${game.rivals[o.rival]?.name} ${COUNTRIES[o.country].name} ${OFFENSE_NAME[o.kind]} 시작`, icon: 'pricewar' });
  return out.sort((a, b) => a.day - b.day).slice(0, 7);
}

function Confidence({ game }: { game: GameState }) {
  const c = game.equity.confidence;
  const word = c >= 75 ? '아주 두터워요' : c >= 55 ? '믿고 있어요' : c >= EQUITY.confidence.warn ? '지켜보고 있어요' : c >= EQUITY.confidence.ultimatum ? '경고했어요' : '교체를 검토해요';
  return (
    <div className="trust">
      <div className="trust-top">
        <span>이사회 신임</span>
        <b>{Math.round(c)}</b>
        <em className={c < EQUITY.confidence.warn ? 'neg' : ''}>{word}</em>
      </div>
      <Meter v={c / 100} tone={c < EQUITY.confidence.ultimatum ? 'bad' : c < EQUITY.confidence.warn ? 'warn' : 'good'} />
      <small>
        분기마다 성장, 이익률{listed(game) ? ', 주가와 실적 반응' : ''}을 보고 움직여요. {EQUITY.confidence.fire} 아래로 떨어지면 창업자 의결권이 절반이 안 될 때 이사회가 대표를 해임해요.
      </small>
    </div>
  );
}

function Control({ game }: { game: GameState }) {
  const s = useStore();
  const v = founderVote(game);
  const e = game.equity;
  return (
    <div className="control">
      <div className="trust-top">
        <span>창업자 의결권</span>
        <b>{percent(v, 1)}</b>
        <em className={v < 0.5 ? 'neg' : ''}>{v >= 0.5 ? '경영권이 안전해요' : v >= 0.3 ? '과반이 안 돼요' : '공격받기 쉬워요'}</em>
      </div>
      <div className="stake-bar">
        {e.holders.map((h) => (
          <i key={h.id} className={`stake-${h.kind}`} style={{ width: percent(h.shares / e.shares, 2) }} title={`${h.name} ${percent(h.shares / e.shares, 1)}`} />
        ))}
      </div>
      <button className="ms-link" onClick={() => s.openOffice('stock')}>
        주주 명부 보기
      </button>
    </div>
  );
}

export function Home({ game }: { game: GameState }) {
  const s = useStore();
  const y = trailing(game);
  const g = goalProgress(game);
  const op = operatingProfit(y);
  const items = agenda(game);
  const warnings: string[] = [];
  if (game.cash < 0) warnings.push(`현금이 바닥나 당좌대출을 쓰고 있어요. 신용한도 ${josa(eok(creditLine(game)), '을', '를')} 넘긴 채 45일이 지나면 부도예요.`);
  const short = openShortages(game);
  if (short.length) {
    const causes = (['capacity', 'stock', 'shipping'] as const)
      .map((c) => [c, short.filter((x) => x.cause === c).length] as const)
      .filter(([, n]) => n > 0)
      .map(([c, n]) => `${CAUSE_NAME[c]} ${n}곳`)
      .join(', ');
    warnings.push(`${short.length}개 나라에서 김치가 모자라요 (${causes}). 생산본부 품절 점검에서 원인마다 다른 대응을 고르세요.`);
  }
  if (game.people.execs.length === 0 && s.tabOpen('people')) warnings.push('임원이 한 명도 없어요. 인사실에서 영입하면 각 본부가 기안을 올려요.');
  if (game.equity.raid) warnings.push(`${josa(holderById(game, game.equity.raid.holder)?.name ?? '누군가', '이', '가')} 우리 주식을 사 모으고 있어요. 주식·IR에서 방어하세요.`);
  if (game.people.strikeUntil > game.day) warnings.push(`파업 중이에요. ${game.people.strikeUntil - game.day}일 뒤 생산이 다시 돌아요.`);
  const plan = planFor(game, yearOf(game.day));
  return (
    <div className="home">
      <div className="home-main">
        <section className="tray">
          <h3>
            결재함 <em>{game.inbox.length}건</em>
          </h3>
          {game.inbox.length === 0 && (
            <p className="tray-empty">
              <Icon name="tray" />
              {game.people.execs.length
                ? '올라온 기안이 없어요. 본부장들이 상황을 보고 한 건씩 올려요.'
                : s.tabOpen('people')
                  ? '임원이 없어서 기안을 올릴 사람이 없어요. 인사실에서 본부장을 영입하세요.'
                  : '아직은 대표가 직접 다 챙겨요. 회사가 조금 더 크면 인사실이 열리고, 본부장을 영입하면 여기로 기안이 올라와요.'}
            </p>
          )}
          <div className="tray-list">
            {[...game.inbox].reverse().map((p) => (
              <ProposalPaper key={p.id} p={p} game={game} />
            ))}
          </div>
        </section>
        <Delegation game={game} />
        <section className="box">
          <h3>세계 1위까지</h3>
          <Progress label="연 매출" v={g.revenue} note={`${eok(y.revenue)} / ${eok(GOAL.revenue)}`} />
          <Progress label="진출 국가" v={g.countries} note={`${game.totals.active} / ${GOAL.countries}개국`} />
          <Progress label="세계 고객" v={g.customers} note={`${people(game.totals.i + game.totals.d)} / ${people(GOAL.customers)}명`} />
          <RaceLine game={game} />
          <small className="dim">순이익 {eok(netOf(y))} · 공장 {game.sites.filter((x) => x.kind === 'factory').length}곳 · 직원은 인사실에서</small>
        </section>
        <section className="box">
          <h3>월별 손익</h3>
          <LedgerChart ledgers={game.finance.ledgers} height={120} />
          <button className="ms-link" onClick={() => s.openOffice('finance')}>
            재무제표 보기
          </button>
        </section>
      </div>
      <div className="home-side">
        <section className="box">
          <h3>일정</h3>
          <ul className="agenda">
            {items.map((x) => (
              <li key={x.text + x.day}>
                <Icon name={x.icon} size="1.2em" />
                <span>{x.text}</span>
                <em>D-{Math.max(0, x.day - game.day)}</em>
                <small>{dateOf(x.day)}</small>
              </li>
            ))}
          </ul>
        </section>
        <section className="box">
          <Confidence game={game} />
          <Control game={game} />
        </section>
        <div className="kpis two">
          <Kpi icon="earnings" label="최근 1년 매출" value={eok(y.revenue)} note={plan ? `올해 계획 ${eok(plan.revenue)}` : undefined} />
          <Kpi icon="trend" label="영업이익" value={eok(op)} bad={op < 0} note={y.revenue > 0 ? `이익률 ${((op / y.revenue) * 100).toFixed(1)}%` : undefined} />
          <Kpi icon="coins" label="현금" value={eok(game.cash)} bad={game.cash < 0} note={`빚 ${eok(borrowings(game))}`} />
          <Kpi icon="candles" label={listed(game) ? '시가총액' : '기업가치'} value={eok(listed(game) ? marketCap(game) : companyValue(game))} note={listed(game) ? `투자의견 ${OPINIONS[game.equity.opinion]}` : '비상장'} />
        </div>
        {warnings.length > 0 && (
          <ul className="office-warnings">
            {warnings.map((w) => (
              <li key={w}>
                <Icon name="warn" size="1.2em" /> {w}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
