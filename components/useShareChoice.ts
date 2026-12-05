import {useCallback, useMemo, useSyncExternalStore} from 'react';
import {chooseShare, parseStoredShare, SHARE_STORAGE_KEY, type ShareChoice, type StoredShare, storedShareText} from '@/lib/share/shareChoice';

function createShareStore() {
  const listeners = new Set<() => void>();
  let pageOnly: {text: string | null} | null = null;

  const readStored = (): string | null => {
    try {
      return localStorage.getItem(SHARE_STORAGE_KEY);
    } catch {
      return null;
    }
  };

  const snapshot = () => (pageOnly !== null ? pageOnly.text : readStored());

  const subscribe = (onChange: () => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SHARE_STORAGE_KEY) onChange();
    };
    listeners.add(onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener('storage', onStorage);
    };
  };

  const write = (text: string | null) => {
    try {
      if (text === null) localStorage.removeItem(SHARE_STORAGE_KEY);
      else localStorage.setItem(SHARE_STORAGE_KEY, text);
      pageOnly = null;
    } catch {
      pageOnly = {text};
    }
    listeners.forEach((listener) => listener());
  };

  return {subscribe, snapshot, write};
}

const shareStore = createShareStore();

export function useShareChoice(): [StoredShare, (choice: ShareChoice) => StoredShare] {
  const text = useSyncExternalStore(shareStore.subscribe, shareStore.snapshot, () => null);
  const stored = useMemo(() => parseStoredShare(text), [text]);
  const choose = useCallback((choice: ShareChoice) => {
    const next = chooseShare(parseStoredShare(shareStore.snapshot()), choice);
    shareStore.write(storedShareText(next));
    return next;
  }, []);
  return [stored, choose];
}
