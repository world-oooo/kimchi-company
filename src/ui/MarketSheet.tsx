import { memo, useState } from 'react';
import { KIMCHI, KIMCHIS } from '../data/kimchis';
import { tariffOf } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { useStore } from '../game/store';
import { engine } from '../render/engine';
import { AD, CHANNEL_FIT, CHANNEL_IDS, CHANNELS, DIFFICULTY, ENTRY, INFORMANT, PRICE, SITES } from '../sim/constants';
import { channelReach, freshness, hasFactory, hasProduct, importerMargin, mainChannel, MARKETS, nearestFactory, netPrice, priceFit, pricePressure, regionName, shareOf, shelfPrice, tasteScore, tradeRate, unitCost } from '../sim/market';
import { acquireCost, believedPref, branchMonthly, buildDays, canAcquire, canBuild, canChannel, canEnter, canExpand, canRegionalHq, canSendInformant, channelFee, expandCost, expandStep, informantIn, knowsMarket, lineupFee, lineupSwap, MODE_NAME, MODE_RANK, regionalHqCost, regionDealBlock, regionDealCost, regionDealCountries, reportDays, reportHeadline, setupCost, siteCost } from '../sim/ops';
import { salesPay, salesStaff } from '../sim/people';
import { labMonthly } from '../sim/skills';
import { FEATURE, isOpen } from '../sim/unlock';
import { openShortages } from '../sim/supply';
import { plantPayback } from '../sim/reviews';
import type { EntryMode, GameState, KimchiId, ResearchLevel, Tier } from '../sim/types';
import { Icon } from './Icon';
import { SupplyBox } from './Supply';
import { asset, eok, people, percent } from './util';
import { grouped } from '../data/korean';

const MODES: { mode: EntryMode; icon: string; note: string }[] = [
  { mode: 'importer', icon: 'handshake', note: `수입상이 팔아요. 매장 ${Math.round(ENTRY.coverage.importer * 100)}%만 닿고 마진 ${Math.round(PRICE.importerMargin * 100)}%를 떼요. 조사 없이도 돼요.` },
  { mode: 'license', icon: 'contract', note: `현지 업체가 만들고 팔아요. 공장이 필요 없고 로열티 ${Math.round(PRICE.licensedRoyalty * 100)}%만 받아요.` },
  { mode: 'jv', icon: 'jv', note: '현지 파트너와 나눠요. 비용과 외국 기업 불이익이 줄지만 이익의 절반을 줘요.' },
  { mode: 'branch', icon: 'corp', note: '직접 팔아요. 매장, 가격, 광고를 정하고 공장도 지어요. 고정비가 나가요.' },
];

/** How far each kind of research can be off, and what the informant does, in words for the buttons. */
const ACCURACY: Record<ResearchLevel, string> = { 1: '많이 틀려요', 2: '조금 틀려요', 3: '거의 정확해요' };
const HOW: Record<ResearchLevel, string> = { 1: '통계와 수입 자료를 읽어요', 2: '매장을 돌고 사람을 만나요', 3: '현지인에게 먹여 봐요' };

/** The importer's terms, which the difficulty changes. */
const importerNote = (game: GameState) => `수입상이 팔아요. 매장 ${Math.round(ENTRY.coverage.importer * DIFFICULTY[game.difficulty].reach * 100)}%만 닿고 마진 ${Math.round(importerMargin(game) * 100)}%를 떼요. 조사 없이도 돼요.`;

export const Stars = memo(function Stars({ value }: { value: number }) {
  return (
    <span className="taste-bar">
      <i style={{ width: `${Math.round(value * 100)}%` }} className={value >= 0.6 ? 'hi' : value < 0.3 ? 'lo' : ''} />
    </span>
  );
});

function Intel({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const c = game.countries[k];
  const away = informantIn(game, k);
  const home = k === game.startCountry;
  if (away) {
    const left = away.reportOn - game.day;
    return (
      <section className="ms-sec">
        <h4>시장 조사</h4>
        <p className="ms-line">
          <Icon name="informant" size="1.3em" /> {INFORMANT.levels[away.level].name} 중이에요 · {left}일 뒤 보고
          <button className="ms-link" onClick={() => s.dispatch({ type: 'recall', country: k })}>
            철수
          </button>
        </p>
      </section>
    );
  }
  const levels: ResearchLevel[] = [1, 2, 3];
  return (
    <section className="ms-sec">
      <h4>시장 조사</h4>
      {knowsMarket(game, k) ? (
        <>
          <p className="ms-headline">{reportHeadline(game, k)}</p>
          <ul className="ms-tastes">
            {KIMCHIS.map((p, i) => ({ p, v: believedPref(game, k, i) ?? 0 }))
              .sort((a, b) => b.v - a.v)
              .slice(0, 5)
              .map(({ p, v }) => (
                <li key={p.id} className={hasProduct(game, p.id) ? 'own' : ''}>
                  <span>{p.name}</span>
                  <Stars value={v} />
                  <small>{hasProduct(game, p.id) ? '보유' : '스킬 필요'}</small>
                </li>
              ))}
          </ul>
          {!home && (
            <button className="ms-link block" onClick={() => s.openReport(k)}>
              보고서 전체 보기 ({INFORMANT.levels[c.intel!.level].name})
            </button>
          )}
        </>
      ) : (
        <p className="ms-note">이 나라가 어떤 김치를 좋아하는지 아직 몰라요. 정보원을 보내 보고서를 받으세요.</p>
      )}
      {!home && (
        <>
          {/* The three are the same job done more or less thoroughly: what differs is said on each, not only on hover. */}
          {(!c.intel || c.intel.level < 3) && <p className="ms-note">세 조사는 같은 일을 얼마나 꼼꼼히 하느냐의 차이예요. 비싸고 오래 걸릴수록 보고서의 점수가 덜 틀려요.</p>}
          <div className="ms-research">
            {levels
              .filter((l) => !c.intel || c.intel.level < l)
              .map((l) => {
                const def = INFORMANT.levels[l];
                return (
                  <button key={l} className="ms-card" disabled={!canSendInformant(game, k, l)} title={def.desc} onClick={() => s.dispatch({ type: 'informant', country: k, level: l })}>
                    <b>{def.name}</b>
                    <small>
                      {def.cost}억 · {reportDays(game, k, l).total}일
                    </small>
                    <small className="ms-acc">
                      <i className={`acc-bar l${l}`} aria-hidden />
                      <span>
                        {ACCURACY[l]} · ±{Math.round(def.noise * 100)}점
                      </span>
                    </small>
                    <small className="ms-how">{HOW[l]}</small>
                  </button>
                );
              })}
          </div>
        </>
      )}
    </section>
  );
}

/** The same importer deal for the whole region at once, through one distributor. */
function RegionDealLink({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const g = MARKETS[k].region;
  const left = regionDealCountries(game, g);
  if (left.length < ENTRY.regionMin) return null;
  const block = regionDealBlock(game, g);
  return (
    <button className="ms-link block" disabled={!!block} title={block ?? undefined} onClick={() => s.dispatch({ type: 'regionDeal', region: g })}>
      <Icon name="globe" /> {regionName(k)} 총판으로 남은 {left.length}개국을 한 번에 계약 · {eok(regionDealCost(game, g))} (수수료 {Math.round(ENTRY.regionDiscount * 100)}% 할인)
    </button>
  );
}

function Entry({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const [sure, setSure] = useState(false);
  const c = game.countries[k];
  if (k === game.startCountry) return null;
  return (
    <section className="ms-sec">
      <h4>
        진출 방식 <em>{MODE_NAME[c.mode]}</em>
      </h4>
      <div className="ms-modes">
        {MODES.map(({ mode, icon, note: plain }) => {
          const note = mode === 'importer' ? importerNote(game) : plain;
          const here = c.mode === mode;
          const past = MODE_RANK[c.mode] > MODE_RANK[mode];
          return (
            <button key={mode} className={`ms-mode ${here ? 'here' : ''}`} disabled={here || past || !canEnter(game, k, mode)} onClick={() => s.dispatch({ type: 'enter', country: k, mode })} title={note}>
              <Icon name={icon} size="1.5em" />
              <b>{MODE_NAME[mode]}</b>
              <small>{here ? '운영 중' : past ? '지나왔어요' : mode !== 'importer' && !c.intel ? '조사 필요' : `${eok(setupCost(game, k, mode))}`}</small>
            </button>
          );
        })}
      </div>
      <p className="ms-note">{c.mode === 'importer' || c.mode === 'none' ? importerNote(game) : (MODES.find((x) => x.mode === c.mode) ?? MODES[0]).note}</p>
      {c.mode === 'none' && <RegionDealLink k={k} game={game} />}
      {c.mode !== 'none' && (
        <button
          className="ms-link"
          onClick={() => {
            if (!sure) return setSure(true);
            setSure(false);
            s.dispatch({ type: 'exit', country: k });
          }}
          onBlur={() => setSure(false)}
        >
          {sure ? `정말 철수할까요? 한 번 더 누르면 ${eok(setupCost(game, k, c.mode) * ENTRY.exitCost)}을 내고 나가요` : `철수하기 (${eok(setupCost(game, k, c.mode) * ENTRY.exitCost)})`}
        </button>
      )}
    </section>
  );
}

/** What the report says about this shelf: the kimchi to put on it, the one on it that does not fit,
 *  and the one worth developing. Only what the informant believes, never the true taste. */
function ShelfAdvice({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const c = game.countries[k];
  if (!knowsMarket(game, k)) return <p className="ms-advice none">보고서를 받으면 이 나라에 맞는 김치와 주로 팔리는 매장을 알 수 있어요.</p>;
  const ranked = KIMCHIS.map((p, i) => ({ p, v: believedPref(game, k, i) ?? 0 })).sort((a, b) => b.v - a.v);
  const owned = ranked.filter((x) => hasProduct(game, x.p.id));
  const shelf = owned.filter((x) => c.lineup.includes(x.p.id));
  const best = owned[0];
  const top = shelf[0]?.v ?? 0;
  const add = best && !c.lineup.includes(best.p.id) && best.v >= top + 0.08 ? best : null;
  const misfit = shelf.filter((x) => x.v < 0.35 && shelf.length > 1);
  const develop = ranked.find((x) => !hasProduct(game, x.p.id));
  const worth = develop && develop.v > (best?.v ?? 0) + 0.1 ? develop : null;
  const level = c.intel ? INFORMANT.levels[c.intel.level].name : '본사 자료';
  return (
    <div className="ms-advice">
      <b>조사로 본 판단</b>
      <small> · {level}</small>
      <ul>
        {add && (
          <li className="good">
            {add.p.name}({Math.round(add.v * 100)}점)을 올리면 지금 매대({Math.round(top * 100)}점)보다 잘 맞아요
          </li>
        )}
        {!add && best && c.lineup.includes(best.p.id) && <li className="good">가진 김치 중 가장 맞는 {best.p.name}({Math.round(best.v * 100)}점)이 매대에 있어요</li>}
        {misfit.map((x) => (
          <li key={x.p.id} className="bad">
            {x.p.name}({Math.round(x.v * 100)}점)은 이 나라 입맛에 안 맞아요. 내리면 진열이 가벼워져요
          </li>
        ))}
        {worth && (
          <li>
            <button className="ms-link" onClick={() => s.openSkills(`p_${worth.p.id}`)}>
              {worth.p.name}({Math.round(worth.v * 100)}점) 개발하기
            </button>{' '}
            가진 김치보다 더 잘 맞아요
          </li>
        )}
      </ul>
    </div>
  );
}

/** What a report says about the shops: the channels that carry most of this market's kimchi. */
function channelHint(game: GameState, k: number): string {
  if (!knowsMarket(game, k)) return '보고서가 있으면 이 나라에서 김치가 주로 팔리는 매장을 알 수 있어요.';
  const names = MARKETS[k].main.map((id) => CHANNELS[id].name).join(', ');
  return `이 나라 김치는 주로 ${names}에서 팔려요. 그런 매장은 주 유통이 아닌 매장보다 ${Math.round((CHANNEL_FIT.main / CHANNEL_FIT.other - 1) * 100)}% 더 멀리 닿아요.`;
}

/** One press puts what this market likes on the shelf and takes the rest off, as the report says. */
function FitLineup({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const swap = lineupSwap(game, k);
  if (!swap || !(swap.on.length || swap.off.length)) return null;
  const names = (ids: KimchiId[]) => ids.map((id) => KIMCHI[id].name).join('·');
  const short = swap.cost > game.cash;
  const what = [swap.on.length ? `${names(swap.on)} 올리기` : '', swap.off.length ? `${names(swap.off)} 내리기` : '', swap.cost > 0 ? `진열비 ${eok(swap.cost)}` : '', short ? '돈이 모자라요' : ''].filter(Boolean).join(' · ');
  return (
    <button className="short-fix ms-fit" disabled={short} onClick={() => s.dispatch({ type: 'fitLineup', country: k })}>
      <b>{swap.liked ? '좋아하는 김치로 한번에 바꾸기' : '가장 맞는 김치로 한번에 바꾸기'}</b>
      <small>{what}</small>
    </button>
  );
}

function Selling({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const c = game.countries[k];
  if (c.mode === 'none') return null;
  const managed = c.mode === 'branch' || c.mode === 'jv';
  const tiers: { t: Tier; label: string }[] = [
    { t: 0, label: '저가' },
    { t: 1, label: '표준' },
    { t: 2, label: '프리미엄' },
  ];
  const known = knowsMarket(game, k);
  const owned = KIMCHIS.filter((p) => hasProduct(game, p.id))
    .map((p) => ({ p, b: believedPref(game, k, KIMCHIS.indexOf(p)) }))
    .sort((a, b) => (b.b ?? -1) - (a.b ?? -1));
  const pick = owned.find((x) => x.b !== null && !c.lineup.includes(x.p.id) && (x.b ?? 0) >= Math.max(0, ...c.lineup.map((id) => believedPref(game, k, KIMCHIS.findIndex((p) => p.id === id)) ?? 0)) + 0.08)?.p.id;
  return (
    <section className="ms-sec">
      <h4>판매 제품</h4>
      <ShelfAdvice k={k} game={game} />
      <div className="ms-chips">
        {owned.map(({ p, b }) => {
          const on = c.lineup.includes(p.id);
          const tag = b === null ? '' : pick === p.id ? 'pick' : on && b < 0.35 && c.lineup.length > 1 ? 'misfit' : '';
          return (
            <button key={p.id} className={`ms-chip ${on ? 'on' : ''} ${tag}`} onClick={() => s.dispatch({ type: 'lineup', country: k, kimchi: p.id })} title={on ? '내리기' : `진열비 ${eok(lineupFee(game, k))}`}>
              {tag === 'pick' && <i className="chip-tag">추천</i>}
              {p.name}
              {b !== null && <small>{Math.round(b * 100)}</small>}
            </button>
          );
        })}
      </div>
      <FitLineup k={k} game={game} />
      {managed ? (
        <>
          <h4>가격대</h4>
          <div className="ms-seg">
            {tiers.map(({ t, label }) => (
              <button key={t} className={c.tier === t ? 'on' : ''} onClick={() => s.dispatch({ type: 'tier', country: k, tier: t })}>
                {label}
              </button>
            ))}
          </div>
          <h4>유통 채널 · 입점</h4>
          <p className="ms-note">{channelHint(game, k)}</p>
          <div className="ms-channels">
            {CHANNEL_IDS.map((id) => {
              const on = c.channels.includes(id);
              const def = CHANNELS[id];
              const main = known && mainChannel(k, id);
              return (
                <button key={id} className={`ms-chan ${on ? 'on' : ''} ${main ? 'main' : ''}`} disabled={!canChannel(game, k, id)} onClick={() => s.dispatch({ type: 'channel', country: k, channel: id })} title={def.note}>
                  {main && <i className="chip-tag">주 유통</i>}
                  <Icon name={def.icon} size="1.3em" />
                  <span>{def.name}</span>
                  <small>{on ? `판촉 ${Math.round(def.trade * 100)}%` : `입점 ${eok(channelFee(game, k, id))}`}</small>
                  {known && <small>매장 도달 +{Math.round(channelReach(k, id) * 100)}%</small>}
                </button>
              );
            })}
          </div>
          <h4>
            월 광고비 <em>{c.ad > 0 ? `매달 ${eok(c.ad)}` : '안 해요'}</em>
          </h4>
          <input className="ms-range" type="range" min={0} max={Math.max(2, Math.ceil(Math.sqrt(COUNTRIES[k].pop / 1e7) * 8))} step={0.05} value={c.ad} aria-label="월 광고비" onChange={(e) => s.dispatch({ type: 'ad', country: k, amount: Number(e.target.value) })} />
          <p className="ms-note">브랜드 인지도 {percent(c.brand)} · 광고를 끊으면 한 달에 {Math.round(AD.decay * 100)}%씩 잊혀요</p>
        </>
      ) : (
        <div className="ms-later">
          <b>법인을 세우면 직접 정해요</b>
          <span className="ms-later-list">
            <i>
              <Icon name="pricetag" size="1.1em" /> 가격대
            </i>
            <i>
              <Icon name="supermarket" size="1.1em" /> 입점
            </i>
            <i>
              <Icon name="megaphone" size="1.1em" /> 광고비
            </i>
          </span>
          <small>{c.mode === 'importer' ? '지금은 수입상이 값과 매장, 광고를 정해요. 위 진출 방식에서 판매법인이나 합작법인으로 올리면 열려요.' : '현지 업체가 만들고 팔아요. 직접 정하려면 법인으로 바꿔요.'}</small>
          {known && <small>{channelHint(game, k)}</small>}
        </div>
      )}
    </section>
  );
}

/** Where a kilo's money goes. The clearest picture of why a country does or does not pay. */
function Kilo({ k, game }: { k: number; game: GameState }) {
  const c = game.countries[k];
  if (c.mode === 'none' || !c.lineup.length) return null;
  const shelf = shelfPrice(game, k);
  const net = netPrice(game, k);
  const row = (label: string, v: number, cls = '') => (
    <li className={cls}>
      <span>{label}</span>
      <b>{grouped(Math.round(v))}원</b>
    </li>
  );
  if (c.mode === 'license') {
    return (
      <section className="ms-sec">
        <h4>1kg 수익 구조</h4>
        <ul className="ms-kilo">
          {row('매장 가격', shelf)}
          {row('우리 로열티', net, 'total')}
        </ul>
      </section>
    );
  }
  const factory = nearestFactory(game, k);
  const u = unitCost(game, factory, k);
  const trade = net * tradeRate(c);
  const margin = net - trade - u.cogs - u.freight - u.tariff;
  // What we would get with no competition at all, and what the rivals' hold on this market takes off it.
  const squeeze = pricePressure(game, k);
  const free = squeeze < 1 ? net / (1 - squeeze) : net;
  return (
    <section className="ms-sec">
      <h4>1kg 수익 구조</h4>
      <ul className="ms-kilo">
        {row('매장 가격', shelf)}
        {row(c.mode === 'importer' ? '소매·수입상 몫' : '소매 몫', free - shelf, 'minus')}
        {free - net >= 1 && row(`경쟁 가격 압박 ${percent(squeeze)}`, net - free, 'minus')}
        {trade > 0 && row('판촉비', -trade, 'minus')}
        {row(`원재료·포장 (${COUNTRIES[factory].name} 공장)`, -u.cogs, 'minus')}
        {u.freight > 0 && row('운임', -u.freight, 'minus')}
        {u.tariff > 0 && row(`관세 ${Math.round(tariffOf(COUNTRIES[k].id) * 100)}%`, -u.tariff, 'minus')}
        {row('kg당 남는 돈', margin, margin >= 0 ? 'total' : 'total neg')}
      </ul>
      <p className="ms-note">
        {free - net >= 1 && `경쟁사가 이 나라 김치 손님을 많이 쥘수록 값을 덜 받아요. 손님을 되찾으면 값도 돌아와요. `}
        공장 인건비, 본사 비용은 빼기 전이에요.{branchMonthly(game, k) > 0 ? ` 법인 운영비 월 ${eok(branchMonthly(game, k))}, 현지 직원 ${salesStaff(game, k)}명 급여 월 ${eok(salesPay(game, k) / 12)} 별도.` : ''}
      </p>
    </section>
  );
}

/**
 * Where in the country the kimchi sells: its most-reached states and provinces, each with its people
 * and the share of them buying ours (regulars darker) and the competition's, as the map colours them.
 */
function Regions({ k, game }: { k: number; game: GameState }) {
  const c = game.countries[k];
  if (c.i + c.d <= 0) return null;
  const all = engine.regionsOf(k);
  // A country that is one region on the map: the numbers above already say it all.
  if (all.length < 2) return null;
  const reached = all.filter((r) => r.ours >= 0.01).length;
  const pop = COUNTRIES[k].pop;
  return (
    <section className="ms-sec">
      <h4>
        지역별 김치 <em>{all.length}곳 중 {reached}곳</em>
      </h4>
      <ul className="ms-regions">
        {all.slice(0, 6).map((r) => (
          <li key={r.index}>
            <button className="ms-reg" title={`${r.name}: 우리 ${percent(r.ours)} · 경쟁사 ${percent(r.rival)}. 누르면 지도에서 보여요`} onMouseEnter={() => engine.highlightRegion(r.index)} onMouseLeave={() => engine.highlightRegion(-1)} onClick={() => engine.focusRegion(r.index)}>
              <span className="ms-reg-name">
                <span>{r.name}</span>
                <small>{people(r.share * pop)}명</small>
              </span>
              <span className="ms-reg-bar" aria-hidden="true">
                <i className="loyal" style={{ width: `${r.loyal * 100}%` }} />
                <i className="ours" style={{ width: `${Math.max(0, r.ours - r.loyal) * 100}%` }} />
                <i className="rival" style={{ width: `${r.rival * 100}%` }} />
              </span>
              <b>{percent(r.ours)}</b>
            </button>
          </li>
        ))}
      </ul>
      <p className="ms-note">막대는 그 지역 사람 가운데 우리 김치(빨강, 진할수록 단골)와 경쟁사 김치(청록)를 사는 비율이에요.</p>
    </section>
  );
}

function Assets({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const c = game.countries[k];
  const home = k === game.startCountry;
  const managed = c.mode === 'branch' || c.mode === 'jv';
  if (!home && !managed && !c.intel) return null;
  const factory = game.sites.find((x) => x.kind === 'factory' && x.country === k);
  const lab = game.sites.find((x) => x.kind === 'lab' && x.country === k);
  const payback = factory ? null : plantPayback(game, k);
  return (
    <section className="ms-sec">
      <h4>거점</h4>
      <div className="ms-assets">
        {factory ? (
          <button className="ms-card" disabled={!canExpand(game, k)} onClick={() => s.dispatch({ type: 'expand', country: k })}>
            <b>공장 {factory.cap}t/일</b>
            <small>{factory.readyOn > game.day ? `공사 중 · ${factory.readyOn - game.day}일` : factory.adding ? `+${factory.adding}t 증설 중 · ${factory.addOn! - game.day}일` : `+${expandStep(game, k)}t 증설 ${eok(expandCost(game, k))}`}</small>
          </button>
        ) : (
          <button className="ms-card" disabled={!canBuild(game, 'factory', k)} title={managed || home ? `완공까지 ${buildDays(game, 'factory')}일. 완공되면 하루 ${SITES.factoryStep}톤, 이 나라로 가는 운임과 관세가 사라져요` : '판매법인이나 합작법인이 있어야 지어요'} onClick={() => s.dispatch({ type: 'build', kind: 'factory', country: k })}>
            <b>공장 짓기</b>
            <small>{managed || home ? `${eok(siteCost(game, 'factory', k))} · ${buildDays(game, 'factory')}일` : '법인 필요'}</small>
            {(managed || home) && payback !== null && <small className={payback <= 24 ? 'pos' : ''}>{payback <= 120 ? `운임·관세로 약 ${Math.max(1, Math.round(payback))}개월에 회수` : '물량이 적어 회수가 오래 걸려요'}</small>}
          </button>
        )}
        {lab ? (
          <span className="ms-card static">
            <b>연구소</b>
            <small>{lab.readyOn > game.day ? `공사 중 · ${lab.readyOn - game.day}일` : `매달 연구 포인트 +${labMonthly(game, k).toFixed(1)}`}</small>
          </span>
        ) : (
          <button className="ms-card" disabled={!canBuild(game, 'lab', k)} title={`매달 연구 포인트 +${labMonthly(game, k).toFixed(1)}, 이 권역 취향 점수 +6%p`} onClick={() => s.dispatch({ type: 'build', kind: 'lab', country: k })}>
            <b>연구소 짓기</b>
            <small>{managed || home ? eok(siteCost(game, 'lab', k)) : '법인 필요'}</small>
          </button>
        )}
        {!home && (
          <button className="ms-card" disabled={!canAcquire(game, k)} title="공장, 고객, 매장을 한 번에 사요" onClick={() => s.dispatch({ type: 'acquire', country: k })}>
            <b>현지 업체 인수</b>
            <small>{!c.intel ? '조사 필요' : game.warned[`acq${k}`] ? '인수 완료' : eok(acquireCost(game, k))}</small>
          </button>
        )}
        {!home && (
          <button className="ms-card" disabled={!canRegionalHq(game, k)} title={`이 권역 법인 운영비 ${Math.round(ENTRY.regionalHqSaving * 100)}% 절감`} onClick={() => s.dispatch({ type: 'regionalHq', country: k })}>
            <b>{game.regionalHq.includes(k) ? '지역본부 운영 중' : '지역본부 설치'}</b>
            <small>{game.regionalHq.some((h) => MARKETS[h].region === MARKETS[k].region) ? '권역에 있어요' : eok(regionalHqCost(game))}</small>
          </button>
        )}
      </div>
    </section>
  );
}

/** Everything about one country, beside the map. */
export function MarketSheet({ k, game, leaving }: { k: number; game: GameState; leaving?: boolean }) {
  const s = useStore();
  const c = game.countries[k];
  const def = COUNTRIES[k];
  const held = c.i + c.d;
  const close = () => {
    s.selected = -1;
    engine.setSelected(-1);
    s.notify();
  };
  const best = c.lineup.length ? c.lineup.reduce((a, b) => (tasteScore(game, k, b) > tasteScore(game, k, a) ? b : a)) : null;
  const shortage = openShortages(game).find((x) => x.country === k);
  return (
    <aside className={`market-sheet ${leaving ? 'leaving' : ''}`} aria-label={`${def.name} 시장`}>
      {/* Keyed by country: picking another country swaps the contents with a short slide. */}
      <header key={`head-${k}`} style={{ backgroundImage: `linear-gradient(rgba(6,24,38,.25), rgba(6,24,38,.95)), url(${asset(`images/regions/${MARKETS[k].region}.webp`)})` }}>
        <button className="ms-close" onClick={close} aria-label="닫기">
          ×
        </button>
        <h3>{def.name}</h3>
        <p>
          {regionName(k)} · 인구 {people(def.pop)}명 · 1인 소득 ${Math.round(def.gdp).toLocaleString('en-US')}
          {k === game.startCountry && ' · 본사'}
        </p>
      </header>
      <div className="ms-body" key={`body-${k}`}>
        <div className="ms-stats">
          <div>
            <span>고객</span>
            <b>{people(held)}</b>
          </div>
          <div>
            <span>단골</span>
            <b>{people(c.d)}</b>
          </div>
          <div>
            <span>지난달 매출</span>
            <b>{eok(c.last.revenue)}</b>
          </div>
          <div className={c.last.profit < 0 ? 'neg' : ''}>
            <span>지난달 이익</span>
            <b>{eok(c.last.profit)}</b>
          </div>
        </div>
        {c.mode !== 'none' && (
          <div className="ms-gauges">
            <Gauge label="취향 맞음" v={c.appeal} hint={best ? `${KIMCHI[best].name} 기준. 신선도 ${percent(freshness(game, k, best))}` : ''} />
            <Gauge label="매장 도달" v={c.coverage} hint={game.countries[k].banUntil > game.day && !hasFactory(game, k) ? '통관 중단' : ''} />
            <Gauge label="경쟁 속 선택" v={shareOf(game, k)} hint={`가격 맞음 ${percent(priceFit(game, k))}`} />
            <Gauge label="시장 가능 고객" v={Math.min(1, held / Math.max(1, c.potential))} hint={`${people(held)} / ${people(c.potential)}명`} />
            {!shortage && c.fill < 0.98 && c.mode !== 'license' && <p className="ms-warn">주문의 {percent(c.fill)}만 매대에 올라가요</p>}
          </div>
        )}
        {shortage && <SupplyBox game={game} x={shortage} flash={!!s.flash && performance.now() - s.flash.at < 2500} />}
        <Regions k={k} game={game} />
        {isOpen(game, 'global') ? (
          <>
            <Intel k={k} game={game} />
            <Entry k={k} game={game} />
          </>
        ) : (
          <Locked text={`${FEATURE.global.name}가 열리면 정보원을 보내고 수출을 시작할 수 있어요. ${FEATURE.global.hint}.`} />
        )}
        {isOpen(game, 'sales') ? (
          <>
            <Selling k={k} game={game} />
            <Kilo k={k} game={game} />
          </>
        ) : (
          c.mode !== 'none' && <Locked text={`${FEATURE.sales.name}가 열리면 매장, 가격, 광고를 정할 수 있어요. ${FEATURE.sales.hint}.`} />
        )}
        {isOpen(game, 'ops') ? <Assets k={k} game={game} /> : (k === game.startCountry || c.mode !== 'none') && <Locked text={`${FEATURE.ops.name}가 열리면 공장과 연구소를 지을 수 있어요. ${FEATURE.ops.hint}.`} />}
      </div>
    </aside>
  );
}

/** A part of the card the tutorial has not opened yet. */
function Locked({ text }: { text: string }) {
  return (
    <p className="ms-locked">
      <Icon name="lock" size="1.2em" /> {text}
    </p>
  );
}

const Gauge = memo(function Gauge({ label, v, hint }: { label: string; v: number; hint?: string }) {
  return (
    <div className="ms-gauge" title={hint}>
      <span>{label}</span>
      <Stars value={v} />
      <b>{percent(v)}</b>
    </div>
  );
});
