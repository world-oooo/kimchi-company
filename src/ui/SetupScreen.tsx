// Before the company is founded: how hot to serve the game, then three questions about the founder.
// The answers can be changed at any point, and the last page shows what they add up to.
import { useState } from 'react';
import { useStore } from '../game/store';
import { DIFFICULTY, FOUNDING } from '../sim/constants';
import { founderTitle, homeName, optionOf, QUESTIONS } from '../sim/origin';
import type { Difficulty, Origin } from '../sim/types';
import { Icon } from './Icon';
import { asset } from './util';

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
  return (
    <>
      <header className="su-head">
        <h1>어떤 맛으로 드릴까요?</h1>
        <p>난이도예요. 게임은 같고, 돈과 경쟁사와 운이 달라져요.</p>
      </header>
      <div className="su-cards three">
        {DIFFICULTY.map((d, i) => (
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
          </button>
        ))}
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
  const { difficulty, origin, name, tutorial } = s.setup;
  const d = DIFFICULTY[difficulty];
  const founder = founderTitle(origin);
  return (
    <>
      <header className="su-head">
        <span className="su-kicker">주식회사 {name}</span>
        <h1>{founder.title}</h1>
        <p>
          {homeName()} 서울 · 자본금 {FOUNDING.cash + d.cash}억 · {founder.tags.join(' · ')} · {d.name}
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
            </ul>
          </div>
          <button className="link" onClick={() => go(0)}>
            바꾸기
          </button>
        </section>
      </div>
      <label className="su-tutorial">
        <input type="checkbox" checked={tutorial} onChange={(e) => s.setSetup({ tutorial: e.target.checked })} />
        <span>
          <b>차근차근 배우기</b>
          <small>{tutorial ? '본사 부서가 필요해질 때 하나씩 열리고, 열릴 때마다 설명이 나와요.' : '처음부터 모든 부서가 열려 있어요. 해 본 분께 권해요.'}</small>
        </span>
      </label>
      <div className="su-actions">
        <button className="btn primary big" onClick={() => s.foundCompany()}>
          회사 세우기
        </button>
      </div>
    </>
  );
}

export function SetupScreen() {
  const s = useStore();
  const [step, setStep] = useState(0);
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
              s.setSetup({ difficulty: d });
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
