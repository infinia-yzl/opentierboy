import {describe, expect, it} from 'vitest';
import {type Cell, type StripList, STRIP_MASK, codeShape, createItemNumbers, readStrip, writeStrip} from '@/lib/strip';
import {seededRandom} from '../../support/random-states';

const NUMBERS = createItemNumbers(Array.from({length: 30}, (_, index) => ({id: `image-game-${index}.webp`, set: 'image-game'})));

const LIST: StripList = {
  title: 'Weapons, season 9',
  rows: ['S', 'A', 'B', 'C', 'F'].map((name, row) => ({
    name,
    items: Array.from({length: 4}, (_, index) => ({id: `image-game-${row * 4 + index}.webp`, name: '', ink: row === 1 && index === 2})),
  })),
  unranked: Array.from({length: 6}, (_, index) => ({id: `image-game-${20 + index}.webp`, name: '', ink: false})),
};

const READ = {
  title: 'Weapons, season 9',
  titleCut: false,
  rows: LIST.rows.map(row => ({name: row.name, items: row.items.map(item => ({id: item.id, ink: item.ink}))})),
  unranked: LIST.unranked.map(item => ({id: item.id, ink: false})),
};

function cellsOf(list: StripList, count: number): Uint8Array {
  const result = writeStrip(list, count, NUMBERS);
  if (!result.ok) throw new Error(`The list was refused: ${result.code}`);
  return result.cells;
}

function withLost(cells: Uint8Array, lost: (index: number) => boolean): Cell[] {
  return Array.from(cells, (value, index) => (lost(index) ? undefined : (value as 0 | 1)));
}

describe('codeShape', () => {
  it.each([
    [880, {total: 110, data: 55, check: 55}],
    [887, {total: 110, data: 55, check: 55}],
    [888, {total: 111, data: 55, check: 56}],
    [96, {total: 12, data: 6, check: 6}],
    [2040, {total: 255, data: 127, check: 128}],
    [5000, {total: 255, data: 127, check: 128}],
  ])('returns half data bytes and half check bytes, 255 bytes at most, when the strip has %i cells', (cells, shape) => {
    expect(codeShape(cells)).toEqual(shape);
  });

  it('returns undefined when the strip has fewer than 96 cells', () => {
    expect([0, 8, 95].map(codeShape)).toEqual([undefined, undefined, undefined]);
  });

  it('throws a RangeError when the number of cells is a fraction or negative', () => {
    expect(() => codeShape(80.5)).toThrow(RangeError);
    expect(() => codeShape(-8)).toThrow(RangeError);
  });
});

describe('STRIP_MASK', () => {
  it('returns 255 bytes that start with 184, 58, 75, 241, 197, 147, 133, 55 and end with 59 when read', () => {
    expect(STRIP_MASK.length).toBe(255);
    expect(Array.from(STRIP_MASK.subarray(0, 8))).toEqual([184, 58, 75, 241, 197, 147, 133, 55]);
    expect(STRIP_MASK[254]).toBe(59);
  });
});

describe('writeStrip', () => {
  it('returns 1 value of 0 or 1 per cell and the shape of the code when a list is written into 880 cells', () => {
    const result = writeStrip(LIST, 880, NUMBERS);
    expect(result.ok && result.shape).toEqual({total: 110, data: 55, check: 55});
    expect(result.ok && result.cells.length).toBe(880);
    expect(result.ok && Array.from(new Set(result.cells)).sort()).toEqual([0, 1]);
    expect(result.ok && result.written).toEqual({itemIds: true, ink: true, title: true, rowNames: true, itemNames: 0});
  });

  it('returns the first byte 0x39 XOR the mask byte 184, highest bit first, in the first 8 cells when a list is written', () => {
    expect(Array.from(cellsOf(LIST, 880).subarray(0, 8))).toEqual([1, 0, 0, 0, 0, 0, 0, 1]);
  });

  it('returns between 45% and 55% of the cells as 1 when an empty list is written into 2,040 cells', () => {
    const cells = cellsOf({title: '', rows: [], unranked: []}, 2040);
    const ones = cells.reduce((sum, value) => sum + value, 0);
    expect(ones / cells.length).toBeGreaterThan(0.45);
    expect(ones / cells.length).toBeLessThan(0.55);
  });

  it('returns the code again from its first cell when the strip has more cells than the code', () => {
    const cells = cellsOf(LIST, 2500);
    expect(Array.from(cells.subarray(2040))).toEqual(Array.from(cells.subarray(0, 460)));
    const short = cellsOf(LIST, 885);
    expect(Array.from(short.subarray(880))).toEqual(Array.from(short.subarray(0, 5)));
  });

  it('returns no-room when the strip has 95 cells or the counts need more than the data bytes', () => {
    expect(writeStrip(LIST, 95, NUMBERS)).toEqual({ok: false, code: 'no-room'});
    expect(writeStrip(LIST, 175, NUMBERS)).toEqual({ok: false, code: 'no-room'});
    expect(writeStrip(LIST, 176, NUMBERS).ok).toBe(true);
  });

  it('returns too-large when the list has 100 rows', () => {
    expect(writeStrip({title: '', rows: new Array(100).fill({name: '', items: []}), unranked: []}, 2040)).toEqual({ok: false, code: 'too-large'});
  });
});

describe('readStrip', () => {
  it('returns the list when every cell of 880 is read right', () => {
    expect(readStrip(cellsOf(LIST, 880), NUMBERS)).toEqual({ok: true, list: READ});
  });

  it('returns the list when the first half of the cells is lost', () => {
    const cells = cellsOf(LIST, 880);
    expect(readStrip(withLost(cells, index => index < 440), NUMBERS)).toEqual({ok: true, list: READ});
  });

  it('returns the list when any run of 440 cells is lost', () => {
    const cells = cellsOf(LIST, 880);
    for (let start = 0; start <= 440; start += 8) {
      expect(readStrip(withLost(cells, index => index >= start && index < start + 440), NUMBERS), `run from ${start}`).toEqual({ok: true, list: READ});
    }
  });

  it('returns damaged when 1 more byte is lost than the check bytes cover', () => {
    const cells = cellsOf(LIST, 880);
    expect(readStrip(withLost(cells, index => index < 441), NUMBERS)).toEqual({ok: false, code: 'damaged'});
  });

  it('returns the list when 27 bytes are wrong at unknown places', () => {
    const random = seededRandom(41);
    for (let run = 0; run < 50; run++) {
      const cells = cellsOf(LIST, 880);
      const bytes = new Set<number>();
      while (bytes.size < 27) bytes.add(Math.floor(random() * 110));
      bytes.forEach(byte => {
        cells[byte * 8 + Math.floor(random() * 8)] ^= 1;
      });
      expect(readStrip(cells, NUMBERS), `run ${run}`).toEqual({ok: true, list: READ});
    }
  });

  it('returns the list when 10 bytes are wrong and 35 bytes are lost', () => {
    const cells = cellsOf(LIST, 880);
    for (let byte = 60; byte < 70; byte++) cells[byte * 8] ^= 1;
    expect(readStrip(withLost(cells, index => index < 35 * 8), NUMBERS)).toEqual({ok: true, list: READ});
  });

  it('returns damaged when 60 bytes are wrong at unknown places', () => {
    const cells = cellsOf(LIST, 880);
    for (let byte = 0; byte < 60; byte++) cells[byte * 8 + 3] ^= 1;
    expect(readStrip(cells, NUMBERS)).toEqual({ok: false, code: 'damaged'});
  });

  it('returns the list when a lost cell has a readable copy after the end of the code', () => {
    const cells = cellsOf(LIST, 4080);
    expect(readStrip(withLost(cells, index => index < 2040), NUMBERS)).toEqual({ok: true, list: READ});
    expect(readStrip(withLost(cells, index => index < 1500 || (index >= 2040 && index < 2400)), NUMBERS)).toEqual({ok: true, list: READ});
  });

  it('returns the list when a lost cell has a value other than 0 and 1', () => {
    const cells = Array.from(cellsOf(LIST, 880), (value, index) => (index < 400 ? 2 + (index % 250) : value));
    expect(readStrip(cells, NUMBERS)).toEqual({ok: true, list: READ});
  });

  it('returns no-room when given 95 cells', () => {
    expect(readStrip(new Array<Cell>(95).fill(0))).toEqual({ok: false, code: 'no-room'});
  });

  it('returns damaged when every cell is 0, every cell is 1 or every cell is lost', () => {
    expect(readStrip(new Array<Cell>(880).fill(0))).toEqual({ok: false, code: 'damaged'});
    expect(readStrip(new Array<Cell>(880).fill(1))).toEqual({ok: false, code: 'damaged'});
    expect(readStrip(new Array<Cell>(880).fill(undefined))).toEqual({ok: false, code: 'damaged'});
  });

  it('returns ids as undefined when the reader has no item numbers', () => {
    const result = readStrip(cellsOf(LIST, 880));
    expect(result.ok && result.list.unranked).toEqual(LIST.unranked.map(() => ({ink: false})));
  });

  it('returns a refusal when 3,000 strips of random cells are read', () => {
    const random = seededRandom(42);
    for (let run = 0; run < 3000; run++) {
      const cells = Array.from({length: 96 + Math.floor(random() * 900)}, () => (random() < 0.5 ? 0 : 1) as Cell);
      expect(readStrip(cells, NUMBERS).ok, `run ${run}`).toBe(false);
    }
  });
});
