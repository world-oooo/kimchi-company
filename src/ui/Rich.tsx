// A paper option's note with its numbers picked out: money and percentages in bold, a plus in green and a
// minus in red, and business words explained on hover (Terms). Reads faster than the same words plain.
import { Fragment } from 'react';
import { Terms } from './Terms';
import { PHONE_QUERY, useMedia } from '../game/phone';

const NUMBER = /([+−-]?\d[\d,.]*\s?(?:조|억|%|%p|일|명|개국|톤|배))/g;

export function Rich({ text }: { text: string }) {
  // Computer screens only; on a phone the note reads as before.
  const phone = useMedia(PHONE_QUERY);
  if (phone) return <>{text}</>;
  const parts = text.split(NUMBER);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 ? (
          <b key={i} className={`num-chip ${part.startsWith('+') ? 'up' : /^[−-]/.test(part) ? 'down' : ''}`}>
            {part}
          </b>
        ) : (
          <Fragment key={i}>{part && <Terms text={part} />}</Fragment>
        ),
      )}
    </>
  );
}
