// What a new plant or laboratory did. Building one used to change numbers somewhere in the books and
// say nothing; now the day it opens says what it does from today, in numbers, and a month later the
// same numbers are read again: the shelves it fills, the freight and tariffs it saves, the research
// points it brings. A laboratory also hands over its first results at once, as a coin on the map.
import { COUNTRIES } from '../data/world';
import { MONTH, SITES } from './constants';
import { regionName, shippingDays, unitCost } from './market';
import { readyFactories } from './production';
import { siteCost } from './ops';
import { addCoin, labMonthly, labsMonthly } from './skills';
import type { GameState, Site, SiteReview } from './types';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const won = (v: number) => (v >= 10000 ? `${(v / 10000).toFixed(1)}조` : `${v >= 100 ? Math.round(v).toLocaleString('ko-KR') : v.toFixed(1).replace(/\.0$/, '')}억`);

/** Freight and tariffs a kilo would cost to bring kimchi to k from the nearest other running plant. */
function shippingPerKg(s: GameState, k: number): number {
  const other = readyFactories(s)
    .filter((x) => x.country !== k)
    .sort((a, b) => shippingDays(a.country, k) - shippingDays(b.country, k))[0];
  if (!other) return 0;
  const u = unitCost(s, other.country, k);
  return u.freight + u.tariff;
}

const fillOf = (s: GameState, k: number) => s.countries[k].fillAvg ?? s.countries[k].fill;

/**
 * Months a plant in market k would take to pay for itself in the freight and duty it saves, at last
 * month's volume (at most what one plant makes); null when there is too little to ship to tell. The
 * difficulty moves this a lot: years on 순한맛, about one on 불맛.
 */
export function plantPayback(s: GameState, k: number): number | null {
  if (k === s.startCountry) return null;
  const perKg = shippingPerKg(s, k);
  const kg = Math.min(s.countries[k].last.kg, SITES.factoryStep * 1000 * MONTH);
  const saving = (perKg * kg) / 1e8;
  if (saving <= 0.01) return null;
  return siteCost(s, 'factory', k) / saving;
}

function opened(s: GameState, site: Site) {
  const k = site.country;
  const c = s.countries[k];
  const name = COUNTRIES[k].name;
  const lines: string[] = [];
  const review: SiteReview = { kind: site.kind, country: k, day: s.day, fill: fillOf(s, k), shipping: 0, rp: 0 };
  if (site.kind === 'factory') {
    const total = readyFactories(s).reduce((sum, x) => sum + x.cap, 0);
    lines.push(`하루 ${site.cap}톤을 더 만들어요. 공장 전체 하루 ${total}톤`);
    const perKg = k === s.startCountry ? 0 : shippingPerKg(s, k);
    if (perKg > 0 && c.mode !== 'none' && c.mode !== 'license') {
      review.shipping = (perKg * c.last.kg) / 1e8;
      lines.push(`${name} 매대는 이제 이 공장에서 먼저 채워요. kg당 운임·관세 ${Math.round(perKg).toLocaleString('ko-KR')}원이 사라져요${review.shipping >= 0.05 ? ` (지난달 기준 월 ${won(review.shipping)})` : ''}`);
    }
    if (c.mode !== 'none' && c.mode !== 'license' && review.fill < 0.97) lines.push(`지금 ${name} 매대 채움 ${pct(review.fill)}. 한 달 뒤에 얼마나 찼는지 알려 드려요`);
    else lines.push('한 달 뒤에 무엇이 달라졌는지 알려 드려요');
  } else {
    const monthly = labMonthly(s, k);
    review.rp = labsMonthly(s) - monthly;
    lines.push(`매달 연구 포인트 +${monthly.toFixed(1)}. 연구소 전체 매달 ${labsMonthly(s).toFixed(1)}`);
    lines.push(`${regionName(k)} 사람들 입맛에 맞춘 김치 점수가 +${Math.round(SITES.labBonus * 100)}%p 올라요`);
    // The first results do not wait for the month to end: a coin drops at the new laboratory.
    const first = Math.max(1, Math.round(monthly));
    addCoin(s, k, first, 'gift');
    lines.push(`첫 연구 성과로 연구 포인트 ${first}개짜리 동전이 떨어졌어요`);
  }
  (s.reviews ??= []).push(review);
  s.feed.push({ t: 'review', kind: site.kind, country: k, title: `${name} ${site.kind === 'lab' ? '연구소 개소' : '공장 가동'}`, lines, good: true });
}

function monthOn(s: GameState, r: SiteReview) {
  const k = r.country;
  const c = s.countries[k];
  const name = COUNTRIES[k].name;
  const lines: string[] = [];
  let good = true;
  if (r.kind === 'factory') {
    const site = s.sites.find((x) => x.kind === 'factory' && x.country === k);
    const now = fillOf(s, k);
    if (c.mode !== 'none' && c.mode !== 'license') {
      lines.push(`${name} 매대 채움 ${pct(r.fill)} → ${pct(now)}`);
      if (now + 0.02 < r.fill) good = false;
    }
    if (r.shipping >= 0.05) lines.push(`운임·관세 월 ${won(r.shipping)}을 아꼈어요`);
    if (site) lines.push(`이번 달 하루 평균 주문 ${(site.flow / 1000).toFixed(1)}톤, 능력 ${site.cap}톤`);
  } else {
    const now = labsMonthly(s);
    lines.push(`연구소에서 오는 연구 포인트 매달 ${r.rp.toFixed(1)} → ${now.toFixed(1)}`);
    lines.push(`${regionName(k)} 김치 점수 +${Math.round(SITES.labBonus * 100)}%p가 매대에 반영됐어요`);
  }
  s.feed.push({ t: 'review', kind: r.kind, country: k, title: `${name} ${r.kind === 'lab' ? '연구소' : '공장'} 한 달 성적`, lines, good });
}

/** Daily: what opened today, and what opened a month ago. */
export function stepReviews(s: GameState) {
  for (const site of s.sites) if (site.readyOn === s.day && s.day > 0) opened(s, site);
  if (!s.reviews?.length) return;
  const due = s.reviews.filter((r) => s.day - r.day >= MONTH);
  if (!due.length) return;
  for (const r of due) monthOn(s, r);
  s.reviews = s.reviews.filter((r) => s.day - r.day < MONTH);
}
