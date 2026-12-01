import {useCallback, useEffect, useMemo, useRef} from 'react';
import {usePathname, useRouter} from 'next/navigation';
import {recordRecentLink} from '@/components/useRecentLinks';
import {useTierContext} from '@/contexts/TierContext';
import {snapshotLinkTooLong} from '@/lib/snapshot/open';
import {BLANK_LIST_PATH, BLANK_LIST_TITLE, newListWithItems} from '@/lib/tierList';
import type Item from '@/models/Item';

export type NewListOutcome = 'opened' | 'busy' | 'too-long' | 'empty';

export interface ListOpener {
  readonly isBusy: () => boolean;
  readonly hold: () => void;
  readonly release: () => void;
  readonly finish: () => void;
  readonly onFinish: (listener: () => void) => () => void;
  readonly goToList: (path: string, state: string, title: string) => void;
  readonly openNew: (items: Item[]) => NewListOutcome;
}

interface Target {
  readonly path: string;
  readonly state: string;
  readonly from: string;
  readonly title: string;
}

export function useOpenList(): ListOpener {
  const router = useRouter();
  const pathname = usePathname();
  const {tierCortex, writeLink, shownLink: address} = useTierContext();
  const target = useRef<Target | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  const listeners = useRef(new Set<() => void>());
  const latest = useRef({pathname, address, writeLink, tierCortex});

  useEffect(() => {
    latest.current = {pathname, address, writeLink, tierCortex};
  }, [pathname, address, writeLink, tierCortex]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const isBusy = useCallback(() => busy.current, []);
  const hold = useCallback(() => {
    busy.current = true;
  }, []);
  const release = useCallback(() => {
    busy.current = false;
  }, []);

  const finish = useCallback(() => {
    target.current = null;
    busy.current = false;
    listeners.current.forEach((listener) => listener());
  }, []);

  const onFinish = useCallback((listener: () => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const goToList = useCallback((path: string, state: string, title: string) => {
    const {pathname: here, address: shown} = latest.current;
    if (here === path && shown === state) {
      recordRecentLink({path, state, title});
      finish();
      return;
    }
    target.current = {path, state, from: `${here}?state=${shown}`, title};
    if (path === here) {
      latest.current.writeLink(state);
    } else {
      router.push(`${path}?state=${state}`);
    }
  }, [router, finish]);

  const openNew = useCallback((items: Item[]): NewListOutcome => {
    if (!alive.current || items.length === 0) return 'empty';
    if (busy.current) return 'busy';
    const state = newListWithItems(latest.current.tierCortex, items);
    if (snapshotLinkTooLong(state)) return 'too-long';
    busy.current = true;
    goToList(BLANK_LIST_PATH, state, BLANK_LIST_TITLE);
    return 'opened';
  }, [goToList]);

  useEffect(() => {
    const opened = target.current;
    if (!opened) return;
    if (pathname === opened.path && address === opened.state) {
      recordRecentLink({path: opened.path, state: opened.state, title: opened.title});
      finish();
    } else if (`${pathname}?state=${address}` !== opened.from) {
      finish();
    }
  }, [pathname, address, finish]);

  return useMemo(() => ({isBusy, hold, release, finish, onFinish, goToList, openNew}), [isBusy, hold, release, finish, onFinish, goToList, openNew]);
}
