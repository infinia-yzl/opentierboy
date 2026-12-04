import {describe, expect, it} from 'vitest';
import {clamp, overlapShare, readingOrder, scaleBox} from '@/lib/extract/geometry';

describe('clamp', () => {
  it('returns the nearest limit when the value is outside the range', () => {
    expect([clamp(-3, 0, 10), clamp(4, 0, 10), clamp(14, 0, 10)]).toEqual([0, 4, 10]);
  });
});

describe('scaleBox', () => {
  it('returns every side multiplied without rounding when the factor has a fraction', () => {
    expect(scaleBox({x: 3, y: 5, width: 10, height: 7}, 1.5)).toEqual({x: 4.5, y: 7.5, width: 15, height: 10.5});
  });
});

describe('overlapShare', () => {
  it('returns the covered share of the smaller box when two boxes overlap', () => {
    expect(overlapShare({x: 0, y: 0, width: 10, height: 10}, {x: 5, y: 0, width: 10, height: 10})).toBe(0.5);
  });
});

describe('readingOrder', () => {
  it('returns boxes row by row, left to right, when the rows are a few pixels uneven', () => {
    const boxes = [
      {x: 200, y: 12, width: 50, height: 50},
      {x: 0, y: 70, width: 50, height: 50},
      {x: 100, y: 10, width: 50, height: 50},
      {x: 0, y: 8, width: 50, height: 50},
    ];
    expect(readingOrder(boxes).map((box) => [box.x, box.y])).toEqual([[0, 8], [100, 10], [200, 12], [0, 70]]);
  });

  it('returns borders with their ids when they were added out of order', () => {
    const border = (id: number, x: number, y: number) => ({id, x, y, width: 100, height: 150, cut: null});
    const ordered = readingOrder([border(1, 200, 160), border(2, 0, 2), border(3, 200, 0), border(4, 0, 158)]);
    expect(ordered.map((item) => item.id)).toEqual([2, 3, 4, 1]);
  });
});
