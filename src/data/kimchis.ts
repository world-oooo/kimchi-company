import type { ComboDef, KimchiDef, KimchiId } from '../sim/types';

/** The whole range. The company starts with 배추김치 and develops the rest at its laboratories. */
export const KIMCHIS: KimchiDef[] = [
  { id: 'baechu', name: '배추김치', tagline: '가장 흔하고 가장 든든해요', spice: 0.6, sour: 0.5, price: 0.5, jeotgal: true, shelf: 30 },
  { id: 'geotjeori', name: '겉절이', tagline: '갓 버무려 신맛이 없어요', spice: 0.65, sour: 0.05, price: 0.45, jeotgal: true, shelf: 12 },
  { id: 'kkakdugi', name: '깍두기', tagline: '아삭한 무김치예요', spice: 0.55, sour: 0.45, price: 0.4, jeotgal: true, shelf: 35 },
  { id: 'chonggak', name: '총각김치', tagline: '통째로 씹는 맛이 있어요', spice: 0.6, sour: 0.6, price: 0.5, jeotgal: true, shelf: 30 },
  { id: 'yeolmu', name: '열무김치', tagline: '가볍고 시원한 여름 김치예요', spice: 0.3, sour: 0.35, price: 0.4, jeotgal: false, shelf: 15, cool: true },
  { id: 'oisobagi', name: '오이소박이', tagline: '피클 먹는 나라에 친숙해요', spice: 0.4, sour: 0.25, price: 0.55, jeotgal: true, shelf: 14, cool: true },
  { id: 'pa', name: '파김치', tagline: '향이 세고 밥도둑이에요', spice: 0.7, sour: 0.45, price: 0.55, jeotgal: true, shelf: 25 },
  { id: 'gat', name: '갓김치', tagline: '톡 쏘는 맛이 진해요', spice: 0.75, sour: 0.65, price: 0.65, jeotgal: true, shelf: 40 },
  { id: 'baek', name: '백김치', tagline: '맵지 않아 누구나 먹어요', spice: 0.02, sour: 0.3, price: 0.55, jeotgal: false, shelf: 25 },
  { id: 'dongchimi', name: '동치미', tagline: '시원한 국물이 있어요', spice: 0.05, sour: 0.45, price: 0.35, jeotgal: false, shelf: 18, cool: true },
  { id: 'mukeunji', name: '묵은지', tagline: '시간이 만든 비싼 맛이에요', spice: 0.5, sour: 1, price: 0.85, jeotgal: true, shelf: 90 },
  { id: 'cup', name: '컵김치', tagline: '밀봉해서 아주 오래가요', spice: 0.4, sour: 0.35, price: 0.3, jeotgal: true, shelf: 120 },
  { id: 'bul', name: '불김치', tagline: '눈물 나게 매워요', spice: 1, sour: 0.5, price: 0.5, jeotgal: true, shelf: 30 },
];

export const KIMCHI: Record<KimchiId, KimchiDef> = Object.fromEntries(KIMCHIS.map((d) => [d.id, d])) as Record<KimchiId, KimchiDef>;

/** Permanent bonuses for holding two improvements at once. Found by playing. */
export const COMBOS: ComboDef[] = [
  { id: 'firemix', name: '불맛 폭풍', desc: '고춧가루 배합과 매운맛 단계가 만나 입소문 +3', needs: ['chili', 'chilis'], fx: { buzz: 3 } },
  { id: 'bulkgarlic', name: '대용량 마늘김치', desc: '마늘 듬뿍과 실속형이 만나 경쟁사가 값을 못 따라와요. 연구 5% 감소', needs: ['garlic', 'value'], fx: { research: -0.05 } },
  { id: 'starsample', name: '스타 시식회', desc: '시식 행사와 광고 모델이 만나 경쟁사 홍보팀이 밤을 새워요. 연구 5% 감소', needs: ['sample', 'adstar'], fx: { research: -0.05 } },
  { id: 'winterrice', name: '겨울 볶음밥', desc: '겨울 김장맛과 김치볶음밥이 만나 중독성 +2', needs: ['winter', 'friedrice'], fx: { addict: 2 } },
  { id: 'chefshow', name: '셰프 먹방', desc: '세계 먹방과 유명 셰프가 만나 경쟁사 필요 연구량 +10%', needs: ['mukbang', 'chef'], fx: { rivalReq: 0.1 } },
  { id: 'everyhome', name: '집집마다 냉장고', desc: '세계 건강식과 김치냉장고가 만나 경쟁사가 시장을 못 찾아요. 연구 10% 감소', needs: ['globemedal', 'fridge'], fx: { research: -0.1 } },
  { id: 'souplan', name: '국물까지 구독', desc: '국물 소스와 정기 구독이 만나 중독성 +4', needs: ['sauce', 'subscribe'], fx: { addict: 4 } },
  { id: 'shrimpchallenge', name: '젓갈 챌린지', desc: '젓갈 감칠맛과 SNS 챌린지가 만나 입소문 +4', needs: ['shrimp', 'sns'], fx: { buzz: 4 } },
];
