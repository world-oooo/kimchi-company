// The kimchi laboratories: where research points come from, and the way into the skill tree.
import type { CSSProperties } from 'react';
import { BRANCHES, SKILLS } from '../../data/skills';
import { COUNTRIES } from '../../data/world';
import { useStore } from '../../game/store';
import { DEEP, RP_TRADE } from '../../sim/constants';
import { deepBlock, deepCost, deepEffect, deepLevel, deepNext, deepOpen, licenceValue, rpReserve } from '../../sim/deep';
import { canBuild, siteCost } from '../../sim/ops';
import { affordable, branchProgress, coinRate, coinsWaiting, labMonthly, labsMonthly, learntIn, skillCost, skillOpen } from '../../sim/skills';
import type { GameState, RpAuto, RpSource } from '../../sim/types';
import { Icon } from '../Icon';
import { eok } from '../util';
import { HeadOf, Kpi } from './parts';

const SOURCE_NAME: Record<RpSource, string> = { coins: '동전', labs: '연구소', reports: '시장 보고서', spies: '산업 스파이', news: '호재', firsts: '첫 성과' };

const pct1 = (v: number) => `${(v * 100).toFixed(1).replace(/\.0$/, '')}%`;
/** What a branch's deep research does, for an amount of it. */
const DEEP_WORD: Record<string, (v: number) => string> = {
  kimchi: (v) => `모든 김치 취향 +${(v * 100).toFixed(1).replace(/\.0$/, '')}%p`,
  tech: (v) => `원료비 -${pct1(v)}`,
  hq: (v) => `본사·법인 운영비 -${pct1(v)}`,
  rival: (v) => `경쟁사 성장 -${pct1(v)}`,
  star: (v) => `광고 효과 +${pct1(v)}`,
  local: (v) => `매장 도달 +${pct1(v)}`,
};
const AUTO_NAME: Record<RpAuto, string> = { keep: '모아 두기', deep: '심화 연구', cash: '기술 수출' };

/** Where points go once the tree has little left to give: deep research, licences, publicity, and a standing order. */
function DeepResearch({ game }: { game: GameState }) {
  const s = useStore();
  const auto = game.rpAuto ?? 'keep';
  return (
    <section className="box wide deep">
      <h3>
        심화 연구 <em className="h-note">스킬을 다 배운 뒤에도 연구 포인트를 쓸 곳이에요. 단계마다 조금씩 비싸지고 효과는 조금씩 줄어요</em>
      </h3>
      <ul className="deep-rows">
        {BRANCHES.map((b) => {
          const lv = deepLevel(game, b.id);
          const open = deepOpen(game, b.id);
          const block = deepBlock(game, b.id);
          return (
            <li key={b.id} className={open ? '' : 'locked'} style={{ '--b': b.color } as CSSProperties}>
              <Icon name={b.icon} size="1.4em" />
              <b>
                {b.name} <small>{lv}단계</small>
              </b>
              <span>{lv ? DEEP_WORD[b.id](deepEffect(game, b.id)) : open ? '아직 연구하지 않았어요' : `이 갈래 스킬을 ${DEEP.opens}개 배우면 열려요 (${learntIn(game, b.id)}/${DEEP.opens})`}</span>
              <button className="btn ghost small" disabled={!!block} title={block ?? undefined} onClick={() => s.dispatch({ type: 'deep', branch: b.id })}>
                +1단계 {deepCost(game, b.id)}포인트 · {DEEP_WORD[b.id](deepNext(game, b.id))}
              </button>
            </li>
          );
        })}
      </ul>
      <h4>남는 포인트 바꾸기</h4>
      <div className="short-fixes">
        <button className="short-fix" disabled={game.rp < RP_TRADE.lot} onClick={() => s.dispatch({ type: 'convertRp', to: 'cash' })}>
          <b>
            기술 수출 {RP_TRADE.lot}포인트 → {eok(licenceValue(game))}
          </b>
          <small>쓰지 않는 레시피와 공정 기술을 해외 업체에 팔아요. 매출이 클수록 비싸게 팔려요</small>
        </button>
        <button className="short-fix" disabled={game.rp < RP_TRADE.lot} onClick={() => s.dispatch({ type: 'convertRp', to: 'brand' })}>
          <b>연구 성과 발표 {RP_TRADE.lot}포인트 → 인지도</b>
          <small>파는 모든 나라에서 인지도가 남은 몫의 {Math.round(RP_TRADE.brand * 100)}%만큼 올라요</small>
        </button>
      </div>
      <div className="rp-auto">
        <span>매달 말 남는 포인트</span>
        <div className="seg" role="group" aria-label="남는 연구 포인트">
          {(['keep', 'deep', 'cash'] as RpAuto[]).map((m) => (
            <button key={m} className={auto === m ? 'on' : ''} aria-pressed={auto === m} onClick={() => s.dispatch({ type: 'rpAuto', mode: m })}>
              {AUTO_NAME[m]}
            </button>
          ))}
        </div>
        <small className="dim">{auto === 'keep' ? '그대로 모아 둬요' : `${rpReserve(game)}포인트(지금 배울 수 있는 가장 비싼 스킬 몫)는 남기고 나머지를 ${auto === 'deep' ? '가장 싼 심화 연구에 넣어요' : '기술 수출로 팔아요'}`}</small>
      </div>
      <p className="dim">경쟁사 공세가 오면 경쟁사 동향에서 연구 포인트로 특허·법무 대응을 해 막을 수도 있어요.</p>
    </section>
  );
}

export function Rnd({ game }: { game: GameState }) {
  const s = useStore();
  const labs = game.sites.filter((x) => x.kind === 'lab');
  const home = game.startCountry;
  const ready = affordable(game);
  const total = Object.values(game.rpFrom).reduce((a, b) => a + b, 0);
  const learnt = SKILLS.filter((x) => game.done[x.id]).length;
  return (
    <>
      <HeadOf role="rnd" game={game} />
      <div className="kpis">
        <Kpi label="연구 포인트" value={`${game.rp}`} note={ready.length ? `지금 배울 수 있는 스킬 ${ready.length}개` : learnt === SKILLS.length ? '스킬을 다 배웠어요 · 심화 연구에 써요' : '조금 더 모아야 해요'} icon="lab" />
        <Kpi label="지도에 떠 있는 동전" value={`+${Math.floor(coinsWaiting(game))}`} note={`한 달에 약 ${(coinRate(game) * 30).toFixed(1)}개씩 떠요`} icon="coins" />
        <Kpi label="연구소" value={labsMonthly(game) > 0 ? `월 +${labsMonthly(game).toFixed(1)}` : '없음'} note={`${labs.length}곳`} icon="microscope" />
        <Kpi label="배운 스킬" value={`${learnt} / ${SKILLS.length}`} note={`지금까지 ${game.rpEarned} 포인트`} icon="medal" />
      </div>
      <div className="office-cols">
        <section className="box">
          <h3>스킬 트리</h3>
          <p className="dim">연구 포인트로 새 김치, 공정, 경영, 경쟁·첩보, 스타 마케팅, 현지화 여섯 갈래를 배워요.</p>
          {BRANCHES.map((b) => {
            const p = branchProgress(game, b.id);
            const next = SKILLS.filter((x) => x.branch === b.id && skillOpen(game, x.id)).sort((a, c) => skillCost(game, a.id) - skillCost(game, c.id))[0];
            return (
              <button key={b.id} className="branch-row" style={{ '--b': b.color } as CSSProperties} onClick={() => s.openSkills(next?.id ?? null)}>
                <Icon name={b.icon} size="1.4em" />
                <b>{b.name}</b>
                <span className="branch-pips">
                  {Array.from({ length: p.total }, (_, i) => (
                    <i key={i} className={i < p.done ? 'on' : ''} />
                  ))}
                </span>
                <em>{next ? `다음: ${next.short ?? next.name} · ${skillCost(game, next.id)}` : '모두 배웠어요'}</em>
              </button>
            );
          })}
          <button className="btn primary" onClick={() => s.openSkills()}>
            스킬 트리 열기
          </button>
        </section>
        <section className="box">
          <h3>연구소 {labs.length}곳</h3>
          {labs.map((x) => (
            <div className="row-line" key={x.country}>
              <Icon name="lab" size="1.3em" />
              <b>{COUNTRIES[x.country].name}</b>
              <span className="dim">{x.readyOn > game.day ? `공사 중 · ${x.readyOn - game.day}일` : '연구원 8명'}</span>
              <em>{x.readyOn > game.day ? '' : `월 +${labMonthly(game, x.country).toFixed(1)}`}</em>
            </div>
          ))}
          {!labs.some((x) => x.country === home) && (
            <button className="btn ghost small" disabled={!canBuild(game, 'lab', home)} onClick={() => s.dispatch({ type: 'build', kind: 'lab', country: home })}>
              본사에 연구소 짓기 {eok(siteCost(game, 'lab', home))} · 월 +{labMonthly(game, home).toFixed(1)}
            </button>
          )}
          <p className="dim">연구소는 매달 연구 포인트를 만들고, 그 권역 입맛에 맞춘 김치로 취향 점수를 올려 줘요. 해외 연구소는 법인이 있는 나라의 시장 카드에서 지어요. 잘사는 나라일수록 많이 만들어요.</p>
          <h3 className="spaced">포인트가 온 곳</h3>
          {total > 0 ? (
            <ul className="st-sources in-office">
              {(Object.keys(SOURCE_NAME) as RpSource[])
                .filter((k) => game.rpFrom[k] > 0)
                .sort((a, b) => game.rpFrom[b] - game.rpFrom[a])
                .map((k) => (
                  <li key={k}>
                    <span>{SOURCE_NAME[k]}</span>
                    <i>
                      <b style={{ width: `${(game.rpFrom[k] / total) * 100}%` }} />
                    </i>
                    <em>{Math.round(game.rpFrom[k])}</em>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="dim">아직 모은 포인트가 없어요. 지도의 동전부터 수확해 보세요.</p>
          )}
        </section>
        <DeepResearch game={game} />
      </div>
    </>
  );
}
