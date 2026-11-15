// Keyboard focus for windows that cover the screen. Opening one moves the focus into it (the screen
// under it is inert, see PlayScreen), and closing it gives the focus back to what had it before.
import { useEffect, useRef } from 'react';

/** Put on a dialog's outer element. The element needs tabIndex={-1} so it can take the focus itself. */
export function useDialogFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // A button inside may already have taken the focus (cards put it on their own button).
    const id = requestAnimationFrame(() => {
      const el = ref.current;
      if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(id);
      // The screen under the dialog stops being inert in the same update, so wait a frame.
      if (before && before !== document.body)
        requestAnimationFrame(() => {
          if (before.isConnected && !before.closest('[inert]') && (document.activeElement === document.body || document.activeElement === null)) before.focus({ preventScroll: true });
        });
    };
  }, []);
  return ref;
}
