import { useStore } from '../game/store';

export function SettingsPanel({ onClose, inGame }: { onClose: () => void; inGame?: boolean }) {
  const s = useStore();
  const set = s.settings;
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet settings" onClick={(e) => e.stopPropagation()}>
        <h2>설정</h2>
        <label className="slider">
          <span>효과음</span>
          <input type="range" min={0} max={1} step={0.05} value={set.sfx} onChange={(e) => s.updateSettings({ sfx: Number(e.target.value) })} />
        </label>
        <label className="slider">
          <span>음악</span>
          <input type="range" min={0} max={1} step={0.05} value={set.music} onChange={(e) => s.updateSettings({ music: Number(e.target.value) })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={set.autoPop} onChange={(e) => s.updateSettings({ autoPop: e.target.checked })} />
          <span>
            핀 자동 수집
            <small>누르기 어려울 때 쓰세요. 나타나고 하루 뒤에 저절로 모여요.</small>
          </span>
        </label>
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
          <kbd>3</kbd> 속도 <kbd>E</kbd> 김치 <kbd>W</kbd> 세계 시장 <kbd>Esc</kbd> 닫기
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
