import {useCallback, useEffect, useMemo, useRef} from 'react';
import type {DetectionPixels} from '@/lib/extract/browser';
import {type Box, scaleBox} from '@/lib/extract/geometry';
import {answerRequest, type DetectorAnswer, type DetectorCache, type DetectorRequest} from '@/lib/extract/protocol';

interface Waiting {
  readonly resolve: (boxes: Box[] | null) => void;
  readonly scale: number;
}

interface Runner {
  readonly send: (request: DetectorRequest) => void;
  readonly stop: () => void;
}

function inlineRunner(answer: (response: DetectorAnswer) => void): Runner {
  let cache: DetectorCache | null = null;
  let stopped = false;
  return {
    send: (request) => {
      setTimeout(() => {
        if (stopped) return;
        const answered = answerRequest(cache, request);
        cache = answered.cache;
        answer(answered.answer);
      }, 0);
    },
    stop: () => {
      stopped = true;
      cache = null;
    },
  };
}

function workerRunner(answer: (response: DetectorAnswer) => void, failed: () => void): Runner | null {
  if (typeof Worker === 'undefined') return null;
  try {
    const worker = new Worker(new URL('../lib/extract/worker.ts', import.meta.url), {type: 'module'});
    worker.addEventListener('message', (event: MessageEvent<DetectorAnswer>) => answer(event.data));
    worker.addEventListener('error', () => {
      worker.terminate();
      failed();
    });
    return {send: (request) => worker.postMessage(request), stop: () => worker.terminate()};
  } catch {
    return null;
  }
}

const shrinkBox = (box: Box, factor: number): Box => ({
  x: box.x / factor, y: box.y / factor, width: box.width / factor, height: box.height / factor,
});

export interface ItemDetector {
  readonly findItems: (id: number, pixels: DetectionPixels) => Promise<Box[] | null>;
  readonly findItemsOfSize: (id: number, box: Box) => Promise<Box[] | null>;
  readonly stop: () => void;
}

export function useItemDetector(): ItemDetector {
  const runner = useRef<Runner | null>(null);
  const waiting = useRef(new Map<number, Waiting>());
  const requests = useRef(new Map<number, DetectorRequest>());
  const lastPicture = useRef<DetectorRequest | null>(null);
  const factor = useRef({id: 0, value: 1});
  const jobs = useRef(0);

  const stop = useCallback(() => {
    runner.current?.stop();
    runner.current = null;
    waiting.current.forEach(({resolve}) => resolve(null));
    waiting.current.clear();
    requests.current.clear();
    lastPicture.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const run = useCallback((build: (job: number) => DetectorRequest, scale: number): Promise<Box[] | null> => {
    const answer = (response: DetectorAnswer) => {
      requests.current.delete(response.job);
      const job = waiting.current.get(response.job);
      if (!job) return;
      waiting.current.delete(response.job);
      job.resolve(response.kind === 'boxes' ? response.boxes.map((box) => scaleBox(box, job.scale)) : null);
    };
    const fallBack = () => {
      const inline = inlineRunner(answer);
      runner.current = inline;
      const picture = lastPicture.current;
      const pending = [...requests.current.values()];
      if (picture && !pending.includes(picture)) inline.send({...picture, job: -1});
      pending.forEach((request) => inline.send(request));
    };
    runner.current ??= workerRunner(answer, fallBack) ?? inlineRunner(answer);
    const job = ++jobs.current;
    const request = build(job);
    if (request.kind === 'picture') lastPicture.current = request;
    requests.current.set(job, request);
    const current = runner.current;
    return new Promise((resolve) => {
      waiting.current.set(job, {resolve, scale});
      current.send(request);
    });
  }, []);

  const findItems = useCallback((id: number, pixels: DetectionPixels) => {
    factor.current = {id, value: pixels.factor};
    return run((job) => ({kind: 'picture', id, job, picture: pixels.picture}), pixels.factor);
  }, [run]);

  const findItemsOfSize = useCallback((id: number, box: Box) => {
    const scale = factor.current.id === id ? factor.current.value : 1;
    return run((job) => ({kind: 'size', id, job, box: shrinkBox(box, scale)}), scale);
  }, [run]);

  return useMemo(() => ({findItems, findItemsOfSize, stop}), [findItems, findItemsOfSize, stop]);
}
