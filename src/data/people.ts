// Who works at and around the company. Every person is invented; the portraits are Codex images of
// people who do not exist (assets-src/faces).
import type { ExecRole, TraitId } from '../sim/types';

export type Origin = 'kr' | 'eu' | 'na' | 'latam' | 'africa' | 'southasia' | 'mena' | 'jp' | 'sea';

export interface Face {
  female: boolean;
  origin: Origin;
  age: number;
}

/** The 36 portraits in reading order: faces1 (0-11), faces2 (12-23), faces3 (24-35). */
export const FACES: Face[] = [
  { female: false, origin: 'kr', age: 55 },
  { female: true, origin: 'kr', age: 42 },
  { female: false, origin: 'kr', age: 38 },
  { female: true, origin: 'kr', age: 62 },
  { female: true, origin: 'kr', age: 48 },
  { female: false, origin: 'kr', age: 64 },
  { female: true, origin: 'kr', age: 38 },
  { female: false, origin: 'kr', age: 46 },
  { female: false, origin: 'kr', age: 52 },
  { female: true, origin: 'kr', age: 55 },
  { female: false, origin: 'kr', age: 60 },
  { female: true, origin: 'kr', age: 44 },
  { female: false, origin: 'kr', age: 36 },
  { female: true, origin: 'kr', age: 56 },
  { female: false, origin: 'eu', age: 62 },
  { female: true, origin: 'na', age: 48 },
  { female: true, origin: 'latam', age: 42 },
  { female: false, origin: 'africa', age: 55 },
  { female: true, origin: 'southasia', age: 45 },
  { female: false, origin: 'jp', age: 38 },
  { female: false, origin: 'mena', age: 52 },
  { female: true, origin: 'kr', age: 60 },
  { female: false, origin: 'kr', age: 63 },
  { female: true, origin: 'sea', age: 36 },
  { female: false, origin: 'kr', age: 72 },
  { female: true, origin: 'kr', age: 64 },
  { female: false, origin: 'kr', age: 50 },
  { female: true, origin: 'kr', age: 74 },
  { female: true, origin: 'kr', age: 50 },
  { female: false, origin: 'kr', age: 66 },
  { female: true, origin: 'kr', age: 66 },
  { female: false, origin: 'kr', age: 63 },
  { female: false, origin: 'eu', age: 70 },
  { female: true, origin: 'eu', age: 58 },
  { female: false, origin: 'africa', age: 60 },
  { female: true, origin: 'southasia', age: 64 },
];

/** Executives come from the first two sheets, directors and investors from the third. */
export const EXEC_FACES = FACES.map((_, i) => i).filter((i) => i < 24);
export const BOARD_FACES = FACES.map((_, i) => i).filter((i) => i >= 24);

export const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍'];
export const MALE = ['민준', '서준', '도윤', '현우', '지훈', '성민', '준호', '동현', '재원', '상훈', '영수', '정호', '태식', '경민', '승우', '병철', '진혁', '종석', '기현', '한결'];
export const FEMALE = ['서연', '지은', '민지', '수진', '혜원', '은영', '지현', '유진', '소영', '미경', '정아', '윤희', '다은', '선영', '혜진', '경희', '수빈', '아름', '주희', '보람'];

export const FOREIGN: Record<Exclude<Origin, 'kr'>, { male: string[]; female: string[] }> = {
  eu: { male: ['루카스 베버', '마르코 로시', '앙리 뒤부아', '얀 페테르센'], female: ['소피 마르탱', '안나 슈미트', '엘레나 비앙키', '잉그리드 닐센'] },
  na: { male: ['데이비드 밀러', '제임스 쿠퍼'], female: ['제니퍼 하트', '사라 콜린스', '에밀리 브룩스'] },
  latam: { male: ['디에고 마르티네스', '안드레스 로하스'], female: ['마리아 곤살레스', '카밀라 로페스'] },
  africa: { male: ['오군 아데예미', '콰메 멘사'], female: ['아마라 오코예'] },
  southasia: { male: ['라훌 메타'], female: ['프리야 샤르마', '아난야 레디'] },
  mena: { male: ['카림 하다드', '오마르 나세르'], female: ['라일라 아지즈'] },
  jp: { male: ['사토 겐타', '다나카 유키'], female: ['스즈키 아야'] },
  sea: { male: ['아리프 위자야'], female: ['응우옌 티 마이', '시티 라흐마', '마리셀 산토스'] },
};

export interface RoleDef {
  name: string;
  short: string;
  icon: string;
  /** What the seat decides, in one line for the hiring screen. */
  desc: string;
  careers: string[];
}

export const ROLES: Record<ExecRole, RoleDef> = {
  global: {
    name: '해외사업본부장',
    short: '해외사업',
    icon: 'globe',
    desc: '정보원 조사 기간과 정확도, 해외 법인의 외국 기업 불이익, 진출 비용이 달라져요.',
    careers: ['종합상사 동남아 법인장 출신', '글로벌 컨설팅사 파트너 출신', '식품회사 해외사업부 상무 출신', '무역협회 해외지부장 출신', '외국계 식품회사 아시아 총괄 출신'],
  },
  sales: {
    name: '영업본부장',
    short: '영업',
    icon: 'supermarket',
    desc: '매장 도달, 판촉비, 입점비가 달라져요.',
    careers: ['대형마트 김치 바이어 출신', '음료회사 영업본부장 출신', '편의점 본사 상품기획 출신', '급식업체 구매팀장 출신', '온라인몰 식품 카테고리장 출신'],
  },
  marketing: {
    name: '마케팅본부장',
    short: '마케팅',
    icon: 'adstar',
    desc: '같은 광고비로 오르는 인지도와 캠페인 효과가 달라져요.',
    careers: ['광고대행사 크리에이티브 디렉터 출신', '화장품 브랜드 마케팅 이사 출신', '방송사 예능 PD 출신', '스포츠 브랜드 아시아 마케팅 출신', 'SNS 콘텐츠 기업 창업자'],
  },
  ops: {
    name: '생산본부장',
    short: '생산',
    icon: 'factorygear',
    desc: '공장 인력 효율, 수요 예측, 식품 사고 위험, 공장 건설비가 달라져요.',
    careers: ['식품 공장장 20년', '자동차 부품사 생산혁신 담당 출신', '제약회사 품질관리 이사 출신', '냉동식품 회사 물류센터장 출신', '김치 공장 2세 경영인'],
  },
  rnd: {
    name: '연구소장',
    short: '연구',
    icon: 'lab',
    desc: '연구 기간과 연구비가 달라져요.',
    careers: ['식품공학 박사, 발효 연구소 출신', '대학 미생물학 교수 출신', '라면회사 제품개발 총괄 출신', '국책 식품연구원 책임연구원 출신', '해외 식품 대기업 연구소 출신'],
  },
  finance: {
    name: '재무책임자',
    short: '재무',
    icon: 'bank',
    desc: '대출 금리, 투자 유치와 상장 가격, 세무 위험, 실적 예상 정확도가 달라져요.',
    careers: ['증권사 IPO 담당 출신', '회계법인 파트너 출신', '은행 기업금융 부장 출신', '사모펀드 투자 담당 출신', '대기업 재무팀장 출신'],
  },
};

export const TRAITS: Record<TraitId, { name: string; desc: string }> = {
  bold: { name: '공격형', desc: '판을 크게 벌려요. 성장 쪽 효과가 크고 실수도 커요.' },
  careful: { name: '신중형', desc: '위험을 줄여요. 사고와 오차가 적고 성장은 조금 느려요.' },
  networker: { name: '인맥형', desc: '거래 조건을 잘 받아 와요. 수수료와 입점비가 줄어요.' },
  analyst: { name: '분석형', desc: '숫자가 정확해요. 예측과 조사 오차가 줄어요.' },
  frugal: { name: '절약형', desc: '맡은 일의 비용을 아껴요.' },
  star: { name: '스타형', desc: '이름값이 있어요. 영입하면 주가가 오르지만 연봉이 비싸요.' },
};

export const INVESTORS = ['한빛나래벤처스', '새벽들인베스트', '아리솔파트너스', '푸른마루캐피탈', '다온성장투자', '누리봄벤처스', '가온길파트너스', '별무리인베스트'];
export const ACTIVISTS = ['스톤브리지 파트너스', '레드우드 밸류', '퀸스게이트 캐피탈', '한결 거버넌스 펀드'];
export const KNIGHTS = ['대양물산', '한마음식품', '우성상사'];
export const OUTSIDE_CAREERS = ['전 공정거래위원회 국장', '경영학과 교수', '공인회계사', '전 식품의약품안전처 과장', '변호사', '전 은행 부행장'];
