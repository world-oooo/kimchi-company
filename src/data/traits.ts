import type { TraitDef } from '../sim/types';

const T = (t: Omit<TraitDef, 'tab'>): Omit<TraitDef, 'tab'> => t;

// ---------------------------------------------------------------------------------------------
// 제품: laboratory work, so nothing here is possible before the first laboratory is standing. It is
// paid for up front and only arrives when the bench is done. The left block is the kimchi range,
// growing out of 배추김치. The right block is what foreign shelves ask for.
// ---------------------------------------------------------------------------------------------
const PRODUCTS: TraitDef[] = [
  T({ id: 'p_kkakdugi', product: 'kkakdugi', name: '깍두기 개발', icon: 'radish', cost: 6, rd: 20, parents: [], q: 0, r: 4, fx: {}, desc: '아삭한 무김치예요. 배추김치보다 값이 싸고 오래가요. 무김치 계열의 시작이에요.' }),
  T({ id: 'p_geotjeori', product: 'geotjeori', name: '겉절이 개발', icon: 'salt', cost: 6, rd: 20, parents: [], q: 1, r: 4, fx: {}, desc: '익히지 않아 신맛을 싫어하는 시장에 맞아요. 금방 익어 버려서 먼 나라로 보내기 어려워요.' }),
  T({ id: 'p_baek', product: 'baek', name: '백김치 개발', icon: 'mild', cost: 8, rd: 25, parents: [], q: 2, r: 4, fx: {}, desc: '고춧가루를 뺀 김치예요. 매운 걸 못 먹는 시장의 첫 김치가 돼요. 젓갈이 없어요.' }),
  T({ id: 'p_oisobagi', product: 'oisobagi', name: '오이소박이 개발', icon: 'sample', cost: 8, rd: 25, parents: [], q: 3, r: 4, fx: {}, desc: '오이에 소를 넣은 여름 김치예요. 피클을 먹는 나라에서 낯설어하지 않아요. 오래 못 가요.' }),
  T({ id: 'p_chonggak', product: 'chonggak', name: '총각김치 개발', icon: 'radish', cost: 9, rd: 30, parents: ['p_kkakdugi'], q: 0, r: 3, fx: {}, desc: '통무를 잎째 담가요. 잘 익으면 신맛이 강해져요.' }),
  T({ id: 'p_yeolmu', product: 'yeolmu', name: '열무김치 개발', icon: 'wintercabbage', cost: 9, rd: 30, parents: ['p_kkakdugi', 'p_geotjeori'], q: 1, r: 3, fx: {}, desc: '가볍고 시원해서 더운 나라에 잘 맞아요. 맵지 않고 젓갈이 없어요. 오래 못 가요.' }),
  T({ id: 'p_pa', product: 'pa', name: '파김치 개발', icon: 'chilis', cost: 10, rd: 30, parents: ['p_geotjeori'], q: 2, r: 3, fx: {}, desc: '향이 세고 매콤해요. 매운맛을 좋아하는 시장에서 잘 팔려요.' }),
  T({ id: 'p_dongchimi', product: 'dongchimi', name: '동치미 개발', icon: 'ricebowl', cost: 10, rd: 30, parents: ['p_baek'], q: 3, r: 3, fx: {}, desc: '맵지 않고 시원한 물김치예요. 값싸고 젓갈이 없어요. 국물 때문에 오래 못 가요.' }),
  T({ id: 'p_gat', product: 'gat', name: '갓김치 개발', icon: 'garlic', cost: 12, rd: 40, parents: ['p_yeolmu', 'p_pa'], q: 2, r: 2, fx: {}, desc: '톡 쏘는 맛이 진해요. 겨자잎을 먹는 나라와 신맛에 익숙한 나라에 맞아요.' }),
  T({ id: 'p_bul', product: 'bul', name: '불김치 개발', icon: 'flame', cost: 12, rd: 40, parents: ['p_pa'], q: 3, r: 2, fx: {}, desc: '아주 매운 김치예요. 매운맛에 익숙한 시장에서는 이것만 찾아요.' }),

  T({ id: 'starter', name: '저온 숙성 유산균', icon: 'probiotic', cost: 10, rd: 30, parents: [], q: 4, r: 4, fx: {}, desc: '배 위에서 발효가 멈춰요. 가스도 덜 차서 포장이 터지지 않아요. 모든 김치가 더 멀리 가요.' }),
  T({ id: 'plant', name: '식물성 레시피', icon: 'vegan', cost: 8, rd: 25, parents: [], q: 5, r: 4, fx: {}, desc: '액젓과 새우젓 대신 효모 추출물을 써요. 채식 시장의 불이익이 사라져요.' }),
  T({ id: 'label', name: '표시 규정 대응', icon: 'label', cost: 5, rd: 15, parents: [], q: 6, r: 4, fx: {}, desc: '성분과 영양 표시를 나라마다 맞춰요. 유럽의 불이익이 사라져요.' }),
  T({ id: 'sliced', name: '썰은 김치 소포장', icon: 'vacpack', cost: 6, rd: 15, parents: [], q: 7, r: 4, fx: {}, desc: '포크로 먹기 좋게 썰어 담아요. 서양 시장 적합도가 올라요.' }),
  T({ id: 'p_mukeunji', product: 'mukeunji', name: '묵은지 개발', icon: 'aging', cost: 14, rd: 60, parents: ['starter'], q: 4, r: 3, fx: {}, desc: '오래 익혀 신맛이 강하고 비싸게 팔아요. 이미 익었으니 운송 걱정이 적어요. 개발도 오래 걸려요.' }),
  T({ id: 'ambient', name: '상온 유통 기술', icon: 'hotbox', cost: 16, rd: 45, parents: ['starter'], q: 5, r: 3, fx: { env: { hot: 0.1 } }, desc: '작은 파우치로 1년을 상온에 둬요. 냉장고 없이 어디든 가요.' }),
  T({ id: 'halal', name: '할랄 인증', icon: 'halal', cost: 10, rd: 30, parents: ['plant', 'label'], q: 6, r: 3, fx: {}, desc: '인증이 있어야 무슬림 국가의 큰 매장에 들어가요. 해당 나라의 불이익이 사라져요.' }),
  T({ id: 'lowsalt', name: '저염 레시피', icon: 'lowsalt', cost: 7, rd: 20, parents: ['sliced'], q: 7, r: 3, fx: {}, desc: '건강을 따지는 부유한 나라 적합도가 올라요.' }),
  T({ id: 'p_cup', product: 'cup', name: '컵김치 개발', icon: 'jars', cost: 12, rd: 40, parents: ['ambient'], q: 5, r: 2, fx: {}, desc: '밀봉해서 공장에서 찍어 내요. 값싸고 아주 오래가요. 더운 나라와 소득이 낮은 나라에 맞아요.' }),
  T({ id: 'carrot', name: '양배추·당근 김치', icon: 'radish', cost: 10, rd: 30, parents: ['lowsalt'], q: 7, r: 2, fx: {}, desc: '유럽 입맛에 맞춘 재료예요. 서유럽과 동유럽 적합도가 올라요.' }),
  T({ id: 'coriander', name: '고수 김치', icon: 'chilis', cost: 10, rd: 30, parents: ['lowsalt'], q: 8, r: 2, fx: {}, desc: '고수와 라임을 넣어요. 중남미와 동남아 적합도가 올라요.' }),
  T({ id: 'spread', name: '김치 스프레드', icon: 'sauce', cost: 9, rd: 25, parents: ['carrot', 'coriander'], q: 7, r: 1, fx: { buzz: 2 }, desc: '샌드위치와 버거에 바로 발라요. 서양 시장 적합도가 올라요. 김치를 모르던 사람의 첫 김치가 돼요.' }),
].map((t) => ({ ...t, tab: 'product' as const }));

// ---------------------------------------------------------------------------------------------
// 유통: a three-row pyramid. Bottom row is free to start, the top row bridges two branches.
// ---------------------------------------------------------------------------------------------
const ROUTES: TraitDef[] = [
  T({ id: 'air1', name: '항공 수출 1', icon: 'cargoplane', cost: 9, parents: [], q: 0, r: 2, fx: { buzz: 4, air: 0.25, env: { arid: 0.1, urban: 0.05 } },
    desc: '진공 포장해서 항공 화물칸에 실어요. 건조한 나라와 대도시에 먼저 닿아요.' }),
  T({ id: 'sea1', name: '해상 수출 1', icon: 'containership', cost: 9, parents: [], q: 1, r: 2, fx: { buzz: 4, sea: 0.25, env: { humid: 0.1, rural: 0.05 } },
    desc: '냉장 컨테이너로 바다를 건너요. 습한 나라의 항구 도시에서 잘 팔려요.' }),
  T({ id: 'stall1', name: '전통시장 입점 1', icon: 'stall', cost: 8, parents: [], q: 2, r: 2, fx: { buzz: 4, trend: 0.2, env: { poor: 0.2 } },
    desc: '시장 좌판에 올려요. 소득이 낮은 나라에서 먼저 자리 잡아요.' }),
  T({ id: 'scooter1', name: '오토바이 배달 1', icon: 'scooter', cost: 9, parents: [], q: 3, r: 2, fx: { buzz: 4, trend: 0.2, hop: 0.2, env: { hot: 0.15, poor: 0.1 } },
    desc: '더운 나라 골목까지 배달해요. 가까운 섬나라로 건너가기도 해요.' }),
  T({ id: 'store1', name: '편의점 입점 1', icon: 'store', cost: 10, parents: [], q: 4, r: 2, fx: { buzz: 4, trend: 0.2, sea: 0.1, hop: 0.15, env: { urban: 0.15 } },
    desc: '도시 편의점 냉장고에 들어가요. 도시에서 강해져요.' }),
  T({ id: 'truck1', name: '트럭 납품 1', icon: 'truck', cost: 7, parents: [], q: 5, r: 2, fx: { buzz: 4, trend: 0.2, land: 0.1, env: { rural: 0.2 } },
    desc: '농촌까지 트럭으로 납품해요. 이웃 나라로는 육로로 넘어가요.' }),
  T({ id: 'travel1', name: '여행객 입소문 1', icon: 'suitcase', cost: 12, parents: [], q: 6, r: 2, fx: { buzz: 3, trend: 0.3, land: 0.3, hop: 0.35 },
    desc: '여행 가방 속 김치에는 국경이 없어요. 닫힌 나라로 넘어가는 드문 길이에요.' }),

  T({ id: 'air2', name: '항공 수출 2', icon: 'cargoplane', cost: 14, parents: ['air1'], q: 0, r: 1, fx: { buzz: 7, air: 0.35, env: { arid: 0.2 } },
    desc: '기내식에도 납품해요. 비행기로 나가는 물량이 크게 늘어요.' }),
  T({ id: 'sea2', name: '해상 수출 2', icon: 'containership', cost: 15, parents: ['sea1'], q: 1, r: 1, fx: { buzz: 7, sea: 0.35, env: { humid: 0.2 } },
    desc: '전용 냉장선을 빌려요. 대양을 건너도 맛이 그대로예요.' }),
  T({ id: 'stall2', name: '전통시장 입점 2', icon: 'stall', cost: 13, parents: ['stall1'], q: 2, r: 1, fx: { buzz: 6, trend: 0.2, env: { poor: 0.25 } },
    desc: '소포장으로 싸게 팔아요. 작은 시장까지 빠짐없이 들어가요.' }),
  T({ id: 'scooter2', name: '오토바이 배달 2', icon: 'scooter', cost: 20, parents: ['scooter1'], q: 3, r: 1, fx: { buzz: 8, trend: 0.2, hop: 0.3, env: { hot: 0.25 } },
    desc: '보냉 가방을 달아요. 한낮 더위에도 쉬지 않아요.' }),
  T({ id: 'store2', name: '편의점 입점 2', icon: 'store', cost: 16, parents: ['store1'], q: 4, r: 1, fx: { buzz: 7, sea: 0.15, hop: 0.25, env: { urban: 0.25 } },
    desc: '삼각김밥과 묶어 팔아요. 대도시 야식이 김치로 바뀌어요.' }),
  T({ id: 'truck2', name: '트럭 납품 2', icon: 'truck', cost: 12, parents: ['truck1'], q: 5, r: 1, fx: { buzz: 6, land: 0.2, env: { rural: 0.3 } },
    desc: '마을마다 대리점을 내요. 국경 너머까지 물류망이 이어져요.' }),
  T({ id: 'travel2', name: '여행객 입소문 2', icon: 'suitcase', cost: 18, parents: ['travel1'], q: 6, r: 1, fx: { buzz: 5, trend: 0.3, land: 0.35, hop: 0.5 },
    desc: '여행 후기마다 김치 사진이 올라와요. 세계 곳곳에서 찾기 시작해요.' }),

  T({ id: 'coldchain', name: '글로벌 콜드체인', icon: 'coldbox', cost: 22, parents: ['air2', 'sea2'], q: 1, r: 0, fx: { buzz: 11, air: 0.4, sea: 0.4, env: { arid: 0.2, humid: 0.2 } },
    desc: '창고에서 식탁까지 온도가 끊기지 않아요. 비행기와 배가 전부 우리 물류가 돼요.' }),
  T({ id: 'streetfood', name: '세계 길거리 음식', icon: 'cart', cost: 26, parents: ['stall2', 'scooter2'], q: 3, r: 0, fx: { buzz: 12, trend: 0.3, hop: 0.3, env: { poor: 0.3, hot: 0.2 } },
    desc: '어느 나라 노점에서나 김치전 냄새가 나요. 더운 나라는 막을 방법이 없어요.' }),
  T({ id: 'kculture', name: 'K-컬처 협업', icon: 'micstar', cost: 26, parents: ['store2', 'truck2', 'travel2'], q: 5, r: 0, fx: { buzz: 12, trend: 0.3, land: 0.3, hop: 0.4, env: { rural: 0.3, urban: 0.3 } },
    desc: '드라마와 아이돌이 대신 광고해 줘요. 도시든 농촌이든 사람이 사는 곳이면 돼요.' }),
].map((t) => ({ ...t, tab: 'route' as const }));

// ---------------------------------------------------------------------------------------------
// 맛: a wide honeycomb. Plain recipe work at the bottom, habit-forming products at the top.
// ---------------------------------------------------------------------------------------------
const TASTES: TraitDef[] = [
  T({ id: 'salt', name: '정성 절임', icon: 'salt', cost: 2, parents: [], q: 1, r: 6, fx: { buzz: 1, hype: 1 }, desc: '소금 간을 다시 잡아요. 한입 먹은 사람이 고개를 끄덕여요.' }),
  T({ id: 'chili', name: '고춧가루 배합', icon: 'chili', cost: 4, parents: [], q: 3, r: 6, fx: { buzz: 3, hype: 1, env: { urban: 0.05 } }, desc: '색과 매운맛의 균형을 찾아요. 도시 사람들 사진에 잘 나와요.' }),
  T({ id: 'shrimp', name: '젓갈 감칠맛', icon: 'shrimp', cost: 3, parents: [], q: 5, r: 6, fx: { buzz: 2, hype: 1 }, desc: '새우젓을 넣어요. 왜 맛있는지 설명할 수 없는 맛이 나요.' }),
  T({ id: 'sample', name: '시식 행사', icon: 'sample', cost: 2, parents: [], q: 7, r: 6, fx: { hype: 3 }, desc: '마트마다 이쑤시개를 들고 서요. 눈에 띄는 대신 돈이 더 많이 들어와요.' }),

  T({ id: 'garlic', name: '마늘 듬뿍', icon: 'garlic', cost: 3, parents: ['salt'], q: 0, r: 5, fx: { buzz: 3, hype: 1 }, desc: '한번 먹으면 옆 사람도 알아요. 그래서 소문이 나요.' }),
  T({ id: 'ginger', name: '생강 한 꼬집', icon: 'ginger', cost: 2, parents: ['salt'], q: 1, r: 5, fx: { buzz: 1, hype: 1 }, desc: '뒷맛이 깔끔해져요. 비싸지 않은 개선이에요.' }),
  T({ id: 'chilis', name: '매운맛 단계', icon: 'chilis', cost: 5, parents: ['chili'], q: 2, r: 5, fx: { buzz: 5, hype: 1 }, desc: '순한 맛부터 불맛까지 나눠요. 다들 몇 단계까지 먹나 자랑해요.' }),
  T({ id: 'winter', name: '겨울 김장맛', icon: 'wintercabbage', cost: 4, parents: ['chili'], q: 3, r: 5, fx: { buzz: 3, hype: 2, env: { cold: 0.1 } }, desc: '찬 곳에서 천천히 익혀요. 추운 나라에서 더 잘 팔려요.' }),
  T({ id: 'radish', name: '여름 열무맛', icon: 'radish', cost: 3, parents: ['shrimp'], q: 4, r: 5, fx: { buzz: 2, hype: 1, env: { hot: 0.05 } }, desc: '시원하고 가벼워요. 더운 날 입맛을 살려요.' }),
  T({ id: 'ricepaste', name: '찹쌀풀 숙성', icon: 'ricebowl', cost: 3, parents: ['shrimp'], q: 5, r: 5, fx: { buzz: 2, hype: 2 }, desc: '양념이 잎에 착 붙어요. 겉보기부터 달라져요.' }),
  T({ id: 'gift', name: '프리미엄 선물세트', icon: 'giftbox', cost: 3, parents: ['sample'], q: 6, r: 5, fx: { buzz: 1, hype: 2, env: { rich: 0.1 } }, desc: '항아리 모양 상자에 담아요. 부유한 나라에서 명절 선물이 돼요.' }),
  T({ id: 'adstar', name: '광고 모델 기용', icon: 'adstar', cost: 4, parents: ['sample'], q: 7, r: 5, fx: { hype: 4, research: -0.03 }, desc: '스타가 김치를 들고 웃어요. 경쟁사가 대응 광고에 예산을 빼앗겨요.' }),

  T({ id: 'value', name: '실속형 대용량', icon: 'pricetag', cost: 6, parents: ['garlic'], q: 0, r: 4, fx: { buzz: 6, hype: 4, addict: 1, env: { poor: 0.1 } }, desc: '값은 내리고 양은 늘려요. 소득이 낮은 나라에서 무섭게 팔려요.' }),
  T({ id: 'jars', name: '묶음 행사', icon: 'jars', cost: 8, parents: ['garlic', 'ginger'], q: 1, r: 4, fx: { buzz: 4, hype: 3, addict: 2 }, desc: '한 병 값에 두 병을 줘요. 냉장고에 늘 김치가 있는 집이 생겨요.' }),
  T({ id: 'sauce', name: '김치 국물 소스', icon: 'sauce', cost: 4, parents: ['ginger', 'chilis'], q: 2, r: 4, fx: { buzz: 4, hype: 3 }, desc: '병에 담아 팔아요. 어떤 음식에든 뿌릴 수 있어요.' }),
  T({ id: 'stew', name: '김치찌개 밀키트', icon: 'stew', cost: 7, parents: ['chilis', 'winter'], q: 3, r: 4, fx: { buzz: 5, hype: 4, addict: 2 }, desc: '물만 부으면 돼요. 혼자 사는 사람들의 저녁이 바뀌어요.' }),
  T({ id: 'friedrice', name: '냉동 김치볶음밥', icon: 'friedrice', cost: 7, parents: ['winter', 'radish'], q: 4, r: 4, fx: { buzz: 3, hype: 3, addict: 2, env: { humid: 0.1 } }, desc: '쌀을 먹는 나라마다 냉동고에 들어가요. 습한 나라에서 더 잘 팔려요.' }),
  T({ id: 'sns', name: 'SNS 챌린지', icon: 'phoneheart', cost: 8, parents: ['radish', 'ricepaste'], q: 5, r: 4, fx: { buzz: 10, hype: 4 }, desc: '김치 첫 입 반응을 찍어 올려요. 값에 비해 입소문이 아주 커요.' }),
  T({ id: 'foodtruck', name: '시식 트럭', icon: 'foodtruck', cost: 4, parents: ['ricepaste', 'gift'], q: 6, r: 4, fx: { buzz: 4, hype: 4 }, desc: '축제마다 찾아가요. 냄새가 먼저 도착해요.' }),
  T({ id: 'medal', name: '건강식 인증', icon: 'medal', cost: 5, parents: ['gift', 'adstar'], q: 7, r: 4, fx: { buzz: 2, hype: 2, addict: 2 }, desc: '몸에 좋다는 도장을 받아요. 매일 먹어도 되는 이유가 생겨요.' }),
  T({ id: 'chef', name: '유명 셰프 협업', icon: 'chef', cost: 5, parents: ['adstar'], q: 8, r: 4, fx: { buzz: 1, hype: 7, addict: 3, research: -0.03 }, desc: '고급 식당 메뉴에 올라요. 뉴스에 나오고, 경쟁사는 더 초조해져요.' }),

  T({ id: 'ramen', name: '김치 라면', icon: 'ramen', cost: 18, parents: ['value', 'jars'], q: 0, r: 3, fx: { buzz: 8, hype: 14, addict: 7 }, desc: '세계 어디서나 끓일 수 있어요. 기숙사와 야근 사무실이 먼저 넘어와요.' }),
  T({ id: 'probiotic', name: '유산균 강화', icon: 'probiotic', cost: 12, parents: ['jars', 'sauce'], q: 1, r: 3, fx: { buzz: 2, hype: 6, addict: 4, trend: 1 }, desc: '장에 좋다는 소문이 붙어요. 소비자들이 제멋대로 새 레시피를 만들기 시작해요.' }),
  T({ id: 'subscribe', name: '정기 구독', icon: 'subbox', cost: 13, parents: ['sauce', 'stew'], q: 2, r: 3, fx: { hype: 9, addict: 7 }, desc: '매달 현관 앞에 와요. 해지하는 법은 아무도 찾지 않아요.' }),
  T({ id: 'burger', name: '김치 버거', icon: 'burger', cost: 16, parents: ['stew', 'friedrice'], q: 3, r: 3, fx: { buzz: 6, hype: 7, addict: 6 }, desc: '김치를 모르던 사람들의 첫 김치가 돼요.' }),
  T({ id: 'chips', name: '김치맛 과자', icon: 'chips', cost: 11, parents: ['friedrice', 'sns'], q: 4, r: 3, fx: { buzz: 2, addict: 4 }, desc: '아이들 입맛부터 조용히 길들여요. 화제성을 올리지 않고 단골을 만들어요.' }),
  T({ id: 'lunch', name: '학교 급식 납품', icon: 'tray', cost: 9, parents: ['sns', 'foodtruck'], q: 5, r: 3, fx: { buzz: 1, hype: 5, addict: 3, research: -0.04 }, desc: '매일 먹는 세대가 자라요. 경쟁사 제품은 급식실에 들어오지도 못해요.' }),
  T({ id: 'mukbang', name: '세계 먹방 열풍', icon: 'mukbang', cost: 17, parents: ['foodtruck', 'medal'], q: 6, r: 3, fx: { buzz: 6, hype: 14, research: -0.08 }, desc: '누가 더 맵게 먹나 온 세계가 지켜봐요. 경쟁사 시식단도 김치만 찾아요.' }),
  T({ id: 'fridge', name: '전용 김치냉장고', icon: 'fridge', cost: 10, parents: ['medal', 'chef'], q: 7, r: 3, fx: { buzz: 1, hype: 5, addict: 1, research: -0.06 }, desc: '집에 냉장고가 하나 더 생겨요. 다른 음식이 들어갈 자리는 없어요.' }),

  T({ id: 'banchan', name: '국민 반찬', icon: 'banchan', cost: 20, parents: ['ramen', 'probiotic'], q: 1, r: 2, fx: { buzz: 3, hype: 10, addict: 10 }, desc: '밥상에 없으면 허전해요. 나라마다 어머니들이 담그기 시작해요.' }),
  T({ id: 'daily', name: '매일 한 끼 습관', icon: 'daily', cost: 23, parents: ['subscribe', 'burger'], q: 3, r: 2, fx: { hype: 15, addict: 15 }, desc: '하루라도 안 먹으면 입이 심심해요.' }),
  T({ id: 'park', name: '김치 테마파크', icon: 'park', cost: 26, parents: ['burger', 'chips', 'lunch'], q: 4, r: 2, fx: { buzz: 10, hype: 20, addict: 13 }, desc: '온 가족이 김장을 체험해요. 어린 시절 추억이 김치가 돼요.' }),
  T({ id: 'globemedal', name: '세계 건강식 등재', icon: 'globemedal', cost: 21, parents: ['mukbang', 'fridge'], q: 7, r: 2, fx: { hype: 15, addict: 2, research: -0.1 }, desc: '국제기구가 건강식으로 인정해요. 경쟁사는 무엇을 넘어서야 할지 모르게 돼요.' }),

  T({ id: 'nolife', name: '김치 없인 못 살아', icon: 'heartkimchi', cost: 28, parents: ['daily', 'park'], q: 3, r: 1, fx: { hype: 20, addict: 25 }, desc: '끝을 내는 개량이에요. 세계에 다 퍼진 뒤에 쓰세요.' }),
].map((t) => ({ ...t, tab: 'taste' as const }));

// ---------------------------------------------------------------------------------------------
// 경영: columns of capabilities, the secret recipe and the local research network.
// ---------------------------------------------------------------------------------------------
const BUSINESS: TraitDef[] = [
  T({ id: 'cold1', name: '겨울 물류 1', icon: 'coldroute', cost: 7, parents: [], q: 0, r: 3, fx: { env: { cold: 0.3 } }, desc: '눈길에도 배송이 멈추지 않아요.' }),
  T({ id: 'cold2', name: '겨울 물류 2', icon: 'coldroute', cost: 12, parents: ['cold1'], q: 0, r: 2, fx: { env: { cold: 0.45 } }, desc: '영하에서도 얼지 않게 실어요. 러시아와 캐나다가 열려요.' }),
  T({ id: 'heat1', name: '폭염 물류 1', icon: 'hotbox', cost: 11, parents: [], q: 1, r: 3, fx: { env: { hot: 0.3 } }, desc: '김치가 금방 쉬지 않게 보냉 상자를 써요.' }),
  T({ id: 'heat2', name: '폭염 물류 2', icon: 'hotbox', cost: 22, parents: ['heat1'], q: 1, r: 2, fx: { env: { hot: 0.45 } }, desc: '열대 전체가 시장이 돼요.' }),
  T({ id: 'env', name: '어디서나 같은 맛', icon: 'anywhere', cost: 30, parents: ['cold2', 'heat2'], q: 0, r: 1, fx: { env: { cold: 0.5, hot: 0.5 } }, desc: '기후가 더는 변수가 아니에요.' }),
  T({ id: 'taste1', name: '현지 입맛 연구 1', icon: 'tasting', cost: 11, parents: [], q: 2, r: 3, fx: { env: { rich: 0.25 } }, desc: '까다로운 입맛에 맞춰 조금씩 바꿔요. 부유한 나라가 문을 열어요.' }),
  T({ id: 'taste2', name: '현지 입맛 연구 2', icon: 'tasting', cost: 25, parents: ['taste1'], q: 2, r: 2, fx: { env: { rich: 0.4 } }, desc: '고급 식료품점 맨 앞줄에 놓여요. 선진국 도시가 무너져요.' }),
  T({ id: 'patent1', name: '레시피 특허 1', icon: 'patent', cost: 7, parents: [], q: 3, r: 3, fx: { research: -0.1 }, desc: '따라 하기 어렵게 막아요. 경쟁사 연구가 10% 느려져요.' }),
  T({ id: 'patent2', name: '레시피 특허 2', icon: 'patent', cost: 22, parents: ['patent1'], q: 3, r: 2, fx: { research: -0.2 }, desc: '소송도 함께 걸어요. 경쟁사 연구가 20% 더 느려져요.' }),
  T({ id: 'patent3', name: '레시피 특허 3', icon: 'patent', cost: 30, parents: ['patent2'], q: 3, r: 1, fx: { research: -0.25 }, desc: '경쟁사 법무팀이 연구팀보다 많아져요. 25% 더 느려져요.' }),
  T({ id: 'reshuffle1', name: '레시피 개편 1', icon: 'reshuffle', cost: 17, parents: [], q: 4, r: 3, knock: 0.04, fx: { rivalReq: 0.25 }, desc: '경쟁사가 베끼던 맛이 옛날 맛이 돼요. 필요한 연구량이 늘고 진행도가 조금 깎여요.' }),
  T({ id: 'reshuffle2', name: '레시피 개편 2', icon: 'reshuffle', cost: 21, parents: ['reshuffle1'], q: 4, r: 2, knock: 0.05, fx: { rivalReq: 0.25 }, desc: '또 달라졌어요. 경쟁사는 표적을 다시 찾아야 해요.' }),
  T({ id: 'reshuffle3', name: '레시피 개편 3', icon: 'reshuffle', cost: 25, parents: ['reshuffle2'], q: 4, r: 1, knock: 0.06, fx: { rivalReq: 0.25 }, desc: '대항마가 나오기 직전에 쓰면 가장 아파요.' }),

  T({ id: 'secret1', name: '김장 비법 1', icon: 'hangari', cost: 8, parents: [], q: 5, r: 3, fx: { env: { cold: 0.12, hot: 0.12, rich: 0.08 } }, desc: '오래된 항아리의 비법이에요. 추위, 더위, 입맛 모두에 조금씩 강해져요.' }),
  T({ id: 'secret2', name: '김장 비법 2', icon: 'hangari', cost: 14, parents: ['secret1'], q: 5, r: 2, fx: { env: { cold: 0.15, hot: 0.15, rich: 0.12 } }, desc: '여러 물류와 입맛 연구를 한 번에 사는 셈이에요.' }),
  T({ id: 'secret3', name: '김장 비법 3', icon: 'hangari', cost: 24, parents: ['secret2'], q: 5, r: 1, fx: { env: { cold: 0.2, hot: 0.2, rich: 0.2 } }, desc: '세계 어디서 담가도 고향 맛이 나요.' }),

  // 현지 조사망
  T({ id: 'intel1', name: '현지 조사망 1', icon: 'informant', cost: 8, parents: [], q: 6, r: 3, fx: { informants: 2 }, desc: '정보원을 두 명 더 보낼 수 있어요.' }),
  T({ id: 'intel2', name: '현지 조사망 2', icon: 'informant', cost: 14, parents: ['intel1'], q: 6, r: 2, fx: { informants: 2, reportSpeed: 0.25 }, desc: '현지 유통업자들이 먼저 연락해 와요. 두 명 더 보낼 수 있고 보고가 빨라져요.' }),
  T({ id: 'intel3', name: '현지 조사망 3', icon: 'informant', cost: 20, parents: ['intel2'], q: 6, r: 1, fx: { informants: 3, reportSpeed: 0.25 }, desc: '세 명 더 보낼 수 있고 보고가 더 빨라져요.' }),
].map((t) => ({ ...t, tab: 'biz' as const }));

export const ALL_TRAITS: TraitDef[] = [...PRODUCTS, ...ROUTES, ...TASTES, ...BUSINESS];
export const TRAITS: Record<string, TraitDef> = Object.fromEntries(ALL_TRAITS.map((t) => [t.id, t]));

/** Direct children of each trait, used to stop devolving a parent out from under them. */
export const CHILDREN: Record<string, string[]> = {};
for (const t of ALL_TRAITS) for (const p of t.parents) (CHILDREN[p] ??= []).push(t.id);
