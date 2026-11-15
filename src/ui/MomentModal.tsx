import { grouped, josa } from '../data/korean';
import { useEffect, useRef } from 'react';
import { SKILL } from '../data/skills';
import { COUNTRIES } from '../data/world';
import { useStore, type Moment } from '../game/store';
import { EQUITY } from '../sim/constants';
import { roundName } from '../sim/equity';
import { creditLine } from '../sim/finance';
import type { GameState, MomentId } from '../sim/types';
import { asset, eok, percent, won } from './util';
import { useDialogFocus } from './focus';
import { Terms } from './Terms';

const IMAGE: Record<MomentId, string> = {
  first_export: 'first_export',
  first_branch: 'corp_open',
  factory_open: 'factory_open',
  new_recipe: 'new_recipe',
  cash_short: 'cash_short',
  watchlist: 'crash',
  goal: 'win',
  invested: 'vc',
  listed: 'ipo',
  kospi: 'kospi',
  earnings: 'earnings',
  agm: 'agm',
  union: 'union_talks',
  strike: 'strike',
  warning: 'boardroom',
  raid: 'takeover',
  egm_won: 'egm',
  rival_bought: 'conquest',
  spy_ok: 'detect',
  spy_caught: 'spy_caught',
};

const num = (m: Moment, key: string) => Number(m.data?.[key] ?? 0);

const COPY: Record<MomentId, (g: GameState, m: Moment, country: string) => { title: string; body: string }> = {
  first_export: (_g, _m, country) => ({
    title: `첫 수출: ${country}`,
    body: '수입상이 아시아 식품점에 조금씩 넣어 줘요. 위험이 작은 대신 매장에 거의 닿지 않고 마진도 크게 떼요. 잘 팔리면 판매법인을 세워 직접 팔 때예요.',
  }),
  first_branch: (_g, _m, country) => ({
    title: `첫 해외 법인: ${country}`,
    body: '이제 이 나라 매장, 가격, 광고를 직접 정해요. 현지 직원 급여와 법인 운영비가 매달 나가고, 처음 몇 년은 외국 기업이라 비용이 더 들어요.',
  }),
  factory_open: (_g, _m, country) => ({
    title: `해외 공장 준공: ${country}`,
    body: '관세와 운임이 사라지고 김치가 더 신선하게 가요. 현지 생산직을 새로 뽑았어요. 이웃 나라에도 여기서 보내요.',
  }),
  new_recipe: (_g, m) => ({
    title: `첫 신제품: ${SKILL[m.project!]?.name ?? '새 김치'}`,
    body: '나라 카드의 판매 제품에서 올릴 수 있어요. 정보원 보고서에서 그 나라가 좋아한다고 한 김치를 올리세요.',
  }),
  cash_short: (g) => ({
    title: '현금이 바닥났어요',
    body: `은행이 당좌대출로 메워 주고 있어요. 금리가 높고, 신용한도 ${josa(eok(creditLine(g)), '을', '를')} 넘긴 채 45일이 지나면 부도예요. 재무실에서 돈을 빌리거나 광고와 적자 법인을 줄이세요.`,
  }),
  watchlist: () => ({
    title: '속보: 관리종목 지정',
    body: `자본이 마이너스가 되어 관리종목이 됐어요. ${EQUITY.watchDays}일 안에 자본을 플러스로 돌려놓지 못하면 상장폐지돼요. 유상증자는 막혔으니 이익을 내거나 빚을 줄여야 해요.`,
  }),
  goal: (g) => ({ title: `${g.name}, 세계 1위`, body: '' }),
  invested: (_g, m) => ({
    title: `${roundName(String(m.data?.round ?? 'A'))} 투자 유치`,
    body: `${josa(String(m.data?.investor ?? '투자사'), '이', '가')} ${josa(eok(num(m, 'amount')), '을', '를')} 넣었어요. 투자 뒤 기업가치 ${eok(num(m, 'pre') + num(m, 'amount'))}, 투자사 지분 ${percent(num(m, 'stake'), 1)}. 이사회에 투자사 이사가 들어오고, ${EQUITY.deadlineYears}년 안에 상장하지 못하면 투자금 상환을 요구해요.`,
  }),
  listed: (g, m) => {
    const pop = num(m, 'close') / Math.max(1, num(m, 'offer'));
    return {
      title: `${g.name}, 코스닥 상장`,
      body: `기관 경쟁률 ${grouped(num(m, 'demand'))} 대 1. 공모가 ${won(num(m, 'offer'))}에서 첫날 ${won(num(m, 'close'))}으로 마감했어요 (${pop >= 1 ? '+' : ''}${Math.round((pop - 1) * 100)}%). 공모로 ${josa(eok(num(m, 'raised')), '이', '가')} 들어왔어요. 이제 분기마다 실적을 발표하고, 3월마다 주주총회를 열어요.`,
    };
  },
  kospi: (g) => ({ title: `${g.name}, 코스피로`, body: '대형 우량주 시장에 들어왔어요. 기관과 연기금 돈이 들어오고 주가가 덜 흔들려요.' }),
  earnings: () => ({ title: '실적 발표', body: '' }),
  agm: () => ({ title: '정기 주주총회', body: '' }),
  union: (g) => ({
    title: '노동조합이 생겼어요',
    body: `${COUNTRIES[g.startCountry].name} 공장 직원들이 노조를 만들었어요. 해마다 4월에 임금 협상 서류가 올라와요. 거부하면 파업으로 공장이 설 수 있어요. 임금 수준과 사기는 인사실에서 봐요.`,
  }),
  strike: (_g, m) => ({ title: `파업: ${num(m, 'days')}일 동안 생산 중단`, body: '본국 공장이 멈췄어요. 창고 재고로 버티는 동안 매대가 비면 단골이 떠나요. 다른 나라 공장이 있으면 그쪽에서 보내요.' }),
  warning: (_g, m) =>
    num(m, 'level') >= 2
      ? { title: '이사회의 최후통첩', body: '이사회가 다음 분기까지 실적이 나아지지 않으면 대표를 바꾸겠다고 했어요. 창업자 쪽 의결권이 절반이 넘으면 버틸 수 있어요.' }
      : { title: '이사회가 경고했어요', body: '성장과 이익이 기대에 못 미친대요. 신임이 더 떨어지면 최후통첩이 와요. 이익률을 끌어올리고 사고를 줄이세요.' },
  raid: () => ({ title: '누군가 우리 주식을 사 모아요', body: '대량보유 공시가 떴어요. 결재 서류에서 방어책을 고르세요. 15%를 넘기면 임시주주총회를 열어 이사회를 바꾸려 해요.' }),
  egm_won: (_g, m) => ({ title: '경영권을 지켰어요', body: `임시주주총회 표 대결에서 이겼어요. 우리 쪽 ${percent(num(m, 'management') / (num(m, 'management') + num(m, 'raider')))}. 상대는 지분을 팔고 물러났어요.` }),
  rival_bought: (g, m) => ({ title: `${g.rivals[num(m, 'rival')]?.name ?? '경쟁사'} 인수 완료`, body: `${eok(num(m, 'price'))}에 사들였어요. 그 회사 고객 절반과 공장이 넘어왔고, 시장에서 경쟁자 하나가 사라졌어요.` }),
  spy_ok: (g, m) => ({
    title: `기밀 입수: 연구 포인트 +${num(m, 'points')}`,
    body: `${g.rivals[num(m, 'rival')]?.name ?? '경쟁사'}에 들어간 스파이가 ${num(m, 'deep') ? '핵심 배합표와 공정 자료를' : '신제품 기획서를'} 들고 돌아왔어요. 연구소가 몇 달 걸려 알아낼 것을 한 번에 얻었어요. 상대는 한동안 경계를 높일 거예요.`,
  }),
  spy_caught: (g, m, country) => ({
    title: '산업 스파이가 붙잡혔어요',
    body: `${g.rivals[num(m, 'rival')]?.name ?? '경쟁사'} 보안팀에 걸렸어요. 합의금과 과징금으로 ${josa(eok(num(m, 'fine')), '이', '가')} 나갔고, 신문에 회사 이름이 실려 주가와 이사회 신임이 떨어졌어요.${num(m, 'war') >= 0 && country ? ` 상대가 보복으로 ${country}에서 값을 크게 내렸어요.` : ''}`,
  }),
};

export interface NoteLine {
  title: string;
  sub: string;
  tone: 'good' | 'bad' | 'info';
  icon: string;
}

const NOTE_TONE: Partial<Record<MomentId, 'good' | 'bad'>> = { invested: 'good', kospi: 'good', egm_won: 'good', rival_bought: 'good', spy_ok: 'good', union: 'bad', strike: 'bad', spy_caught: 'bad' };
const NOTE_ICON: Partial<Record<MomentId, string>> = { invested: 'invest', kospi: 'bell', earnings: 'earnings', agm: 'ballot', union: 'fist', strike: 'fist', egm_won: 'king', rival_bought: 'merger', spy_ok: 'magnify', spy_caught: 'warn' };

/** A moment in one line, for the notes beside the map: what happened and the gist, without the card. */
export function momentLine(game: GameState, moment: Moment): NoteLine {
  const country = moment.country !== undefined ? COUNTRIES[moment.country].name : '';
  const copy = COPY[moment.id](game, moment, country);
  const line: NoteLine = { title: copy.title, sub: copy.body.split(/(?<=[.!?])\s/)[0] ?? '', tone: NOTE_TONE[moment.id] ?? 'info', icon: NOTE_ICON[moment.id] ?? 'bell' };
  if (moment.id === 'earnings') {
    const q = game.earnings.quarters.find((x) => x.n === num(moment, 'n'));
    if (q) {
      line.title = `${Math.floor((q.day - 1) / 360) + 2027}년 ${(q.n % 4) + 1}분기 실적 발표`;
      line.sub = `${q.reaction > 0.06 ? '어닝 서프라이즈' : q.reaction < -0.06 ? '어닝 쇼크' : '예상 수준'} · 주가 ${q.reaction >= 0 ? '▲' : '▼'} ${Math.abs(q.reaction * 100).toFixed(1)}%`;
      line.tone = q.reaction > 0.06 ? 'good' : q.reaction < -0.06 ? 'bad' : 'info';
    }
  } else if (moment.id === 'agm' && game.equity.lastAgm) {
    const a = game.equity.lastAgm;
    line.title = `${a.year + 2027}년 정기 주주총회`;
    line.sub = `안건 ${a.items.length}건 중 ${a.items.filter((it) => it.passed).length}건 가결`;
  }
  return line;
}

/** Spy results gathered into one note: how many came back, how many were caught, what they brought. */
export function spyLine(game: GameState, moments: Moment[]): NoteLine {
  if (moments.length === 1) return momentLine(game, moments[0]);
  const ok = moments.filter((m) => m.id === 'spy_ok');
  const caught = moments.length - ok.length;
  const points = ok.reduce((a, m) => a + num(m, 'points'), 0);
  const rivals = [...new Set(moments.map((m) => game.rivals[num(m, 'rival')]?.name).filter(Boolean))].join(' · ');
  return caught
    ? { title: `산업 스파이 ${moments.length}건 · 발각 ${caught}건`, sub: `연구 포인트 +${points} · ${rivals}`, tone: 'bad', icon: 'warn' }
    : { title: `기밀 입수 ${ok.length}건 · 연구 포인트 +${points}`, sub: rivals, tone: 'good', icon: 'magnify' };
}

function Earnings({ game, n }: { game: GameState; n: number }) {
  const q = game.earnings.quarters.find((x) => x.n === n);
  if (!q) return null;
  const row = (label: string, actual: number, cons: number) => {
    const gap = cons !== 0 ? (actual - cons) / Math.abs(cons) : 0;
    return (
      <tr>
        <td>{label}</td>
        <td className="num">{eok(actual)}</td>
        <td className="num dim">{eok(cons)}</td>
        <td className={`num ${gap >= 0 ? 'up' : 'down'}`}>
          {gap >= 0 ? '+' : ''}
          {(gap * 100).toFixed(1)}%
        </td>
      </tr>
    );
  };
  const word = q.reaction > 0.06 ? '어닝 서프라이즈' : q.reaction < -0.06 ? '어닝 쇼크' : '예상 수준';
  return (
    <>
      <table className="tbl moment-tbl">
        <thead>
          <tr>
            <th />
            <th className="num">실제</th>
            <th className="num">컨센서스</th>
            <th className="num">차이</th>
          </tr>
        </thead>
        <tbody>
          {row('매출', q.revenue, q.consRev)}
          {row('영업이익', q.op, q.consOp)}
        </tbody>
      </table>
      <p className={`moment-move ${q.reaction >= 0 ? 'up' : 'down'}`}>
        {word}. 주가 {q.reaction >= 0 ? '▲' : '▼'} {Math.abs(q.reaction * 100).toFixed(1)}% · {won(game.equity.price)}
      </p>
    </>
  );
}

function Agm({ game }: { game: GameState }) {
  const a = game.equity.lastAgm;
  if (!a) return null;
  return (
    <>
      <ul className="agm-items">
        {a.items.map((it) => (
          <li key={it.title} className={it.passed ? 'pass' : 'fail'}>
            <b>{it.passed ? '가결' : '부결'}</b>
            <span>
              {it.title}
              <small>{it.note}</small>
            </span>
            <em>찬성 {percent(it.yes)}</em>
          </li>
        ))}
      </ul>
      <p className="dim">일반 주주 참석률 {percent(a.turnout)}. 표는 지분대로 셌어요.</p>
    </>
  );
}

export function MomentModal({ moment, game }: { moment: Moment; game: GameState }) {
  const s = useStore();
  const button = useRef<HTMLButtonElement>(null);
  const box = useDialogFocus<HTMLDivElement>();
  useEffect(() => {
    button.current?.focus();
  }, [moment]);
  const country = moment.country !== undefined ? COUNTRIES[moment.country].name : '';
  const { title, body } = COPY[moment.id](game, moment, country);
  const q = moment.id === 'earnings' ? game.earnings.quarters.find((x) => x.n === num(moment, 'n')) : undefined;
  const heading = q ? `${Math.floor((q.day - 1) / 360) + 2027}년 ${(q.n % 4) + 1}분기 실적 발표` : moment.id === 'agm' && game.equity.lastAgm ? `${game.equity.lastAgm.year + 2027}년 정기 주주총회` : title;
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="moment-title" ref={box} tabIndex={-1}>
      <div className="moment">
        <img src={asset(`images/moments/${IMAGE[moment.id]}.webp`)} alt="" />
        <div className="moment-text">
          <h2 id="moment-title">{heading}</h2>
          {body && (
            <p>
              <Terms text={body} />
            </p>
          )}
          {moment.id === 'earnings' && <Earnings game={game} n={num(moment, 'n')} />}
          {moment.id === 'agm' && <Agm game={game} />}
          <button ref={button} className="moment-ok" onClick={() => s.dismissCard()}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
