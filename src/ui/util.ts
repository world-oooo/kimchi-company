export { josa, ro } from '../data/korean';

/** People, the way a Korean news anchor would say it. */
export function people(n: number): string {
  const v = Math.max(0, n);
  if (v >= 1e8) {
    const eok = v / 1e8;
    return `${eok >= 100 ? Math.round(eok) : eok.toFixed(1).replace(/\.0$/, '')}억`;
  }
  if (v >= 1e4) return `${Math.round(v / 1e4).toLocaleString('ko-KR')}만`;
  return Math.round(v).toLocaleString('ko-KR');
}

export const percent = (fraction: number, digits = 0) => `${(Math.max(0, Math.min(1, fraction)) * 100).toFixed(digits)}%`;

const START = Date.UTC(2027, 0, 1);
export function dateOf(day: number): string {
  const d = new Date(START + day * 86400000);
  return `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
}

/** Won with a thousands separator: 12,340원 */
export const won = (price: number) => `${Math.round(price).toLocaleString('ko-KR')}원`;

/** An amount given in 억 won: 3.2억, 1.2조 */
export function eok(amount: number): string {
  if (amount < 0) return `-${eok(-amount)}`;
  if (amount >= 10000) return `${(amount / 10000).toFixed(1).replace(/\.0$/, '')}조`;
  if (amount >= 100) return `${Math.round(amount).toLocaleString('ko-KR')}억`;
  return `${amount.toFixed(amount < 10 ? 1 : 0).replace(/\.0$/, '')}억`;
}

export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

const NAMES = ['어머니손맛', '빨간항아리', '배추나라', '한포기식품', '김장상사', '마늘상회', '어쩌다김치', '김치왕', '아삭컴퍼니', '익는중', '세계의반찬', '고춧가루제국'];
export const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
