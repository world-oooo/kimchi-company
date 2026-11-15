// Business words in a card or paper, dotted underneath: pointing at one shows what it means (see
// data/glossary.ts). Only the first time a word appears in a passage is marked.
import { Fragment, type ReactNode } from 'react';
import { GLOSSARY, TERM_RE, termOf, type Term } from '../data/glossary';
import { PHONE_QUERY, useMedia } from '../game/phone';

export function Terms({ text }: { text: string }) {
  // Computer screens only; on a phone the text reads as before.
  const phone = useMedia(PHONE_QUERY);
  const used = new Set<Term>();
  if (phone) return <>{text}</>;
  const parts = text.split(TERM_RE);
  return (
    <>
      {parts.map((part, i) => {
        const term = i % 2 ? termOf(part) : undefined;
        if (!term || used.has(term)) return <Fragment key={i}>{part}</Fragment>;
        used.add(term);
        return (
          <span key={i} className="term" title={`${term.word}: ${term.mean}`}>
            {part}
          </span>
        );
      })}
    </>
  );
}

/** The whole list, for the menu. A word inside a meaning jumps to its own entry. */
export function Glossary() {
  const jump = (word: string) => {
    const el = document.getElementById(`term-${word}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.classList.remove('flash');
    void el?.offsetWidth;
    el?.classList.add('flash');
  };
  const sorted = [...GLOSSARY].sort((a, b) => a.word.localeCompare(b.word, 'ko'));
  return (
    <dl className="glossary">
      {sorted.map((t) => (
        <div key={t.word} id={`term-${t.word}`}>
          <dt>
            {t.word}
            {t.also && <small> · {t.also.join(' · ')}</small>}
          </dt>
          <dd>
            {t.mean.split(TERM_RE).map((part, i): ReactNode => {
              const other = i % 2 ? termOf(part) : undefined;
              return other && other !== t ? (
                <button key={i} className="term-link" onClick={() => jump(other.word)}>
                  {part}
                </button>
              ) : (
                <Fragment key={i}>{part}</Fragment>
              );
            })}
          </dd>
        </div>
      ))}
    </dl>
  );
}
