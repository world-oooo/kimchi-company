// Motion shared by the screens, in the spirit of macOS: a panel grows out of the button that opened
// it and shrinks back into it on close, the dock magnifies under the pointer and bounces the icon
// that was pressed, and whatever leaves the screen gets to play its way out instead of vanishing.
// The animations themselves live in motion.css; only transform and opacity move, so the compositor
// does the work and the map keeps its frame rate.
import { useEffect, useState, type CSSProperties, type RefObject } from 'react';
import { store, TAB_FEATURE, type OfficeTab } from '../game/store';
import type { FeatureId } from '../sim/types';

/**
 * Keeps the last value on screen for `ms` after it goes away, so its exit animation can play.
 * Returns what to show, and whether it is on its way out.
 */
export function useExit<T>(value: T | null, ms: number): [T | null, boolean] {
  const [kept, setKept] = useState<T | null>(value);
  const [leaving, setLeaving] = useState(false);
  // Derived state, settled during render so the leaving element never drops out for a frame.
  if (value !== null && (value !== kept || leaving)) {
    setKept(value);
    setLeaving(false);
  } else if (value === null && kept !== null && !leaving) {
    setLeaving(true);
  }
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => {
      setKept(null);
      setLeaving(false);
    }, ms);
    return () => window.clearTimeout(id);
  }, [leaving, ms]);
  return value !== null ? [value, false] : [kept, kept !== null];
}

/**
 * CSS variables that let a panel centred in the window grow out of the point it was opened from
 * (a dock button, a counter, a menu item) and shrink back into it: the offset of that point from
 * the middle of the window.
 */
export function launchVars(): CSSProperties {
  const { x, y } = store.launch;
  return { '--fx': `${Math.round(x - window.innerWidth / 2)}px`, '--fy': `${Math.round(y - window.innerHeight / 2)}px` } as CSSProperties;
}

/** Restarts a one-shot animation class on an element. */
function replay(el: Element | null | undefined, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  // Reading layout here makes the browser notice the class was gone, so the animation starts over.
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

/** An app starting from the macOS Dock: the icon jumps twice. */
export const bounce = (el: Element | null | undefined) => replay(el, 'bounce');
/** A locked door: the icon shakes its head. */
export const shake = (el: Element | null | undefined) => replay(el, 'deny');

/** The dock button of a head office department (the skill tree is `rnd`). */
export const dockButton = (tab: string) => document.querySelector<HTMLElement>(`.hq-dock [data-tab="${tab}"]`);

/** The dock tab a feature opens. */
export const tabOf = (feature: FeatureId): OfficeTab => (Object.keys(TAB_FEATURE) as OfficeTab[]).find((t) => TAB_FEATURE[t] === feature) ?? 'home';

/** Offset from the middle of the window to a dock button, for a card that minimises into it. */
export function toDockVars(tab: string): CSSProperties | null {
  const r = dockButton(tab)?.getBoundingClientRect();
  if (!r) return null;
  return { '--tx': `${Math.round(r.left + r.width / 2 - window.innerWidth / 2)}px`, '--ty': `${Math.round(r.top + r.height / 2 - window.innerHeight / 2)}px` } as CSSProperties;
}

/**
 * Dock magnification: the button under the pointer grows most and its neighbours a little, the way
 * the macOS Dock does. Writes a --mag variable straight onto each button, without React.
 */
export function useMagnify(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const dock = ref.current;
    if (!dock) return;
    let centres: { el: HTMLElement; x: number; reach: number }[] = [];
    let frame = 0;
    let x = 0;
    const measure = () => {
      centres = [...dock.querySelectorAll<HTMLElement>(':scope > button')].map((el) => {
        const r = el.getBoundingClientRect();
        return { el, x: r.left + r.width / 2, reach: r.width * 1.8 };
      });
    };
    const apply = () => {
      frame = 0;
      for (const c of centres) {
        const d = Math.min(1, Math.abs(x - c.x) / c.reach);
        c.el.style.setProperty('--mag', (1 - d * d).toFixed(3));
      }
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      measure();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (!centres.length) measure();
      x = e.clientX;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      for (const c of centres) c.el.style.setProperty('--mag', '0');
      centres = [];
    };
    dock.addEventListener('pointerenter', enter);
    dock.addEventListener('pointermove', move);
    dock.addEventListener('pointerleave', leave);
    return () => {
      dock.removeEventListener('pointerenter', enter);
      dock.removeEventListener('pointermove', move);
      dock.removeEventListener('pointerleave', leave);
      cancelAnimationFrame(frame);
    };
  }, [ref]);
}
