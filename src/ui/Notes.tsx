// The notes beside the map: informant reports, spy results, quarterly results, meetings and the good
// and bad news that no longer stop the clock (see game/notify.ts). Each says what happened in a line;
// pressing it opens the full card or report, which does stop the clock while it is read.
// On a phone, or a screen too short for the list, they fold into one line under the counters with the
// newest note's title showing, until pressed.
import { useState } from 'react';
import { COUNTRIES } from '../data/world';
import { FOLD_QUERY, useMedia } from '../game/phone';
import { useStore, type Note } from '../game/store';
import { EVENTS } from '../sim/events';
import { ROLES } from '../data/people';
import { reportHeadline } from '../sim/ops';
import { OFFENSE_NAME } from '../sim/offensive';
import { shortageById } from '../sim/supply';
import type { GameState, Shortage } from '../sim/types';
import { Icon } from './Icon';
import { momentLine, spyLine, type NoteLine } from './MomentModal';
import { CAUSE_NAME, causeLine, FIX_NAME } from './Supply';
import { eok, people, percent } from './util';

/** Notes shown before "더 보기". */
const VISIBLE = 4;

/** The cases a shortage note stands for that still exist, the emptiest shelf first. */
function casesOf(game: GameState, note: Extract<Note, { kind: 'shortage' | 'solved' }>) {
  return note.cases
    .map((id) => shortageById(game, id))
    .filter((x): x is Shortage => !!x)
    .sort((a, b) => a.fill - b.fill);
}

function lineOf(game: GameState, note: Note): NoteLine {
  if (note.kind === 'shortage' || note.kind === 'solved') {
    const cases = casesOf(game, note);
    const x = cases[0];
    if (!x) return { title: note.kind === 'shortage' ? '품절' : '품절 해결', sub: '', tone: 'info', icon: 'cart' };
    const names = cases.map((c) => COUNTRIES[c.country].name);
    const many = cases.length > 1 ? ` ${cases.length}곳` : '';
    if (note.kind === 'shortage') {
      return { title: `품절${many}: ${names.slice(0, 3).join(' · ')}${cases.length > 3 ? ' 외' : ''} 매대 ${percent(x.fill)}`, sub: `원인 ${CAUSE_NAME[x.cause]} · ${causeLine(game, x)}`, tone: 'bad', icon: 'cart' };
    }
    const f = x.fixes[0];
    return { title: `품절 해결${many}: ${names.slice(0, 3).join(' · ')}`, sub: `매대 채움 ${percent(x.fill0)} → ${percent(x.fill)}${f ? ` · ${FIX_NAME[f.kind]} 뒤 ${x.closed - f.day}일` : ' · 저절로 풀렸어요'}`, tone: 'good', icon: 'thumbup' };
  }
  if (note.kind === 'delegated') {
    const total = note.items.reduce((a, b) => a + b.cost, 0);
    const last = note.items[note.items.length - 1];
    return { title: `위임 처리 ${note.items.length}건${total > 0 ? ` · ${eok(total)}` : ''}`, sub: `${ROLES[last.role].name}: ${last.title}`, tone: 'info', icon: 'briefcase' };
  }
  if (note.kind === 'review') return { title: note.title, sub: note.lines[0] ?? '', tone: note.good ? 'good' : 'bad', icon: note.site === 'lab' ? 'lab' : 'factory' };
  if (note.kind === 'offensive') {
    const o = game.offensives?.find((x) => x.id === note.offensive);
    if (!o) return { title: '경쟁사 공세', sub: '', tone: 'info', icon: 'pricewar' };
    const name = `${game.rivals[o.rival]?.name ?? '경쟁사'} ${OFFENSE_NAME[o.kind]}`;
    const where = COUNTRIES[o.country].name;
    if (game.day >= o.end)
      return { title: `공세 끝: ${name}`, sub: `${where} · 잃은 매출 약 ${eok(o.lost)}${(o.defected ?? 0) >= 1 ? ` · 손님 ${people(o.defected ?? 0)}명 이탈` : ''}${o.counter ? '' : ' · 대응하지 않았어요'}`, tone: o.lost < 1 ? 'good' : 'info', icon: 'pricewar' };
    if (game.day < o.start) return { title: `공세 예고: ${name}`, sub: `${where} D-${o.start - game.day} · ${o.counter ? '대응을 마쳤어요' : '눌러서 대응을 고르세요'}`, tone: 'bad', icon: 'pricewar' };
    return { title: `공세 중: ${name}`, sub: `${where} · ${o.counter ? `남은 위력 ${percent(o.power)} · ${o.end - game.day}일 남음` : '아직 대응하지 않았어요'}`, tone: 'bad', icon: 'pricewar' };
  }
  if (note.kind === 'treasury') {
    const last = note.items[note.items.length - 1];
    return { title: `재무팀 자동 운용 ${note.items.length}건`, sub: last.text, tone: 'info', icon: 'bank' };
  }
  if (note.kind === 'report') {
    const names = note.countries.map((k) => COUNTRIES[k].name);
    if (names.length === 1) return { title: `정보원 보고서: ${names[0]}`, sub: reportHeadline(game, note.countries[0]), tone: 'info', icon: 'informant' };
    return { title: `정보원 보고서 ${names.length}건`, sub: names.slice(0, 4).join(' · ') + (names.length > 4 ? ` 외 ${names.length - 4}곳` : ''), tone: 'info', icon: 'informant' };
  }
  if (note.kind === 'event') {
    const def = EVENTS[note.card.kind];
    const good = note.card.tone === 'good';
    const first = def?.lines(game, note.card.data)[0];
    return { title: def ? def.title(game, note.card.data) : '소식', sub: first ? `${first.good ? '▲' : '▼'} ${first.text}` : '', tone: good ? 'good' : 'bad', icon: good ? 'thumbup' : 'warn' };
  }
  return note.group === 'spy' ? spyLine(game, note.moments) : momentLine(game, note.moments[0]);
}

/** Straight to the market that is short, or to the plant that supplies it. */
function ShortageJumps({ game, note }: { game: GameState; note: Extract<Note, { kind: 'shortage' }> }) {
  const s = useStore();
  const x = casesOf(game, note)[0];
  if (!x) return null;
  return (
    <span className="note-jumps">
      <button onClick={() => s.showShortageMarket(x.id)} title="지도에서 이 나라 시장 카드를 열어요">
        <Icon name="store" /> {COUNTRIES[x.country].name} 시장
      </button>
      {x.plant >= 0 && (
        <button onClick={() => s.showShortagePlant(x.id)} title="생산본부에서 이 공장과 품절 원인을 봐요">
          <Icon name="factory" /> {COUNTRIES[x.plant].name} 공장
        </button>
      )}
    </span>
  );
}

export function NoteTray({ game }: { game: GameState }) {
  const s = useStore();
  const foldable = useMedia(FOLD_QUERY);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const notes = s.notes;
  if (!notes.length) return null;
  const folded = foldable && !open;
  const shown = all ? notes : notes.slice(0, VISIBLE);
  const count = (
    <>
      알림 <b>{notes.length}</b>
    </>
  );
  return (
    <section className={`notes ${foldable ? 'foldable' : ''} ${folded ? 'folded' : ''}`} aria-label="알림">
      <header className="notes-head">
        {foldable ? (
          <button className="notes-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
            <span className="notes-count">{count}</span>
            {folded && (
              <span key={notes[0].id} className="notes-latest">
                {lineOf(game, notes[0]).title}
              </span>
            )}
            <i className="notes-caret" aria-hidden />
          </button>
        ) : (
          <span>{count}</span>
        )}
        {!folded && notes.length > 1 && (
          <button onClick={() => s.clearNotes()} title="알림을 모두 지워요. 보고서는 나라 카드에, 소식은 회사 소식에 남아요">
            모두 지우기
          </button>
        )}
      </header>
      {!folded && (
        <ul>
          {shown.map((n) => {
            const line = lineOf(game, n);
            return (
              <li key={n.id} className={`note ${line.tone}`}>
                <button className="note-open" onClick={() => s.openNote(n.id)}>
                  <span className="note-ico" aria-hidden>
                    <Icon name={line.icon} />
                  </span>
                  <span className="note-text">
                    <b>{line.title}</b>
                    {line.sub && <small>{line.sub}</small>}
                  </span>
                </button>
                <button className="note-x" onClick={() => s.dismissNote(n.id)} aria-label="알림 지우기">
                  ×
                </button>
                {n.kind === 'shortage' && <ShortageJumps game={game} note={n} />}
              </li>
            );
          })}
        </ul>
      )}
      {!folded && notes.length > VISIBLE && (
        <button className="notes-more" onClick={() => setAll(!all)}>
          {all ? '접기' : `${notes.length - VISIBLE}건 더 보기`}
        </button>
      )}
    </section>
  );
}
