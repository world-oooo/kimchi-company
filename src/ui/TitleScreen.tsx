import { useState } from 'react';
import { store, useStore } from '../game/store';
import { SettingsPanel } from './SettingsPanel';
import { asset } from './util';

function Records({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const best = s.profile.best;
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet records" onClick={(e) => e.stopPropagation()}>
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
              <dd>{best.score.toLocaleString('ko-KR')}</dd>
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
  const [sheet, setSheet] = useState<null | 'records' | 'settings'>(null);
  const saved = s.savedSummary();
  return (
    <div className="title" style={{ backgroundImage: `url(${asset('images/moments/title_ceo.webp')})` }}>
      <div className="title-shade" />
      <div className="title-body">
        <h1 className="logo">
          김치
          <br />
          주식회사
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
          <button className="menu-item" onClick={() => setSheet('records')}>
            사업 기록
          </button>
          <button className="menu-item" onClick={() => setSheet('settings')}>
            설정
          </button>
        </nav>
      </div>
      <p className="title-note">개인 작업물이에요. 지구 사진은 NASA, 국경은 Natural Earth, 통계는 World Bank 자료예요.</p>
      {sheet === 'records' && <Records onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsPanel onClose={() => setSheet(null)} />}
    </div>
  );
}
