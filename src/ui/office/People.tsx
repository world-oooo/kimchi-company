// People: the six executive seats, the headhunters' lists, and the workforce.
import { ROLES, TRAITS } from '../../data/people';
import { useStore } from '../../game/store';
import { PEOPLE } from '../../sim/constants';
import { execOf } from '../../sim/effects';
import { founderVote } from '../../sim/equity';
import { canHire, EXEC_ROLES, headcount, hireFee, prestige, scoutCost } from '../../sim/people';
import type { Candidate, ExecRole, GameState } from '../../sim/types';
import { Icon } from '../Icon';
import { eok, percent, won } from '../util';
import { Face, Meter, payNote, Skill } from './parts';
import { grouped } from '../../data/korean';

function CandidateCard({ c, game }: { c: Candidate; game: GameState }) {
  const s = useStore();
  const fee = hireFee(game, c.salary);
  return (
    <div className="cand">
      <Face face={c.face} size="3em" />
      <div className="cand-main">
        <b>
          {c.name} <small>{c.age}세</small>
        </b>
        <small>{c.career}</small>
        <span className="cand-tags">
          <em title={TRAITS[c.trait].desc}>{TRAITS[c.trait].name}</em>
          <Skill v={c.skill} />
        </span>
      </div>
      <div className="cand-pay">
        <b>연봉 {eok(c.salary)}</b>
        <small>{payNote(c.salary, c.skill)}</small>
        {c.picky > 0.15 && <small className="neg">거절할 수도 있어요 {percent(c.picky)}</small>}
        <button className="btn primary small" disabled={!canHire(game, c.id)} onClick={() => s.dispatch({ type: 'hire', candidate: c.id })} title={`헤드헌터 수수료 ${eok(fee)}`}>
          영입 (수수료 {eok(fee)})
        </button>
      </div>
    </div>
  );
}

function Seat({ role, game }: { role: ExecRole; game: GameState }) {
  const s = useStore();
  const e = execOf(game, role);
  const def = ROLES[role];
  const cands = game.people.candidates.filter((c) => c.role === role);
  return (
    <section className={`seat ${e ? '' : 'open'}`}>
      <header>
        <Icon name={def.icon} size="1.3em" />
        <h4>{def.name}</h4>
        <small>{def.desc}</small>
      </header>
      {e ? (
        <div className="seat-person">
          <Face face={e.face} size="4.2em" />
          <div className="cand-main">
            <b>
              {e.name} <small>{e.age}세</small>
            </b>
            <small>{e.career}</small>
            <span className="cand-tags">
              <em title={TRAITS[e.trait].desc}>{TRAITS[e.trait].name}</em>
              <Skill v={e.skill} />
            </span>
            <small className="dim">{TRAITS[e.trait].desc}</small>
          </div>
          <div className="cand-pay">
            <b>연봉 {eok(e.salary)}</b>
            <span className="morale">
              사기 <Meter v={e.morale} tone={e.morale < 0.4 ? 'bad' : 'good'} />
            </span>
            {e.options > 0 ? <small>스톡옵션 {Math.round(e.options * 10) / 10}만 주 · 행사가 {won(e.strike)}</small> : null}
            {e.options <= 0 && founderVote(game) >= 0.5 && founderVote(game) / (1 + PEOPLE.optionGrant) < 0.5 && <small className="neg">옵션이 행사되면 창업자 의결권이 절반 아래로 내려가요</small>}
            <div className="row-wrap">
              <button className="btn ghost small" disabled={e.options > 0} onClick={() => s.dispatch({ type: 'grant', role })} title="2년 뒤 행사할 수 있어요. 사기가 크게 오르고 지분이 조금 희석돼요">
                스톡옵션 주기
              </button>
              <button className="btn ghost small" onClick={() => s.dispatch({ type: 'fire', role })} title={`퇴직금 ${eok(e.salary * PEOPLE.severance)}`}>
                내보내기
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <p className="seat-empty">비어 있어요. 대표가 겸임하고 있어요.</p>
          <div className="cands">
            {cands.map((c) => (
              <CandidateCard key={c.id} c={c} game={game} />
            ))}
          </div>
          <button className="ms-link" disabled={game.cash < scoutCost(game)} onClick={() => s.dispatch({ type: 'scout', role })}>
            헤드헌터에게 새 후보 받기 ({eok(scoutCost(game))})
          </button>
        </>
      )}
    </section>
  );
}

export function People({ game }: { game: GameState }) {
  const s = useStore();
  const h = headcount(game);
  const p = game.people;
  const rows: [string, number][] = [
    ['생산직', h.factory],
    ['영업', h.sales],
    ['연구', h.rnd],
    ['경영지원', h.admin],
    ['해외사업', h.global],
    ['임원', p.execs.length],
  ];
  return (
    <>
      <div className="office-cols">
        <section className="box">
          <h3>
            직원 {grouped(h.total)}명 <em className="h-note">한 해 인건비 {eok(h.factoryPay + h.officePay)}</em>
          </h3>
          <table className="tbl">
            <tbody>
              {rows.map(([label, n]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td className="num">{grouped(n)}명</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="dim">생산직은 공장 하루 1톤당 10명쯤 필요해요. 공장이 한가해도 최소 인원은 남아요.</p>
        </section>
        <section className="box">
          <h3>임금 수준</h3>
          <div className="seg" role="group" aria-label="임금 수준">
            {PEOPLE.wages.map((w) => (
              <button key={w} className={p.wage === w ? 'on' : ''} onClick={() => s.dispatch({ type: 'wage', level: w })}>
                업계의 {Math.round(w * 100)}%
              </button>
            ))}
          </div>
          <div className="goal-row">
            <span>직원 사기</span>
            <Meter v={p.morale} tone={p.morale < 0.4 ? 'bad' : 'good'} />
            <em>{percent(p.morale)}</em>
          </div>
          <div className="row-line">
            <Icon name="fist" size="1.3em" />
            <span>{p.union ? '노동조합이 있어요. 해마다 4월에 임금 협상을 해요' : `노조는 아직 없어요. 직원이 ${PEOPLE.unionAt}명을 넘으면 생길 수 있어요`}</span>
          </div>
          {p.raise > 1.001 && <p className="dim">임금 협상과 최저임금으로 오른 몫 +{((p.raise - 1) * 100).toFixed(1)}%</p>}
          {p.strikeUntil > game.day && <p className="ms-warn">파업 중이에요. {p.strikeUntil - game.day}일 뒤 끝나요.</p>}
          <p className="dim">임금을 올리면 사기가 오르고 사고와 파업이 줄어요. 회사 이름값 {percent(prestige(game))}: 높을수록 좋은 임원이 와요.</p>
        </section>
      </div>
      <div className="seats">
        {EXEC_ROLES.map((r) => (
          <Seat key={r} role={r} game={game} />
        ))}
      </div>
    </>
  );
}
