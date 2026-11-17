import { useState } from 'react';
import { store, today, useStore, type PastGame } from '../game/store';
import { DIFFICULTY } from '../sim/constants';
import { SCENARIO } from '../sim/scenarios';
import { Icon } from './Icon';
import { BACKUP_EVERY, type ShelfEntry } from '../game/saves';
import { launchVars, useExit } from './motion';
import { SettingsPanel } from './SettingsPanel';
import { asset, randomName } from './util';
import { grouped } from '../data/korean';
import { useDialogFocus } from './focus';
import { PHONE_QUERY, useMedia } from '../game/phone';

const REASON: Record<PastGame['reason'], string> = { goal: '세계 1위', bankrupt: '부도', delisted: '상장폐지', dismissed: '대표 해임', takeover: '경영권 상실', deadline: '기한 초과' };

const dateText = (at: number) => {
  const d = new Date(at);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
};

function Records({ onClose, leaving }: { onClose: () => void; leaving: boolean }) {
  const s = useStore();
  const box = useDialogFocus<HTMLDivElement>();
  const phone = useMedia(PHONE_QUERY);
  const best = s.profile.best;
  // The past games and achievements are for computer screens; a phone shows the records as before.
  if (phone)
    return (
      <div className={`sheet-back ${leaving ? 'leaving' : ''}`} onClick={onClose}>
        <div className={`sheet records launch ${leaving ? 'leaving' : ''}`} style={launchVars()} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="사업 기록" ref={box} tabIndex={-1}>
          <h2>사업 기록</h2>
          {best ? (
            <dl className="records-list">
              <div>
                <dt>세계 1위 달성</dt>
                <dd>{best.wins}번</dd>
              </div>
              <div>
                <dt>가장 빠른 기록</dt>
                <dd>{(best.bestDay / 360).toFixed(1)}년</dd>
              </div>
              <div>
                <dt>최고 별점</dt>
                <dd className="stars">{'★'.repeat(best.stars)}</dd>
              </div>
              <div>
                <dt>최고 점수</dt>
                <dd>{grouped(best.score)}</dd>
              </div>
            </dl>
          ) : (
            <p className="dim">아직 세계 1위에 오른 적이 없어요</p>
          )}
          <button className="btn ghost" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    );
  const played = s.profile.played ?? 0;
  const losses = s.profile.losses ?? 0;
  const history = s.profile.history ?? [];
  const achievements = s.achievementList();
  const earned = achievements.filter((a) => a.at).length;
  const daily = s.profile.daily?.[today()];
  return (
    <div className={`sheet-back ${leaving ? 'leaving' : ''}`} onClick={onClose}>
      <div className={`sheet records launch ${leaving ? 'leaving' : ''}`} style={launchVars()} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="사업 기록" ref={box} tabIndex={-1}>
        <h2>사업 기록</h2>
        <dl className="records-list">
          <div>
            <dt>끝낸 판</dt>
            <dd>
              {played}판 <small className="dim">(세계 1위 {best?.wins ?? 0} · 실패 {losses})</small>
            </dd>
          </div>
          {best && (
            <>
              <div>
                <dt>가장 빠른 기록</dt>
                <dd>{(best.bestDay / 360).toFixed(1)}년</dd>
              </div>
              <div>
                <dt>최고 별점</dt>
                <dd className="stars">{'★'.repeat(best.stars)}</dd>
              </div>
              <div>
                <dt>최고 점수</dt>
                <dd>{grouped(best.score)}</dd>
              </div>
            </>
          )}
          {daily && (
            <div>
              <dt>오늘의 도전</dt>
              <dd>
                {daily.won ? '세계 1위' : '실패'} · 점수 {grouped(daily.score)}
              </dd>
            </div>
          )}
        </dl>
        {!best && played === 0 && <p className="dim">아직 끝낸 판이 없어요. 이기든 지든 끝까지 가면 여기에 남아요.</p>}
        {history.length > 0 && (
          <section className="past">
            <h3>지난 판</h3>
            <table>
              <thead>
                <tr>
                  <th>회사</th>
                  <th>결과</th>
                  <th>걸린 시간</th>
                  <th>점수</th>
                  <th>조건</th>
                  <th>끝난 날</th>
                </tr>
              </thead>
              <tbody>
                {history.map((g) => (
                  <tr key={g.at} className={g.won ? 'won' : 'lost'}>
                    <td>{g.name}</td>
                    <td>{g.won ? `${'★'.repeat(g.stars)} 세계 1위` : REASON[g.reason]}</td>
                    <td>{(g.day / 360).toFixed(1)}년</td>
                    <td>{grouped(g.score)}</td>
                    <td>
                      {DIFFICULTY[g.difficulty]?.name}
                      {g.scenario !== 'classic' && ` · ${SCENARIO[g.scenario]?.name ?? ''}`}
                      {g.daily && ' · 오늘의 도전'}
                      {g.custom && ' · 세부 설정'}
                    </td>
                    <td>{dateText(g.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        <section className="past">
          <h3>
            업적 <em>{earned} / {achievements.length}</em>
          </h3>
          <ul className="badges">
            {achievements.map((a) => (
              <li key={a.id} className={a.at ? 'on' : ''} title={`${a.name}: ${a.how}${a.opens ? ` (${a.opens}이(가) 열려요)` : ''}${a.at ? ` · ${dateText(a.at)} 달성` : ''}`}>
                <span className="badge-ico">
                  <Icon name={a.at ? a.icon : 'lock'} />
                </span>
                <b>{a.name}</b>
              </li>
            ))}
          </ul>
        </section>
        <button className="btn ghost" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}

const SHELF_KIND: Record<ShelfEntry['kind'], string> = { auto: '자동 백업', company: '보관한 회사', broken: '읽지 못한 저장' };

/** When something went on the shelf, in words. */
function ago(at: number): string {
  const min = Math.round((Date.now() - at) / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const hours = Math.round(min / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.round(hours / 24)}일 전`;
}

/** Saves kept beside the one being played: backups, companies set aside, a save that could not be read. */
function Shelf({ onClose, leaving }: { onClose: () => void; leaving: boolean }) {
  const s = useStore();
  const list = s.shelf();
  const saved = s.savedSummary();
  const box = useDialogFocus<HTMLDivElement>();
  return (
    <div className={`sheet-back ${leaving ? 'leaving' : ''}`} onClick={onClose}>
      <div className={`sheet shelf launch ${leaving ? 'leaving' : ''}`} style={launchVars()} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="shelf-title" ref={box} tabIndex={-1}>
        <h2 id="shelf-title">저장 불러오기</h2>
        <p className="dim">
          자동 백업은 게임 속 {BACKUP_EVERY}일마다 두 개까지, 새 회사를 세울 때 이어하던 회사는 세 개까지 여기에 남아요.
          {saved && ` 하나를 불러오면 지금 이어하던 주식회사 ${saved.name}(${saved.day}일째)이 이 목록으로 옮겨져요.`}
        </p>
        {list.length ? (
          <ul className="shelf-list">
            {list.map((e) => (
              <li key={e.id} className={e.kind}>
                <span className="shelf-kind">{SHELF_KIND[e.kind]}</span>
                <span className="shelf-name">
                  {e.kind === 'broken' ? '읽지 못한 저장' : `주식회사 ${e.name}`}
                  <small>
                    {e.kind === 'broken' ? '보관만 하고 있어요' : `${e.day}일째`} · {ago(e.at)}
                  </small>
                </span>
                {e.kind !== 'broken' && (
                  <button className="btn ghost" disabled={s.busy} onClick={() => void s.restoreShelf(e.id)}>
                    불러오기
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="dim">보관한 저장이 없어요</p>
        )}
        <div className="sheet-actions">
          <button className="btn primary" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

/** Founding a new company while one is saved: says what happens to the one being played. */
function NewOverSaved({ onClose, leaving, onYes, what }: { onClose: () => void; leaving: boolean; onYes: () => void; what: string }) {
  const s = useStore();
  const saved = s.savedSummary();
  const lost = s.shelfWouldDrop();
  return (
    <div className={`sheet-back ${leaving ? 'leaving' : ''}`} onClick={onClose}>
      <div className={`sheet confirm launch ${leaving ? 'leaving' : ''}`} style={launchVars()} onClick={(e) => e.stopPropagation()} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <h2 id="confirm-title">{what}</h2>
        <p>
          이어하던 <b>주식회사 {saved?.name}</b>({saved?.day}일째)이 있어요. 새 회사를 세우면 그 회사는 지워지지 않고 제목 화면의 <b>저장 불러오기</b>에 보관돼요.
        </p>
        {lost.length > 0 && <p className="confirm-warn">보관함이 가득 차서, 가장 오래 보관한 {lost.map((e) => `주식회사 ${e.name}(${e.day}일째)`).join(', ')}은 지워져요.</p>}
        <div className="sheet-actions">
          <button className="btn ghost" onClick={onClose}>
            취소
          </button>
          <button
            className="btn primary"
            autoFocus
            onClick={() => {
              onClose();
              onYes();
            }}
          >
            새 회사 세우기
          </button>
        </div>
      </div>
    </div>
  );
}

export function TitleScreen() {
  const s = useStore();
  const [want, setWant] = useState<null | 'records' | 'settings' | 'shelf' | 'confirm' | 'confirm-daily' | 'confirm-quick'>(null);
  // The sheet grows out of the menu item that opened it, and shrinks back into it.
  const [sheet, leaving] = useExit(want, 300);
  const open = (which: 'records' | 'settings' | 'shelf' | 'confirm' | 'confirm-daily' | 'confirm-quick') => {
    store.markLaunch();
    store.clearNotice();
    setWant(which);
  };
  const saved = s.savedSummary();
  const shelved = s.shelf().length > 0;
  const phone = useMedia(PHONE_QUERY);
  const quiet = (
    <>
      <button className="menu-item" onClick={() => open('records')}>
        사업 기록
      </button>
      <button className="menu-item" onClick={() => open('settings')}>
        설정
      </button>
    </>
  );
  return (
    <div className="title" style={{ backgroundImage: `url(${asset('images/moments/title_ceo.webp')})` }}>
      <div className="title-shade" />
      <div className="title-body" inert={sheet !== null}>
        <h1 className="logo">
          김치
          <br />
          주식회사
          {/* The chief executive's seal, pressed at an angle over the name. */}
          <span className="logo-seal" aria-hidden>
            <i>대표</i>
            <i>이사</i>
          </span>
        </h1>
        <p className="title-line">세계의 식탁은 아직 이 맛을 몰라요.</p>
        <nav className="title-menu">
          {saved && (
            <button className="menu-item strong" aria-busy={s.busy} disabled={s.busy} onClick={() => void store.continueGame()}>
              이어하기
              <small>{s.busy ? '지구를 불러오고 있어요…' : `주식회사 ${saved.name} · ${saved.day}일째`}</small>
            </button>
          )}
          {/* On a phone the menu is as it was: no check before a new company (the old one is still kept). */}
          <button className={`menu-item ${saved ? '' : 'strong'}`} onClick={() => (saved && !phone ? open('confirm') : store.newGameFlow())}>
            회사 세우기
          </button>
          <button className="menu-item" aria-busy={s.busy} disabled={s.busy} onClick={() => (saved && !phone ? open('confirm-quick') : void store.quickStart(randomName()))} title="이름은 추천으로, 난이도는 보통맛, 창업 질문은 첫 답으로 정하고 바로 시작해요">
            바로 시작
            <small>보통맛 · 기본 설정 · 차근차근 배우기</small>
          </button>
          {!phone && (
            <button className="menu-item" onClick={() => (saved ? open('confirm-daily') : store.dailyFlow())} title="오늘 하루 모두가 같은 세계, 같은 창업자, 같은 출발 조건으로 시작해요">
              오늘의 도전
              {s.profile.daily?.[today()] && <small>오늘 최고 점수 {grouped(s.profile.daily[today()].score)}</small>}
            </button>
          )}

          {/* On a computer the two quieter items share a row, so the menu still fits a 768-pixel-high
              screen; on a phone they stay one under the other as before. */}
          {phone ? quiet : <div className="menu-row">{quiet}</div>}
          {shelved && !phone && (
            <button className="menu-link" onClick={() => open('shelf')}>
              저장 불러오기 · 보관한 저장 {s.shelf().length}개
            </button>
          )}
        </nav>
        {s.notice && (
          <p className="title-notice" role="alert">
            {s.notice}
          </p>
        )}
      </div>
      <p className="title-note">개인 작업물이에요. 지구 사진은 NASA, 국경과 주·도 경계는 Natural Earth, 통계는 World Bank, 주·도 인구는 EU 공동연구센터(GHS-POP, © European Union) 자료예요.</p>
      {sheet === 'records' && <Records leaving={leaving} onClose={() => setWant(null)} />}
      {sheet === 'settings' && <SettingsPanel leaving={leaving} onClose={() => setWant(null)} />}
      {sheet === 'shelf' && <Shelf leaving={leaving} onClose={() => setWant(null)} />}
      {sheet === 'confirm' && <NewOverSaved what="새 회사를 세울까요?" onYes={() => store.newGameFlow()} leaving={leaving} onClose={() => setWant(null)} />}
      {sheet === 'confirm-daily' && <NewOverSaved what="오늘의 도전을 시작할까요?" onYes={() => store.dailyFlow()} leaving={leaving} onClose={() => setWant(null)} />}
      {sheet === 'confirm-quick' && <NewOverSaved what="기본 설정으로 바로 시작할까요?" onYes={() => void store.quickStart(randomName())} leaving={leaving} onClose={() => setWant(null)} />}
    </div>
  );
}
