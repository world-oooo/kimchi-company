import { useState } from 'react';
import { AUDIO_ENABLED } from '../audio/audio';
import { useStore, type NotifyKind, type NotifyMode } from '../game/store';
import { launchVars } from './motion';
import { Glossary } from './Terms';
import { useDialogFocus } from './focus';
import { PHONE_QUERY, useMedia } from '../game/phone';

/** A row of buttons of which one is on, for a setting with a few values. */
function Choice<T extends string | number>({ label, sub, value, options, onPick }: { label: string; sub?: string; value: T; options: { v: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="choice">
      <span className="choice-label">
        {label}
        {sub && <small>{sub}</small>}
      </span>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.v)} role="radio" aria-checked={o.v === value} className={o.v === value ? 'on' : ''} onClick={() => onPick(o.v)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const NOTIFY_ROWS: { kind: NotifyKind; label: string; sub: string }[] = [
  { kind: 'reports', label: '정보원 보고서', sub: '끄면 나라 카드에서만 볼 수 있어요' },
  { kind: 'events', label: '호재와 악재', sub: '끄면 회사 소식에만 남아요' },
  { kind: 'results', label: '실적·주총·투자 소식', sub: '' },
  { kind: 'spies', label: '스파이 성과', sub: '' },
];

const MODES: { v: NotifyMode; label: string }[] = [
  { v: 'note', label: '알림으로' },
  { v: 'stop', label: '멈추고 보기' },
  { v: 'off', label: '끄기' },
];

export function SettingsPanel({ onClose, inGame, leaving, inert }: { onClose: () => void; inGame?: boolean; leaving?: boolean; inert?: boolean }) {
  const s = useStore();
  const box = useDialogFocus<HTMLDivElement>();
  const [view, setView] = useState<'main' | 'terms'>('main');
  const phone = useMedia(PHONE_QUERY);
  const set = s.settings;
  return (
    <div className={`sheet-back ${leaving ? 'leaving' : ''}`} onClick={onClose} inert={inert}>
      <div className={`sheet settings launch ${leaving ? 'leaving' : ''}`} style={launchVars()} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="설정" ref={box} tabIndex={-1}>
        {view === 'terms' ? (
          <>
            <h2>용어 사전</h2>
            <p className="dim">서류와 카드에 밑줄 친 말에 마우스를 올려도 뜻이 나와요. 뜻풀이 속 밑줄 친 말을 누르면 그 말로 가요.</p>
            <Glossary />
            <div className="sheet-actions">
              <button className="btn ghost" onClick={() => setView('main')}>
                설정으로
              </button>
              <button className="btn primary" onClick={onClose}>
                닫기
              </button>
            </div>
          </>
        ) : (
          <>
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
        <Choice
          label="나라 카드를 보는 동안"
          sub="빠른 속도에서도 카드 속 버튼을 차분히 누르게 시간을 늦추거나 멈춰요. 누르고 있는 동안은 언제나 멈춰요."
          value={s.sheetTime}
          options={[
            { v: 'run', label: '그대로' },
            { v: 'slow', label: '1배속' },
            { v: 'pause', label: '멈춤' },
          ]}
          onPick={(sheetTime) => s.updateSettings({ sheetTime })}
        />
        {/* The screen size and the notification choices are for computer screens; a phone keeps its settings as they were. */}
        {!phone && (
          <>
          <Choice
            label="화면 크기"
            sub="버튼과 글자 크기 (컴퓨터 화면)"
            value={set.ui ?? 1}
            options={[
              { v: 0.9, label: '작게' },
              { v: 1, label: '보통' },
              { v: 1.12, label: '크게' },
            ]}
            onPick={(ui) => s.updateSettings({ ui })}
          />
          <fieldset className="notify-set">
            <legend>
              알림
              <small>위험한 일과 처음 있는 일, 결재 서류는 늘 시간을 멈춰요.</small>
            </legend>
            {NOTIFY_ROWS.map((r) => (
              <Choice key={r.kind} label={r.label} sub={r.sub || undefined} value={s.notifyMode(r.kind)} options={MODES} onPick={(m) => s.updateSettings({ notify: { ...set.notify, [r.kind]: m } })} />
            ))}
          </fieldset>
          </>
        )}
        <p className="keys">
          마우스 휠로 확대, 끌어서 이동.{' '}
          {!phone && (
            <>
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> 또는 방향키로 지도 이동(<kbd>Shift</kbd> 빠르게) <kbd>+</kbd>
              <kbd>-</kbd> 확대·축소{' '}
            </>
          )}
          <kbd>스페이스</kbd> 일시정지 <kbd>1</kbd>
          <kbd>2</kbd>
          <kbd>3</kbd> 속도 <kbd>H</kbd> 동전 전체 수확 <kbd>K</kbd> 스킬 트리 <kbd>E</kbd> 본사 경영실 {!phone && (
            <>
              <kbd>F</kbd> 나라 찾기 <kbd>L</kbd> 지도 겹쳐 보기{' '}
            </>
          )}
          <kbd>Esc</kbd> 닫기
        </p>
        <div className="sheet-actions">
          {!phone && (
            <button className="btn ghost" onClick={() => setView('terms')}>
              용어 사전
            </button>
          )}
          {inGame && (
            <button className="btn ghost" onClick={() => s.quitToTitle()}>
              저장하고 제목으로
            </button>
          )}
          <button className="btn primary" onClick={onClose}>
            닫기
          </button>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
