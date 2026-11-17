// Small pieces every office page uses: faces, executive cards, the approval paper and its seal.
import { josa } from '../../data/korean';
import { useState } from 'react';
import { ROLES, TRAITS } from '../../data/people';
import { useStore } from '../../game/store';
import { budgetOf, sealOf } from '../../sim/delegate';
import { execOf } from '../../sim/effects';
import { canBorrow, interestRate, plantFinancing, rateWith } from '../../sim/finance';
import { marketSalary } from '../../sim/people';
import type { ExecRole, GameState, Proposal } from '../../sim/types';
import { Icon } from '../Icon';
import { asset, dateOf, eok, percent } from '../util';

/** A portrait from the sheets, or the chief executive's own mark. */
export function Face({ face, size = '2.6em', className }: { face: number; size?: string; className?: string }) {
  if (face < 0)
    return (
      <span className={`face me ${className ?? ''}`} style={{ width: size, height: size }} aria-hidden>
        <Icon name="exec" size="62%" />
      </span>
    );
  return <img className={`face ${className ?? ''}`} style={{ width: size, height: size }} src={asset(`images/faces/${face}.webp`)} alt="" draggable={false} />;
}

/** Five pips for a skill of 0..1. */
export function Skill({ v }: { v: number }) {
  const full = Math.round(v * 10) / 2;
  return (
    <span className="pips" aria-label={`능력 ${Math.round(v * 100)}점`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} className={full >= i + 1 ? 'on' : full >= i + 0.5 ? 'half' : ''} />
      ))}
    </span>
  );
}

export function Meter({ v, tone, label }: { v: number; tone?: 'good' | 'bad' | 'warn'; label?: string }) {
  return (
    <span className={`meter ${tone ?? ''}`} aria-label={label}>
      <i style={{ width: percent(v) }} />
    </span>
  );
}

/** The executive in charge of a page, or the empty seat with a way to fill it. */
export function HeadOf({ role, game }: { role: ExecRole; game: GameState }) {
  const s = useStore();
  const e = execOf(game, role);
  const def = ROLES[role];
  if (!e)
    return (
      <div className="head-of vacant">
        <span className="face empty" aria-hidden>
          <Icon name="headhunt" size="60%" />
        </span>
        <div>
          <b>{def.name} 자리가 비어 있어요</b>
          <small>대표가 겸임 중이라 기안이 올라오지 않고 이 부서 일이 조금 서툴러요. {def.desc}</small>
        </div>
        <button className="btn ghost small" onClick={() => s.openOffice('people')}>
          인사실에서 영입
        </button>
      </div>
    );
  return (
    <div className="head-of">
      <Face face={e.face} size="3.4em" />
      <div>
        <b>
          {def.name} {e.name}
        </b>
        <small>
          {e.career} · {TRAITS[e.trait].name} · 연봉 {eok(e.salary)}
        </small>
      </div>
      <div className="head-skill">
        <Skill v={e.skill} />
        <small>사기 {percent(e.morale)}</small>
      </div>
    </div>
  );
}

/** A round red seal, stamped in the chief executive's box. */
export function Seal({ word = '승인', fresh }: { word?: string; fresh?: boolean }) {
  return (
    <span className={`seal ${fresh ? 'fresh' : ''}`} aria-label={word}>
      <span>{word}</span>
    </span>
  );
}

const ROLE_SHORT: Record<string, string> = { global: '해외', sales: '영업', marketing: '마케팅', ops: '생산', rnd: '연구', finance: '재무' };

/** An executive's draft on paper, with the approval boxes in the corner. */
export function ProposalPaper({ p, game, compact }: { p: Proposal; game: GameState; compact?: boolean }) {
  const s = useStore();
  const [stamped, setStamped] = useState<null | 'yes' | 'no'>(null);
  const e = execOf(game, p.role);
  const loan = Math.max(0, p.cost - game.cash);
  const plant = p.action.type === 'expand' || p.action.type === 'expandAll' || (p.action.type === 'build' && p.action.kind === 'factory');
  const short = loan > (plant ? plantFinancing(game, p.cost) : canBorrow(game));
  const built = p.action.type === 'expand' || p.action.type === 'expandAll' || p.action.type === 'build' ? p.cost : 0;
  const [rateNow, rateThen] = [interestRate(game), rateWith(game, loan, built)].map((r) => (r * 100).toFixed(1));
  const rates = loan <= 0 ? '' : rateNow === rateThen ? ` · 금리 연 ${rateNow}% 그대로` : ` · 금리 연 ${rateNow}% → ${rateThen}%`;
  const left = p.expires - game.day;
  const seal = sealOf(game, p);
  const act = (yes: boolean) => {
    setStamped(yes ? 'yes' : 'no');
    window.setTimeout(() => s.dispatch(yes ? { type: 'approve', id: p.id } : { type: 'reject', id: p.id }), 420);
  };
  return (
    <article className={`paper ${compact ? 'compact' : ''} ${stamped ? `done-${stamped}` : ''}`}>
      <header className="paper-head">
        <div className="paper-meta">
          <b className="paper-kind">기 안 서</b>
          <span>
            문서번호 {ROLE_SHORT[p.role]}-{p.id}
          </span>
          <span>기안일 {dateOf(p.day)}</span>
          <span>
            기안자 {ROLES[p.role].name} {e?.name ?? ''}
          </span>
        </div>
        <table className="sign-box" aria-label="결재란">
          <thead>
            <tr>
              <th>담당</th>
              <th>본부장</th>
              <th>대표이사</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <span className="sign-done">확인</span>
              </td>
              <td>{e ? <Face face={e.face} size="2.1em" /> : null}</td>
              <td>{stamped === 'yes' ? <Seal fresh /> : stamped === 'no' ? <Seal word="반려" fresh /> : null}</td>
            </tr>
          </tbody>
        </table>
      </header>
      <h4 className="paper-title">{p.title}</h4>
      {!compact && <p className="paper-body">{p.body}</p>}
      <dl className="paper-lines">
        <div>
          <dt>예상 효과</dt>
          <dd>{p.effect}</dd>
        </div>
        <div>
          <dt>소요 비용</dt>
          <dd className={short ? 'neg' : ''}>{p.cost > 0 ? `${eok(p.cost)}${short ? ' (현금과 은행 한도 부족)' : loan > 0 ? ` (모자라는 ${josa(eok(loan), '은', '는')} 은행에서 빌려요${rates})` : ''}` : '없음'}</dd>
        </div>
      </dl>
      {seal ? (
        <p className={`paper-seal ${seal.code}`}>
          <b>{seal.code === 'ceo' ? '대표 전결' : seal.code === 'schedule' ? '납기 변경' : '예산 초과'}</b> {seal.text}
        </p>
      ) : (
        !compact &&
        budgetOf(game, p.role) === undefined && <p className="paper-seal routine">반복 업무예요. 아래 위임에서 예산을 주면 본부장이 바로 처리해요.</p>
      )}
      <footer className="paper-foot">
        <small>{left > 0 ? `${left}일 안에 결재하지 않으면 폐기돼요` : '오늘 폐기돼요'}</small>
        <button className="paper-btn no" disabled={!!stamped} onClick={() => act(false)}>
          반려
        </button>
        <button className="paper-btn yes" disabled={!!stamped || short} onClick={() => act(true)}>
          승인
        </button>
      </footer>
    </article>
  );
}

/** A headline number on an enamel medallion in the page's colour. */
export function Kpi({ label, value, note, bad, icon, tone }: { label: string; value: string; note?: string; bad?: boolean; icon?: string; tone?: 'up' | 'down' }) {
  return (
    <div className={`kpi ${bad ? 'bad' : ''} ${tone ?? ''} ${icon ? 'with-ico' : ''}`}>
      {icon && (
        <span className="kpi-ico" aria-hidden>
          <Icon name={icon} />
        </span>
      )}
      <span className="kpi-label">{label}</span>
      <b>{value}</b>
      {note && <small>{note}</small>}
    </div>
  );
}

export function Progress({ label, v, note }: { label: string; v: number; note: string }) {
  return (
    <div className="goal-row">
      <span>{label}</span>
      <div className="goal-bar">
        <i style={{ width: percent(v) }} />
      </div>
      <em>{note}</em>
    </div>
  );
}

/** A salary against what the market pays, for the hiring cards. */
export const payNote = (salary: number, skill: number) => {
  const ratio = salary / marketSalary(skill);
  return ratio > 1.15 ? '시세보다 비싸요' : ratio < 0.9 ? '시세보다 싸요' : '시세 수준';
};
