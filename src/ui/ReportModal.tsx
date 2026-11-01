import { KIMCHI } from '../data/kimchis';
import { COUNTRIES } from '../data/world';
import { useStore } from '../game/store';
import { RATINGS } from '../sim/constants';
import { canShip, knowsMarket, marketRisk, onSale, rankProducts, regionName, riskRating, shipCost, travelDays } from '../sim/market';
import { MARKETS } from '../sim/spread';
import type { GameState } from '../sim/types';
import { RatingChip } from './CountryFacts';
import { Cutout } from './Icon';
import { Meter } from './MarketCard';
import { asset, people } from './util';

/** The report the informant came back with, and the decision it asks for: what do we send them? */
export function ReportModal({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const def = COUNTRIES[k];
  const m = MARKETS[k];
  const c = game.countries[k];
  const risk = riskRating(k);
  const products = rankProducts(game, k);
  const owned = products.filter((p) => p.owned);
  const wanted = products.filter((p) => !p.owned && p.fit > (owned[0]?.fit ?? 0)).slice(0, 2);
  const current = c.firstDay >= 0 ? onSale(game, k) : null;
  const rules = [m.halal ? '할랄 인증이 필요해요' : '', m.plant >= 0.5 ? '젓갈을 꺼리는 소비자가 많아요' : '', m.strictLabel ? '성분 표시 규정이 까다로워요' : ''].filter(Boolean);
  const home = k === game.startCountry;
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <div className="moment report-modal">
        <img src={asset('images/moments/report.webp')} alt="" />
        <div className="moment-text">
          <p className="decision-tag">{home ? '본사 시장 자료' : '정보원 보고서'}</p>
          <h2 id="report-title">{def.name} 시장 보고서</h2>
          <p className="report-note">"{m.note}"</p>
          <dl className="report-facts">
            <div>
              <dt>매운맛</dt>
              <dd>
                <Meter value={c.spice} />
              </dd>
            </div>
            <div>
              <dt>신맛</dt>
              <dd>
                <Meter value={c.sour} />
              </dd>
            </div>
            <div>
              <dt>먹는 법</dt>
              <dd>{m.dish}</dd>
            </div>
            <div>
              <dt>경쟁 식품</dt>
              <dd>{m.rival}</dd>
            </div>
            <div>
              <dt>유통</dt>
              <dd>{m.channel}</dd>
            </div>
            <div>
              <dt>시장</dt>
              <dd>
                {regionName(k)} · {people(def.pop)}명
              </dd>
            </div>
            <div>
              <dt>운송</dt>
              <dd>{Math.round(travelDays(game, k))}일 걸려요</dd>
            </div>
            <div>
              <dt>투자 위험도</dt>
              <dd>
                <RatingChip rating={risk} label={RATINGS[risk]} />
                {marketRisk(k) >= 0.6 && <small> 법인은 신중하게</small>}
              </dd>
            </div>
          </dl>
          {rules.length > 0 && <p className="report-rules">{rules.join(' · ')}</p>}

          <h3>어떤 김치를 보낼까요?</h3>
          <div className="report-products">
            {owned.map((p) => {
              const isCurrent = p.id === current;
              return (
                <button key={p.id} className={`report-product ${isCurrent ? 'current' : ''}`} disabled={!canShip(game, k, p.id)} onClick={() => s.dispatch({ type: 'ship', country: k, product: p.id })} title={KIMCHI[p.id].tagline}>
                  <span className="rp-thumb">
                    <Cutout kimchi={p.id} />
                  </span>
                  <span className="rp-name">
                    {KIMCHI[p.id].name}
                    <small>{isCurrent ? '지금 판매 중' : `보내기 ${shipCost(game, k)}억`}</small>
                  </span>
                  <span className="rp-fit">
                    <i style={{ width: `${Math.round(p.fit * 100)}%` }} />
                  </span>
                  <b>{Math.round(p.fit * 100)}%</b>
                </button>
              );
            })}
            {wanted.map((p) => (
              <div key={p.id} className="report-product locked" title={KIMCHI[p.id].tagline}>
                <span className="rp-thumb">
                  <Cutout kimchi={p.id} />
                </span>
                <span className="rp-name">
                  {KIMCHI[p.id].name}
                  <small>{p.developing ? '연구소에서 개발 중' : '연구소에서 개발하면'}</small>
                </span>
                <span className="rp-fit">
                  <i style={{ width: `${Math.round(p.fit * 100)}%` }} />
                </span>
                <b>{Math.round(p.fit * 100)}%</b>
              </div>
            ))}
          </div>
          {!home && !knowsMarket(game, k) && <p className="report-rules">보고서가 있어야 고를 수 있어요</p>}
          <p className="report-hint">보내면 같은 권역의 조사 안 한 나라에도 이 김치가 들어가요.</p>
          <button className="moment-ok" onClick={() => s.closeReport()}>
            나중에 정할게요
          </button>
        </div>
      </div>
    </div>
  );
}
