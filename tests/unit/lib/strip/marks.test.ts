import {describe, expect, it} from 'vitest';
import {stripBandCellCount, stripCellCount} from '@/lib/strip/layout';
import {stripBandDrawing, stripDrawing} from '@/lib/strip/marks';

const ones = (count: number): number[] => new Array<number>(count).fill(1);
const zeros = (count: number): number[] => new Array<number>(count).fill(0);
const subpaths = (d: string): string[] => d.split('M').slice(1).map(part => `M${part}`);

describe('stripDrawing', () => {
  it('returns the list size plus 12 units on each side as the size of the drawing when the list is 40 by 20', () => {
    const drawing = stripDrawing('starry', 40, 20, []);
    expect([drawing.width, drawing.height]).toEqual([64, 44]);
  });

  it('returns 4 filled sparkles of radius 5.2 at the centres of the corners when a card is drawn', () => {
    const corners = stripDrawing('starry', 40, 20, []).corners;
    expect([corners.part, corners.paint]).toEqual(['corner', 'fill']);
    expect(subpaths(corners.d)).toEqual([
      'M6 0.8L7.32 4.68L11.2 6L7.32 7.32L6 11.2L4.68 7.32L0.8 6L4.68 4.68Z',
      'M58 0.8L59.32 4.68L63.2 6L59.32 7.32L58 11.2L56.68 7.32L52.8 6L56.68 4.68Z',
      'M58 32.8L59.32 36.68L63.2 38L59.32 39.32L58 43.2L56.68 39.32L52.8 38L56.68 36.68Z',
      'M6 32.8L7.32 36.68L11.2 38L7.32 39.32L6 43.2L4.68 39.32L0.8 38L4.68 36.68Z',
    ]);
    expect(stripDrawing('speed', 40, 20, []).corners.paint).toBe('fill');
  });

  it('returns a sparkle of radius 3 for value 1 and a dot of radius 0.85 for value 0 when the look is starry', () => {
    const drawing = stripDrawing('starry', 8, 0, [1, 0, 0, 1]);
    expect(drawing.marks).toEqual([
      {d: 'M17.15 9a0.85 0.85 0 1 0 1.7 0a0.85 0.85 0 1 0 -1.7 0ZM17.15 21a0.85 0.85 0 1 0 1.7 0a0.85 0.85 0 1 0 -1.7 0Z', part: 'zero', paint: 'fill'},
      {d: 'M14 0L14.76 2.24L17 3L14.76 3.76L14 6L13.24 3.76L11 3L13.24 2.24ZM14 12L14.76 14.24L17 15L14.76 15.76L14 18L13.24 15.76L11 15L13.24 14.24Z', part: 'one', paint: 'fill'},
    ]);
  });

  it('returns dots of radius 2.7 for value 1 and of radius 1.1 for value 0 when the look is screentone', () => {
    const drawing = stripDrawing('screentone', 6, 0, [1, 0, 0, 1]);
    expect(drawing.marks).toEqual([
      {d: 'M13.9 9a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0ZM13.9 21a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0Z', part: 'zero', paint: 'fill'},
      {d: 'M12.3 3a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0ZM12.3 15a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0Z', part: 'one', paint: 'fill'},
    ]);
  });

  it('returns a slanted stroke of 11 units for value 1 and of 4.5 units for value 0 when the look is speed', () => {
    const drawing = stripDrawing('speed', 8, 0, [1, 0, 0, 1]);
    expect(drawing.marks).toEqual([
      {d: 'M17.68 0.5L16.7 5M18.33 23.5L19.3 19', part: 'zero', paint: 'stroke', strokeWidth: 1.9},
      {d: 'M15.08 0.5L12.7 11.5M12.92 23.5L15.3 12.5', part: 'one', paint: 'stroke', strokeWidth: 1.9},
    ]);
  });

  it('returns each side as the top side turned around the card when speed strokes are drawn on all 4 sides', () => {
    const drawing = stripDrawing('speed', 4, 4, ones(4));
    expect(subpaths(drawing.marks[0].d)).toEqual([
      'M15.08 0.5L12.7 11.5',
      'M27.5 15.08L16.5 12.7',
      'M12.92 27.5L15.3 16.5',
      'M0.5 12.92L11.5 15.3',
    ]);
  });

  it('returns 1 mark per cell, the marks of value 0 before the marks of value 1, when a list of 1,176 by 648 is drawn', () => {
    for (const look of ['starry', 'screentone', 'speed'] as const) {
      const count = stripCellCount(look, 1176, 648);
      const values = Array.from({length: count}, (_, index) => (index % 3 === 0 ? 1 : 0));
      const drawing = stripDrawing(look, 1176, 648, values);
      expect(drawing.marks.map(mark => subpaths(mark.d).length)).toEqual([count - Math.ceil(count / 3), Math.ceil(count / 3)]);
      expect(drawing.marks.map(mark => mark.part)).toEqual(['zero', 'one']);
    }
  });

  it('returns only the marks of one value when every cell has that value', () => {
    expect(stripDrawing('starry', 40, 20, ones(30)).marks.map(mark => mark.part)).toEqual(['one']);
    expect(stripDrawing('starry', 40, 20, zeros(30)).marks.map(mark => mark.part)).toEqual(['zero']);
  });

  it('returns a mark of value 0 when a cell has another value than 1 or the cells end early', () => {
    const drawing = stripDrawing('screentone', 12, 0, [2, 1]);
    expect(drawing.marks.map(mark => subpaths(mark.d).length)).toEqual([7, 1]);
  });

  it('returns no mark outside the card when a list of 1,001 by 333.5 is drawn in each look', () => {
    for (const look of ['starry', 'screentone', 'speed'] as const) {
      const drawing = stripDrawing(look, 1001, 333.5, ones(stripCellCount(look, 1001, 333.5)));
      const numbers = drawing.marks[0].d.match(/[ML](-?[\d.]+) (-?[\d.]+)/g) ?? [];
      expect(numbers.length).toBeGreaterThan(100);
      for (const point of numbers) {
        const [x, y] = point.slice(1).split(' ').map(Number);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(drawing.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(drawing.height);
      }
    }
  });

  it('throws a RangeError when a size is negative or is NaN', () => {
    expect(() => stripDrawing('starry', -1, 10, [])).toThrow(RangeError);
    expect(() => stripDrawing('starry', 10, Number.NaN, [])).toThrow(RangeError);
  });
});

describe('stripBandDrawing', () => {
  it('returns the list width, and the list height plus two bands, as the size when a 40 by 20 list has bands of 2 lines', () => {
    const drawing = stripBandDrawing('starry', 40, 20, 2, []);
    expect([drawing.width, drawing.height]).toEqual([40, 68]);
    expect(subpaths(drawing.corners.d)).toHaveLength(8);
  });

  it('returns 1 mark per cell, the marks of value 0 first, when a list of 780 by 660 is drawn in bands of 3 lines', () => {
    const count = stripBandCellCount('screentone', 780, 3);
    const cells = Array.from({length: count}, (_, index) => index % 3 === 0 ? 1 : 0);
    const drawing = stripBandDrawing('screentone', 780, 660, 3, cells);
    expect(drawing.marks.map(mark => mark.part)).toEqual(['zero', 'one']);
    expect(drawing.marks.map(mark => subpaths(mark.d).length)).toEqual([count - Math.ceil(count / 3), Math.ceil(count / 3)]);
  });

  it('returns the bottom band as the top band turned around the list when speed strokes are drawn in bands of 1 line', () => {
    const drawing = stripBandDrawing('speed', 32, 10, 1, [1, 0, 1, 0]);
    expect(subpaths(drawing.marks[1].d)).toEqual(['M15.08 0.5L12.7 11.5', 'M16.92 33.5L19.3 22.5']);
  });
});
