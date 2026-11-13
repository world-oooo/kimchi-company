// Sales and marketing: every country we run ourselves, its shelves, price and advertising, and the
// head-office campaigns.
import { REGION_NAMES } from '../../data/markets';
import { BRANCH, SKILLS } from '../../data/skills';
import { COUNTRIES } from '../../data/world';
import { useStore } from '../../game/store';
import { CAMPAIGNS, CHANNEL_IDS, CHANNELS } from '../../sim/constants';
import { MARKETS, priceFit } from '../../sim/market';
import { campaignStar, managed } from '../../sim/ops';
import { skillCost, skillOpen } from '../../sim/skills';
import { campaignCost, campaignReady } from '../../sim/proposals';
import type { CSSProperties } from 'react';
import type { CampaignId, GameState } from '../../sim/types';
import { Icon } from '../Icon';
import { eok, percent } from '../util';
import { HeadOf, Meter } from './parts';

const TIER = ['저가', '표준', '프리미엄'];

export function Sales({ game }: { game: GameState }) {
  const s = useStore();
  const ks = game.countries
    .map((c, k) => ({ c, k }))
    .filter((x) => managed(game, x.k))
    .sort((a, b) => b.c.last.revenue - a.c.last.revenue);
  const brand: Record<string, { sum: number; n: number }> = {};
  game.countries.forEach((c, k) => {
    if (c.mode === 'none') return;
    const r = MARKETS[k].region;
    brand[r] = brand[r] ?? { sum: 0, n: 0 };
    brand[r].sum += c.brand;
    brand[r].n++;
  });
  const adTotal = ks.reduce((a, x) => a + x.c.ad, 0);
  return (
    <>
      <div className="heads">
        <HeadOf role="sales" game={game} />
        <HeadOf role="marketing" game={game} />
      </div>
      <section className="box full">
        <h3>세계 캠페인</h3>
        <div className="campaigns">
          {(Object.keys(CAMPAIGNS) as CampaignId[]).map((id) => {
            const def = CAMPAIGNS[id];
            const cost = campaignCost(game, id);
            const ready = campaignReady(game, id);
            return (
              <button key={id} className="campaign" disabled={!ready || cost > game.cash} onClick={() => s.dispatch({ type: 'campaign', id })}>
                <Icon name={def.icon} size="1.8em" />
                <b>{def.name}</b>
                <small>{ready ? eok(cost) : `${(game.nextProposal[`camp_${id}`] ?? 0) - game.day}일 뒤 다시`}</small>
                <span className="campaign-note">
                  {def.note}
                  {campaignStar(game, id) > 1 && ' 계약한 스타 덕에 효과가 1.5배예요.'}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="box full">
        <h3>
          유명인 계약 <em className="h-note">스킬 트리의 스타 마케팅 가지에서 계약해요. 계약금은 한 번만 내요</em>
        </h3>
        <div className="stars-row">
          {SKILLS.filter((x) => x.branch === 'star').map((x) => {
            const signed = !!game.done[x.id];
            const open = skillOpen(game, x.id);
            return (
              <button key={x.id} className={`star-card ${signed ? 'signed' : open ? 'open' : 'locked'}`} style={{ '--b': BRANCH.star.color } as CSSProperties} onClick={() => s.openSkills(x.id)} title={x.desc}>
                <Icon name={x.icon} size="1.8em" />
                <b>{x.name}</b>
                <small>{signed ? '계약 중' : open ? `연구 포인트 ${skillCost(game, x.id)} · 계약금 ${eok(x.fee ?? 0)}` : '앞선 계약이 먼저예요'}</small>
                <span>{x.effects[0]}</span>
              </button>
            );
          })}
        </div>
      </section>
      <div className="office-cols">
        <section className="box wide">
          <h3>
            직접 운영하는 나라 {ks.length}곳 <em className="h-note">월 광고비 합계 {eok(adTotal)}</em>
          </h3>
          <div className="tbl-scroll">
            <table className="tbl big">
              <thead>
                <tr>
                  <th>나라</th>
                  <th>가격대</th>
                  <th className="num">가격 맞음</th>
                  {CHANNEL_IDS.map((id) => (
                    <th key={id} className="num" title={CHANNELS[id].note}>
                      {CHANNELS[id].name}
                    </th>
                  ))}
                  <th className="num">인지도</th>
                  <th className="num">월 광고비</th>
                  <th className="num">월 매출</th>
                </tr>
              </thead>
              <tbody>
                {ks.map(({ c, k }) => (
                  <tr key={k} className="click" onClick={() => s.showCountry(k)}>
                    <td>{COUNTRIES[k].name}</td>
                    <td>{TIER[c.tier]}</td>
                    <td className={`num ${priceFit(game, k) < 0.75 ? 'neg' : ''}`}>{percent(priceFit(game, k))}</td>
                    {CHANNEL_IDS.map((id) => (
                      <td key={id} className="num">
                        {c.channels.includes(id) ? '●' : ''}
                      </td>
                    ))}
                    <td className="num">{percent(c.brand)}</td>
                    <td className="num">{eok(c.ad)}</td>
                    <td className="num">{eok(c.last.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="dim">채널, 가격대, 광고비는 지도에서 나라를 눌러 시장 카드에서 바꿔요. 영업본부장과 마케팅본부장이 기안으로 제안하기도 해요.</p>
        </section>
        <section className="box">
          <h3>권역별 브랜드 인지도</h3>
          {Object.entries(brand)
            .sort((a, b) => b[1].sum / b[1].n - a[1].sum / a[1].n)
            .map(([r, v]) => (
              <div className="goal-row" key={r}>
                <span>{REGION_NAMES[r as keyof typeof REGION_NAMES]}</span>
                <Meter v={v.sum / v.n} />
                <em>{percent(v.sum / v.n)}</em>
              </div>
            ))}
          {Object.keys(brand).length === 0 && <p className="dim">아직 진출한 나라가 없어요.</p>}
        </section>
        <section className="box">
          <h3>유통 채널</h3>
          {CHANNEL_IDS.map((id) => (
            <div className="row-line" key={id}>
              <Icon name={CHANNELS[id].icon} size="1.3em" />
              <b>{CHANNELS[id].name}</b>
              <span className="dim">{CHANNELS[id].note}</span>
              <em>판촉 {Math.round(CHANNELS[id].trade * 100)}%</em>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
