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
