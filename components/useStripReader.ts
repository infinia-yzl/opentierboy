import {useCallback, useEffect, useRef} from 'react';
import {ITEM_NUMBERS} from '@/components/magicBorderList';
import type {PictureReading, StripPicture} from '@/lib/strip';
import {answerStripRequest, type StripAnswer, type StripRequest} from '@/lib/strip/protocol';

interface Runner {
  readonly send: (request: StripRequest) => void;
  readonly stop: () => void;
}

function inlineRunner(answer: (response: StripAnswer) => void): Runner {
  let stopped = false;
  return {
    send: (request) => {
      setTimeout(() => {
        if (!stopped) answer(answerStripRequest(request, ITEM_NUMBERS));
      }, 0);
    },
    stop: () => {
      stopped = true;
    },
  };
}

function workerRunner(answer: (response: StripAnswer) => void, failed: () => void): Runner | null {
  if (typeof Worker === 'undefined') return null;
  try {
    const worker = new Worker(new URL('./stripReaderWorker.ts', import.meta.url), {type: 'module'});
    worker.addEventListener('message', (event: MessageEvent<StripAnswer>) => answer(event.data));
    worker.addEventListener('error', () => {
      worker.terminate();
      failed();
    });
    return {
      send: (request) => {
        const {data} = request.picture;
        worker.postMessage(request, ArrayBuffer.isView(data) ? [data.buffer as ArrayBuffer] : []);
      },
      stop: () => worker.terminate(),
    };
  } catch {
    return null;
  }
}

export type StripReader = (picture: StripPicture) => Promise<PictureReading | null>;

export function useStripReader(): StripReader {
  const runner = useRef<Runner | null>(null);
  const waiting = useRef(new Map<number, (reading: PictureReading | null) => void>());
  const jobs = useRef(0);

  useEffect(() => () => {
    runner.current?.stop();
    runner.current = null;
    waiting.current.forEach((resolve) => resolve(null));
    waiting.current.clear();
  }, []);

  return useCallback((picture: StripPicture) => {
    const answer = (response: StripAnswer) => {
      const resolve = waiting.current.get(response.job);
      waiting.current.delete(response.job);
      resolve?.(response.reading);
    };
    const fallBack = () => {
      runner.current = inlineRunner(answer);
      waiting.current.forEach((resolve) => resolve(null));
      waiting.current.clear();
    };
    runner.current ??= workerRunner(answer, fallBack) ?? inlineRunner(answer);
    const job = ++jobs.current;
    const current = runner.current;
    return new Promise<PictureReading | null>((resolve) => {
      waiting.current.set(job, resolve);
      current.send({job, picture});
    });
  }, []);
}
