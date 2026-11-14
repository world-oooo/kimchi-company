// Game tooltips in place of the browser's grey boxes: anything with a title shows it on a small lacquer
// card beside the element after a short pause, the way management games label every number and button.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const DELAY = 380;
const GAP = 10;
const EDGE = 8;

interface Tip {
  text: string;
  x: number;
  y: number;
  below: boolean;
}

/** Moves an element's title into data-tip, so the browser's own tooltip never appears. */
function take(el: HTMLElement): string {
  const title = el.getAttribute('title');
  if (title !== null) {
    el.removeAttribute('title');
    if (title) {
      el.dataset.tip = title;
      // The title was also the accessible name of icon-only buttons; keep it for screen readers.
      if (!el.hasAttribute('aria-label') && !el.textContent?.trim()) el.setAttribute('aria-label', title);
      else el.setAttribute('aria-description', title);
    } else delete el.dataset.tip;
  }
  return el.dataset.tip ?? '';
}

export function Tooltip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let target: HTMLElement | null = null;
    let timer = 0;
    const hide = () => {
      window.clearTimeout(timer);
      target = null;
      setTip(null);
    };
    const over = (e: PointerEvent) => {
      const el = (e.target instanceof Element ? e.target.closest('[title], [data-tip]') : null) as HTMLElement | null;
      if (el === target) return;
      window.clearTimeout(timer);
      target = el;
      setTip(null);
      if (!el || !take(el)) return;
      timer = window.setTimeout(() => {
        if (target !== el || !el.isConnected) return;
        const text = el.dataset.tip;
        if (!text) return;
        const r = el.getBoundingClientRect();
        // Below the element when it sits in the top half of the screen, above it otherwise.
        const below = r.top + r.height / 2 < window.innerHeight / 2;
        setTip({ text, x: r.left + r.width / 2, y: below ? r.bottom + GAP : r.top - GAP, below });
      }, DELAY);
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('keydown', hide, true);
    window.addEventListener('wheel', hide, { passive: true });
    window.addEventListener('blur', hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('keydown', hide, true);
      window.removeEventListener('wheel', hide);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // Kept inside the window: measured once it is laid out, then nudged sideways if it would spill.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !tip) return;
    const w = el.offsetWidth;
    const left = Math.min(Math.max(tip.x - w / 2, EDGE), window.innerWidth - w - EDGE);
    el.style.left = `${left}px`;
    el.style.setProperty('--arrow', `${tip.x - left}px`);
  }, [tip]);

  if (!tip) return null;
  return (
    <div ref={box} className={`game-tip ${tip.below ? 'below' : 'above'}`} style={{ top: tip.y }} role="tooltip">
      {tip.text}
    </div>
  );
}
