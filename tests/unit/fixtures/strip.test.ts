import {describe, expect, it} from 'vitest';
import {codeShape, readStrip, registryItemNumbers} from '@/lib/strip';
import registry from '../../../image-registry.lock.json';
import itemNumbers from '../../fixtures/strip/item-numbers.json';
import golden from '../../fixtures/strip/v1.json';
import goldenV2 from '../../fixtures/strip/v2.json';

const numbers = registryItemNumbers(registry);

function cellsOf(code: string, count: number): number[] {
  const bytes = Array.from({length: code.length / 2}, (_, index) => Number.parseInt(code.slice(index * 2, index * 2 + 2), 16));
  return Array.from({length: count}, (_, index) => {
    const bit = index % (bytes.length * 8);
    return (bytes[bit >> 3] >> (7 - (bit & 7))) & 1;
  });
}

for (const [file, entries] of [['v1.json', golden], ['v2.json', goldenV2]] as const) {
  describe(`tests/fixtures/strip/${file}`, () => {
    it(`returns at least 1 entry, each with its own id, when ${file} is read`, () => {
      expect(entries.length).toBeGreaterThan(0);
      expect(new Set(entries.map(entry => entry.id)).size).toBe(entries.length);
    });

    for (const entry of entries) {
      it(`returns its recorded list when readStrip reads the cells of ${entry.id}`, () => {
        expect(entry.code).toMatch(/^([0-9a-f]{2})+$/);
        expect(codeShape(entry.cells)?.total).toBe(entry.code.length / 2);
        expect(readStrip(cellsOf(entry.code, entry.cells), numbers)).toEqual({ok: true, list: entry.list});
      });

      it(`returns its recorded list when the first half of the code of ${entry.id} is lost`, () => {
        const lost = Math.floor(entry.code.length / 4) * 8;
        const cells = cellsOf(entry.code, entry.code.length * 4).map((value, index) => (index < lost ? undefined : value));
        expect(readStrip(cells, numbers)).toEqual({ok: true, list: entry.list});
      });
    }
  });
}

describe('tests/fixtures/strip/item-numbers.json', () => {
  it('returns at least 430 entries, each with its own id, when item-numbers.json is read', () => {
    expect(itemNumbers.length).toBeGreaterThanOrEqual(430);
    expect(new Set(itemNumbers.map(entry => entry.id)).size).toBe(itemNumbers.length);
  });

  it('returns the recorded set number and item number when each recorded id is looked up in image-registry.lock.json', () => {
    for (const entry of itemNumbers) {
      expect(numbers.numberOf(entry.id), entry.id).toEqual({set: entry.set, item: entry.item});
      expect(numbers.idOf(entry.set, entry.item)).toBe(entry.id);
    }
  });
});
