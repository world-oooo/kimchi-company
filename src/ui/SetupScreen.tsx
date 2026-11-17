// Before the company is founded: how hot to serve the game, then three questions about the founder.
// The answers can be changed at any point, and the last page shows what they add up to.
import { useState } from 'react';
import { dailyFor, useStore } from '../game/store';
import { DIFFICULTY, FOUNDING } from '../sim/constants';
import { SCENARIO, SCENARIOS } from '../sim/scenarios';
import { CUSTOM_RANGE, presetFor } from '../sim/init';
import { founderTitle, homeName, optionOf, QUESTIONS } from '../sim/origin';
import { RIVAL_DEFS } from '../data/rivals';
import type { CustomSetup, Difficulty, Origin } from '../sim/types';
import { Icon } from './Icon';
import { asset } from './util';
import { PHONE_QUERY, useMedia } from '../game/phone';

const STEPS = ['맛', ...QUESTIONS.map((_, i) => `질문 ${i + 1}`), '창업'];

function Dots({ step, go }: { step: number; go: (n: number) => void }) {
  return (
    <ol className="su-dots" aria-label="진행">
      {STEPS.map((name, i) => (
        <li key={name} className={i === step ? 'on' : i < step ? 'done' : ''}>
          <button disabled={i > step} onClick={() => go(i)} aria-current={i === step ? 'step' : undefined}>
            <i>{i < step ? '✓' : i + 1}</i>
            {name}
          </button>
        </li>
      ))}
    </ol>
  );
}

function Heat({ onPick }: { onPick: (d: Difficulty) => void }) {
  const s = useStore();
  const phone = useMedia(PHONE_QUERY);
  return (
    <>
      <header className="su-head">
        <h1>어떤 맛으로 드릴까요?</h1>
        <p>난이도예요. 게임은 같고, 돈과 경쟁사와 운이 달라져요.</p>
      </header>
      <div className="su-cards three">
        {DIFFICULTY.slice(0, 3).map((d, i) => (
          <button key={d.name} className={`su-card heat-${i} ${s.setup.difficulty === i ? 'chosen' : ''}`} onClick={() => onPick(i as Difficulty)}>
            <span className="su-medal">
              <Icon name={d.icon} size="56%" />
            </span>
            <strong>
              {d.name} <small>{d.tag}</small>
            </strong>
            <em>{d.line}</em>
            <ul className="su-flavor">
              {d.flavor.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <ul className="su-perks">
              {d.notes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="su-strategy">
              <b>유리한 길 · {d.strategy}</b>
              {d.strategyLine}
            </p>
          </button>
        ))}
      </div>
      {/* Computers only for now; a phone shows the three as before. */}
      {!phone && <VeryHot onPick={onPick} />}
      <div className="su-quick">
        <button className="btn ghost" aria-busy={s.busy} disabled={s.busy} onClick={() => void s.quickStart(s.setup.name)}>
          {s.busy ? '지구를 불러오고 있어요…' : '기본 설정으로 바로 시작'}
        </button>
        <small>보통맛, 창업 질문은 첫 답, 차근차근 배우기로 시작해요. 세부 설정은 마지막 장에서 바꿀 수 있어요.</small>
      </div>
    </>
  );
}

/** 아주 매운맛, under the three: open once the player has won on 불맛. */
function VeryHot({ onPick }: { onPick: (d: Difficulty) => void }) {
  const s = useStore();
  const d = DIFFICULTY[3];
  const open = s.hasAchievement('hot_win');
  return (
    <button className={`su-extra heat-3 ${s.setup.difficulty === 3 ? 'chosen' : ''}`} disabled={!open} onClick={() => onPick(3)}>
      <span className="su-medal small">
        <Icon name={open ? d.icon : 'lock'} size="56%" />
      </span>
      <span>
        <b>
          {d.name} <small>{d.tag}</small>
        </b>
        <em>{open ? `${d.line} ${d.notes.join(' · ')} · 유리한 길: ${d.strategy}. ${d.strategyLine}` : '불맛으로 세계 1위가 되면 열려요'}</em>
      </span>
    </button>
  );
}

const paceWord = (v: number) => (v < 0.8 ? '느긋해요' : v <= 1.2 ? '보통이에요' : v <= 1.8 ? '빨라요' : '아주 빨라요');

/**
 * 세부 설정: the difficulty's numbers shown one by one, each of which can be changed on its own. Left as
 * they are, the game is founded on the difficulty as before; changed, it carries its own settings, and
 * one made easier than its difficulty does not count for that difficulty's achievements.
 */
function Custom() {
  const s = useStore();
  const [open, setOpen] = useState(!!s.setup.custom);
  const preset = presetFor(s.setup.difficulty, s.setup.scenario ?? 'classic');
  const c = s.setup.custom ?? preset;
  const set = (patch: Partial<CustomSetup>) => {
    const next = { ...c, ...patch };
    const same = next.cash === preset.cash && next.rivals === preset.rivals && Math.abs(next.pace - preset.pace) < 1e-6 && Math.abs(next.bad - preset.bad) < 1e-6;
    s.setSetup({ custom: same ? null : next });
  };
  const easier = !!s.setup.custom && (c.cash > preset.cash || c.rivals < preset.rivals || c.pace < preset.pace - 1e-6 || c.bad < preset.bad - 1e-6);
  const summary = `창업자금 ${c.cash}억 · 경쟁사 ${c.rivals}곳 · 경쟁 속도 ×${c.pace.toFixed(2)} · 악재 ${Math.round(c.bad * 100)}%`;
  return (
    <section className={`su-pick su-custom ${open ? 'open' : ''}`}>
      <span className="su-medal small">
        <Icon name="scale" size="56%" />
      </span>
      <div>
        <small>세부 설정</small>
        <b>{s.setup.custom ? '직접 고른 조건' : `${DIFFICULTY[s.setup.difficulty].name} 기본값`}</b>
        {!open && (
          <ul className="su-perks">
            <li>{summary}</li>
          </ul>
        )}
        {open && (
          <div className="su-sliders">
            <label>
              <span>창업자금</span>
              <input type="range" min={CUSTOM_RANGE.cash[0]} max={CUSTOM_RANGE.cash[1]} step={10} value={c.cash} onChange={(e) => set({ cash: Number(e.target.value) })} aria-label="창업자금" />
              <em>{c.cash}억</em>
            </label>
            <div className="su-row">
              <span>경쟁사 수</span>
              <div className="seg mini" role="group" aria-label="경쟁사 수">
                {Array.from({ length: CUSTOM_RANGE.rivals[1] }, (_, i) => i + 1).map((n) => (
                  <button key={n} className={c.rivals === n ? 'on' : ''} onClick={() => set({ rivals: n })} title={RIVAL_DEFS.slice(0, n).map((r) => r.name).join(', ')}>
                    {n}곳
                  </button>
                ))}
              </div>
            </div>
            <label>
              <span>경쟁 강도</span>
              <input type="range" min={CUSTOM_RANGE.pace[0]} max={CUSTOM_RANGE.pace[1]} step={0.05} value={c.pace} onChange={(e) => set({ pace: Number(e.target.value) })} aria-label="경쟁 강도" />
              <em>
                ×{c.pace.toFixed(2)} {paceWord(c.pace)}
              </em>
            </label>
            <label>
              <span>악재 비율</span>
              <input type="range" min={CUSTOM_RANGE.bad[0]} max={CUSTOM_RANGE.bad[1]} step={0.05} value={c.bad} onChange={(e) => set({ bad: Number(e.target.value) })} aria-label="악재 비율" />
              <em>{Math.round(c.bad * 100)}%</em>
            </label>
            <p className="su-custom-note">
              나오는 경쟁사: {RIVAL_DEFS.slice(0, c.rivals).map((r) => r.name).join(', ')}. 경쟁 강도는 그들이 크는 속도, 악재 비율은 바깥 소식 카드 가운데 나쁜 소식의 몫이에요.
              {easier && <b> 난이도보다 쉬운 조건이라 이 판은 난이도 업적에 들어가지 않아요.</b>}
            </p>
            {s.setup.custom && (
              <button className="link" onClick={() => s.setSetup({ custom: null })}>
                {DIFFICULTY[s.setup.difficulty].name} 기본값으로
              </button>
            )}
          </div>
        )}
      </div>
      <button className="link" onClick={() => setOpen(!open)}>
        {open ? '접기' : '바꾸기'}
      </button>
    </section>
  );
}

/** The starting conditions, on the last page. "경쟁사의 공세" opens after the first win. */
function Scenarios() {
  const s = useStore();
  const won = s.hasAchievement('win');
  return (
    <section className="su-pick su-scenarios">
      <span className="su-medal small">
        <Icon name="flags" size="56%" />
      </span>
      <div>
        <small>출발 조건</small>
        <div className="seg su-seg" role="radiogroup" aria-label="출발 조건">
          {SCENARIOS.map((x) => {
            const locked = x.id === 'rivals' && !won;
            return (
              <button key={x.id} role="radio" aria-checked={s.setup.scenario === x.id} className={s.setup.scenario === x.id ? 'on' : ''} disabled={locked} title={locked ? '한 번 세계 1위가 되면 열려요' : x.line} onClick={() => s.setSetup({ scenario: x.id })}>
                {locked ? '🔒 ' : ''}
                {x.name}
              </button>
            );
          })}
        </div>
        <ul className="su-perks">
          <li>{SCENARIO[s.setup.scenario ?? 'classic'].line}</li>
          {SCENARIO[s.setup.scenario ?? 'classic'].notes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Today's challenge: the date has chosen everything but the name. */
function DailySummary() {
  const s = useStore();
  const date = s.setup.daily!;
  const d = dailyFor(date);
  const heat = DIFFICULTY[d.difficulty];
  const founder = founderTitle(d.origin);
  const scenario = SCENARIO[d.scenario];
  const best = s.profile.daily?.[date];
  return (
    <>
      <header className="su-head">
        <span className="su-kicker">오늘의 도전 · {date}</span>
        <h1>주식회사 {s.setup.name}</h1>
        <p>오늘 하루 모두가 같은 세계, 같은 창업자, 같은 출발 조건으로 시작해요. 결과 화면의 이미지를 친구와 비교해 보세요.</p>
      </header>
      <div className="su-summary">
        <section className="su-pick">
          <span className="su-medal small">
            <Icon name="seal" size="56%" />
          </span>
          <div>
            <small>창업자</small>
            <b>{founder.title}</b>
            <ul className="su-perks">
              {founder.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </section>
        <section className="su-pick">
          <span className="su-medal small">
            <Icon name="flags" size="56%" />
          </span>
          <div>
            <small>출발 조건</small>
            <b>{scenario.name}</b>
            <ul className="su-perks">
              {scenario.notes.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </section>
        <section className="su-pick">
          <span className={`su-medal small heat-${d.difficulty}`}>
            <Icon name={heat.icon} size="56%" />
          </span>
          <div>
            <small>난이도</small>
            <b>
              {heat.name} <i>{heat.tag}</i>
            </b>
            <ul className="su-perks">
              <li>모든 부서가 열린 채 시작해요</li>
              {best && <li>오늘 최고 기록: {best.won ? '세계 1위' : '실패'} · 점수 {best.score.toLocaleString('ko-KR')}</li>}
            </ul>
          </div>
        </section>
      </div>
      <div className="su-actions">
        <button className="btn primary big" aria-busy={s.busy} disabled={s.busy} onClick={() => void s.foundCompany()}>
          {s.busy ? '지구를 불러오고 있어요…' : '도전하기'}
        </button>
        {s.notice && (
          <p className="title-notice" role="alert">
            {s.notice}
          </p>
        )}
      </div>
    </>
  );
}

function Question({ index, onPick }: { index: number; onPick: (answer: number) => void }) {
  const s = useStore();
  const q = QUESTIONS[index];
  return (
    <>
      <header className="su-head">
        <span className="su-kicker">창업 인터뷰 {index + 1} / {QUESTIONS.length}</span>
        <h1>{q.title}</h1>
        <p>{q.sub}</p>
      </header>
      <div className="su-cards three">
        {q.options.map((o, i) => (
          <button key={o.name} className={`su-card ${s.setup.origin[q.key] === i ? 'chosen' : ''}`} onClick={() => onPick(i)}>
            <span className="su-medal">
              <Icon name={o.icon} size="56%" />
            </span>
            <strong>{o.name}</strong>
            <em>{o.line}</em>
            <ul className="su-perks">
              {o.perks.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </button>
        ))}
      </div>
    </>
  );
}

function Summary({ go }: { go: (n: number) => void }) {
  const s = useStore();
  const phone = useMedia(PHONE_QUERY);
  const { difficulty, origin, name, tutorial } = s.setup;
  const d = DIFFICULTY[difficulty];
  const founder = founderTitle(origin);
  return (
    <>
      <header className="su-head">
        <span className="su-kicker">주식회사 {name}</span>
        <h1>{founder.title}</h1>
        <p>
          {homeName()} 서울 · 자본금 {s.setup.custom?.cash ?? FOUNDING.cash + d.cash + SCENARIO[s.setup.scenario ?? 'classic'].cash}억 · {founder.tags.join(' · ')} · {d.name}
          {s.setup.custom && ' · 세부 설정'}
        </p>
      </header>
      <div className="su-summary">
        {QUESTIONS.map((q, i) => {
          const o = optionOf(q, origin);
          return (
            <section key={q.key} className="su-pick">
              <span className="su-medal small">
                <Icon name={o.icon} size="56%" />
              </span>
              <div>
                <small>{q.title}</small>
                <b>{o.name}</b>
                <ul className="su-perks">
                  {o.perks.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
              <button className="link" onClick={() => go(i + 1)}>
                바꾸기
              </button>
            </section>
          );
        })}
        <section className="su-pick">
          <span className={`su-medal small heat-${difficulty}`}>
            <Icon name={d.icon} size="56%" />
          </span>
          <div>
            <small>난이도</small>
            <b>
              {d.name} <i>{d.tag}</i>
            </b>
            <ul className="su-perks">
              {d.notes.slice(0, 3).map((line) => (
                <li key={line}>{line}</li>
              ))}
              <li>
                유리한 길: {d.strategy}
              </li>
            </ul>
          </div>
          <button className="link" onClick={() => go(0)}>
            바꾸기
          </button>
        </section>
        {!phone && <Scenarios />}
        <Custom />
      </div>
      <label className="su-tutorial">
        <input type="checkbox" checked={tutorial} onChange={(e) => s.setSetup({ tutorial: e.target.checked })} />
        <span>
          <b>차근차근 배우기</b>
          <small>{tutorial ? '본사 부서가 필요해질 때 하나씩 열리고, 열릴 때마다 설명이 나와요.' : '처음부터 모든 부서가 열려 있어요. 해 본 분께 권해요.'}</small>
        </span>
      </label>
      <div className="su-actions">
        <button className="btn primary big" aria-busy={s.busy} disabled={s.busy} onClick={() => void s.foundCompany()}>
          {s.busy ? '지구를 불러오고 있어요…' : '회사 세우기'}
        </button>
        {s.notice && (
          <p className="title-notice" role="alert">
            {s.notice}
          </p>
        )}
      </div>
    </>
  );
}

export function SetupScreen() {
  const s = useStore();
  const [step, setStep] = useState(0);
  if (s.setup.daily)
    return (
      <div className="screen setup-screen">
        <div className="su-photo" style={{ backgroundImage: `url(${asset('images/moments/ceo_office.webp')})` }} />
        <div className="su-shade" />
        <button className="back" onClick={() => s.go('name')}>
          ← 이름 다시 짓기
        </button>
        <main className="su-body">
          <DailySummary />
        </main>
      </div>
    );
  const last = STEPS.length - 1;
  const answer = (index: number, value: number) => {
    const key = QUESTIONS[index].key;
    s.setSetup({ origin: { ...s.setup.origin, [key]: value } as Origin });
    setStep(index + 2);
  };
  const image = step === 0 ? 'title' : step === last ? 'ceo_office' : QUESTIONS[step - 1].image;
  return (
    <div className="screen setup-screen">
      <div className="su-photo" key={image} style={{ backgroundImage: `url(${asset(`images/moments/${image}.webp`)})` }} />
      <div className="su-shade" />
      <button className="back" onClick={() => (step === 0 ? s.go('name') : setStep(step - 1))}>
        ← {step === 0 ? '이름 다시 짓기' : '앞으로'}
      </button>
      <Dots step={step} go={setStep} />
      <main className="su-body" key={step}>
        {step === 0 && (
          <Heat
            onPick={(d) => {
              // Another difficulty brings its own numbers: settings picked for the last one are dropped.
              s.setSetup({ difficulty: d, ...(d !== s.setup.difficulty ? { custom: null } : {}) });
              setStep(1);
            }}
          />
        )}
        {step > 0 && step < last && <Question index={step - 1} onPick={(v) => answer(step - 1, v)} />}
        {step === last && <Summary go={setStep} />}
      </main>
    </div>
  );
}
