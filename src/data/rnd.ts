import type { KimchiId } from '../sim/types';

/** One thing the laboratories can work on. Money goes out up front and the result arrives when the bench is done. */
export interface Project {
  id: string;
  group: 'product' | 'market' | 'tech';
  name: string;
  desc: string;
  icon: string;
  cost: number;
  days: number;
  needs: string[];
  product?: KimchiId;
}

export const PROJECTS: Project[] = [
  { id: 'p_kkakdugi', group: 'product', product: 'kkakdugi', name: '깍두기', icon: 'radish', cost: 9, days: 60, needs: [], desc: '아삭한 무김치예요. 배추김치보다 원료가 싸고 오래가요.' },
  { id: 'p_geotjeori', group: 'product', product: 'geotjeori', name: '겉절이', icon: 'salt', cost: 9, days: 60, needs: [], desc: '익히지 않아 신맛을 싫어하는 시장에 맞아요. 금방 익어서 멀리 못 가요.' },
  { id: 'p_baek', group: 'product', product: 'baek', name: '백김치', icon: 'mild', cost: 12, days: 70, needs: [], desc: '고춧가루를 뺐어요. 매운 걸 못 먹는 시장의 첫 김치가 돼요.' },
  { id: 'p_oisobagi', group: 'product', product: 'oisobagi', name: '오이소박이', icon: 'sample', cost: 12, days: 70, needs: [], desc: '피클을 먹는 나라에서 낯설어하지 않아요. 오래 못 가요.' },
  { id: 'p_chonggak', group: 'product', product: 'chonggak', name: '총각김치', icon: 'radish', cost: 14, days: 80, needs: ['p_kkakdugi'], desc: '통무를 잎째 담가요. 잘 익으면 신맛이 강해져요.' },
  { id: 'p_yeolmu', group: 'product', product: 'yeolmu', name: '열무김치', icon: 'wintercabbage', cost: 14, days: 80, needs: ['p_geotjeori'], desc: '가볍고 시원해서 더운 나라에 맞아요. 젓갈이 없어요.' },
  { id: 'p_pa', group: 'product', product: 'pa', name: '파김치', icon: 'chilis', cost: 15, days: 80, needs: ['p_geotjeori'], desc: '향이 세고 매콤해요.' },
  { id: 'p_dongchimi', group: 'product', product: 'dongchimi', name: '동치미', icon: 'ricebowl', cost: 15, days: 80, needs: ['p_baek'], desc: '맵지 않은 물김치예요. 값이 싸고 국물 때문에 오래 못 가요.' },
  { id: 'p_gat', group: 'product', product: 'gat', name: '갓김치', icon: 'garlic', cost: 20, days: 110, needs: ['p_pa'], desc: '톡 쏘는 맛이 진해요. 겨자잎을 먹는 나라에 맞아요.' },
  { id: 'p_bul', group: 'product', product: 'bul', name: '불김치', icon: 'flame', cost: 20, days: 110, needs: ['p_pa'], desc: '아주 매워요. 매운맛의 나라에서는 이것만 찾아요.' },
  { id: 'p_mukeunji', group: 'product', product: 'mukeunji', name: '묵은지', icon: 'aging', cost: 26, days: 180, needs: ['starter'], desc: '오래 익혀 비싸게 팔아요. 신맛에 익숙한 나라와 부유한 나라에 맞아요.' },
  { id: 'p_cup', group: 'product', product: 'cup', name: '컵김치', icon: 'jars', cost: 22, days: 110, needs: ['ambient'], desc: '밀봉해서 찍어 내요. 값싸고 아주 오래가요.' },

  { id: 'label', group: 'market', name: '표시 규정 대응', icon: 'label', cost: 6, days: 40, needs: [], desc: '성분과 영양 표시를 나라마다 맞춰요. 유럽 매장 진입 제약이 사라져요.' },
  { id: 'plant', group: 'market', name: '식물성 레시피', icon: 'vegan', cost: 10, days: 60, needs: [], desc: '액젓과 새우젓 대신 효모 추출물을 써요. 채식 시장의 감점이 사라져요.' },
  { id: 'halal', group: 'market', name: '할랄 인증', icon: 'halal', cost: 14, days: 80, needs: ['plant', 'label'], desc: '인증이 있어야 무슬림 국가의 큰 매장에 들어가요.' },
  { id: 'sliced', group: 'market', name: '썰은 김치 소포장', icon: 'vacpack', cost: 7, days: 40, needs: [], desc: '포크로 먹기 좋게 썰어 담아요. 서양 시장 점수가 올라요.' },
  { id: 'lowsalt', group: 'market', name: '저염 레시피', icon: 'lowsalt', cost: 9, days: 50, needs: ['sliced'], desc: '건강을 따지는 부유한 나라 점수가 올라요.' },
  { id: 'carrot', group: 'market', name: '양배추·당근 현지 레시피', icon: 'radish', cost: 12, days: 70, needs: ['lowsalt'], desc: '유럽 재료로 담가요. 유럽 점수가 올라요.' },
  { id: 'coriander', group: 'market', name: '고수·라임 현지 레시피', icon: 'chilis', cost: 12, days: 70, needs: ['lowsalt'], desc: '중남미와 동남아 점수가 올라요.' },

  { id: 'starter', group: 'tech', name: '저온 숙성 유산균', icon: 'probiotic', cost: 16, days: 90, needs: [], desc: '배 위에서 발효가 느려지고 가스가 덜 차요. 모든 김치가 더 멀리 가요.' },
  { id: 'coldchain', group: 'tech', name: '콜드체인 관리', icon: 'coldbox', cost: 12, days: 60, needs: [], desc: '창고에서 매장까지 온도를 지켜요. 보관 일수와 운임이 좋아져요.' },
  { id: 'ambient', group: 'tech', name: '상온 유통 기술', icon: 'hotbox', cost: 26, days: 130, needs: ['starter'], desc: '파우치로 1년을 상온에 둬요. 냉장고 없는 시장에도 들어가요.' },
  { id: 'automation', group: 'tech', name: '공장 자동화', icon: 'factorygear', cost: 30, days: 120, needs: [], desc: '절임과 버무림을 기계로 해요. 인건비가 크게 줄어요.' },
  { id: 'haccp', group: 'tech', name: 'HACCP 위생 강화', icon: 'microscope', cost: 10, days: 60, needs: [], desc: '절임배추 세척과 소독을 중요관리점으로 관리해요. 식품 사고가 절반으로 줄어요.' },
  { id: 'cutting', group: 'tech', name: '원료 수율 개선', icon: 'cabbage', cost: 16, days: 70, needs: [], desc: '버리는 잎을 줄여요. 원료비가 줄어요.' },
];

export const PROJECT: Record<string, Project> = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));
