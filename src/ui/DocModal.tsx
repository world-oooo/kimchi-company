// A paper on the chief executive's desk. Time waits until it is signed; the seal goes in the last box.
import { useState } from 'react';
import { ROLES } from '../data/people';
import { useStore } from '../game/store';
import { DOCS } from '../sim/desk';
import { execOf } from '../sim/effects';
import type { Doc, ExecRole, GameState } from '../sim/types';
import { Face, Seal } from './office/parts';
import { asset, dateOf, eok } from './util';
import { useDialogFocus } from './focus';
import { Rich } from './Rich';
import { Terms } from './Terms';
import { PHONE_QUERY, useMedia } from '../game/phone';

const FROM: Record<string, string> = { board: '이사회 사무국', union: '노동조합', outside: '대외협력팀' };

export function DocModal({ doc, game }: { doc: Doc; game: GameState }) {
  const s = useStore();
  const [chosen, setChosen] = useState<number | null>(null);
  const phone = useMedia(PHONE_QUERY);
  const box = useDialogFocus<HTMLDivElement>();
  const def = DOCS[doc.kind];
  // Caught by the paper layer's boundary, which withdraws the paper.
  if (!def) throw new Error(`unknown paper: ${doc.kind}`);
  const options = def.options(game, doc);
  const role = def.from in ROLES ? (def.from as ExecRole) : null;
  const exec = role ? execOf(game, role) : undefined;
  const from = role ? `${ROLES[role].name} ${exec?.name ?? '(공석, 실무진 작성)'}` : FROM[def.from];
  const pick = (i: number) => {
    setChosen(i);
    window.setTimeout(() => {
      if (!s.dispatch({ type: 'answer', id: doc.id, choice: i })) setChosen(null);
    }, 520);
  };
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="doc-title" ref={box} tabIndex={-1}>
      <div className="moment docsheet">
        <img src={asset(`images/moments/${def.image}.webp`)} alt="" />
        <article className="paper big">
          <header className="paper-head">
            <div className="paper-meta">
              <b className="paper-kind">결 재 서 류</b>
              <span>접수 {dateOf(doc.day)}</span>
              <span>올린 곳 {from}</span>
            </div>
            <table className="sign-box" aria-label="결재란">
              <thead>
                <tr>
                  <th>기안</th>
                  <th>검토</th>
                  <th>대표이사</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{exec ? <Face face={exec.face} size="2.1em" /> : <span className="sign-done">접수</span>}</td>
                  <td>
                    <span className="sign-done">확인</span>
                  </td>
                  <td>{chosen !== null ? <Seal fresh /> : null}</td>
                </tr>
              </tbody>
            </table>
          </header>
          <h2 id="doc-title" className="paper-title">
            {def.title(game, doc)}
          </h2>
          <p className="paper-body">
            <Terms text={def.body(game, doc)} />
          </p>
          <ol className="paper-options">
            {options.map((o, i) => {
              const cost = o.cost ?? 0;
              const short = cost > 0 && cost > game.cash;
              const closed = !!o.disabled || short;
              return (
                <li key={o.label}>
                  <button className={`paper-option ${chosen === i ? 'chosen' : ''}`} disabled={closed || chosen !== null} onClick={() => pick(i)}>
                    <span className="box-mark">{chosen === i ? '✓' : ''}</span>
                    <strong>{o.label}</strong>
                    <span>
                      {o.disabled ?? (short ? `현금이 ${eok(cost - game.cash)} 모자라요` : <Rich text={o.note} />)}
                      {o.odds && !o.disabled && !short && !phone && (
                        <em className={`odds ${o.odds.good ? 'good' : 'bad'}`}>
                          {o.odds.what} {Math.round(o.odds.p * 100)}%
                        </em>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="paper-hint">하나를 고르면 대표이사 칸에 도장이 찍혀요. 결재하기 전까지 시간이 멈춰 있어요.</p>
        </article>
      </div>
    </div>
  );
}
