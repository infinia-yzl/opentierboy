import {type Dispatch, useCallback, useEffect, useMemo, useReducer, useRef} from 'react';
import {toast} from 'sonner';
import {EXTRACTOR_TEXT} from '@/components/extractorText';
import {useItemDetector} from '@/components/useItemDetector';
import type {NewListOutcome} from '@/components/useSnapshotFiles';
import {useCustomImages} from '@/contexts/CustomImagesContext';
import type {Border} from '@/lib/extract/borders';
import {checkPictureFile, cropItem, detectionPixels, type LoadedPicture, loadPicture} from '@/lib/extract/browser';
import {itemNames} from '@/lib/extract/names';
import {
  EMPTY_SESSION,
  type ExtractorSession,
  orderedBorders,
  type SessionEvent,
  sessionStep,
  typedNames as namesOf,
} from '@/lib/extract/session';
import {DEVICE_IMAGE_REFUSAL_MESSAGES} from '@/lib/images/messages';
import type Item from '@/models/Item';

interface SessionOptions {
  readonly onCreate: (items: Item[]) => NewListOutcome;
  readonly onCreated: () => void;
}

export interface ExtractorSessionApi {
  readonly session: ExtractorSession;
  readonly ordered: Border[];
  readonly typedNames: string[];
  readonly dispatch: Dispatch<SessionEvent>;
  readonly takeFiles: (files: File[]) => void;
  readonly findOfSize: () => Promise<void>;
  readonly create: () => Promise<void>;
  readonly close: () => void;
}

const OUTCOME_MESSAGES: Readonly<Record<Exclude<NewListOutcome, 'opened'>, string>> = {
  'too-long': EXTRACTOR_TEXT.tooLong,
  busy: EXTRACTOR_TEXT.busy,
  empty: EXTRACTOR_TEXT.noneAdded,
};

export function useExtractorSession({onCreate, onCreated}: SessionOptions): ExtractorSessionApi {
  const {addDeviceImages} = useCustomImages();
  const detector = useItemDetector();
  const [session, dispatch] = useReducer(sessionStep, EMPTY_SESSION);
  const latest = useRef(0);
  const alive = useRef(true);
  const loaded = useRef<LoadedPicture | null>(null);

  const ordered = useMemo(() => orderedBorders(session), [session]);
  const typedNames = useMemo(() => namesOf(session, ordered), [session, ordered]);

  const release = useCallback(() => {
    if (loaded.current) URL.revokeObjectURL(loaded.current.url);
    loaded.current = null;
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      release();
    };
  }, [release]);

  const close = useCallback(() => {
    detector.stop();
    release();
    latest.current += 1;
    dispatch({type: 'closed'});
  }, [detector, release]);

  const takeFile = useCallback(async (file: File) => {
    const id = ++latest.current;
    const stale = () => !alive.current || id !== latest.current;
    dispatch({type: 'opening', id});
    const check = await checkPictureFile(file);
    if (stale()) return;
    if (!check.ok) {
      dispatch({type: 'refused', id, message: `${file.name}: ${check.message}`});
      return;
    }
    const picture = await loadPicture(check.blob);
    if (stale()) {
      if (picture) URL.revokeObjectURL(picture.url);
      return;
    }
    if (!picture) {
      dispatch({type: 'refused', id, message: `${file.name}: ${DEVICE_IMAGE_REFUSAL_MESSAGES.unreadable}`});
      return;
    }
    const pixels = await detectionPixels(check.blob, picture).catch(() => null);
    if (stale()) {
      URL.revokeObjectURL(picture.url);
      return;
    }
    release();
    loaded.current = picture;
    const {url, width, height} = picture;
    dispatch({type: 'opened', picture: {id, name: file.name, url, width, height}, looking: pixels !== null});
    if (!pixels) return;
    const found = await detector.findItems(id, pixels);
    if (stale()) return;
    dispatch({type: 'found', id, boxes: found});
  }, [detector, release]);

  const takeFiles = useCallback((files: File[]) => {
    const first = files[0];
    if (first && !session.creating) void takeFile(first);
  }, [session.creating, takeFile]);

  const findOfSize = useCallback(async () => {
    const {picture} = session;
    const border = session.borders.find((item) => item.id === session.selected);
    if (!picture || !border) return;
    const {id} = picture;
    dispatch({type: 'looking', id});
    const found = await detector.findItemsOfSize(id, border);
    if (!alive.current || id !== latest.current) return;
    dispatch({type: 'foundMore', id, boxes: found});
  }, [detector, session]);

  const create = useCallback(async () => {
    const picture = loaded.current;
    const name = session.picture?.name;
    if (!picture || name === undefined || ordered.length === 0 || session.creating) return;
    dispatch({type: 'creating'});
    const labels = itemNames(typedNames, name);
    const images: {blob: Blob; label: string}[] = [];
    const failures: string[] = [];
    for (const [index, border] of ordered.entries()) {
      const blob = await cropItem(picture, border, session.fit).catch(() => null);
      if (blob) images.push({blob, label: labels[index]});
      else failures.push(labels[index]);
    }
    const {items, errors} = images.length > 0 ? await addDeviceImages(images) : {items: [], errors: []};
    if (!alive.current) return;
    const problems = [...failures.map((label) => `${label}: ${EXTRACTOR_TEXT.noneAdded}`), ...errors];
    if (items.length === 0) {
      dispatch({type: 'createFailed', message: problems.length > 0 ? problems.join(' ') : EXTRACTOR_TEXT.noneAdded});
      return;
    }
    const outcome = onCreate(items);
    if (outcome !== 'opened') {
      dispatch({type: 'createFailed', message: OUTCOME_MESSAGES[outcome]});
      return;
    }
    if (problems.length > 0) toast.error('Some images could not be added', {description: problems.join(' ')});
    onCreated();
    close();
  }, [addDeviceImages, close, onCreate, onCreated, ordered, session.creating, session.fit, session.picture, typedNames]);

  return {session, ordered, typedNames, dispatch, takeFiles, findOfSize, create, close};
}
