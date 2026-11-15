// Finding a country by name: F (or the magnifier on the news bar) opens a box under the news bar; type
// a name, pick with the arrow keys and Enter, and the map flies there with the country's card open.
// The way to choose a country from the keyboard, and quicker than hunting the map for a small one.
import { useEffect, useMemo, useRef, useState } from 'react';
import { COUNTRIES } from '../data/world';
import { useStore } from '../game/store';
import type { GameState } from '../sim/types';

/** The first consonant of each Hangul syllable, so "ㅁㄱ" finds 몽골. */
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const initials = (text: string) =>
  [...text]
    .map((ch) => {
      const code = ch.charCodeAt(0) - 0xac00;
      return code >= 0 && code < 11172 ? INITIALS[Math.floor(code / 588)] : ch;
    })
    .join('');

const ENTRIES = COUNTRIES.map((c, k) => ({ k, name: c.name, en: c.nameEn.toLowerCase(), init: initials(c.name) })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));

function matches(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const onlyInitials = [...q].every((ch) => INITIALS.includes(ch));
  const hits = ENTRIES.filter((e) => e.name.includes(q) || e.en.includes(q) || (onlyInitials && e.init.includes(q)));
  // Names that start with what was typed come first.
  return hits.sort((a, b) => Number(!(a.name.startsWith(q) || a.en.startsWith(q) || a.init.startsWith(q))) - Number(!(b.name.startsWith(q) || b.en.startsWith(q) || b.init.startsWith(q)))).slice(0, 8);
}

function status(game: GameState, k: number): string {
  const c = game.countries[k];
  if (k === game.startCountry) return '본사';
  if (c.mode === 'branch' || c.mode === 'jv') return '판매법인';
  if (c.mode === 'importer') return '수출 중';
  if (c.mode === 'license') return '라이선스';
  if (game.informants.some((a) => a.country === k)) return '정보원 가는 중';
  if (c.intel) return '보고서 있음';
  return '';
}

export function CountryFind({ game }: { game: GameState }) {
  const s = useStore();
  const [query, setQuery] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useMemo(() => matches(query), [query]);
  useEffect(() => {
    input.current?.focus();
  }, []);
  const go = (k: number) => {
    s.closeFind();
    s.showCountry(k);
  };
  return (
    <div className="find" role="search">
      <input
        ref={input}
        autoFocus
        value={query}
        placeholder="나라 이름 (예: 몽골, ㅁㄱ, Mongolia)"
        aria-label="나라 찾기"
        aria-controls="find-list"
        aria-activedescendant={list[at] ? `find-${list[at].k}` : undefined}
        onChange={(e) => {
          setQuery(e.target.value);
          setAt(0);
        }}
        onBlur={() => window.setTimeout(() => s.closeFind(), 150)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            s.closeFind();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAt((i) => Math.min(list.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter' && list[at]) {
            e.preventDefault();
            go(list[at].k);
          }
        }}
      />
      {query.trim() && (
        <ul id="find-list" role="listbox" aria-label="찾은 나라">
          {list.map((e, i) => (
            <li key={e.k} id={`find-${e.k}`} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onMouseDown={(ev) => ev.preventDefault()} onClick={() => go(e.k)} onMouseEnter={() => setAt(i)}>
              <b>{e.name}</b>
              <small>{status(game, e.k)}</small>
            </li>
          ))}
          {list.length === 0 && <li className="none">그런 이름의 나라가 없어요</li>}
        </ul>
      )}
    </div>
  );
}
