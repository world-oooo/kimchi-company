// Cards that stop the clock until they are read: the briefing on the first day, a department of head
// office opening, and good or bad news from outside. Each ends with one button.
import { useEffect, useRef, useState } from 'react';
import { isPhone } from '../game/phone';
import { useStore } from '../game/store';
import { DIFFICULTY, GOAL } from '../sim/constants';
import { EVENTS } from '../sim/events';
import { founderTitle } from '../sim/origin';
import { FEATURE } from '../sim/unlock';
import type { EventCard, FeatureId, GameState } from '../sim/types';
import { Icon } from './Icon';
import { asset, dateOf, eok, people } from './util';
import { useDialogFocus } from './focus';
import { Terms } from './Terms';

/** Puts the keyboard on the card's button, so Enter or the space bar answers it. */
function useFocus(key: unknown) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [key]);
  return ref;
}

export function EventModal({ card, game }: { card: EventCard; game: GameState }) {
  const s = useStore();
  const button = useFocus(card.id);
  const box = useDialogFocus<HTMLDivElement>();
  const def = EVENTS[card.kind];
  // Caught by the card layer's boundary, which sets the card aside.
  if (!def) throw new Error(`unknown event card: ${card.kind}`);
  const good = card.tone === 'good';
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="event-title" ref={box} tabIndex={-1}>
      <div className={`moment event-card ${card.tone}`}>
        <div className="event-photo">
          <img src={asset(`images/moments/${def.image}.webp`)} alt="" />
          <span className="event-stamp">
            <Icon name={good ? 'thumbup' : 'warn'} size="1.1em" />
            {good ? '호재' : '악재'}
          </span>
        </div>
        <div className="moment-text">
          <time>{dateOf(card.day)}</time>
          <h2 id="event-title">{def.title(game, card.data)}</h2>
          <p>
            <Terms text={def.body(game, card.data)} />
          </p>
          <ul className="event-lines">
            {def.lines(game, card.data).map((line) => (
              <li key={line.text} className={line.good ? 'up' : 'down'}>
                <i aria-hidden>{line.good ? '▲' : '▼'}</i>
                {line.text}
              </li>
            ))}
          </ul>
          <button ref={button} className="moment-ok" onClick={() => s.dismissCard()}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

export function UnlockModal({ feature }: { feature: FeatureId }) {
  const s = useStore();
  const button = useFocus(feature);
  const box = useDialogFocus<HTMLDivElement>();
  const def = FEATURE[feature];
  return (
    <div className="moment-back" role="dialog" aria-modal="true" aria-labelledby="unlock-title" ref={box} tabIndex={-1}>
      <div className="moment unlock-card">
        <div className="event-photo">
          <img src={asset(`images/moments/${def.image}.webp`)} alt="" />
          <span className="unlock-badge" aria-hidden>
            <Icon name={def.icon} size="58%" />
          </span>
        </div>
        <div className="moment-text">
          <span className="unlock-kicker">새 기능이 열렸어요</span>
          <h2 id="unlock-title">{def.name}</h2>
          <p>
            <Terms text={def.body} />
          </p>
          <p className="unlock-todo">
            <b>해 보세요</b>
            {def.todo}
          </p>
          <button ref={button} className="moment-ok" onClick={() => s.dismissCard()}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}

/** The rules, on the first day. Three pages and then the game. */
export function BriefModal({ game }: { game: GameState }) {
  const s = useStore();
  const [page, setPage] = useState(0);
  const button = useFocus(page);
  const box = useDialogFocus<HTMLDivElement>();
  const founder = game.origin ? founderTitle(game.origin) : null;
  const pages = [
    {
      image: 'hq',
      kicker: '2027년 1월 1일',
      title: '통일 한국, 원년',
      body: (
        <>
          <p>휴전선이 사라지고 한반도가 하나가 됐어요. 평양 냉면집부터 부산 국밥집까지, 7,800만 명의 밥상이 한 시장이에요.</p>
          <p>
            주식회사 {game.name}은 서울의 공장 하나와 배추김치 한 가지로 시작해요.
            {founder && ` 대표는 ${founder.title}. ${founder.tags.join(', ')}.`}
          </p>
        </>
      ),
    },
    {
      image: 'conquest',
      kicker: '목표',
      title: '세계 1위 김치 회사',
      body: (
        <>
          <ul className="brief-goals">
            <li>
              <Icon name="coins" size="1.5em" />
              <b>연 매출 {eok(GOAL.revenue)}</b>
            </li>
            <li>
              <Icon name="globe" size="1.5em" />
              <b>{GOAL.countries}개국 진출</b>
            </li>
            <li>
              <Icon name="customer" size="1.5em" />
              <b>세계 고객 {people(GOAL.customers)}명</b>
            </li>
          </ul>
          <p>셋을 모두 채우면 달성이에요. {GOAL.starThree / 360}년 안에 해내면 별 셋을 받아요.</p>
          {game.difficulty === 3 && <p className="brief-warn">아주 매운맛: {Math.floor(GOAL.veryHotDays / 360)}년{GOAL.veryHotDays % 360 ? ' 반' : ''} 안에 해내지 못하면 이사회가 대표를 바꿔요.</p>}
          <p className="brief-strategy">
            <b>
              {DIFFICULTY[game.difficulty].name}의 유리한 길 · {DIFFICULTY[game.difficulty].strategy}
            </b>{' '}
            {DIFFICULTY[game.difficulty].strategyLine}
          </p>
          <p className="dim">현금이 바닥난 채 오래 버티면 부도가 나고, 지분을 너무 내주면 해임되거나 경영권을 잃어요.</p>
        </>
      ),
    },
    {
      image: 'dept_rnd',
      kicker: '하는 법',
      title: '모으고, 배우고, 퍼뜨려요',
      body: (
        <>
          <ol className="brief-steps">
            <li>
              <b>동전</b>
              김치가 팔리는 나라에 동전 핀이 떠요. 누르거나 <kbd>H</kbd> 전체 수확으로 모으면 연구 포인트가 돼요.
            </li>
            <li>
              <b>스킬 트리</b>
              <kbd>K</kbd> 연구 포인트로 새 김치와 기술, 유명인 계약, 경쟁사 대응을 배워요.
            </li>
            <li>
              <b>세계로</b>
              나라를 눌러 정보원을 보내고, 그 나라가 좋아하는 김치를 들고 수출해요.
              {!isPhone() && (
                <>
                  {' '}
                  지도는 끌거나 <kbd>W</kbd>
                  <kbd>A</kbd>
                  <kbd>S</kbd>
                  <kbd>D</kbd>로 움직여요.
                </>
              )}
            </li>
            <li>
              <b>시간</b>
              <kbd>스페이스</kbd>로 멈추고 <kbd>1</kbd>
              <kbd>2</kbd>
              <kbd>3</kbd>으로 속도를 바꿔요. 본사에 있거나 서류가 떠 있으면 시간이 멈춰요.
            </li>
          </ol>
          {game.tutorial && <p className="dim">본사 부서는 회사가 크는 대로 하나씩 열리고, 그때마다 설명해 드려요.</p>}
        </>
      ),
    },
  ];
  const p = pages[page];
  const last = page === pages.length - 1;
  const next = () => (last ? s.dismissCard() : setPage(page + 1));
  return (
    <div
      className="moment-back brief-back"
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="brief-title"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' && !last) setPage(page + 1);
        if (e.key === 'ArrowLeft' && page > 0) setPage(page - 1);
      }}
    >
      <div className="moment brief-card">
        <img key={p.image} src={asset(`images/moments/${p.image}.webp`)} alt="" />
        <div className="moment-text">
          <span className="unlock-kicker">{p.kicker}</span>
          <h2 id="brief-title">{p.title}</h2>
          <div className="brief-body" key={page}>
            {p.body}
          </div>
          <div className="brief-foot">
            <span className="brief-pages" aria-label={`${page + 1} / ${pages.length}`}>
              {pages.map((x, i) => (
                <i key={x.title} className={i === page ? 'on' : ''} />
              ))}
            </span>
            {page > 0 && (
              <button className="brief-prev" onClick={() => setPage(page - 1)}>
                이전
              </button>
            )}
            <button ref={button} className="moment-ok" onClick={next}>
              {last ? '시작하기' : '다음'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
