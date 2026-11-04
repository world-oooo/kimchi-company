// The named competition. All five are invented. 'home' means the player's own region.
import type { RivalStyle } from '../sim/types';

export interface RivalDef {
  name: string;
  region: string;
  style: RivalStyle;
  /** Starting strength by region. */
  presence: Record<string, number>;
  /** 만 주 */
  shares: number;
  /** 억 of yearly revenue at the start, before kimchi grows. */
  revenue: number;
  /** One line for the competitor page. */
  note: string;
}

export const RIVAL_DEFS: RivalDef[] = [
  { name: '해담식품', region: 'home', style: 'incumbent', presence: { home: 0.02 }, shares: 1400, revenue: 2600, note: '오래된 포장김치 1위예요. 본국 대형마트 매대를 쥐고 있어요.' },
  { name: '그린밸리 푸즈', region: 'northam', style: 'global', presence: { northam: 0.02, latam: 0.008, westeu: 0.004 }, shares: 9000, revenue: 900, note: '북미 식품 그룹이에요. 김치를 새 사업으로 키워요.' },
  { name: '노르딕 퍼멘트', region: 'westeu', style: 'global', presence: { westeu: 0.018, easteu: 0.008 }, shares: 2600, revenue: 500, note: '유럽 발효식품 전문 회사예요. 채식 시장에 강해요.' },
  { name: '오션 델리 그룹', region: 'seasia', style: 'global', presence: { seasia: 0.018, oceania: 0.01, mena: 0.004 }, shares: 3800, revenue: 600, note: '동남아 델리 체인이에요. 오세아니아와 중동까지 매장이 있어요.' },
  { name: '청하식품', region: 'eastasia', style: 'value', presence: { eastasia: 0.014 }, shares: 1100, revenue: 1200, note: '값싼 수입 김치를 식당과 급식에 대요. 가격으로 싸워요.' },
];
