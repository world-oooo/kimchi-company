import { AUDIO_ENABLED } from '../audio/audio';
import { useStore } from '../game/store';
import { launchVars } from './motion';

export function SettingsPanel({ onClose, inGame, leaving }: { onClose: () => void; inGame?: boolean; leaving?: boolean }) {
  const s = useStore();
  const set = s.settings;
  return (
    <div className={`sheet-back ${leaving ? 'leaving' : ''}`} onClick={onClose}>
      <div className={`sheet settings launch ${leaving ? 'leaving' : ''}`} style={launchVars()} onClick={(e) => e.stopPropagation()}>
        <h2>설정</h2>
        {AUDIO_ENABLED && (
          <>
            <label className="slider">
              <span>효과음</span>
              <input type="range" min={0} max={1} step={0.05} value={set.sfx} onChange={(e) => s.updateSettings({ sfx: Number(e.target.value) })} />
            </label>
            <label className="slider">
              <span>음악</span>
              <input type="range" min={0} max={1} step={0.05} value={set.music} onChange={(e) => s.updateSettings({ music: Number(e.target.value) })} />
            </label>
          </>
        )}
        <label className="check">
          <input type="checkbox" checked={set.tips} onChange={(e) => s.updateSettings({ tips: e.target.checked })} />
          <span>
            도움말 보기
            <small>처음 하는 분께 필요한 순간마다 짧게 알려 드려요.</small>
          </span>
        </label>
        <p className="keys">
          마우스 휠로 확대, 끌어서 이동. <kbd>스페이스</kbd> 일시정지 <kbd>1</kbd>
          <kbd>2</kbd>
          <kbd>3</kbd> 속도 <kbd>H</kbd> 동전 전체 수확 <kbd>K</kbd> 스킬 트리 <kbd>E</kbd> 본사 경영실 <kbd>Esc</kbd> 닫기
        </p>
        <div className="sheet-actions">
          {inGame && (
            <button className="btn ghost" onClick={() => s.quitToTitle()}>
              저장하고 제목으로
            </button>
          )}
          <button className="btn primary" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
