import {describe, expect, it} from 'vitest';
import {NO_ITEM_NUMBERS, createItemNumbers} from '@/lib/strip/itemNumbers';

const ENTRIES = [
  {id: 'image-a-one.webp', set: 'image-a'},
  {id: 'image-b-one.webp', set: 'image-b'},
  {id: 'image-a-two.webp', set: 'image-a'},
  {id: 'image-b-two.webp', set: 'image-b'},
  {id: 'image-a-three.webp', set: 'image-a'},
];

describe('createItemNumbers', () => {
  it('returns set numbers by first appearance and item numbers by place in the set when ids are looked up', () => {
    const numbers = createItemNumbers(ENTRIES);
    expect(ENTRIES.map(entry => numbers.numberOf(entry.id))).toEqual([
      {set: 0, item: 0},
      {set: 1, item: 0},
      {set: 0, item: 1},
      {set: 1, item: 1},
      {set: 0, item: 2},
    ]);
  });

  it('returns the id of each entry when its set number and item number are looked up', () => {
    const numbers = createItemNumbers(ENTRIES);
    for (const entry of ENTRIES) {
      const number = numbers.numberOf(entry.id);
      expect(number && numbers.idOf(number.set, number.item)).toBe(entry.id);
    }
  });

  it('returns the same numbers for the earlier entries when 2 entries are appended', () => {
    const before = createItemNumbers(ENTRIES);
    const after = createItemNumbers([...ENTRIES, {id: 'image-c-one.webp', set: 'image-c'}, {id: 'image-a-four.webp', set: 'image-a'}]);
    expect(ENTRIES.map(entry => after.numberOf(entry.id))).toEqual(ENTRIES.map(entry => before.numberOf(entry.id)));
    expect(after.numberOf('image-c-one.webp')).toEqual({set: 2, item: 0});
    expect(after.numberOf('image-a-four.webp')).toEqual({set: 0, item: 3});
  });

  it('returns the first number when an id is listed twice', () => {
    const numbers = createItemNumbers([...ENTRIES, ENTRIES[0]]);
    expect(numbers.numberOf('image-a-one.webp')).toEqual({set: 0, item: 0});
    expect(numbers.idOf(0, 3)).toBeUndefined();
  });

  it('returns undefined when the id, the set number or the item number is unknown', () => {
    const numbers = createItemNumbers(ENTRIES);
    expect([numbers.numberOf('image-a-nine.webp'), numbers.idOf(2, 0), numbers.idOf(0, 3), numbers.idOf(0, -1)]).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('returns undefined for every lookup when NO_ITEM_NUMBERS is used', () => {
    expect([NO_ITEM_NUMBERS.numberOf('image-a-one.webp'), NO_ITEM_NUMBERS.idOf(0, 0)]).toEqual([undefined, undefined]);
  });

  it('returns each set number by first appearance, and the set of each number, when sets are looked up', () => {
    const numbers = createItemNumbers(ENTRIES);
    expect([numbers.setNumberOf('image-a'), numbers.setNumberOf('image-b'), numbers.setNumberOf('image-c')]).toEqual([0, 1, undefined]);
    expect([numbers.setOf(0), numbers.setOf(1), numbers.setOf(2)]).toEqual(['image-a', 'image-b', undefined]);
  });
});
