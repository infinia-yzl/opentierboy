import {findItemsInPrepared, findItemsOfSizeInPrepared, prepare, type Prepared} from './detect';
import type {Box, ScoredBox} from './geometry';
import type {Picture} from './picture';

export type DetectorRequest =
  | {kind: 'picture'; id: number; job: number; picture: Picture}
  | {kind: 'size'; id: number; job: number; box: Box};

export type DetectorAnswer =
  | {kind: 'boxes'; job: number; boxes: ScoredBox[]}
  | {kind: 'failed'; job: number};

export interface DetectorCache {
  readonly id: number;
  readonly prepared: Prepared;
}

export interface Answered {
  readonly cache: DetectorCache | null;
  readonly answer: DetectorAnswer;
}

export function answerRequest(cache: DetectorCache | null, request: DetectorRequest): Answered {
  const failed: DetectorAnswer = {kind: 'failed', job: request.job};
  if (request.kind === 'picture') {
    let next: DetectorCache;
    try {
      next = {id: request.id, prepared: prepare(request.picture)};
    } catch {
      return {cache, answer: failed};
    }
    try {
      return {cache: next, answer: {kind: 'boxes', job: request.job, boxes: findItemsInPrepared(next.prepared)}};
    } catch {
      return {cache: next, answer: failed};
    }
  }
  if (!cache || cache.id !== request.id) return {cache, answer: failed};
  try {
    return {cache, answer: {kind: 'boxes', job: request.job, boxes: findItemsOfSizeInPrepared(cache.prepared, request.box)}};
  } catch {
    return {cache, answer: failed};
  }
}
