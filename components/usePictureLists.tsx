import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {toast} from 'sonner';
import {findListInPicture} from '@/components/pictureListOpen';
import {createPictureListStore, type PictureListState, type PictureListStore} from '@/components/pictureLists';
import type {ListOpener} from '@/components/useOpenList';
import {leftOutText} from '@/components/useSnapshotFiles';
import {useStripReader} from '@/components/useStripReader';
import {useCustomImages} from '@/contexts/CustomImagesContext';
import {SNAPSHOT_MESSAGES, snapshotLinkAfterImport, snapshotLinkTooLong} from '@/lib/snapshot/open';

export const FOUND_LIST_ANNOUNCEMENT = 'This picture has a tier list. Its button "Open list" follows the tile.';

export interface PictureLists {
  readonly store: PictureListStore;
  readonly check: (itemId: string, file: File) => void;
  readonly open: (itemId: string) => void;
}

const PictureListsContext = createContext<PictureLists | null>(null);

export const PictureListsProvider = PictureListsContext.Provider;

const NO_STATE = () => undefined;
const NO_SUBSCRIPTION = () => () => undefined;

export function usePictureListState(itemId: string): {state: PictureListState | undefined; open: () => void} {
  const lists = useContext(PictureListsContext);
  const state = useSyncExternalStore(
    lists?.store.subscribe ?? NO_SUBSCRIPTION,
    lists ? () => lists.store.get(itemId) : NO_STATE,
    NO_STATE,
  );
  const open = useCallback(() => lists?.open(itemId), [lists, itemId]);
  return {state, open};
}

export function usePictureLists(opener: ListOpener): {lists: PictureLists; announcer: React.ReactNode} {
  const {importDeviceImages} = useCustomImages();
  const readStrip = useStripReader();
  const [store] = useState(createPictureListStore);
  const [announcement, setAnnouncement] = useState('');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => opener.onFinish(store.stopOpening), [opener, store]);

  const check = useCallback((itemId: string, file: File) => {
    store.set(itemId, {kind: 'checking'});
    setAnnouncement('');
    findListInPicture(file, readStrip).then((outcome) => {
      if (!alive.current) return;
      if (outcome.kind !== 'list') {
        store.set(itemId, undefined);
        return;
      }
      store.set(itemId, {kind: 'found', found: outcome.found, opening: false});
      setAnnouncement(FOUND_LIST_ANNOUNCEMENT);
    }, () => {
      if (alive.current) store.set(itemId, undefined);
    });
  }, [store, readStrip]);

  const open = useCallback(async (itemId: string) => {
    const entry = store.get(itemId);
    if (entry?.kind !== 'found' || entry.opening || opener.isBusy()) return;
    opener.hold();
    store.set(itemId, {...entry, opening: true});
    const {found} = entry;
    try {
      const {ids, errors} = await importDeviceImages(found.images);
      if (!alive.current) return;
      const state = snapshotLinkAfterImport(found, ids);
      if (snapshotLinkTooLong(state)) {
        toast.error('Could not open the list', {description: SNAPSHOT_MESSAGES.tooLarge});
        opener.finish();
        return;
      }
      if (errors.length > 0) toast.error('Some images could not be added', {description: errors.join(' ')});
      if (found.leftOut > 0) toast(leftOutText(found.leftOut));
      opener.goToList(found.path ?? window.location.pathname, state, found.list.title ?? '');
    } catch {
      if (!alive.current) return;
      toast.error('Could not open the list', {description: SNAPSHOT_MESSAGES.damaged});
      opener.finish();
    }
  }, [store, opener, importDeviceImages]);

  const lists = useMemo(() => ({store, check, open: (itemId: string) => void open(itemId)}), [store, check, open]);
  const announcer = <div role="status" className="sr-only">{announcement}</div>;
  return {lists, announcer};
}
