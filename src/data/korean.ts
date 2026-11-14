const NUMBERS = new Intl.NumberFormat('ko-KR');

/**
 * 12,340. One formatter shared by every screen: `toLocaleString('ko-KR')` builds a new one on each
 * call, which costs about thirty times as much in Chrome, and a table can format hundreds of numbers.
 */
export const grouped = (n: number) => NUMBERS.format(n);

const lastJong = (word: string): number => {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return 0;
  return (code - 0xac00) % 28;
};

/** Picks the right particle for a name: josa('식품', '이', '가') is 식품이. */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  return word + (lastJong(word) > 0 ? withFinal : withoutFinal);
}

/** 으로/로, which treats a final ㄹ like no final at all: 미국으로, 브라질로, 인도로. */
export function ro(word: string): string {
  const jong = lastJong(word);
  return word + (jong > 0 && jong !== 8 ? '으로' : '로');
}
