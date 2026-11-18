import { KIMCHIS } from '../data/kimchis';
import { tariffOf } from '../data/markets';
import { COUNTRIES } from '../data/world';
import { useStore } from '../game/store';
import { engine } from '../render/engine';
import { CHANNELS, INFORMANT } from '../sim/constants';
import { cageOf, hasProduct, marketRisk, MARKETS, regionName, shelfPrice } from '../sim/market';
import { believedPref, canEnter, lineupSwap, MODE_NAME, reportHeadline, setupCost, tasteWord } from '../sim/ops';
import { shortOfKimchi } from '../sim/proposals';
import type { GameState } from '../sim/types';
import { Cutout } from './Icon';
import { Stars } from './MarketSheet';
import { asset, eok, people } from './util';
import { grouped } from '../data/korean';
import { useDialogFocus } from './focus';

function Distance({ label, v }: { label: string; v: number }) {
  return (
    <div className="rp-dist">
      <span>{label}</span>
      <Stars value={v} />
    </div>
  );
}

/** What the report means for the decisions: whether to go in, with which kimchi, and into which shops. */
function Verdict({ k, game, rows }: { k: number; game: GameState; rows: { p: (typeof KIMCHIS)[number]; v: number }[] }) {
  const s = useStore();
  const c = game.countries[k];
  const best = rows.find((x) => hasProduct(game, x.p.id));
  const develop = rows.find((x) => !hasProduct(game, x.p.id));
  const worth = develop && develop.v > (best?.v ?? 0) + 0.1 ? develop : null;
  const go = !best ? '' : best.v >= 0.6 ? '수입상으로 바로 시작해 볼 만해요' : best.v >= 0.45 ? '조금 팔아 보며 지켜볼 만해요' : '가진 김치로는 팔기 어려워요';
  const shops = MARKETS[k].main.map((id) => CHANNELS[id].name).join(', ');
  const swap = c.mode === 'none' ? null : lineupSwap(game, k);
  return (
    <div className="report-verdict">
      <b>판단</b>
      <ul>
        {best && (
          <li className={best.v >= 0.45 ? 'good' : 'bad'}>
            가진 김치 중 {best.p.name}({Math.round(best.v * 100)}점)이 가장 맞아요. {c.mode === 'none' ? go : c.lineup.includes(best.p.id) ? '지금 매대에 있어요' : '매대에 올리면 좋아요'}
            {swap && (swap.on.length > 0 || swap.off.length > 0) && (
              <>
                {' '}
                <button className="ms-link" disabled={swap.cost > game.cash} onClick={() => s.dispatch({ type: 'fitLineup', country: k })}>
                  {swap.liked ? '좋아하는 김치로 한번에 바꾸기' : '가장 맞는 김치로 한번에 바꾸기'}
                  {swap.cost > 0 && ` (진열비 ${eok(swap.cost)})`}
                </button>
              </>
            )}
          </li>
        )}
        {worth && (
          <li>
            {worth.p.name}({Math.round(worth.v * 100)}점)을 개발하면 더 잘 맞아요.{' '}
            <button
              className="ms-link"
              onClick={() => {
                s.closeReport();
                s.openSkills(`p_${worth.p.id}`);
              }}
            >
              스킬 트리에서 보기
            </button>
          </li>
        )}
        <li>
          김치는 주로 {shops}에서 팔려요. 법인을 세우면 그쪽부터 입점해요.
        </li>
      </ul>
    </div>
  );
}

/** The informant's report: which kimchi this country likes, and what doing business there would take. */
export function ReportModal({ k, game }: { k: number; game: GameState }) {
  const s = useStore();
  const box = useDialogFocus<HTMLDivElement>();
  const def = COUNTRIES[k];
  const m = MARKETS[k];
  const c = game.countries[k];
  const intel = c.intel;
  const home = k === game.startCountry;
  const rows = KIMCHIS.map((p, i) => ({ p, v: believedPref(game, k, i) ?? 0 })).sort((a, b) => b.v - a.v);
  const cage = cageOf(game, k);
  const rules = [m.halal ? '할랄 인증이 없으면 큰 매장에 못 들어가요' : '', m.plant >= 0.5 ? '젓갈을 꺼리는 소비자가 많아요' : '', m.strictLabel ? '성분 표시 규정이 까다로워요' : ''].filter(Boolean);
  const risk = marketRisk(k);
  const look = () => {
    s.closeReport();
    s.selected = k;
    engine.setSelected(k);
    engine.focusCountry(k);
    s.notify();
  };
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="report-title" ref={box} tabIndex={-1}>
      <div className="moment report-sheet">
        <img src={asset('images/moments/dept_intel.webp')} alt="" />
        <div className="moment-text">
          <p className="decision-tag">{home ? '본사 시장 자료' : `정보원 보고서 · ${intel ? INFORMANT.levels[intel.level].name : ''}`}</p>
          <h2 id="report-title">{def.name}</h2>
          <p className="report-headline">{reportHeadline(game, k)}</p>
          {intel && intel.level < 3 && <p className="report-caveat">{intel.level === 1 ? '문헌 조사라 많이 틀릴 수 있어요.' : '현장 조사라 조금 틀릴 수 있어요.'} 소비자 패널을 돌리면 거의 정확해져요.</p>}
          <Verdict k={k} game={game} rows={rows} />

          <div className="report-grid">
            <ul className="report-tastes">
              {rows.map(({ p, v }) => (
                <li key={p.id} className={hasProduct(game, p.id) ? 'own' : ''}>
                  <span className="rt-thumb">
                    <Cutout kimchi={p.id} />
                  </span>
                  <span className="rt-name">
                    {p.name}
                    <small>{hasProduct(game, p.id) ? '보유' : '스킬 트리에서 개발'}</small>
                  </span>
                  <Stars value={v} />
                  <em>{tasteWord(v)}</em>
                </li>
              ))}
            </ul>
            <div className="report-side">
              <dl className="report-facts">
                <div>
                  <dt>시장</dt>
                  <dd>
                    {regionName(k)} · {people(def.pop)}명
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
                  <dt>관세</dt>
                  <dd>{Math.round(tariffOf(def.id) * 100)}%</dd>
                </div>
                <div>
                  <dt>매장 가격</dt>
                  <dd>{c.lineup.length ? `kg당 ${grouped(Math.round(shelfPrice(game, k)))}원` : '판매 전'}</dd>
                </div>
                <div>
                  <dt>투자 위험</dt>
                  <dd className={risk >= 0.6 ? 'neg' : ''}>{risk >= 0.6 ? '높아요' : risk >= 0.35 ? '보통이에요' : '낮아요'}</dd>
                </div>
              </dl>
              <p className="report-note">"{m.note}"</p>
              {rules.length > 0 && <p className="report-rules">{rules.join(' · ')}</p>}
              <div className="report-cage">
                <h4>우리 회사와의 거리</h4>
                <Distance label="문화" v={cage.culture} />
                <Distance label="제도" v={cage.admin} />
                <Distance label="지리" v={cage.geo} />
                <Distance label="소득" v={cage.econ} />
                <p>멀수록 법인을 운영하는 비용이 초반에 많이 들어요. 이 권역에서 사업한 시간이 길어지면 줄어요.</p>
              </div>
            </div>
          </div>
          {!home && c.mode === 'none' && shortOfKimchi(game, true) && <p className="ms-warn">공장이 이미 꽉 차 있어요. 지금 열면 다른 나라에 갈 김치를 나눠 써요. 생산본부에서 먼저 증설하세요.</p>}
          <div className="report-actions">
            {!home && c.mode === 'none' && (
              <button className="btn primary" disabled={!canEnter(game, k, 'importer')} onClick={() => s.dispatch({ type: 'enter', country: k, mode: 'importer' })}>
                {MODE_NAME.importer}로 시작 {eok(setupCost(game, k, 'importer'))}
              </button>
            )}
            <button className="btn ghost" onClick={look}>
              이 나라 시장 열기
            </button>
            <button className="btn ghost" onClick={() => s.closeReport()}>
              닫기
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
