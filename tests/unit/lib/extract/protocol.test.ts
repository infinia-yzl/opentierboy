import {describe, expect, it} from 'vitest';
import {answerRequest} from '@/lib/extract/protocol';
import {gridPicture} from '../../support/drawn-pictures';

const GRID = {columns: 4, rows: 3, left: 100, top: 80, width: 120, height: 150, gap: 20};
const {picture, boxes} = gridPicture(1280, 720, GRID);

describe('answerRequest', () => {
  it('returns the found boxes and a cache for the picture when a picture is asked', () => {
    const {cache, answer} = answerRequest(null, {kind: 'picture', id: 3, job: 7, picture});
    expect(cache?.id).toBe(3);
    expect(answer.job).toBe(7);
    expect(answer.kind === 'boxes' && answer.boxes).toHaveLength(12);
  });

  it('returns the boxes of one size from the cache when the same picture is asked by size', () => {
    const first = answerRequest(null, {kind: 'picture', id: 3, job: 1, picture});
    const {cache, answer} = answerRequest(first.cache, {kind: 'size', id: 3, job: 2, box: boxes[0]});
    expect(cache).toBe(first.cache);
    expect(answer.kind === 'boxes' && answer.boxes).toHaveLength(12);
  });

  it('returns failed with the old cache when a size is asked for another picture', () => {
    const first = answerRequest(null, {kind: 'picture', id: 3, job: 1, picture});
    const {cache, answer} = answerRequest(first.cache, {kind: 'size', id: 4, job: 2, box: boxes[0]});
    expect(cache).toBe(first.cache);
    expect(answer).toEqual({kind: 'failed', job: 2});
  });

  it('returns failed with the old cache when the picture is not valid', () => {
    const broken = {width: 2, height: 2, data: new Uint8ClampedArray(3)};
    expect(answerRequest(null, {kind: 'picture', id: 5, job: 9, picture: broken})).toEqual({cache: null, answer: {kind: 'failed', job: 9}});
  });
});
