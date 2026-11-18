// Finance: the three statements, the bank and the bond market, and money across borders.
import { REGION_NAMES } from '../../data/markets';
import { useStore } from '../../game/store';
import { CREDIT_NAMES, FINANCE, TREASURY } from '../../sim/constants';
import {
  bondRate,
  bondTotal,
  borrowings,
  canBorrow,
  canIssueBond,
  creditLine,
  ebitda,
  equity,
  fixedAssets,
  grossProfit,
  interestRate,
  inventoryValue,
  liabilities,
  netOf,
  operatingProfit,
  preTax,
  totalAssets,
  trailing,
} from '../../sim/finance';
import { bandOf, monthlyNeed, POLICIES } from '../../sim/treasury';
import type { GameState, Ledger, TreasuryPolicy } from '../../sim/types';
import { dateOf, eok } from '../util';
import { HeadOf } from './parts';

const POLICY_NAME: Record<TreasuryPolicy, string> = { off: '직접', safe: '안정', balanced: '균형', bold: '공격' };
const POLICY_NOTE: Record<TreasuryPolicy, string> = {
  off: '재무팀은 손대지 않아요. 빌리고 갚는 일, 회사채, 환헤지, 로열티, 배당을 아래에서 직접 정해요.',
  safe: '빚을 적게 져요. 현금이 고정비 석 달 치 밑이면 다섯 달 치까지 빌리고, 아홉 달 치를 넘으면 바로 갚아요. 적자일 때는 빌리지 않아요. 상장하면 이익의 30%를 배당해요.',
  balanced: '투자할 현금을 손에 쥐고 있어요. 고정비 두 달 치 밑이면 다섯 달 치 남짓까지 빌리고, 열두 달 치를 넘어야 갚아요. 대부분의 회사에 맞아요. 상장하면 이익의 20%를 배당해요.',
  bold: '빚을 넉넉히 내서 현금을 쌓아 두고 기회가 오면 바로 써요. 고정비 두 달 치 밑이면 열한 달 치까지 빌리고, 적자여도 은행 한도의 90%까지 써요. 상장하면 이익의 10%만 배당해요.',
};

/** The treasury's standing orders: a cash band it keeps by borrowing and paying back, and its log. */
function Treasury({ game }: { game: GameState }) {
  const s = useStore();
  const t = game.treasury ?? { policy: 'balanced' as TreasuryPolicy, log: [] };
  const on = t.policy !== 'off';
  const band = bandOf(game, on ? t.policy : 'balanced');
  const top = Math.max(band.high * 1.15, game.cash * 1.05, 1);
  const at = (v: number) => `${Math.max(0, Math.min(100, (v / top) * 100)).toFixed(2)}%`;
  return (
    <section className="box wide treasury">
      <h3>
        자금 운용 <em className="h-note">{on ? '재무팀이 알아서 빌리고 갚아요' : '대표가 직접 운용 중'}</em>
      </h3>
      <div className="seg" role="group" aria-label="자금 운용 방식">
        {POLICIES.map((p) => (
          <button key={p} className={t.policy === p ? 'on' : ''} aria-pressed={t.policy === p} onClick={() => s.dispatch({ type: 'treasury', policy: p })}>
            {POLICY_NAME[p]}
          </button>
        ))}
      </div>
      <p className="dim">{POLICY_NOTE[t.policy]}</p>
      {on && (
        <>
          <div className="tr-band" role="img" aria-label={`지금 현금 ${eok(game.cash)}, 하한 ${eok(band.low)}, 상한 ${eok(band.high)}`}>
            <i className="tr-zone" style={{ left: at(band.low), width: `calc(${at(band.high)} - ${at(band.low)})` }} />
            <i className="tr-tick" style={{ left: at(band.low) }} />
            <i className="tr-tick aim" style={{ left: at(band.aim) }} />
            <i className="tr-tick" style={{ left: at(band.high) }} />
            <b className={`tr-cash ${game.cash < band.low ? 'low' : game.cash > band.high ? 'high' : ''}`} style={{ left: at(game.cash) }} />
          </div>
          <div className="tr-legend">
            <span>
              하한 <b>{eok(band.low)}</b>
              <small>밑으로 내려가면 빌려요</small>
            </span>
            <span>
              목표 <b>{eok(band.aim)}</b>
              <small>빌리거나 갚아 여기로 맞춰요</small>
            </span>
            <span>
              상한 <b>{eok(band.high)}</b>
              <small>넘으면 은행 빚을 갚아요</small>
            </span>
            <span className="tr-now">
              지금 현금 <b>{eok(game.cash)}</b>
            </span>
          </div>
          <p className="dim">
            범위는 한 달 고정비 {eok(monthlyNeed(game))}로 잡아요(밀러-오어 현금관리 모형). 은행 한도는 {Math.round((TREASURY.lineShare[t.policy] ?? 0.7) * 100)}%까지만 쓰고, 최근 석 달이 적자면 {TREASURY.lossShare[t.policy] ? `${Math.round(TREASURY.lossShare[t.policy] * 100)}%까지만` : '빚으로 현금을 쌓지 않아요'}{TREASURY.lossShare[t.policy] ? ' 써요' : ''}. 범위 안에서는 그대로 두고, 매달 초에는 은행 빚을 더 싼 회사채로 바꾸고, 환차손이 크면 환헤지를 걸고, 세금이 줄면 해외 법인 로열티를 5%로 맞추고, 상장 뒤 흑자면 배당을 정해요. 아래에서 직접
            해도 돼요.
          </p>
        </>
      )}
      {t.log.length > 0 && (
        <>
          <h4>재무팀이 한 일</h4>
          <ul className="dl-log">
            {t.log.slice(0, 6).map((x, i) => (
              <li key={`${x.day}-${i}`}>
                <small>{dateOf(x.day)}</small>
                <span>{x.text}</span>
                <em>{x.amount > 0 ? eok(x.amount) : ''}</em>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

type Row = { label: string; get: (l: Ledger) => number; sign?: 1 | -1; strong?: boolean; total?: boolean };

const PL: Row[] = [
  { label: '매출액', get: (l) => l.revenue, strong: true },
  { label: '판매장려금·입점비', get: (l) => l.trade, sign: -1 },
  { label: '원재료·포장재', get: (l) => l.material, sign: -1 },
  { label: '생산직 인건비', get: (l) => l.factoryPay, sign: -1 },
  { label: '공장 경비', get: (l) => l.factoryCost, sign: -1 },
  { label: '재고 폐기', get: (l) => l.writeoff, sign: -1 },
  { label: '매출총이익', get: grossProfit, strong: true, total: true },
  { label: '운반비', get: (l) => l.freight, sign: -1 },
  { label: '관세', get: (l) => l.tariff, sign: -1 },
  { label: '광고선전비', get: (l) => l.marketing, sign: -1 },
  { label: '급여 (사무직·임원)', get: (l) => l.officePay, sign: -1 },
  { label: '연구개발비', get: (l) => l.rnd, sign: -1 },
  { label: '기타 관리비', get: (l) => l.overhead, sign: -1 },
  { label: '감가상각비', get: (l) => l.depreciation, sign: -1 },
  { label: '영업이익', get: operatingProfit, strong: true, total: true },
  { label: '이자비용', get: (l) => l.interest, sign: -1 },
  { label: '외환차손', get: (l) => l.fxLoss, sign: -1 },
  { label: '기타 영업외', get: (l) => l.extra, sign: -1 },
  { label: '법인세차감전이익', get: preTax, strong: true, total: true },
  { label: '법인세', get: (l) => l.tax, sign: -1 },
  { label: '합작 파트너 몫', get: (l) => l.partner, sign: -1 },
  { label: '당기순이익', get: netOf, strong: true, total: true },
];

export function Finance({ game }: { game: GameState }) {
  const s = useStore();
  const f = game.finance;
  const last = f.ledgers[f.ledgers.length - 1];
  const y = trailing(game);
  const room = canBorrow(game);
  const steps = [20, 100, 500, 2000].filter((v) => v <= Math.max(20, room * 1.2));
  const grade = game.equity.credit;
  const bondSteps = [100, 500, 2000].filter((v) => v <= Math.max(100, borrowings(game) * 1.5 + 100));
  return (
    <>
      <HeadOf role="finance" game={game} />
      <div className="office-cols">
        <Treasury game={game} />
        <section className="box">
          <h3>손익계산서</h3>
          <table className="tbl fin">
            <thead>
              <tr>
                <th />
                <th className="num">지난달</th>
                <th className="num">최근 1년</th>
              </tr>
            </thead>
            <tbody>
              {PL.map((r) => {
                const a = last ? r.get(last) * (r.sign ?? 1) : 0;
                const b = r.get(y) * (r.sign ?? 1);
                return (
                  <tr key={r.label} className={`${r.strong ? 'strong' : ''} ${r.total ? 'total' : ''}`}>
                    <td>{r.label}</td>
                    <td className={`num ${r.total && a < 0 ? 'neg' : ''}`}>{last ? eok(a) : '-'}</td>
                    <td className={`num ${r.total && b < 0 ? 'neg' : ''}`}>{eok(b)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="dim">EBITDA {eok(ebitda(y))} · 영업이익률 {y.revenue > 0 ? ((operatingProfit(y) / y.revenue) * 100).toFixed(1) : '0'}%</p>
        </section>
        <section className="box">
          <h3>재무상태표 · {dateOf(game.day)}</h3>
          <table className="tbl fin">
            <tbody>
              <tr>
                <td>현금</td>
                <td className={`num ${game.cash < 0 ? 'neg' : ''}`}>{eok(game.cash)}</td>
              </tr>
              <tr>
                <td>
                  매출채권 <small className="dim">유통사가 45일 뒤 줘요</small>
                </td>
                <td className="num">{eok(f.receivable)}</td>
              </tr>
              <tr>
                <td>
                  재고자산 <small className="dim">창고의 김치, 원가로</small>
                </td>
                <td className="num">{eok(inventoryValue(game))}</td>
              </tr>
              <tr>
                <td>공장·연구소</td>
                <td className="num">{eok(fixedAssets(game))}</td>
              </tr>
              {f.goodwill > 0 && (
                <tr>
                  <td>
                    영업권 <small className="dim">인수할 때 웃돈</small>
                  </td>
                  <td className="num">{eok(f.goodwill)}</td>
                </tr>
              )}
              <tr className="strong total">
                <td>자산 총계</td>
                <td className="num">{eok(totalAssets(game))}</td>
              </tr>
              <tr>
                <td>
                  매입채무 <small className="dim">농가와 납품업체에 30일 뒤</small>
                </td>
                <td className="num">{eok(f.payable)}</td>
              </tr>
              <tr>
                <td>은행 차입금</td>
                <td className="num">{eok(f.debt)}</td>
              </tr>
              <tr>
                <td>회사채</td>
                <td className="num">{eok(bondTotal(game))}</td>
              </tr>
              <tr className="strong total">
                <td>부채 총계</td>
                <td className="num">{eok(liabilities(game))}</td>
              </tr>
              <tr className="strong">
                <td>자본 총계</td>
                <td className={`num ${equity(game) < 0 ? 'neg' : ''}`}>{eok(equity(game))}</td>
              </tr>
            </tbody>
          </table>
          <h3 className="spaced">현금흐름표</h3>
          <table className="tbl fin">
            <thead>
              <tr>
                <th />
                <th className="num">지난달</th>
                <th className="num">최근 1년</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>영업활동</td>
                <td className="num">{last ? eok(last.cashOp) : '-'}</td>
                <td className="num">{eok(y.cashOp)}</td>
              </tr>
              <tr>
                <td>투자활동</td>
                <td className="num">{last ? eok(last.cashInv) : '-'}</td>
                <td className="num">{eok(y.cashInv)}</td>
              </tr>
              <tr>
                <td>재무활동</td>
                <td className="num">{last ? eok(last.cashFin) : '-'}</td>
                <td className="num">{eok(y.cashFin)}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section className="box">
          <h3>은행</h3>
          <p className="dim">
            신용한도 {eok(creditLine(game))} · 금리 연 {(interestRate(game) * 100).toFixed(1)}% · 남은 한도 {eok(room)}. 한도는 이익과 공장, 매출채권을 보고 정해져요.
          </p>
          <div className="row-wrap">
            {steps.map((v) => (
              <button key={v} className="btn ghost small" disabled={v > room} onClick={() => s.dispatch({ type: 'borrow', amount: v })}>
                {eok(v)} 빌리기
              </button>
            ))}
            <button className="btn ghost small" disabled={f.debt <= 0 || game.cash <= 0} onClick={() => s.dispatch({ type: 'repay', amount: Math.min(f.debt, game.cash) })}>
              갚을 수 있는 만큼 갚기
            </button>
          </div>
          <h3 className="spaced">
            신용등급 <span className={`grade g${grade}`}>{CREDIT_NAMES[grade]}</span>
          </h3>
          <p className="dim">
            {grade <= FINANCE.bondGrade
              ? `회사채를 낼 수 있어요. ${FINANCE.bondYears}년 만기, 금리 연 ${(bondRate(game) * 100).toFixed(1)}%. 받은 돈은 먼저 은행 빚을 갚아요.`
              : 'BBB 이상이어야 회사채를 낼 수 있어요. 매출이 크고 빚이 이익에 비해 적을수록 등급이 올라요.'}
          </p>
          {grade <= FINANCE.bondGrade && (
            <div className="row-wrap">
              {bondSteps.map((v) => (
                <button key={v} className="btn ghost small" disabled={!canIssueBond(game, v)} onClick={() => s.dispatch({ type: 'bond', amount: v })}>
                  회사채 {eok(v)}
                </button>
              ))}
            </div>
          )}
          {f.bonds.length > 0 && (
            <table className="tbl">
              <tbody>
                {f.bonds.map((b) => (
                  <tr key={b.id}>
                    <td>회사채 {eok(b.amount)}</td>
                    <td className="num">연 {(b.rate * 100).toFixed(1)}%</td>
                    <td className="num">{dateOf(b.due)} 만기</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="box">
          <h3>다국적 자금 관리</h3>
          <label className="fin-pick">
            <span>해외 법인 로열티율</span>
            <select value={f.royaltyRate} onChange={(e) => s.dispatch({ type: 'royalty', rate: Number(e.target.value) })} aria-label="로열티율">
              {[0, 0.03, 0.05, 0.07, 0.1].map((r) => (
                <option key={r} value={r}>
                  {Math.round(r * 100)}%
                </option>
              ))}
            </select>
          </label>
          <p className="dim">법인이 본사에 내는 레시피 사용료예요. 높이면 세금이 높은 나라의 이익을 본국으로 옮길 수 있지만 5%를 넘으면 세무조사 위험이 커져요.</p>
          <label className="check-inline block">
            <input type="checkbox" checked={f.hedged} onChange={(e) => s.dispatch({ type: 'hedge', on: e.target.checked })} /> 환헤지. 매출의 0.6%를 내고 환율 영향을 없애요
          </label>
          <table className="tbl">
            <tbody>
              {Object.entries(game.fx).map(([r, v]) => (
                <tr key={r}>
                  <td>{REGION_NAMES[r as keyof typeof REGION_NAMES]} 통화</td>
                  <td className={`num ${v < 0.95 ? 'neg' : ''}`}>{Math.round(v * 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
