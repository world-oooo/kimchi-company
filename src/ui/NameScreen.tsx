import { useEffect, useRef, useState } from 'react';
import { useStore } from '../game/store';
import { homeName } from '../sim/origin';
import { Cutout } from './Icon';
import { randomName } from './util';

/** The only thing a new company needs is a name. */
export function NameScreen() {
  const s = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [example] = useState(randomName);
  const ready = s.setup.name.trim().length > 0;

  useEffect(() => {
    input.current?.focus();
  }, []);

  const setName = (name: string) => s.setSetup({ name });
  const next = () => {
    if (ready) s.go('setup');
  };

  return (
    <div className="screen name-screen">
      <button className="back" onClick={() => s.go('title')}>
        ← 처음으로
      </button>
      <div className="name-box">
        <span className="setup-spot">
          <Cutout kimchi="baechu" />
        </span>
        <h1>회사 이름을 지어 주세요</h1>
        <div className="name-input">
          <span>주식회사</span>
          <input
            ref={input}
            value={s.setup.name}
            maxLength={16}
            placeholder={example}
            aria-label="회사 이름"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              // Enter also confirms a Korean syllable being composed, and that must not submit the name.
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) next();
            }}
          />
        </div>
        <p className="name-note">
          한반도가 하나가 된 해, 평양에서 부산까지 7,800만 명의 밥상이 한 시장이 됐어요. 공장 하나와 배추김치 한 가지로 시작해 세계 1위 김치 회사로 키워요.
        </p>
        <div className="name-actions">
          <button
            type="button"
            className="link"
            onClick={() => {
              setName(randomName());
              input.current?.focus();
            }}
          >
            이름 추천받기
          </button>
          <button className="btn primary" disabled={!ready} onClick={next}>
            다음
          </button>
        </div>
        <p className="name-hq">본사 {homeName()} · 서울</p>
      </div>
    </div>
  );
}
