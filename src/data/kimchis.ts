import type { KimchiDef, KimchiId } from '../sim/types';

/** The whole range. The company starts with 배추김치 and develops the rest at its laboratories. */
export const KIMCHIS: KimchiDef[] = [
  { id: 'baechu', name: '배추김치', family: '배추김치', tagline: '가장 흔하고 가장 든든해요', spice: 0.6, sour: 0.5, price: 0.5, jeotgal: true, shelf: 30, material: 1 },
  { id: 'geotjeori', name: '겉절이', family: '겉절이', tagline: '갓 버무려 신맛이 없어요', spice: 0.65, sour: 0.05, price: 0.45, jeotgal: true, shelf: 12, material: 1 },
  { id: 'kkakdugi', name: '깍두기', family: '무김치', tagline: '아삭한 무김치예요', spice: 0.55, sour: 0.45, price: 0.4, jeotgal: true, shelf: 35, material: 0.8 },
  { id: 'chonggak', name: '총각김치', family: '총각김치', tagline: '통째로 씹는 맛이 있어요', spice: 0.6, sour: 0.6, price: 0.5, jeotgal: true, shelf: 30, material: 0.95 },
  { id: 'yeolmu', name: '열무김치', family: '열무김치', tagline: '가볍고 시원한 여름 김치예요', spice: 0.3, sour: 0.35, price: 0.4, jeotgal: false, shelf: 15, cool: true, material: 0.9 },
  { id: 'oisobagi', name: '오이소박이', family: '오이김치', tagline: '피클 먹는 나라에 친숙해요', spice: 0.4, sour: 0.25, price: 0.55, jeotgal: true, shelf: 14, cool: true, material: 1.1 },
  { id: 'pa', name: '파김치', family: '파김치', tagline: '향이 세고 밥도둑이에요', spice: 0.7, sour: 0.45, price: 0.55, jeotgal: true, shelf: 25, material: 1.05 },
  { id: 'gat', name: '갓김치', family: '갓김치', tagline: '톡 쏘는 맛이 진해요', spice: 0.75, sour: 0.65, price: 0.65, jeotgal: true, shelf: 40, material: 1.15 },
  { id: 'baek', name: '백김치', family: '백김치', tagline: '맵지 않아 누구나 먹어요', spice: 0.02, sour: 0.3, price: 0.55, jeotgal: false, shelf: 25, material: 0.95 },
  { id: 'dongchimi', name: '동치미', family: '동치미', tagline: '시원한 국물이 있어요', spice: 0.05, sour: 0.45, price: 0.35, jeotgal: false, shelf: 18, cool: true, material: 0.75 },
  { id: 'mukeunji', name: '묵은지', family: '묵은지', tagline: '시간이 만든 비싼 맛이에요', spice: 0.5, sour: 1, price: 0.85, jeotgal: true, shelf: 90, material: 1.35 },
  { id: 'cup', name: '컵김치', family: '컵김치', tagline: '밀봉해서 아주 오래가요', spice: 0.4, sour: 0.35, price: 0.3, jeotgal: true, shelf: 120, material: 0.9 },
  { id: 'bul', name: '불김치', family: '불김치', tagline: '눈물 나게 매워요', spice: 1, sour: 0.5, price: 0.5, jeotgal: true, shelf: 30, material: 1.05 },
];

export const KIMCHI: Record<KimchiId, KimchiDef> = Object.fromEntries(KIMCHIS.map((d) => [d.id, d])) as Record<KimchiId, KimchiDef>;
export const KIMCHI_INDEX: Record<KimchiId, number> = Object.fromEntries(KIMCHIS.map((d, i) => [d.id, i])) as Record<KimchiId, number>;
