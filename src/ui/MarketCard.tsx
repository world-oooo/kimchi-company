import { KIMCHI } from '../data/kimchis';
import { COUNTRIES } from '../data/world';
import { useStore } from '../game/store';
import { RATINGS } from '../sim/constants';
import { canBuild, canFound, canSellStake, canSendInformant, canSupport, corpCost, corpIn, corpName, corpWorry, hasSite, importBlocked, informantCost, informantIn, informantLimit, knowsMarket, marketRisk, onSale, regionName, riskRating, siteCost, stakeValue, supportCost } from '../sim/market';
import { MARKETS } from '../sim/spread';
import { SITE, type GameState, type SiteKind } from '../sim/types';
import { RatingChip } from './CountryFacts';
import { Cutout, Icon } from './Icon';
import { won } from './util';

/** Five dots, for telling at a glance how hot or how sour a market likes it. */
export function Meter({ value }: { value: number }) {
  return (
    <span className="dots" aria-label={`5점 중 ${Math.round(value * 4) + 1}점`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} className={i <= Math.round(value * 4) ? 'on' : ''} />
      ))}
    </span>
  );
}

function ResearchRow({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const c = game.countries[k];
  const a = informantIn(game, k);
  if (k === game.startCountry) {
    return (
      <div className="mc-row">
        <Icon name="hq" size="1.4em" />
        <span className="mc-text">본사가 있는 나라예요</span>
        <button className="mc-btn" onClick={() => s.openReport(k)}>
          시장 보기
        </button>
      </div>
    );
  }
  if (a) {
    const left = a.reportOn - game.day;
    return (
      <div className="mc-row">
        <Icon name="informant" size="1.4em" />
        <span className="mc-text">{game.day < a.arrive ? `정보원 이동 중 · ${left}일 뒤 보고` : `정보원 조사 중 · ${left}일 뒤 보고`}</span>
        <button className="mc-btn ghost" onClick={() => s.dispatch({ type: 'recall', country: k })}>
          철수
        </button>
      </div>
    );
  }
  if (c.report >= 0) {
    const m = MARKETS[k];
    return (
      <div className="mc-row">
        <Icon name="report" size="1.4em" />
        <span className="mc-text mc-taste">
          매운맛 <Meter value={c.spice} /> 신맛 <Meter value={c.sour} />
          {m.halal && <em>할랄</em>}
          {m.plant >= 0.5 && <em>식물성 선호</em>}
          {m.strictLabel && <em>표시 규정</em>}
        </span>
        <button className="mc-btn" onClick={() => s.openReport(k)}>
          보고서
        </button>
      </div>
    );
  }
  const full = game.informants.length >= informantLimit(game);
  return (
    <div className="mc-row">
      <Icon name="informant" size="1.4em" />
      <span className="mc-text">정보원을 보내면 입맛과 투자 위험도를 알아 와요</span>
      <button className="mc-btn go" disabled={!canSendInformant(game, k)} onClick={() => s.dispatch({ type: 'informant', country: k })}>
        {full ? '정보원 없음' : `정보원 보내기 ${informantCost(game)}억`}
      </button>
    </div>
  );
}

function ProductRow({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const c = game.countries[k];
  const known = knowsMarket(game, k);
  const onWay = game.shipments.find((x) => x.country === k);
  const product = onSale(game, k);
  const channel = c.firstDay < 0 ? '아직 안 팔아요' : k === game.startCountry ? '본사 공장에서 바로 매장으로 가요' : c.sent === null ? '수입상과 아시아 식품점에서만 조금 팔려요' : c.sites & SITE.CORP ? '현지 법인이 대형 매장에 납품해요' : '직접 수출해서 대형 매장에 들어가요';
  return (
    <div className="mc-row">
      <span className="mc-thumb">
        <Cutout kimchi={product} />
      </span>
      <span className="mc-text">
        <b>{c.firstDay < 0 ? '판매 전' : KIMCHI[product].name}</b>
        {known && c.firstDay >= 0 && <span className="fit-num"> 적합 {Math.round(c.fit * 100)}%</span>}
        <small>{onWay ? `${KIMCHI[onWay.product].name} 배송 중 · ${onWay.arrive - game.day}일 뒤 도착` : importBlocked(game, k) ? '수입이 막혀 있어요. 공장을 지으면 뚫려요' : channel}</small>
      </span>
      <button className="mc-btn go" disabled={!known || !!onWay} title={known ? '' : '보고서가 있어야 고를 수 있어요'} onClick={() => s.openReport(k)}>
        김치 보내기
      </button>
    </div>
  );
}

function CorpRow({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  if (k === game.startCountry) return null;
  const corp = corpIn(game, k);
  if (!corp) {
    const known = game.countries[k].report >= 0;
    const risk = riskRating(k);
    return (
      <div className="mc-row">
        <Icon name="corp" size="1.4em" />
        <span className="mc-text">
          현지 법인 없음
          {known && (
            <span className="fit-num">
              {' '}
              투자 위험도 <RatingChip rating={risk} label={RATINGS[risk]} />
            </span>
          )}
          <small>{known ? `${marketRisk(k) >= 0.6 ? '위험한 시장이에요. ' : ''}세우면 현지 주식이 상장돼요` : '보고서가 있어야 세울 수 있어요'}</small>
        </span>
        <button className="mc-btn go" disabled={!canFound(game, k)} onClick={() => s.dispatch({ type: 'found', country: k })}>
          법인 세우기 {corpCost(k)}억
        </button>
      </div>
    );
  }
  const old = corp.history[Math.max(0, corp.history.length - 8)] ?? corp.price;
  const change = (corp.price - old) / old;
  return (
    <div className="mc-row">
      <Icon name="corp" size="1.4em" />
      <span className="mc-text">
        <b>{corpName(game, k)}</b> <span className={`fit-num ${change >= 0 ? 'up' : 'down'}`}>{won(corp.price)} {change >= 0 ? '▲' : '▼'}{Math.abs(change * 100).toFixed(1)}%</span> <RatingChip rating={corp.rating} label={RATINGS[corp.rating]} />
        <small>
          지분 {Math.round(corp.stake * 100)}% · {corpWorry(game, corp)}
        </small>
      </span>
      <button className="mc-btn" disabled={!canSupport(game, corp)} onClick={() => s.dispatch({ type: 'support', country: k })}>
        증자 {supportCost(game, corp)}억
      </button>
      <button className="mc-btn" disabled={!canSellStake(game, corp)} onClick={() => s.dispatch({ type: 'sellStake', country: k })}>
        지분 매각 +{stakeValue(game, corp)}억
      </button>
    </div>
  );
}

function SiteButton({ k, game, kind }: { k: number; game: GameState; kind: SiteKind }) {
  const s = useStore();
  const name = kind === 'lab' ? '연구소' : '공장';
  if (kind === 'factory' && k === game.startCountry) return <span className="mc-site on">본사 공장 가동 중</span>;
  if (hasSite(game, kind, k)) {
    const site = game.sites.find((x) => x.kind === kind && x.country === k)!;
    return site.readyOn > game.day ? <span className="mc-site">{name} 짓는 중 · {site.readyOn - game.day}일</span> : <span className="mc-site on">{name} 가동 중</span>;
  }
  return (
    <button className="mc-btn" disabled={!canBuild(game, kind, k)} title={kind === 'factory' && !knowsMarket(game, k) ? '보고서가 있어야 지을 수 있어요' : ''} onClick={() => s.dispatch({ type: 'build', kind, country: k })}>
      {name} 짓기 {siteCost(game, kind, k)}억
    </button>
  );
}

/** Everything the company can do in one country, above the country's numbers. */
export function MarketCard({ k, game }: { k: number; game: GameState }) {
  return (
    <div className="market-card">
      <header>
        <b>{COUNTRIES[k].name} 시장</b>
        <span>{regionName(k)}</span>
      </header>
      <ResearchRow k={k} game={game} />
      <ProductRow k={k} game={game} />
      <CorpRow k={k} game={game} />
      <div className="mc-row mc-sites">
        <SiteButton k={k} game={game} kind="lab" />
        <SiteButton k={k} game={game} kind="factory" />
      </div>
    </div>
  );
}
