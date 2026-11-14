import { useState } from 'react';
import { store, useStore } from '../game/store';
import { launchVars, useExit } from './motion';
import { SettingsPanel } from './SettingsPanel';
import { asset } from './util';
import { grouped } from '../data/korean';

function Records({ onClose, leaving }: { onClose: () => void; leaving: boolean }) {
  const s = useStore();
  const best = s.profile.best;
  return (
    <div className={`sheet-back ${leaving ? 'leaving' : ''}`} onClick={onClose}>
      <div className={`sheet records launch ${leaving ? 'leaving' : ''}`} style={launchVars()} onClick={(e) => e.stopPropagation()}>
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
}

export function TitleScreen() {
  const s = useStore();
  const [want, setWant] = useState<null | 'records' | 'settings'>(null);
  // The sheet grows out of the menu item that opened it, and shrinks back into it.
  const [sheet, leaving] = useExit(want, 300);
  const open = (which: 'records' | 'settings') => {
    store.markLaunch();
    setWant(which);
  };
  const saved = s.savedSummary();
  return (
    <div className="title" style={{ backgroundImage: `url(${asset('images/moments/title_ceo.webp')})` }}>
      <div className="title-shade" />
      <div className="title-body">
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
            <button className="menu-item strong" onClick={() => store.continueGame()}>
              이어하기
              <small>
                주식회사 {saved.name} · {saved.day}일째
              </small>
            </button>
          )}
          <button className={`menu-item ${saved ? '' : 'strong'}`} onClick={() => store.newGameFlow()}>
            회사 세우기
          </button>
          <button className="menu-item" onClick={() => open('records')}>
            사업 기록
          </button>
          <button className="menu-item" onClick={() => open('settings')}>
            설정
          </button>
        </nav>
      </div>
      <p className="title-note">개인 작업물이에요. 지구 사진은 NASA, 국경과 주·도 경계는 Natural Earth, 통계는 World Bank, 주·도 인구는 EU 공동연구센터(GHS-POP, © European Union) 자료예요.</p>
      {sheet === 'records' && <Records leaving={leaving} onClose={() => setWant(null)} />}
      {sheet === 'settings' && <SettingsPanel leaving={leaving} onClose={() => setWant(null)} />}
    </div>
  );
}
