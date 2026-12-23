import {describe, expect, it} from 'vitest';
import {codeShape} from '@/lib/strip';
import {STRIP_LOOKS, STRIP_THICKNESS, stripBandCellCount, stripBandLayout, stripCellCount, stripLayout} from '@/lib/strip/layout';

const WIDTH = 1176;
const HEIGHT = 648;

describe('stripLayout', () => {
  it('returns the list size plus 12 units on each side, and 4 corners of 12 by 12 units, when given a list of 1,176 by 648', () => {
    const layout = stripLayout('starry', WIDTH, HEIGHT);
    expect([layout.width, layout.height, STRIP_THICKNESS]).toEqual([1200, 672, 12]);
    expect(layout.corners).toEqual([
      {x: 0, y: 0, width: 12, height: 12},
      {x: 1188, y: 0, width: 12, height: 12},
      {x: 1188, y: 660, width: 12, height: 12},
      {x: 0, y: 660, width: 12, height: 12},
    ]);
  });

  it.each([
    ['starry', 912, 114, 57],
    ['screentone', 1216, 152, 76],
    ['speed', 912, 114, 57],
  ] as const)('returns the cells of %s as %i cells, a code of %i bytes with %i data bytes, when the list is 1,176 by 648', (look, cells, total, data) => {
    expect(stripLayout(look, WIDTH, HEIGHT).cells.length).toBe(cells);
    expect(stripCellCount(look, WIDTH, HEIGHT)).toBe(cells);
    expect(codeShape(cells)).toMatchObject({total, data});
  });

  it('returns starry cells of 4 by 6 units that alternate between the outer row and the inner row when read along the top side', () => {
    const cells = stripLayout('starry', WIDTH, HEIGHT).cells;
    expect(cells.slice(0, 4)).toEqual([
      {side: 'top', x: 12, y: 0, width: 4, height: 6},
      {side: 'top', x: 16, y: 6, width: 4, height: 6},
      {side: 'top', x: 20, y: 0, width: 4, height: 6},
      {side: 'top', x: 24, y: 6, width: 4, height: 6},
    ]);
    expect(cells[293]).toEqual({side: 'top', x: 1184, y: 6, width: 4, height: 6});
  });

  it('returns screentone cells of 6 by 6 units, the outer cell of a column before the inner cell, when read along the top', () => {
    expect(stripLayout('screentone', WIDTH, HEIGHT).cells.slice(0, 4)).toEqual([
      {side: 'top', x: 12, y: 0, width: 6, height: 6},
      {side: 'top', x: 12, y: 6, width: 6, height: 6},
      {side: 'top', x: 18, y: 0, width: 6, height: 6},
      {side: 'top', x: 18, y: 6, width: 6, height: 6},
    ]);
  });

  it('returns speed cells of 4 by 12 units when read along the top side', () => {
    expect(stripLayout('speed', WIDTH, HEIGHT).cells.slice(0, 2)).toEqual([
      {side: 'top', x: 12, y: 0, width: 4, height: 12},
      {side: 'top', x: 16, y: 0, width: 4, height: 12},
    ]);
  });

  it('returns the sides clockwise, each from its first corner, when the cells of speed are read in order', () => {
    const cells = stripLayout('speed', WIDTH, HEIGHT).cells;
    expect(cells[294]).toEqual({side: 'right', x: 1188, y: 12, width: 12, height: 4});
    expect(cells[294 + 161]).toEqual({side: 'right', x: 1188, y: 656, width: 12, height: 4});
    expect(cells[456]).toEqual({side: 'bottom', x: 1184, y: 660, width: 4, height: 12});
    expect(cells[456 + 293]).toEqual({side: 'bottom', x: 12, y: 660, width: 4, height: 12});
    expect(cells[750]).toEqual({side: 'left', x: 0, y: 656, width: 12, height: 4});
    expect(cells[911]).toEqual({side: 'left', x: 0, y: 12, width: 12, height: 4});
  });

  it('returns the outer row at the edge of the card on every side when the cells of starry are read', () => {
    const cells = stripLayout('starry', WIDTH, HEIGHT).cells;
    expect(cells[294]).toEqual({side: 'right', x: 1194, y: 12, width: 6, height: 4});
    expect(cells[295]).toEqual({side: 'right', x: 1188, y: 16, width: 6, height: 4});
    expect(cells[456]).toEqual({side: 'bottom', x: 1184, y: 666, width: 4, height: 6});
    expect(cells[457]).toEqual({side: 'bottom', x: 1180, y: 660, width: 4, height: 6});
    expect(cells[750]).toEqual({side: 'left', x: 0, y: 656, width: 6, height: 4});
    expect(cells[751]).toEqual({side: 'left', x: 6, y: 652, width: 6, height: 4});
  });

  it.each(STRIP_LOOKS)('returns cells that lie inside their side and outside every corner when the look is %s', look => {
    for (const [width, height] of [[1176, 648], [1001, 333.5], [50, 50], [4000, 2000]]) {
      const layout = stripLayout(look, width, height);
      for (const cell of layout.cells) {
        const horizontal = cell.side === 'top' || cell.side === 'bottom';
        const along = horizontal ? [cell.x, cell.x + cell.width, layout.width] : [cell.y, cell.y + cell.height, layout.height];
        expect(along[0]).toBeGreaterThanOrEqual(12 - 1e-9);
        expect(along[1]).toBeLessThanOrEqual(along[2] - 12 + 1e-9);
        const across = horizontal ? [cell.y, cell.y + cell.height, layout.height] : [cell.x, cell.x + cell.width, layout.width];
        const outer = cell.side === 'top' || cell.side === 'left';
        expect(outer ? across[0] : across[2] - across[1]).toBeGreaterThanOrEqual(0);
        expect(outer ? across[1] : across[2] - across[0]).toBeLessThanOrEqual(12);
      }
    }
  });

  it('returns columns that fill the whole side, each a little wider than 4 units, when the side is 1,001 units long', () => {
    const top = stripLayout('speed', 1001, 100).cells.filter(cell => cell.side === 'top');
    expect(top.length).toBe(250);
    expect(top[0].x).toBe(12);
    expect(top[0].width).toBeCloseTo(4.004, 10);
    expect(top[249].x + top[249].width).toBeCloseTo(1013, 10);
  });

  it('returns 0 cells on a side shorter than 1 column when the list is 3 units high', () => {
    const layout = stripLayout('speed', 40, 3);
    expect(layout.cells.map(cell => cell.side)).toEqual([...new Array<string>(10).fill('top'), ...new Array<string>(10).fill('bottom')]);
    expect(stripCellCount('speed', 40, 3)).toBe(20);
  });

  it.each(STRIP_LOOKS)('returns the same count from stripCellCount as stripLayout has cells when the look is %s', look => {
    for (const [width, height] of [[1176, 648], [1001, 333.5], [50, 50], [0, 0], [7, 5], [4000, 2000]]) {
      expect(stripCellCount(look, width, height), `${width} by ${height}`).toBe(stripLayout(look, width, height).cells.length);
    }
  });

  it('throws a RangeError when a size is negative or is NaN', () => {
    expect(() => stripLayout('starry', -1, 100)).toThrow(RangeError);
    expect(() => stripLayout('starry', 100, Number.NaN)).toThrow(RangeError);
  });
});

describe('stripBandLayout', () => {
  it('returns the list width, the list height plus two bands of 3 lines, and 2 corners per line, when the list is 780 by 660', () => {
    const layout = stripBandLayout('starry', 780, 660, 3);
    expect([layout.width, layout.height]).toEqual([780, 732]);
    expect(layout.corners).toHaveLength(12);
    expect(layout.corners.slice(0, 2)).toEqual([{x: 0, y: 0, width: 12, height: 12}, {x: 768, y: 0, width: 12, height: 12}]);
    expect(layout.corners.slice(-2)).toEqual([{x: 0, y: 696, width: 12, height: 12}, {x: 768, y: 696, width: 12, height: 12}]);
  });

  it.each([
    ['starry', 1, 378],
    ['starry', 3, 1134],
    ['screentone', 2, 1008],
    ['speed', 3, 1134],
  ] as const)('returns %s cells in bands of %i lines as %i cells when the list is 780 wide', (look, lines, cells) => {
    expect(stripBandLayout(look, 780, 660, lines).cells).toHaveLength(cells);
    expect(stripBandCellCount(look, 780, lines)).toBe(cells);
  });

  it('returns the top lines left to right, then the bottom lines right to left, when screentone band cells are read', () => {
    const cells = stripBandLayout('screentone', 780, 660, 2).cells;
    const perLine = 2 * 126;
    expect(cells[0]).toEqual({band: 'top', line: 0, x: 12, y: 0, width: 6, height: 6});
    expect(cells[1]).toEqual({band: 'top', line: 0, x: 12, y: 6, width: 6, height: 6});
    expect(cells[perLine]).toEqual({band: 'top', line: 1, x: 12, y: 12, width: 6, height: 6});
    expect(cells[2 * perLine]).toEqual({band: 'bottom', line: 0, x: 762, y: 702, width: 6, height: 6});
    expect(cells[3 * perLine]).toEqual({band: 'bottom', line: 1, x: 762, y: 690, width: 6, height: 6});
  });

  it.each([0, 4, 1.5])('throws a RangeError when a band has %s lines', lines => {
    expect(() => stripBandLayout('starry', 780, 660, lines)).toThrow(RangeError);
  });
});
