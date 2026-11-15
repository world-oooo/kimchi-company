// Why a company was lost, in a few lines a player can act on next time: what the end looked like in
// numbers (the last months' books, where the money went, which markets bled), and advice that follows
// from those numbers. Pure, so it can be tested and read from the end screen alike.
import { COUNTRIES } from '../data/world';
import { EQUITY, GOAL } from './constants';
import { goalProgress } from './step';
import { founderVote, holderById } from './equity';
import { borrowings } from './finance';
import type { GameState, Ledger } from './types';

export interface Postmortem {
  /** What happened, in numbers. */
  facts: string[];
  /** What to try next time. */
  advice: string[];
}

const COST_NAMES: Partial<Record<keyof Ledger, string>> = {
  material: '원재료',
  factoryPay: '공장 인건비',
  factoryCost: '공장 운영비',
  writeoff: '재고 폐기',
  freight: '운임',
  tariff: '관세',
  marketing: '광고',
  officePay: '본사·법인 인건비',
  rnd: '연구비',
  overhead: '법인 운영비와 기타',
  interest: '이자',
  trade: '매장 판촉비',
};

const eok = (v: number) => (Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${Math.round(v).toLocaleString('ko-KR')}억`);
const pct = (v: number) => `${Math.round(v * 100)}%`;

export function postmortem(s: GameState): Postmortem {
  const facts: string[] = [];
  const advice: string[] = [];
  const end = s.end;
  if (!end || end.won) return { facts, advice };
  const recent = s.finance.ledgers.slice(-6);
  const revenue = recent.reduce((a, l) => a + l.revenue, 0);
  const net = recent.reduce((a, l) => a + l.net, 0);
  const months = recent.length;
  const costs = (Object.keys(COST_NAMES) as (keyof Ledger)[]).map((key) => ({ key, name: COST_NAMES[key]!, v: recent.reduce((a, l) => a + (l[key] as number), 0) })).sort((a, b) => b.v - a.v);
  const losers = s.countries
    .map((c, k) => ({ k, p: c.last.profit }))
    .filter((x) => x.p < -0.05 && x.k !== s.startCountry)
    .sort((a, b) => a.p - b.p)
    .slice(0, 3);

  if (months > 0) facts.push(`마지막 ${months}개월 매출 ${eok(revenue)}, 순이익 ${eok(net)}.`);
  const top = costs.filter((c) => c.v > 0).slice(0, 2);
  if (top.length && revenue > 0) facts.push(`가장 큰 비용은 ${top.map((c) => `${c.name} ${eok(c.v)}(매출의 ${pct(c.v / revenue)})`).join(', ')}.`);
  if (losers.length) facts.push(`지난달 가장 많이 잃은 나라: ${losers.map((x) => `${COUNTRIES[x.k].name} ${eok(x.p)}`).join(', ')}.`);

  switch (end.reason) {
    case 'bankrupt': {
      facts.unshift(`현금이 바닥난 채 신용한도를 넘겨 ${s.finance.brokeDays}일을 버텼어요. 마지막 빚 ${eok(borrowings(s))}.`);
      const marketing = costs.find((c) => c.key === 'marketing')!;
      const interest = costs.find((c) => c.key === 'interest')!;
      const writeoff = costs.find((c) => c.key === 'writeoff')!;
      const building = s.sites.filter((x) => x.readyOn > end.day - 240 && x.country !== s.startCountry).length;
      if (revenue > 0 && marketing.v / revenue > 0.12) advice.push(`광고비가 매출의 ${pct(marketing.v / revenue)}였어요. 고객이 늘지 않는 나라의 광고부터 줄이세요.`);
      if (losers.length) advice.push(`적자 나라(${losers.map((x) => COUNTRIES[x.k].name).join(', ')})는 판매법인을 수입상으로 낮추거나 철수하면 고정비가 줄어요.`);
      if (building) advice.push('공장과 연구소는 현금이 넉넉할 때 지으세요. 짓는 동안에는 돈만 나가요.');
      if (revenue > 0 && interest.v / revenue > 0.04) advice.push('당좌대출 이자가 비싸요. 현금이 마르기 전에 재무실에서 미리 대출을 받아 두세요.');
      if (revenue > 0 && writeoff.v / revenue > 0.03) advice.push('창고에서 상해 버린 김치가 많았어요. 생산본부에서 재고 목표 일수를 줄이세요.');
      advice.push('재무실의 현금 흐름표를 매달 보고, 현금이 줄어드는 달이 이어지면 바로 비용을 줄이세요.');
      break;
    }
    case 'delisted':
      facts.unshift(`자본이 마이너스(자본잠식)인 관리종목으로 ${EQUITY.watchDays}일을 넘겼어요.`);
      advice.push('상장 뒤에는 손실이 쌓이면 자본이 줄어요. 적자 사업을 빨리 정리하고, 큰 인수나 증설은 이익이 날 때 하세요.');
      if (losers.length) advice.push(`적자 나라(${losers.map((x) => COUNTRIES[x.k].name).join(', ')})부터 정리하세요.`);
      break;
    case 'dismissed':
      facts.unshift(`창업자 쪽 의결권이 ${pct(founderVote(s))}로 절반이 안 됐고, 이사회 신임이 ${Math.round(s.equity.confidence)}까지 떨어졌어요.`);
      if (s.equity.rounds.length) facts.push(`투자를 ${s.equity.rounds.length}번 받았어요.`);
      advice.push('의결권이 절반 아래로 내려가면 이사회가 대표를 바꿀 수 있어요. 투자 조건서와 상장 공모에서 지분이 얼마나 줄어드는지 꼭 보세요.');
      advice.push('지분이 줄었다면 실적 약속(가이던스)을 지키고, 자사주를 사서 소각하거나 백기사를 찾아 의결권을 되찾으세요.');
      break;
    case 'deadline': {
      const g = goalProgress(s);
      facts.unshift(`${(GOAL.veryHotDays / 360).toFixed(1)}년 기한에 목표를 연 매출 ${pct(Math.min(1, g.revenue))}, 진출 국가 ${pct(Math.min(1, g.countries))}, 세계 고객 ${pct(Math.min(1, g.customers))}까지 채웠어요.`);
      const lowest = [
        { name: '매출', v: g.revenue, tip: '판매법인과 광고로 큰 시장의 매출을 키우세요' },
        { name: '진출 국가', v: g.countries, tip: '수입상 계약은 보고서 없이도 할 수 있어요. 작은 나라도 빨리 열어 두세요' },
        { name: '고객', v: g.customers, tip: '나라마다 좋아하는 김치를 올리면 고객이 훨씬 빨리 늘어요' },
      ].sort((a, b) => a.v - b.v)[0];
      advice.push(`가장 모자랐던 건 ${lowest.name}이에요. ${lowest.tip}.`);
      advice.push('아주 매운맛은 시간이 적이에요. 첫해부터 정보원을 여러 곳에 보내고, 연구 포인트는 김치 개발과 진출에 먼저 쓰세요.');
      break;
    }
    case 'takeover': {
      const raider = s.equity.raid ? holderById(s, s.equity.raid.holder) : undefined;
      facts.unshift(`${raider ? `${raider.name}이(가) ` : ''}지분을 모아 임시주주총회 표 대결에서 이겼어요. 창업자 쪽 의결권은 ${pct(founderVote(s))}였어요.`);
      advice.push('누군가 우리 주식을 사 모으기 시작하면 주식·IR에서 바로 막으세요. 백기사, 자사주 소각, 기관투자자 설득이 있어요.');
      advice.push('창업자 쪽 의결권이 절반을 넘으면 표 대결에서 지지 않아요.');
      break;
    }
  }
  return { facts, advice };
}
