import {useSyncExternalStore} from 'react';

export const PHONE_UPRIGHT_QUERY = '(max-width: 639px)';
export const PHONE_SIDEWAYS_QUERY = '(pointer: coarse) and (max-height: 499px) and (orientation: landscape)';

export type PhoneLayout = 'upright' | 'sideways' | null;

function subscribe(listener: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const queries = [PHONE_UPRIGHT_QUERY, PHONE_SIDEWAYS_QUERY].map(query => window.matchMedia(query));
  queries.forEach(query => query.addEventListener('change', listener));
  return () => queries.forEach(query => query.removeEventListener('change', listener));
}

function phoneLayout(): PhoneLayout {
  if (typeof window === 'undefined' || !window.matchMedia) return null;
  if (window.matchMedia(PHONE_SIDEWAYS_QUERY).matches) return 'sideways';
  if (window.matchMedia(PHONE_UPRIGHT_QUERY).matches) return 'upright';
  return null;
}

export function usePhoneLayout(): PhoneLayout {
  return useSyncExternalStore(subscribe, phoneLayout, () => null);
}
