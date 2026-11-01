import { useEffect, useRef } from 'react';
import { josa } from '../data/korean';
import { TRAITS } from '../data/traits';
import { COUNTRIES } from '../data/world';
import { useStore, type Moment } from '../game/store';
import { COMPANY } from '../sim/constants';
import { corpName } from '../sim/market';
import type { GameState, MomentId } from '../sim/types';
import { asset } from './util';

const IMAGE: Partial<Record<MomentId, string>> = { watchlist: 'corp_crisis' };

const COPY: Record<MomentId, (g: GameState, m: Moment, country: string) => { title: string; body: string }> = {
  detect: (g) => ({
    title: '속보: 식품 당국이 주목하기 시작',
    body: `${josa(g.name, '이', '가')} 무섭게 팔린다는 보고가 올라갔어요. 이제부터 나라마다 규제 움직임이 쌓이고, 곧 대기업들이 대항마 개발에 들어가요. 문이 닫히기 전에 더 멀리 가야 해요.`,
  }),
  rival_start: (g) => ({
    title: '속보: 경쟁사 대항마 개발 시작',
    body: `글로벌 식품 대기업들이 ${g.name} 김치를 잡겠다고 손을 잡았어요. 오른쪽 아래 막대가 100%가 되면 대항마가 깔려요. 경영 탭의 레시피 특허와 개편으로 늦출 수 있어요.`,
  }),
  import_ban: (_g, _m, country) => ({
    title: '속보: 첫 수입 금지',
    body: `${josa(country, '이', '가')} 항공 화물 김치를 막았어요. 다른 나라도 곧 따라 할 거예요. 수입이 다 막힌 나라라도 현지에 공장을 지으면 팔 수 있어요.`,
  }),
  conquest: (_g, _m, country) => ({
    title: '속보: 첫 시장 장악',
    body: `${country} 식탁이 김치로 넘어왔어요. 이 나라 식품 대기업은 더는 대항마를 연구하지 않아요. 주가도 함께 올라요.`,
  }),
  rival_launch: (g) => ({
    title: '속보: 경쟁사 대항마 출시',
    body: `값싼 대항마가 세계 매장에 깔리기 시작했어요. ${g.name} 고객이 하나둘 떠나고, 아직 안 먹어 본 사람은 그쪽으로 가요. 레시피를 개편해 시장에서 밀어내거나, 떠나기 전에 단골로 만드세요.`,
  }),
  corp_open: (g, m, country) => ({
    title: `첫 해외 법인: ${corpName(g, m.country!)}`,
    body: `${country}에 현지 법인이 생겼어요. 이 나라 판매가 늘고 규제도 덜 까다로워져요. 현지 증시에 상장돼 주가가 오르내리고, 증권가가 좋음과 위험으로 평가해요. 매달 배당이 들어와요.`,
  }),
  factory_open: (_g, _m, country) => ({
    title: `해외 공장 준공: ${country}`,
    body: `김치는 배 위에서도 계속 익어요. 가까운 공장에서 보내면 운송이 짧아져 신선한 김치가 가고, 그 권역 적합도가 올라요. 수입이 막혀도 이 나라 안에서는 계속 팔 수 있어요.`,
  }),
  new_recipe: (_g, m) => ({
    title: `첫 신제품: ${TRAITS[m.trait!].name.replace(' 개발', '')}`,
    body: '연구소에서 첫 개발이 끝났어요. 이제 시장 보고서에서 이 제품을 골라 보낼 수 있어요. 입맛에 맞는 김치를 보내면 더 빨리 팔리고, 단골도 더 빨리 생기고, 매출도 늘어요.',
  }),
  watchlist: (g) => ({
    title: '속보: 관리종목 지정',
    body: `${g.name} 주가가 ${COMPANY.delistPrice.toLocaleString('ko-KR')}원 아래로 한 달을 머물렀어요. ${COMPANY.watchDays}일 안에 그 위에서 ${COMPANY.recoverDays}일을 버티지 못하면 상장폐지돼요. 배당으로 주주를 달래고, 팔리는 나라를 늘리세요.`,
  }),
};

export function MomentModal({ moment, game }: { moment: Moment; game: GameState }) {
  const s = useStore();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), [moment.id]);
  const country = moment.country !== undefined ? COUNTRIES[moment.country].name : '';
  const { title, body } = COPY[moment.id](game, moment, country);
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="moment-title">
      <div className="moment">
        <img src={asset(`images/moments/${IMAGE[moment.id] ?? moment.id}.webp`)} alt="" />
        <div className="moment-text">
          <h2 id="moment-title">{title}</h2>
          <p>{body}</p>
          <button ref={button} className="moment-ok" onClick={() => s.dismissMoment()}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
