// The skill tree: everything the company can learn, bought with research points. Six branches grow out
// of the cabbage kimchi in the middle. A skill opens once everything it needs is learnt.
import type { KimchiId } from '../sim/types';

export type BranchId = 'kimchi' | 'tech' | 'hq' | 'rival' | 'star' | 'local';

export interface Branch {
  id: BranchId;
  name: string;
  /** One line under the name on the tree. */
  line: string;
  icon: string;
  color: string;
  /** Clock angle of the middle of its sector, in degrees. 0 is straight up. */
  angle: number;
}

export const BRANCHES: Branch[] = [
  { id: 'kimchi', name: '김치', line: '새 김치를 담가요', icon: 'cabbage', color: '#ff4d5a', angle: 0 },
  { id: 'tech', name: '공정·물류', line: '더 멀리, 더 싸게', icon: 'factorygear', color: '#3ec9f0', angle: 78.75 },
  { id: 'hq', name: '경영', line: '조사와 연구의 힘', icon: 'orgchart', color: '#f6b23c', angle: 135 },
  { id: 'rival', name: '경쟁·첩보', line: '경쟁사를 읽고 흔들어요', icon: 'pricewar', color: '#a98bff', angle: 180 },
  { id: 'star', name: '스타 마케팅', line: '유명인과 계약해요', icon: 'micstar', color: '#ff74b4', angle: 225 },
  { id: 'local', name: '현지화', line: '나라마다 입맛에 맞춰요', icon: 'tasting', color: '#7fdc7a', angle: 281.25 },
];

export const BRANCH: Record<BranchId, Branch> = Object.fromEntries(BRANCHES.map((b) => [b.id, b])) as Record<BranchId, Branch>;

export interface Skill {
  id: string;
  branch: BranchId;
  name: string;
  /** A few syllables for the label on the tree, where the full name would not fit. */
  short?: string;
  icon: string;
  /** Research points. */
  cost: number;
  /** A signing fee in 억, for a celebrity contract. */
  fee?: number;
  needs: string[];
  /** Where it sits: rings out from the middle (1..4) and clock angle in degrees. */
  ring: number;
  angle: number;
  desc: string;
  /** What changes, one line each. */
  effects: string[];
  product?: KimchiId;
  /** The crown of its branch. */
  capstone?: boolean;
}

type Row = Omit<Skill, 'branch'>;
const branch = (id: BranchId, rows: Row[]): Skill[] => rows.map((r) => ({ ...r, branch: id }));

const KIMCHI = branch('kimchi', [
  { id: 'p_baek', product: 'baek', name: '백김치', icon: 'mild', cost: 10, needs: [], ring: 1, angle: -33.75, desc: '고춧가루를 뺐어요. 매운 걸 못 먹는 시장의 첫 김치가 돼요.', effects: ['새 김치: 백김치', '맵지 않고 젓갈이 없어요'] },
  { id: 'p_oisobagi', product: 'oisobagi', name: '오이소박이', icon: 'sample', cost: 10, needs: [], ring: 1, angle: -11.25, desc: '피클을 먹는 나라에서 낯설어하지 않아요. 오래 못 가요.', effects: ['새 김치: 오이소박이', '더운 나라에서 더 잘 팔려요'] },
  { id: 'p_geotjeori', product: 'geotjeori', name: '겉절이', icon: 'salt', cost: 8, needs: [], ring: 1, angle: 11.25, desc: '익히지 않아 신맛을 싫어하는 시장에 맞아요. 금방 익어서 멀리 못 가요.', effects: ['새 김치: 겉절이', '신맛이 없어요'] },
  { id: 'p_kkakdugi', product: 'kkakdugi', name: '깍두기', icon: 'radish', cost: 8, needs: [], ring: 1, angle: 33.75, desc: '아삭한 무김치예요. 배추김치보다 원료가 싸고 오래가요.', effects: ['새 김치: 깍두기', '원료비가 20% 싸요'] },
  { id: 'p_dongchimi', product: 'dongchimi', name: '동치미', icon: 'ricebowl', cost: 14, needs: ['p_baek'], ring: 2, angle: -33.75, desc: '맵지 않은 물김치예요. 값이 싸고 국물 때문에 오래 못 가요.', effects: ['새 김치: 동치미', '더운 나라에서 더 잘 팔려요'] },
  { id: 'p_yeolmu', product: 'yeolmu', name: '열무김치', icon: 'wintercabbage', cost: 14, needs: ['p_oisobagi'], ring: 2, angle: -11.25, desc: '가볍고 시원해서 더운 나라에 맞아요. 젓갈이 없어요.', effects: ['새 김치: 열무김치', '채식 시장에서도 감점이 없어요'] },
  { id: 'p_pa', product: 'pa', name: '파김치', icon: 'chilis', cost: 15, needs: ['p_geotjeori'], ring: 2, angle: 11.25, desc: '향이 세고 매콤해요.', effects: ['새 김치: 파김치'] },
  { id: 'p_chonggak', product: 'chonggak', name: '총각김치', icon: 'radish', cost: 14, needs: ['p_kkakdugi'], ring: 2, angle: 30, desc: '통무를 잎째 담가요. 잘 익으면 신맛이 강해져요.', effects: ['새 김치: 총각김치'] },
  { id: 'p_mukeunji', product: 'mukeunji', name: '묵은지', icon: 'aging', cost: 26, needs: ['starter'], ring: 2, angle: 44, desc: '오래 익혀 비싸게 팔아요. 신맛에 익숙한 나라와 부유한 나라에 맞아요.', effects: ['새 김치: 묵은지', '비싸게 팔리고 90일을 가요'] },
  { id: 'p_gat', product: 'gat', name: '갓김치', icon: 'garlic', cost: 22, needs: ['p_pa'], ring: 3, angle: 3, desc: '톡 쏘는 맛이 진해요. 겨자잎을 먹는 나라에 맞아요.', effects: ['새 김치: 갓김치'] },
  { id: 'p_bul', product: 'bul', name: '불김치', icon: 'flame', cost: 22, needs: ['p_pa'], ring: 3, angle: 18, desc: '아주 매워요. 매운맛의 나라에서는 이것만 찾아요.', effects: ['새 김치: 불김치'] },
  { id: 'p_cup', product: 'cup', name: '컵김치', icon: 'jars', cost: 24, needs: ['ambient'], ring: 3, angle: 50, desc: '밀봉해서 찍어 내요. 값싸고 아주 오래가요.', effects: ['새 김치: 컵김치', '120일을 가요'] },
  { id: 'k_master', name: '세계 김치 도감', short: '김치 도감', icon: 'hangari', cost: 45, needs: ['p_gat', 'p_bul'], ring: 4, angle: 10.5, capstone: true, desc: '나라마다 다른 김치를 한 매대에 올려요. 고를 것이 많을수록 더 사랑받아요.', effects: ['여러 김치를 진열할 때 취향 보너스 2배', '제품 진열비 절반'] },
]);

const TECH = branch('tech', [
  { id: 'starter', name: '저온 숙성 유산균', short: '저온 유산균', icon: 'probiotic', cost: 12, needs: [], ring: 1, angle: 56.25, desc: '배 위에서 발효가 느려지고 가스가 덜 차요. 모든 김치가 더 멀리 가요.', effects: ['모든 김치의 보관 일수 +60%', '묵은지를 개발할 수 있어요'] },
  { id: 'coldchain', name: '콜드체인 관리', short: '콜드체인', icon: 'coldbox', cost: 10, needs: [], ring: 1, angle: 78.75, desc: '창고에서 매장까지 온도를 지켜요.', effects: ['보관 일수 +25%', '냉장 운임 -10%'] },
  { id: 'haccp', name: 'HACCP 위생 강화', short: 'HACCP', icon: 'microscope', cost: 9, needs: [], ring: 1, angle: 101.25, desc: '절임배추 세척과 소독을 중요관리점으로 관리해요.', effects: ['식품 사고 위험 절반'] },
  { id: 'ambient', name: '상온 유통 기술', short: '상온 유통', icon: 'hotbox', cost: 24, needs: ['starter'], ring: 2, angle: 60, desc: '파우치로 1년을 상온에 둬요. 냉장고 없는 시장에도 들어가요.', effects: ['보관 일수 2.5배', '소득이 낮은 나라의 매장 도달 +20%', '컵김치를 개발할 수 있어요'] },
  { id: 'fresh', name: '신선 물류망', short: '신선 물류', icon: 'coldroute', cost: 16, needs: ['coldchain'], ring: 2, angle: 76, desc: '항구마다 냉장 창고를 잡고 배편을 묶어요.', effects: ['운송 일수 -20%', '냉장 운임 추가 -12%'] },
  { id: 'cutting', name: '원료 수율 개선', short: '수율 개선', icon: 'cabbage', cost: 14, needs: ['haccp'], ring: 2, angle: 91, desc: '버리는 잎을 줄여요.', effects: ['원료비 -12%'] },
  { id: 'automation', name: '공장 자동화', short: '자동화', icon: 'factorygear', cost: 22, needs: ['haccp'], ring: 2, angle: 106, desc: '절임과 버무림을 기계로 해요.', effects: ['공장 인력 -40%'] },
  { id: 'smart', name: '스마트 공장', short: '스마트 공장', icon: 'forecast', cost: 34, needs: ['cutting', 'automation'], ring: 3, angle: 98.5, capstone: true, desc: '설계를 표준화해서 어느 나라에나 같은 공장을 빨리 지어요.', effects: ['공장 건설·증설 기간 -30%', '공장 건설비 -10%'] },
]);

const HQ = branch('hq', [
  { id: 'scouts', name: '조사팀 확충', short: '조사팀', icon: 'informant', cost: 8, needs: [], ring: 1, angle: 123.75, desc: '해외 조사 인력을 더 뽑아요.', effects: ['정보원 +1명', '조사 기간 -20%'] },
  { id: 'insight', name: '고객 데이터 분석', short: '데이터 분석', icon: 'magnify', cost: 10, needs: [], ring: 1, angle: 146.25, desc: '매장에서 올라오는 판매 자료를 연구에 써요.', effects: ['동전에서 얻는 연구 포인트 +25%'] },
  { id: 'analysts', name: '현지 분석가', short: '현지 분석가', icon: 'survey', cost: 16, needs: ['scouts'], ring: 2, angle: 121, desc: '나라마다 현지 분석가를 둬요. 보고서가 훨씬 정확해져요.', effects: ['정보원 +1명', '보고서 오차 -40%'] },
  { id: 'labnet', name: '연구소 네트워크', short: '연구소망', icon: 'lab', cost: 18, needs: ['insight'], ring: 2, angle: 137, desc: '연구소끼리 자료를 나눠요.', effects: ['연구소가 만드는 연구 포인트 +60%'] },
  { id: 'autoharvest', name: '자동 수확', short: '자동 수확', icon: 'coins', cost: 20, needs: ['insight'], ring: 2, angle: 152, desc: '지도에 뜬 동전을 영업팀이 알아서 거둬 와요.', effects: ['동전을 누르지 않아도 연구 포인트가 들어와요'] },
  { id: 'holding', name: '글로벌 지주사', short: '지주사', icon: 'hq', cost: 36, needs: ['analysts', 'labnet'], ring: 3, angle: 130, capstone: true, desc: '본사와 법인의 공통 업무를 한데 모아요.', effects: ['본사·해외 법인 운영비 -15%', '지역본부 설치비 절반'] },
]);

const RIVAL = branch('rival', [
  { id: 'watch', name: '경쟁사 분석팀', short: '경쟁사 분석', icon: 'inspect', cost: 9, needs: [], ring: 1, angle: 168.75, desc: '경쟁사의 신제품과 가격을 매주 들여다봐요.', effects: ['경쟁사가 우리를 쫓아오는 속도 -25%', '가격 전쟁 피해 절반', '경쟁사 공세를 14일 더 일찍 알아요'] },
  { id: 'patent', name: '레시피 특허', short: '레시피 특허', icon: 'patent', cost: 12, needs: [], ring: 1, angle: 191.25, desc: '따라 하기 어렵게 막아요.', effects: ['모든 경쟁사의 성장 -15%', '미투 제품 피해 절반'] },
  { id: 'spy', name: '산업 스파이', short: '산업 스파이', icon: 'briefcase', cost: 16, needs: ['watch'], ring: 2, angle: 166, desc: '경쟁사에 사람을 심어 기밀을 빼 와요. 걸리면 벌금과 망신이 따라와요.', effects: ['경쟁사 동향에서 스파이를 보낼 수 있어요', '성공하면 연구 포인트를 크게 얻어요'] },
  { id: 'security', name: '방첩·보안팀', short: '방첩·보안', icon: 'shield', cost: 16, needs: ['watch'], ring: 2, angle: 181, desc: '우리 기밀을 지키고, 우리 스파이의 뒤를 봐줘요.', effects: ['스파이 성공률 +10%p', '임원을 빼 가려는 시도 -60%', '기밀 유출 사고를 막아요'] },
  { id: 'headhunt', name: '인재 스카우트', short: '인재 스카우트', icon: 'headhunt', cost: 14, needs: ['patent'], ring: 2, angle: 196, desc: '경쟁사의 좋은 사람을 먼저 알아봐요.', effects: ['임원 후보의 능력이 올라요', '헤드헌터 비용과 영입 수수료 절반'] },
  { id: 'double', name: '이중 스파이', short: '이중 스파이', icon: 'handshake', cost: 30, needs: ['spy'], ring: 3, angle: 168, desc: '경쟁사 보안팀 안에 우리 편을 둬요.', effects: ['스파이 성공률 +12%p', '빼 오는 연구 포인트 +50%', '스파이를 동시에 2명 보내요'] },
  { id: 'raider', name: '적대적 M&A팀', short: 'M&A팀', icon: 'merger', cost: 34, needs: ['security', 'headhunt'], ring: 3, angle: 189, capstone: true, desc: '경쟁사 주주를 먼저 만나요. 웃돈을 덜 얹어도 팔아요.', effects: ['경쟁사 인수 웃돈 30% → 12%', '현지 업체 인수가 -10%'] },
]);

const STAR = branch('star', [
  { id: 'creator', name: '먹방 크리에이터 계약', short: '먹방 계약', icon: 'mukbang', cost: 10, fee: 6, needs: [], ring: 1, angle: 213.75, desc: '구독자 2천만 명의 먹방 크리에이터가 매주 우리 김치를 먹어요.', effects: ['진출한 모든 나라 인지도 +3%p', '광고 효율 +10%', 'SNS 먹방 챌린지 효과 +50%'] },
  { id: 'chef', name: '스타 셰프 협업', short: '셰프 협업', icon: 'chef', cost: 12, fee: 10, needs: [], ring: 1, angle: 236.25, desc: '세계적인 셰프의 식당 메뉴에 우리 김치가 올라가요.', effects: ['서유럽·북미·오세아니아 취향 점수 +3%p', '프리미엄 가격이 덜 부담스러워져요'] },
  { id: 'idol', name: 'K-팝 아이돌 광고 모델', short: '아이돌 모델', icon: 'micstar', cost: 20, fee: 25, needs: ['creator'], ring: 2, angle: 210, desc: '월드 투어를 도는 아이돌 그룹이 광고 모델이 돼요.', effects: ['동아시아·동남아·중남미 인지도 +8%p', '그 권역의 입소문 +15%'] },
  { id: 'actor', name: '한류 배우 드라마 PPL', short: '드라마 PPL', icon: 'adstar', cost: 18, fee: 20, needs: ['creator'], ring: 2, angle: 224, desc: '드라마 주인공이 밥상에서 우리 김치를 집어요.', effects: ['중동·남아시아·동유럽·동남아 인지도 +8%p', 'K-드라마 간접광고 효과 +50%'] },
  { id: 'athlete', name: '스포츠 스타 후원', short: '스포츠 후원', icon: 'globemedal', cost: 22, fee: 30, needs: ['chef'], ring: 2, angle: 239, desc: '세계 대회 시상대에 서는 선수의 유니폼에 로고가 붙어요.', effects: ['인지도가 식는 속도 -40%', '세계 스포츠 후원 효과 +50%'] },
  { id: 'ambassador', name: '월드스타 글로벌 앰배서더', short: '월드스타', icon: 'medal', cost: 40, fee: 80, needs: ['idol', 'actor'], ring: 3, angle: 222, capstone: true, desc: '누구나 아는 얼굴이 김치의 얼굴이 돼요.', effects: ['전 세계 인지도 +10%p', '전 세계 입소문 +10%', '광고 효율 +20%'] },
]);

const LOCAL = branch('local', [
  { id: 'sliced', name: '썰은 김치 소포장', short: '소포장', icon: 'vacpack', cost: 7, needs: [], ring: 1, angle: 258.75, desc: '포크로 먹기 좋게 썰어 담아요.', effects: ['서유럽·북미·오세아니아 취향 점수 +6%p'] },
  { id: 'label', name: '표시 규정 대응', short: '표시 규정', icon: 'label', cost: 6, needs: [], ring: 1, angle: 281.25, desc: '성분과 영양 표시를 나라마다 맞춰요.', effects: ['유럽 매장 진입 제약이 사라져요'] },
  { id: 'plant', name: '식물성 레시피', short: '식물성', icon: 'vegan', cost: 9, needs: [], ring: 1, angle: 303.75, desc: '액젓과 새우젓 대신 효모 추출물을 써요.', effects: ['채식 시장에서 젓갈 김치의 감점이 사라져요'] },
  { id: 'lowsalt', name: '저염 레시피', short: '저염', icon: 'lowsalt', cost: 12, needs: ['sliced'], ring: 2, angle: 258.75, desc: '건강을 따지는 부유한 나라에 맞춰요.', effects: ['부유한 나라 취향 점수 +4%p'] },
  { id: 'halal', name: '할랄 인증', short: '할랄 인증', icon: 'halal', cost: 18, needs: ['label', 'plant'], ring: 2, angle: 292.5, desc: '인증이 있어야 무슬림 국가의 큰 매장에 들어가요.', effects: ['무슬림 국가 매장 도달 제약이 사라져요'] },
  { id: 'coriander', name: '고수·라임 현지 레시피', short: '고수·라임', icon: 'chilis', cost: 16, needs: ['lowsalt'], ring: 3, angle: 250, desc: '고수와 라임을 넣어요.', effects: ['중남미·동남아 취향 점수 +8%p'] },
  { id: 'carrot', name: '양배추·당근 현지 레시피', short: '양배추·당근', icon: 'radish', cost: 16, needs: ['lowsalt'], ring: 3, angle: 265, desc: '유럽 재료로 담가요.', effects: ['서유럽·동유럽 취향 점수 +8%p'] },
  { id: 'glocal', name: '세계인의 입맛', short: '세계인의 입맛', icon: 'globe', cost: 32, needs: ['halal', 'lowsalt'], ring: 3, angle: 282, capstone: true, desc: '어느 나라 밥상에 올려도 어색하지 않은 맛을 찾았어요.', effects: ['모든 나라 취향 점수 +3%p'] },
]);

export const SKILLS: Skill[] = [...KIMCHI, ...TECH, ...HQ, ...RIVAL, ...STAR, ...LOCAL];
export const SKILL: Record<string, Skill> = Object.fromEntries(SKILLS.map((x) => [x.id, x]));

/** What grows out of each skill, for drawing the branches and for knowing what a purchase opens. */
export const CHILDREN: Record<string, string[]> = {};
for (const x of SKILLS) for (const n of x.needs) (CHILDREN[n] ??= []).push(x.id);
