import { useEffect, useState } from 'react';
import { COUNTRIES } from '../data/world';
import { useStore } from '../game/store';
import { countryTags, Routes } from './CountryFacts';
import { people } from './util';

/** Moving head office before the company starts. Optional, reached from the name screen. */
export function PickScreen() {
  const s = useStore();
  const [, force] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => force((n) => n + 1), 120);
    return () => window.clearInterval(id);
  }, []);
  const k = s.selected >= 0 ? s.selected : s.hover;
  const c = k >= 0 ? COUNTRIES[k] : null;
  return (
    <div className="pick-ui">
      <button className="back on-map" onClick={() => s.go('name')}>
        ← 뒤로
      </button>
      <div className="pick-head">
        <h2>본사를 어느 나라에 둘까요?</h2>
        <p className="pick-hint">본사 나라에서는 더 빨리 팔려요. 공항과 항구가 많은 나라는 세계로 빨리 나가요.</p>
      </div>
      {c && (
        <div className={`pick-card ${s.selected >= 0 ? 'chosen' : ''}`}>
          <div className="pick-card-main">
            <strong>{c.name}</strong>
            <span>인구 {people(c.pop)}명</span>
            <span className="tags">
              {countryTags(k).map((t) => (
                <em key={t}>{t}</em>
              ))}
            </span>
            <Routes k={k} game={null} />
          </div>
          {s.selected >= 0 && (
            <button className="btn primary" onClick={() => s.confirmPick()}>
              여기에 본사 두기
            </button>
          )}
        </div>
      )}
    </div>
  );
}
