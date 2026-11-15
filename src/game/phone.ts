import { useSyncExternalStore } from 'react';

/** Below this width the map screen takes its phone layout (the @media blocks at the end of skin.css). */
export const PHONE_QUERY = '(max-width: 700px)';
/** Where the notes fold into one line until pressed: phones, and screens too short for the list. */
export const FOLD_QUERY = '(max-width: 700px), (max-height: 560px)';

const matches = (query: string) => typeof window !== 'undefined' && window.matchMedia(query).matches;

const phoneList = typeof window !== 'undefined' ? window.matchMedia(PHONE_QUERY) : null;
/** True at phone width. Cheap enough to ask every frame (one live media query list). */
export const isPhone = () => !!phoneList?.matches;

const subscriptions = new Map<string, (changed: () => void) => () => void>();
const subscribeTo = (query: string) => {
  let subscribe = subscriptions.get(query);
  if (!subscribe) {
    subscribe = (changed) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', changed);
      return () => list.removeEventListener('change', changed);
    };
    subscriptions.set(query, subscribe);
  }
  return subscribe;
};

/** Whether a media query matches now; re-renders when the phone is turned or the window resized. */
export const useMedia = (query: string) => useSyncExternalStore(subscribeTo(query), () => matches(query));
