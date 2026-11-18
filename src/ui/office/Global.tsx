// Overseas business: every country at a glance, the informants out in the field and their reports.
import { useState } from 'react';
import { REGION_NAMES } from '../../data/markets';
import { COUNTRIES } from '../../data/world';
import { useStore } from '../../game/store';
import { ENTRY, INFORMANT } from '../../sim/constants';
import { MARKETS, regionName } from '../../sim/market';
import { canHireTeam, informantLimit, MODE_NAME, regionDealBlock, regionDealCost, regionDealCountries, reportHeadline, teamCost } from '../../sim/ops';
import type { GameState } from '../../sim/types';
import { Icon } from '../Icon';
import { dateOf, eok, people, percent } from '../util';
import { HeadOf, Meter } from './parts';

type Sort = 'revenue' | 'profit' | 'people' | 'pop';

/** One distributor for every country left in a region: the whole region in one contract. */
function RegionDeals({ game }: { game: GameState }) {
  const s = useStore();
  const rows = Object.entries(REGION_NAMES)
    .map(([g, name]) => {
      const all = game.countries.filter((_, k) => MARKETS[k].region === g && k !== game.startCountry).length;
      const left = regionDealCountries(game, g);
      return { g, name, all, left, pop: left.reduce((n, k) => n + COUNTRIES[k].pop, 0) };
    })
    .filter((x) => x.all > 0)
    .sort((a, b) => b.pop - a.pop);
  return (
    <section className="box wide region-deals">
      <h3>
        권역 총판 계약 <em className="h-note">나라마다 계약하지 않고 권역의 남은 나라를 총판 한 곳에 맡겨요. 수수료 {Math.round(ENTRY.regionDiscount * 100)}% 할인</em>
      </h3>
      <ul>
        {rows.map((x) => {
          const block = regionDealBlock(game, x.g);
          const done = x.all - x.left.length;
          return (
            <li key={x.g}>
              <b>{x.name}</b>
              <span className="rd-count">
                <Meter v={done / x.all} />
                <small>
                  {done}/{x.all}개국 진출
                </small>
              </span>
              <small className="dim">{x.left.length ? `남은 시장 인구 ${people(x.pop)}명` : '모두 진출했어요'}</small>
              <button className="btn ghost small" disabled={!!block} title={block ?? undefined} onClick={() => s.dispatch({ type: 'regionDeal', region: x.g })}>
                {x.left.length >= ENTRY.regionMin ? `${x.left.length}개국 계약 ${eok(regionDealCost(game, x.g))}` : x.left.length ? '하나씩 계약해요' : '완료'}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="dim">총판은 수입상과 같은 조건으로 팔아요. 매장은 조금만 닿고 마진을 떼지만, 조사 없이 한 번에 열려요. 나라를 늘리면 공장에서 보낼 김치도 그만큼 더 필요해요.</p>
    </section>
  );
}

export function Global({ game }: { game: GameState }) {
  const s = useStore();
  const [region, setRegion] = useState<string>('all');
  const [sort, setSort] = useState<Sort>('revenue');
  const [only, setOnly] = useState(false);
  let rows = game.countries.map((c, k) => ({ k, c }));
  if (region !== 'all') rows = rows.filter((x) => MARKETS[x.k].region === region);
  if (only) rows = rows.filter((x) => x.c.mode !== 'none');
  const val = (x: (typeof rows)[number]) => (sort === 'revenue' ? x.c.last.revenue : sort === 'profit' ? x.c.last.profit : sort === 'people' ? x.c.i + x.c.d : COUNTRIES[x.k].pop);
  rows.sort((a, b) => val(b) - val(a) || COUNTRIES[b.k].pop - COUNTRIES[a.k].pop);
  const th = (id: Sort, label: string) => (
    <th className={`num sortable ${sort === id ? 'on' : ''}`} onClick={() => setSort(id)}>
      {label}
    </th>
  );
  const known = game.countries
    .map((c, k) => ({ c, k }))
    .filter((x) => x.c.intel)
    .sort((a, b) => b.c.intel!.day - a.c.intel!.day);
  const unknown = COUNTRIES.map((c, k) => ({ c, k }))
    .filter((x) => !game.countries[x.k].intel && x.k !== game.startCountry && !game.informants.some((a) => a.country === x.k))
    .sort((a, b) => b.c.pop * b.c.gdp - a.c.pop * a.c.gdp)
    .slice(0, 8);
  return (
    <>
      <HeadOf role="global" game={game} />
      <div className="office-cols">
        <section className="box">
          <h3>
            정보원 {game.informants.length}/{informantLimit(game)}명
          </h3>
          {game.informants.map((a) => (
            <div className="row-line" key={a.id}>
              <Icon name="informant" size="1.3em" />
              <span>
                {COUNTRIES[a.country].name} · {INFORMANT.levels[a.level].name}
              </span>
              <em>{a.reportOn - game.day}일 뒤 보고</em>
            </div>
          ))}
          {game.informants.length === 0 && <p className="dim">나가 있는 정보원이 없어요. 아래 큰 시장이나 지도에서 나라를 눌러 보내세요.</p>}
          <button className="btn ghost small" disabled={!canHireTeam(game)} onClick={() => s.dispatch({ type: 'hireTeam' })}>
            조사팀 늘리기 {eok(teamCost(game))} · 직원 3명 충원
          </button>
          <h3 className="spaced">아직 모르는 큰 시장</h3>
          <table className="tbl">
            <tbody>
              {unknown.map(({ c, k }) => (
                <tr key={k} className="click" onClick={() => s.showCountry(k)}>
                  <td>{c.name}</td>
                  <td className="dim">{regionName(k)}</td>
                  <td className="num">{people(c.pop)}명</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="box">
          <h3>받은 보고서 {known.length}건</h3>
          <ul className="report-list">
            {known.map(({ k, c }) => (
              <li key={k} onClick={() => s.openReport(k)}>
                <b>{COUNTRIES[k].name}</b>
                <span>{reportHeadline(game, k)}</span>
                <small>
                  {INFORMANT.levels[c.intel!.level].name} · {dateOf(c.intel!.day)}
                </small>
              </li>
            ))}
            {known.length === 0 && <li className="dim">아직 받은 보고서가 없어요.</li>}
          </ul>
        </section>
        <RegionDeals game={game} />
        <section className="box wide lazy">
          <div className="filter-row">
            <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="권역">
              <option value="all">전체 권역</option>
              {Object.entries(REGION_NAMES).map(([r, n]) => (
                <option key={r} value={r}>
                  {n}
                </option>
              ))}
            </select>
            <label className="check-inline">
              <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> 진출한 나라만
            </label>
            <small className="dim">나라를 누르면 지도로 돌아가 시장 카드가 열려요</small>
          </div>
          <div className="tbl-scroll">
            <table className="tbl big">
              <thead>
                <tr>
                  <th>나라</th>
                  <th>권역</th>
                  <th>진출 방식</th>
                  <th>조사</th>
                  {th('pop', '인구')}
                  {th('people', '고객')}
                  <th className="num">취향</th>
                  <th className="num">매장</th>
                  <th className="num">채움</th>
                  {th('revenue', '월 매출')}
                  {th('profit', '월 이익')}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ k, c }) => (
                  <tr key={k} className="click" onClick={() => s.showCountry(k)}>
                    <td>{COUNTRIES[k].name}</td>
                    <td className="dim">{regionName(k)}</td>
                    <td>{k === game.startCountry ? '본사' : MODE_NAME[c.mode]}</td>
                    <td>{k === game.startCountry ? '-' : c.intel ? INFORMANT.levels[c.intel.level].name : game.informants.some((a) => a.country === k) ? '조사 중' : ''}</td>
                    <td className="num">{people(COUNTRIES[k].pop)}</td>
                    <td className="num">{people(c.i + c.d)}</td>
                    <td className="num">{c.mode === 'none' ? '' : percent(c.appeal)}</td>
                    <td className="num">{c.mode === 'none' ? '' : percent(c.coverage)}</td>
                    <td className={`num ${c.mode !== 'none' && c.fill < 0.9 ? 'neg' : ''}`}>{c.mode === 'none' || c.mode === 'license' ? '' : percent(c.fill)}</td>
                    <td className="num">{c.mode === 'none' ? '' : eok(c.last.revenue)}</td>
                    <td className={`num ${c.last.profit < 0 ? 'neg' : ''}`}>{c.mode === 'none' ? '' : eok(c.last.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
