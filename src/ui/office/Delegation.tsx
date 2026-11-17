// 위임: how much each executive may spend a month on routine drafts without the chief executive's seal,
// what they signed alone, and the rule that keeps new plants, big contracts, changes to promised
// orders and anything over budget on the desk.
import { ROLES } from '../../data/people';
import { useStore } from '../../game/store';
import { budgetOf, DELEGATE_BUDGETS, spentOf } from '../../sim/delegate';
import type { GameState } from '../../sim/types';
import { dateOf, eok } from '../util';
import { Meter } from './parts';

export function Delegation({ game }: { game: GameState }) {
  const s = useStore();
  const execs = game.people.execs;
  if (!execs.length) return null;
  const log = [...(game.delegation?.log ?? [])].reverse().slice(0, 5);
  return (
    <section className="box delegation">
      <h3>
        위임 <em>반복 업무는 본부장이 처리해요</em>
      </h3>
      <p className="dim">조사, 진열, 입점, 광고, 가격, 재고와 생산 계획, 증설처럼 되풀이되는 기안은 위임 예산 안에서 본부장이 바로 처리해요. 새 공장·법인·큰 계약·돈과 주식, 이미 받은 주문의 납기를 바꾸는 일, 예산을 넘는 일은 언제나 대표 결재로 올라와요.</p>
      <ul className="dl-rows">
        {execs.map((e) => {
          const budget = budgetOf(game, e.role);
          const spent = spentOf(game, e.role);
          return (
            <li key={e.role}>
              <span className="dl-who">
                <b>{ROLES[e.role].name}</b>
                <small>{e.name}</small>
              </span>
              <div className="seg mini" role="group" aria-label={`${ROLES[e.role].name} 월 위임 예산`}>
                <button className={budget === undefined ? 'on' : ''} onClick={() => s.dispatch({ type: 'delegate', role: e.role, budget: 0 })}>
                  끔
                </button>
                {DELEGATE_BUDGETS.map((b) => (
                  <button key={b} className={budget === b ? 'on' : ''} onClick={() => s.dispatch({ type: 'delegate', role: e.role, budget: b })}>
                    월 {eok(b)}
                  </button>
                ))}
              </div>
              {budget !== undefined && (
                <span className="dl-spent">
                  <Meter v={Math.min(1, spent / budget)} tone={spent >= budget ? 'warn' : 'good'} />
                  <small>
                    이번 달 {eok(spent)} / {eok(budget)}
                  </small>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {log.length > 0 && (
        <>
          <h4>최근 위임 처리</h4>
          <ul className="dl-log">
            {log.map((x, i) => (
              <li key={`${x.day}-${i}`}>
                <small>{dateOf(x.day)}</small>
                <span>
                  {ROLES[x.role].name} · {x.title}
                </span>
                <em>{x.cost > 0 ? eok(x.cost) : '비용 없음'}</em>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
