// The competition: who they are, where they are strong, what they are worth, and whether we can buy them.
import { REGION_NAMES } from '../../data/markets';
import { RIVAL_DEFS } from '../../data/rivals';
import { useStore } from '../../game/store';
import { EQUITY, RIVAL } from '../../sim/constants';
import { marketCap } from '../../sim/equity';
import { MARKETS } from '../../sim/market';
import { canBuyRival, homeShareWith, rivalCustomers, rivalPrice, rivalSharePrice } from '../../sim/rivals';
import type { GameState, Rival } from '../../sim/types';
import { eok, people, percent, won } from '../util';
import { Meter } from './parts';

const STYLE = { incumbent: '국내 1위', global: '글로벌 식품 그룹', value: '저가 수입 김치' };

function RivalCard({ r, game }: { r: Rival; game: GameState }) {
  const s = useStore();
  const regions = Object.entries(r.presence)
    .filter(([, v]) => v > 0.005)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const customers = game.countries.reduce((sum, _, k) => sum + rivalCustomers(game, r, k), 0);
  const price = rivalPrice(r);
  const blocked = r.style === 'incumbent' && homeShareWith(game, r) > RIVAL.antitrust;
  return (
    <section className={`rival ${r.acquired ? 'gone' : ''}`}>
      <header>
        <h4>{r.name}</h4>
        <small>
          {STYLE[r.style]} · 근거지 {REGION_NAMES[r.region as keyof typeof REGION_NAMES]}
        </small>
      </header>
      {r.acquired ? (
        <p className="dim">우리가 인수했어요.</p>
      ) : (
        <>
          <p className="dim">{RIVAL_DEFS[r.id].note}</p>
          <div className="rival-nums">
            <span>
              주가 <b>{won(rivalSharePrice(r))}</b>
            </span>
            <span>
              시가총액 <b>{eok(r.value)}</b>
            </span>
            <span>
              연 매출 <b>{eok(r.revenue)}</b>
            </span>
            <span>
              김치 고객 <b>{people(customers)}명</b>
            </span>
          </div>
          {regions.map(([g, v]) => (
            <div className="goal-row" key={g}>
              <span>{REGION_NAMES[g as keyof typeof REGION_NAMES]}</span>
              <Meter v={v / RIVAL.cap} tone="warn" />
              <em>{g === r.focus ? '공략 중' : ''}</em>
            </div>
          ))}
          <div className="rival-buy">
            <button className="btn ghost small" disabled={!canBuyRival(game, r.id)} onClick={() => s.dispatch({ type: 'buyRival', rival: r.id })}>
              인수 {eok(price)}
            </button>
            <small className="dim">
              {blocked
                ? '본국 점유율이 너무 높아 공정위가 막을 거예요'
                : game.equity.confidence < EQUITY.approve
                  ? '이사회 신임이 낮아 승인받지 못해요'
                  : price > game.cash
                    ? `현금이 ${eok(price - game.cash)} 모자라요`
                    : '고객 절반과 공장 하나가 넘어와요'}
            </small>
          </div>
        </>
      )}
    </section>
  );
}

export function Rivals({ game }: { game: GameState }) {
  // Our share of kimchi buyers in each region against everyone else.
  const regions: Record<string, { ours: number; all: number }> = {};
  game.countries.forEach((c, k) => {
    const r = MARKETS[k].region;
    regions[r] = regions[r] ?? { ours: 0, all: 0 };
    regions[r].ours += c.i + c.d;
    regions[r].all += c.i + c.d + c.c;
  });
  const ours = game.totals.i + game.totals.d;
  const all = ours + game.totals.c;
  return (
    <>
      <section className="box full">
        <h3>
          세계 김치 시장 점유율 <em className="h-note">우리 {percent(all > 0 ? ours / all : 0, 1)} · 시가총액 {eok(marketCap(game))}</em>
        </h3>
        <div className="share-grid">
          {Object.entries(regions)
            .filter(([, v]) => v.all > 0)
            .sort((a, b) => b[1].all - a[1].all)
            .map(([r, v]) => (
              <div className="goal-row" key={r}>
                <span>{REGION_NAMES[r as keyof typeof REGION_NAMES]}</span>
                <Meter v={v.ours / v.all} />
                <em>
                  {percent(v.ours / v.all)} · {people(v.all)}명
                </em>
              </div>
            ))}
        </div>
      </section>
      <div className="rivals">
        {game.rivals.map((r) => (
          <RivalCard key={r.id} r={r} game={game} />
        ))}
      </div>
    </>
  );
}
