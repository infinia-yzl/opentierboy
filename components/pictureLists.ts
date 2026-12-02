import type {ListInPicture} from '@/components/pictureListOpen';

export type PictureListState =
  | {readonly kind: 'checking'}
  | {readonly kind: 'found'; readonly found: ListInPicture; readonly opening: boolean};

export interface PictureListStore {
  readonly get: (itemId: string) => PictureListState | undefined;
  readonly set: (itemId: string, state: PictureListState | undefined) => void;
  readonly stopOpening: () => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export function createPictureListStore(): PictureListStore {
  let states: ReadonlyMap<string, PictureListState> = new Map();
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  const replace = (next: Map<string, PictureListState>) => {
    states = next;
    tell();
  };
  return {
    get: (itemId) => states.get(itemId),
    set(itemId, state) {
      if (states.get(itemId) === state) return;
      const next = new Map(states);
      if (state === undefined) next.delete(itemId);
      else next.set(itemId, state);
      replace(next);
    },
    stopOpening() {
      if (![...states.values()].some((state) => state.kind === 'found' && state.opening)) return;
      replace(new Map([...states].map(([itemId, state]) => [itemId, state.kind === 'found' ? {...state, opening: false} : state])));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
