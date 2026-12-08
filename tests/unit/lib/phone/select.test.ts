import {describe, expect, it} from 'vitest';
import {selectionMoves} from '@/lib/phone/select';

const ROWS = [
  {id: 's', items: [{id: 'a'}, {id: 'b'}, {id: 'c'}]},
  {id: 'a', items: [{id: 'd'}]},
  {id: 'b', items: []},
];

describe('selectionMoves', () => {
  it('returns the neighbours in the row and the end of the row above when the item sits in the middle of a row', () => {
    expect(selectionMoves(ROWS, 'b')).toEqual({
      row: 0,
      from: {tierId: 's', index: 1},
      left: {tierId: 's', index: 0},
      right: {tierId: 's', index: 2},
      up: null,
      down: {tierId: 'a', index: 0},
    });
  });

  it('returns no left or right move and both row moves when the item is alone in a middle row', () => {
    expect(selectionMoves(ROWS, 'd')).toMatchObject({left: null, right: null, up: {tierId: 's', index: 3}, down: {tierId: 'b', index: 0}});
  });

  it('returns no down move when the item is in the last ranked row', () => {
    expect(selectionMoves([ROWS[0]], 'c')).toMatchObject({right: null, down: null});
  });

  it('returns null when the item is in none of the ranked rows', () => {
    expect(selectionMoves(ROWS, 'z')).toBeNull();
  });
});
