import {describe, expect, it} from 'vitest';
import {V3_LIMITS} from '@/lib/state/limits';
import {crc16} from '@/lib/strip/crc16';
import {
  type ReadList,
  type StripItem,
  type StripList,
  MIN_DATA_BYTES,
  STANDARD_ROW_NAMES,
  STRIP_LIMITS,
  STRIP_TEMPLATE_VERSION, STRIP_VERSION,
  readStripData,
  shownTitle,
  writeStripData,
} from '@/lib/strip/format';
import {createItemNumbers} from '@/lib/strip/itemNumbers';
import {seededRandom} from '../../support/random-states';

const NUMBERS = createItemNumbers([
  ...Array.from({length: 4}, (_, index) => ({id: `image-old-${index}.webp`, set: 'image-old'})),
  ...Array.from({length: 200}, (_, index) => ({id: `image-game-${index}.webp`, set: 'image-game'})),
]);

const own = (ink = false): StripItem => ({ink});
const fromSet = (id: string, ink = false): StripItem => ({id, ink});
const utf8 = (value: string): number[] => Array.from(new TextEncoder().encode(value));

function sealed(body: readonly number[], room: number): Uint8Array {
  const data = new Uint8Array(room);
  data.set(body);
  const checksum = crc16(data.subarray(0, room - 2));
  data[room - 2] = checksum >> 8;
  data[room - 1] = checksum & 0xff;
  return data;
}

function written(list: StripList, room: number, numbers = NUMBERS): Uint8Array {
  const result = writeStripData(list, room, numbers);
  if (!result.ok) throw new Error(`The list was refused: ${result.code}`);
  return result.bytes;
}

const FIVE_ROWS: StripList = {
  title: 'Best maps',
  rows: [
    {name: 'S', items: [own(), own()]},
    {name: 'A', items: [own()]},
    {name: 'B', items: []},
    {name: 'C', items: [own(), own(), own()]},
    {name: 'F', items: [own()]},
  ],
  unranked: [own(), own(), own(), own()],
};
const FIVE_ROWS_HEAD = [0x28, 5, 2, 1, 0, 3, 1, 4];

describe('writeStripData', () => {
  it('returns the version, the counts, the title and the checksum when 5 standard rows are written into 20 bytes', () => {
    const result = writeStripData(FIVE_ROWS, 20);
    expect(result).toEqual({
      ok: true,
      bytes: sealed([...FIVE_ROWS_HEAD, 9, ...utf8('Best maps')], 20),
      written: {itemIds: false, ink: false, template: false, title: true, rowNames: true, tiles: false},
    });
  });

  it('returns zero bytes after the title when 5 standard rows of own pictures are written into 40 bytes', () => {
    expect(writeStripData(FIVE_ROWS, 40)).toEqual({
      ok: true,
      bytes: sealed([...FIVE_ROWS_HEAD, 9, ...utf8('Best maps')], 40),
      written: {itemIds: false, ink: false, template: false, title: true, rowNames: true, tiles: false},
    });
  });

  it('returns the title-cut flag and the title without its last letter when the title needs 1 byte more than the room', () => {
    expect(writeStripData(FIVE_ROWS, 19)).toEqual({
      ok: true,
      bytes: sealed([0x2c, ...FIVE_ROWS_HEAD.slice(1), 8, ...utf8('Best map')], 19),
      written: {itemIds: false, ink: false, template: false, title: false, rowNames: true, tiles: false},
    });
  });

  it('returns the title-cut flag and a title of 0 letters when only the length byte of the title has room', () => {
    expect(Array.from(written(FIVE_ROWS, 11))).toEqual(Array.from(sealed([0x2c, ...FIVE_ROWS_HEAD.slice(1), 0], 11)));
  });

  it('returns a title cut between letters when the next letter has 3 bytes or is an emoji of 4 bytes', () => {
    const list = (title: string): StripList => ({title, rows: [], unranked: []});
    expect(Array.from(written(list('日本語'), 11))).toEqual(Array.from(sealed([0x24, 0, 0, 3, ...utf8('日'), 0, 0], 11)));
    expect(Array.from(written(list('a😀b'), 10))).toEqual(Array.from(sealed([0x24, 0, 0, 1, 0x61, 0, 0, 0], 10)));
    expect(Array.from(written(list('a😀b'), 11))).toEqual(Array.from(sealed([0x24, 0, 0, 5, ...utf8('a😀'), 0], 11)));
  });

  it('returns the row names and a title cut to 15 letters when the names and 16 bytes for the title end at the checksum', () => {
    const list: StripList = {title: 'Twenty letters long!', rows: [{name: 'Top', items: []}, {name: 'Low', items: []}], unranked: []};
    expect(writeStripData(list, 31)).toEqual({
      ok: true,
      bytes: sealed([0x24, 2, 0, 0, 0, 15, ...utf8('Twenty letters '), 3, ...utf8('Top'), 3, ...utf8('Low')], 31),
      written: {itemIds: false, ink: false, template: false, title: false, rowNames: true, tiles: false},
    });
  });

  it('returns the whole title and the names-left-out flag when the names and 16 bytes for the title pass the room by 1 byte', () => {
    const list: StripList = {title: 'Twenty letters long!', rows: [{name: 'Top', items: []}, {name: 'Low', items: []}], unranked: []};
    expect(writeStripData(list, 30)).toEqual({
      ok: true,
      bytes: sealed([0x22, 2, 0, 0, 0, 20, ...utf8('Twenty letters long!')], 30),
      written: {itemIds: false, ink: false, template: false, title: true, rowNames: false, tiles: false},
    });
  });

  it('returns a title of 2 letters whole with the row names, or without them, when the room shrinks by 1 byte', () => {
    const list: StripList = {title: 'Hi', rows: [{name: 'Top', items: []}, {name: 'Low', items: []}], unranked: []};
    expect(Array.from(written(list, 18))).toEqual(Array.from(sealed([0x20, 2, 0, 0, 0, 2, ...utf8('Hi'), 3, ...utf8('Top'), 3, ...utf8('Low')], 18)));
    expect(Array.from(written(list, 17))).toEqual(Array.from(sealed([0x22, 2, 0, 0, 0, 2, ...utf8('Hi')], 17)));
  });

  it('returns zero bytes between the last field and the checksum when room is left', () => {
    const list: StripList = {title: 'T', rows: [], unranked: []};
    expect(Array.from(written(list, 12))).toEqual(Array.from(sealed([0x20, 0, 0, 1, 84, 0, 0, 0, 0, 0], 12)));
  });

  it('returns each row name after the title when the rows have other names', () => {
    const list: StripList = {title: '', rows: [{name: 'Top', items: [own()]}, {name: '', items: []}], unranked: []};
    expect(writeStripData(list, 16)).toEqual({
      ok: true,
      bytes: sealed([0x20, 2, 1, 0, 0, 0, 3, ...utf8('Top'), 0], 16),
      written: {itemIds: false, ink: false, template: false, title: true, rowNames: true, tiles: false},
    });
  });

  it('returns the names-left-out flag when the row names need more than the room', () => {
    const list: StripList = {title: '', rows: [{name: 'Top', items: []}, {name: 'Bottom of the list', items: []}], unranked: []};
    expect(writeStripData(list, 12)).toEqual({
      ok: true,
      bytes: sealed([0x22, 2, 0, 0, 0, 0, 0], 12),
      written: {itemIds: false, ink: false, template: false, title: true, rowNames: false, tiles: false},
    });
  });

  it.each([3, 5, 7])('returns the standard-names flag and no row names when %i rows have the standard names', rows => {
    const list: StripList = {title: '', rows: STANDARD_ROW_NAMES[rows].map(name => ({name, items: []})), unranked: []};
    expect(Array.from(written(list, rows + 6))).toEqual(Array.from(sealed([0x28, rows, ...new Array<number>(rows + 1).fill(0), 0], rows + 6)));
  });

  it('returns stored row names when 5 rows have the standard names in another order', () => {
    const list: StripList = {title: '', rows: ['A', 'S', 'B', 'C', 'F'].map(name => ({name, items: []})), unranked: []};
    expect(Array.from(written(list, 24)).slice(0, 19)).toEqual([0x20, 5, 0, 0, 0, 0, 0, 0, 0, 1, 65, 1, 83, 1, 66, 1, 67, 1, 70]);
  });

  it('returns the set number, 8 bits per item and each item number plus 1, or 0, when the largest number is 199', () => {
    const list: StripList = {
      title: '',
      rows: [{name: 'Top', items: [fromSet('image-game-0.webp'), own(), fromSet('image-game-199.webp')]}],
      unranked: [fromSet('image-old-2.webp'), fromSet('image-game-126.webp'), fromSet('image-game-127.webp')],
    };
    expect(writeStripData(list, 20, NUMBERS)).toEqual({
      ok: true,
      bytes: sealed([0x30, 1, 3, 3, 1, 8, 1, 0, 200, 0, 127, 128, 0, 3, ...utf8('Top')], 20),
      written: {itemIds: true, ink: false, template: false, title: true, rowNames: true, tiles: false},
    });
  });

  it('returns the lower set number when two sets have the same number of items', () => {
    const list: StripList = {title: '', rows: [], unranked: [fromSet('image-game-5.webp'), fromSet('image-old-1.webp')]};
    expect(Array.from(written(list, 12)).slice(0, 6)).toEqual([0x30, 0, 2, 0, 2, 0b00100000]);
    const swapped: StripList = {title: '', rows: [], unranked: [fromSet('image-old-1.webp'), fromSet('image-game-5.webp')]};
    expect(Array.from(written(swapped, 12)).slice(0, 6)).toEqual([0x30, 0, 2, 0, 2, 0b10000000]);
  });

  it('returns 3 bits per item, first item in the highest bits, when the largest item number plus 1 is 5', () => {
    const ids = [0, 4, 2, 3].map(index => fromSet(`image-game-${index}.webp`));
    const list: StripList = {title: '', rows: [], unranked: [ids[0], own(), ids[1], ids[2], ids[3]]};
    expect(Array.from(written(list, 12)).slice(0, 7)).toEqual([0x30, 0, 5, 1, 3, 0b00100010, 0b10111000]);
  });

  it.each([
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 3],
    [127, 7],
    [128, 8],
    [200, 8],
  ])('returns the width for value %i as %i bits when that value is the largest item number plus 1', (value, width) => {
    const list: StripList = {title: '', rows: [], unranked: [fromSet(`image-game-${value - 1}.webp`)]};
    expect(Array.from(written(list, 12)).slice(3, 5)).toEqual([1, width]);
  });

  it('returns no item numbers when the item numbers and the length byte of the title need more than the room', () => {
    const list: StripList = {title: 'T', rows: [], unranked: Array.from({length: 10}, (_, index) => fromSet(`image-game-${index}.webp`))};
    expect(writeStripData(list, 13, NUMBERS)).toEqual({
      ok: true,
      bytes: sealed([0x34, 0, 10, 1, 4, 0x12, 0x34, 0x56, 0x78, 0x9a, 0], 13),
      written: {itemIds: true, ink: false, template: false, title: false, rowNames: true, tiles: false},
    });
    expect(writeStripData(list, 12, NUMBERS)).toEqual({
      ok: true,
      bytes: sealed([0x20, 0, 10, 1, 84], 12),
      written: {itemIds: false, ink: false, template: false, title: true, rowNames: true, tiles: false},
    });
  });

  it('returns no item numbers when no item of the list has a number', () => {
    const list: StripList = {title: '', rows: [], unranked: [fromSet('image-other-1.webp'), own()]};
    expect(written(list, 10)[0]).toBe(0x20);
  });

  it('returns 1 bit per item in reading order, first item in the highest bit, when items have ink', () => {
    const list: StripList = {
      title: '',
      rows: [{name: 'Top', items: [own(), own(true), own()]}],
      unranked: [own(), own(), own(), own(), own(true), own(true), own()],
    };
    expect(Array.from(written(list, 14)).slice(0, 7)).toEqual([0x21, 1, 3, 7, 0b01000001, 0b10000000, 0]);
  });

  it('returns no ink flag when the ink map and the length byte of the title need more than the room', () => {
    const list: StripList = {title: '', rows: [], unranked: Array.from({length: 20}, (_, index) => own(index === 3))};
    expect(Array.from(written(list, 9))).toEqual(Array.from(sealed([0x21, 0, 20, 0b00010000, 0, 0, 0], 9)));
    expect(written(list, 8)[0]).toBe(0x20);
    expect(writeStripData(list, 7)).toEqual({
      ok: true,
      bytes: sealed([0x20, 0, 20, 0, 0], 7),
      written: {itemIds: false, ink: false, template: false, title: true, rowNames: true, tiles: false},
    });
  });

  it('returns a count in 2 bytes, low 7 bits first, when a row has 300 items', () => {
    const list: StripList = {title: '', rows: [{name: 'x', items: Array.from({length: 300}, () => own())}], unranked: []};
    expect(Array.from(written(list, 12)).slice(0, 5)).toEqual([0x20, 1, 0xac, 0x02, 0]);
  });

  it('returns no-room when the counts, the length byte of the title and the checksum need 1 byte more than the room', () => {
    expect(writeStripData(FIVE_ROWS, 10)).toEqual({ok: false, code: 'no-room'});
    expect(writeStripData(FIVE_ROWS, 11).ok).toBe(true);
    expect(writeStripData(FIVE_ROWS, 0)).toEqual({ok: false, code: 'no-room'});
  });

  it('returns too-large when the list has 100 rows or 5,001 items', () => {
    const row = {name: '', items: []};
    expect(writeStripData({title: '', rows: new Array(100).fill(row), unranked: []}, 127)).toEqual({ok: false, code: 'too-large'});
    expect(writeStripData({title: '', rows: new Array(99).fill(row), unranked: []}, 127).ok).toBe(true);
    expect(writeStripData({title: '', rows: [], unranked: new Array(5001).fill(own())}, 127)).toEqual({ok: false, code: 'too-large'});
    expect(writeStripData({title: '', rows: [], unranked: new Array(5000).fill(own())}, 127).ok).toBe(true);
  });

  it('throws a RangeError when the room is a fraction or negative', () => {
    expect(() => writeStripData(FIVE_ROWS, 20.5)).toThrow(RangeError);
    expect(() => writeStripData(FIVE_ROWS, -1)).toThrow(RangeError);
  });
});

describe('shownTitle', () => {
  it('returns the title with three dots and without a space before them when the title was cut', () => {
    expect(shownTitle({title: 'Twenty letters ', titleCut: true})).toBe('Twenty letters...');
    expect(shownTitle({title: '', titleCut: true})).toBe('...');
  });

  it('returns the title unchanged when the title is whole', () => {
    expect(shownTitle({title: 'Twenty letters ', titleCut: false})).toBe('Twenty letters ');
  });
});

describe('STRIP_LIMITS', () => {
  it('returns the limits of the link format, with the unranked row counted apart, when compared with V3_LIMITS', () => {
    expect(STRIP_LIMITS).toEqual({maxRows: V3_LIMITS.maxRows - 1, maxItems: V3_LIMITS.maxItems});
    expect(STRIP_VERSION).toBe(1);
    expect(MIN_DATA_BYTES).toBe(6);
  });
});

describe('readStripData', () => {
  it('returns the counts, the standard names, the title and items without names when given 5 standard rows in 20 bytes', () => {
    const none = {ink: false};
    expect(readStripData(sealed([...FIVE_ROWS_HEAD, 9, ...utf8('Best maps')], 20))).toEqual({
      ok: true,
      list: {
        title: 'Best maps',
        titleCut: false,
        rows: [
          {name: 'S', items: [none, none]},
          {name: 'A', items: [none]},
          {name: 'B', items: []},
          {name: 'C', items: [none, none, none]},
          {name: 'F', items: [none]},
        ],
        unranked: [none, none, none, none],
      },
    });
  });

  it('returns rows without names and titleCut true when the names-left-out flag and the title-cut flag are set', () => {
    expect(readStripData(sealed([0x26, 2, 1, 0, 1, 3, ...utf8('Bes')], 12))).toEqual({
      ok: true,
      list: {title: 'Bes', titleCut: true, rows: [{items: [{ink: false}]}, {items: []}], unranked: [{ink: false}]},
    });
  });

  it('returns ids for numbered items and items without an id for the value 0 when given a list of one set', () => {
    const body = [0x30, 1, 3, 3, 1, 8, 1, 0, 200, 0, 127, 128, 0, 3, ...utf8('Top')];
    expect(readStripData(sealed(body, 20), NUMBERS)).toEqual({
      ok: true,
      list: {
        title: '',
        titleCut: false,
        rows: [{name: 'Top', items: [{id: 'image-game-0.webp', ink: false}, {ink: false}, {id: 'image-game-199.webp', ink: false}]}],
        unranked: [{ink: false}, {id: 'image-game-126.webp', ink: false}, {id: 'image-game-127.webp', ink: false}],
      },
    });
  });

  it('returns an item without an id when its number is unknown to this reader', () => {
    expect(readStripData(sealed([0x30, 0, 2, 1, 8, 1, 201, 0, 0], 12), NUMBERS)).toEqual({
      ok: true,
      list: {title: '', titleCut: false, rows: [], unranked: [{id: 'image-game-0.webp', ink: false}, {ink: false}]},
    });
  });

  it('returns ink true for the items whose bit is set when the ink flag is set', () => {
    const result = readStripData(sealed([0x21, 1, 3, 7, 0b01000001, 0b10000000, 0, 1, 0x41], 14));
    expect(result.ok && [...result.list.rows[0].items, ...result.list.unranked].map(item => item.ink)).toEqual([false, true, false, false, false, false, false, true, true, false]);
  });

  it('returns the written list when 400 random lists are written and read', () => {
    const random = seededRandom(31);
    const pick = (max: number): number => Math.floor(random() * (max + 1));
    const words = ['', 'S', 'Top tier', 'Meh', '日本語', '🔥🔥', 'Ünïcödé', 'A long name for a row or an item', 'x'];
    const item = (): StripItem => {
      const kind = pick(3);
      if (kind === 0) return {id: `image-game-${pick(199)}.webp`, ink: pick(4) === 0};
      if (kind === 1) return {id: `image-old-${pick(3)}.webp`, ink: false};
      return {ink: pick(5) === 0};
    };
    let whole = 0;
    let cut = 0;
    for (let index = 0; index < 400; index++) {
      const standard = pick(2) === 0 ? STANDARD_ROW_NAMES[[3, 5, 7][pick(2)]] : undefined;
      const rowNames = standard ?? Array.from({length: pick(6)}, () => words[pick(words.length - 1)]);
      const list: StripList = {
        title: words[pick(words.length - 1)],
        rows: rowNames.map(name => ({name, items: Array.from({length: pick(5)}, item)})),
        unranked: Array.from({length: pick(8)}, item),
      };
      const room = 12 + pick(115);
      const result = writeStripData(list, room, NUMBERS);
      if (!result.ok) {
        expect(result.code, `list ${index}`).toBe('no-room');
        continue;
      }
      expect(result.bytes.length).toBe(room);
      const read = readStripData(result.bytes, NUMBERS);
      expect(read.ok, `list ${index}`).toBe(true);
      if (!read.ok) continue;

      const sent = [...list.rows.flatMap(row => row.items), ...list.unranked];
      const got = [...read.list.rows.flatMap(row => row.items), ...read.list.unranked];
      expect(read.list.rows.map(row => row.items.length)).toEqual(list.rows.map(row => row.items.length));
      expect(read.list.unranked.length).toBe(list.unranked.length);
      expect(read.list.titleCut).toBe(!result.written.title);
      if (result.written.title) expect(read.list.title).toBe(list.title);
      else expect(list.title.startsWith(read.list.title) && read.list.title.length < list.title.length, `list ${index}`).toBe(true);
      if (!result.written.title) cut++;
      expect(read.list.rows.map(row => row.name)).toEqual(list.rows.map(row => (result.written.rowNames ? row.name : undefined)));
      expect(got.map(entry => entry.ink)).toEqual(sent.map(entry => result.written.ink && entry.ink));
      expect(got.some(entry => entry.id !== undefined)).toBe(result.written.itemIds);
      got.forEach((entry, place) => {
        if (entry.id !== undefined) expect(entry.id).toBe(sent[place].id);
      });
      if (result.written.itemIds && result.written.title && result.written.rowNames) whole++;
    }
    expect(whole).toBeGreaterThan(50);
    expect(cut).toBeGreaterThan(5);
  });

  it('returns damaged when any single bit of a written list flips', () => {
    const bytes = written(FIVE_ROWS, 40);
    for (let bit = 0; bit < bytes.length * 8; bit++) {
      const changed = Uint8Array.from(bytes);
      changed[bit >> 3] ^= 0x80 >> (bit & 7);
      expect(readStripData(changed), `bit ${bit}`).toEqual({ok: false, code: 'damaged'});
    }
  });

  it('returns damaged when given fewer than 6 bytes', () => {
    expect(readStripData(sealed([0x20, 0, 0], 5))).toEqual({ok: false, code: 'damaged'});
    expect(readStripData(new Uint8Array())).toEqual({ok: false, code: 'damaged'});
    expect(readStripData(sealed([0x20, 0, 0, 0], 6))).toEqual({ok: true, list: {title: '', titleCut: false, rows: [], unranked: []}});
    expect(writeStripData({title: '', rows: [], unranked: []}, 6)).toMatchObject({ok: true, bytes: sealed([0x20, 0, 0, 0], 6)});
    expect(writeStripData({title: '', rows: [], unranked: []}, 5)).toEqual({ok: false, code: 'no-room'});
  });

  it.each([0, 3, 7])('returns the version code with version %i when the first 3 bits name that version', version => {
    expect(readStripData(sealed([(version << 5) | 0x08, 5, 2, 1, 0, 3, 1, 4, 0], 12))).toEqual({ok: false, code: 'version', version});
  });

  it.each<[string, number[]]>([
    ['a non-zero byte in the padding', [0x20, 0, 0, 0, 0, 0, 1]],
    ['100 rows', [0x26, 100, ...new Array<number>(101).fill(0)]],
    ['5,001 items', [0x26, 0, 0x89, 0x27]],
    ['a count in 2 bytes that fits in 1 byte', [0x26, 0, 0x85, 0x00]],
    ['a count in 3 bytes', [0x26, 0, 0x85, 0x80, 0x01]],
    ['a row count that runs past the end', [0x26, 90, 1, 2, 3]],
    ['the standard-names flag with 4 rows', [0x2c, 4, 0, 0, 0, 0, 0]],
    ['the standard-names flag with the names-left-out flag', [0x2e, 3, 0, 0, 0, 0]],
    ['the set flag with every item number 0', [0x36, 0, 2, 1, 1, 0]],
    ['the set flag and fewer item numbers than items', [0x36, 0, 200, 1, 8, 1, 1]],
    ['item numbers of 0 bits', [0x36, 0, 2, 1, 0, 1]],
    ['item numbers of 15 bits', [0x36, 0, 2, 1, 15, 0x80, 0x00, 0x00, 0x04]],
    ['item numbers of 4 bits whose largest number fits in 3 bits', [0x36, 0, 2, 1, 4, 0b01110001]],
    ['a bit set after the last item number', [0x36, 0, 2, 1, 3, 0b10100001]],
    ['the ink flag with every bit 0', [0x27, 0, 3, 0b00000000]],
    ['the ink flag with a bit set after the last item', [0x27, 0, 3, 0b10010000]],
    ['a title longer than the room', [0x22, 0, 0, 40, 65, 66]],
    ['a title that is not UTF-8', [0x22, 0, 0, 2, 0xc3, 0x28]],
    ['a row name longer than the room', [0x20, 1, 0, 0, 0, 30, 65]],
    ['an item name after the row names', [0x20, 0, 1, 0, 1, 1, 65]],
  ])('returns malformed when the bytes have %s', (_, body) => {
    expect(readStripData(sealed(body, Math.max(body.length + 4, 12)))).toEqual({ok: false, code: 'malformed'});
  });

  it('returns a result without a throw when 20,000 random byte strings with a right checksum are read', () => {
    const random = seededRandom(32);
    const codes = new Map<string, number>();
    for (let index = 0; index < 20_000; index++) {
      const room = 6 + Math.floor(random() * 60);
      const body = Array.from({length: room - 2}, () => (random() < 0.3 ? 0 : Math.floor(random() * 256)));
      body[0] = 0x20 | (body[0] & 0x1f);
      const result = readStripData(sealed(body, room), NUMBERS);
      const code = result.ok ? 'ok' : result.code;
      codes.set(code, (codes.get(code) ?? 0) + 1);
    }
    expect(Array.from(codes.keys()).sort()).toEqual(['malformed', 'ok']);
    expect(codes.get('malformed')).toBeGreaterThan(15_000);
  });
});

describe('tile measures', () => {
  const TILES = {
    width: 1200, perLine: 9, itemsLeft: 120, tileWidth: 96, tileHeight: 96,
    picture: {x: 0, y: 0, width: 96, height: 80},
    rows: [{top: 1, shown: 2}, {top: 98, shown: 1}, {top: 195, shown: 0}, {top: 292, shown: 3}, {top: 389, shown: 1}],
  };
  const CARD_TILES = {...TILES, rows: [{top: 0, shown: 2}, {top: 120, shown: 1}, {top: 240, shown: 0}, {top: 360, shown: 2}, {top: 480, shown: 1}]};
  const WITH_TILES: StripList = {...FIVE_ROWS, tiles: TILES};
  const readOf = (list: StripList): ReadList => ({
    title: list.title,
    titleCut: false,
    rows: list.rows.map(row => ({name: row.name, items: row.items.map(item => ({ink: item.ink}))})),
    unranked: list.unranked.map(item => ({ink: item.ink})),
  });
  const numberedRows = (own: number | undefined) => FIVE_ROWS.rows.map((row, rowIndex) => ({
    ...row,
    items: row.items.map((_, index) => (rowIndex * 3 + index === own ? {ink: false} : fromSet(`image-game-${rowIndex * 3 + index}.webp`))),
  }));

  it('returns the measures after the title, and reads them back, when they fit the room', () => {
    const result = writeStripData(WITH_TILES, 60);
    expect(result.ok && result.written).toEqual({itemIds: false, ink: false, template: false, title: true, rowNames: true, tiles: true});
    expect(readStripData(written(WITH_TILES, 60))).toEqual({ok: true, list: {...readOf(FIVE_ROWS), tiles: TILES}});
  });

  it('returns the place of each row and its visible tiles when the rows do not follow the line rule', () => {
    const list: StripList = {...FIVE_ROWS, tiles: CARD_TILES};
    expect(readStripData(written(list, 60))).toEqual({ok: true, list: {...readOf(FIVE_ROWS), tiles: CARD_TILES}});
  });

  it('returns the tops of the line rule when a row top is 1 pixel from it', () => {
    const list: StripList = {...FIVE_ROWS, tiles: {...TILES, rows: TILES.rows.map((row, index) => (index === 2 ? {...row, top: row.top + 1} : row))}};
    const read = readStripData(written(list, 60));
    expect(read.ok && read.list.tiles).toEqual(TILES);
  });

  it('returns the measures and a cut title when the whole title and the measures pass the room', () => {
    const result = writeStripData(WITH_TILES, 28);
    expect(result.ok && result.written).toMatchObject({tiles: true, title: false});
    const read = readStripData(written(WITH_TILES, 28));
    expect(read.ok && read.list.tiles).toEqual(TILES);
    expect(read.ok && read.list.titleCut).toBe(true);
  });

  it('returns no measures when the measures and the length byte of the title pass the room', () => {
    const result = writeStripData(WITH_TILES, 22);
    expect(result.ok && result.written).toMatchObject({tiles: false, title: true});
    const read = readStripData(written(WITH_TILES, 22));
    expect(read.ok && read.list.tiles).toBeUndefined();
  });

  it('returns the whole title and no measures when every ranked item has a number in the image sets', () => {
    const result = writeStripData({...WITH_TILES, rows: numberedRows(undefined), unranked: [own()]}, 30, NUMBERS);
    expect(result.ok && result.written).toMatchObject({itemIds: true, title: true, tiles: false});
  });

  it('returns the measures when one ranked item has no number in the image sets', () => {
    const result = writeStripData({...WITH_TILES, rows: numberedRows(3), unranked: []}, 60, NUMBERS);
    expect(result.ok && result.written).toMatchObject({itemIds: true, tiles: true});
  });

  it('returns no measures when a row counts more visible tiles than items, or the rows do not match', () => {
    const tooMany = {...TILES, rows: TILES.rows.map((row, index) => (index === 0 ? {...row, shown: 3} : row))};
    expect(writeStripData({...FIVE_ROWS, tiles: tooMany}, 60)).toMatchObject({ok: true, written: {tiles: false}});
    expect(writeStripData({...FIVE_ROWS, tiles: {...TILES, rows: TILES.rows.slice(1)}}, 60)).toMatchObject({ok: true, written: {tiles: false}});
  });

  it('returns malformed when the measures count more visible tiles than items in a row', () => {
    const data = written({...FIVE_ROWS, tiles: CARD_TILES}, 60);
    const measuresStart = FIVE_ROWS_HEAD.length + 1 + utf8('Best maps').length;
    const shownOfFirstRow = measuresStart + 13;
    expect(data[shownOfFirstRow]).toBe(2);
    data[shownOfFirstRow] = 3;
    const end = data.length - 2;
    const checksum = crc16(data.subarray(0, end));
    data[end] = checksum >> 8;
    data[end + 1] = checksum & 0xff;
    expect(readStripData(data)).toEqual({ok: false, code: 'malformed'});
  });
});

describe('templates (version 2)', () => {
  const ONE_ROW: StripList = {title: 'Hi', rows: [{name: 'S', items: [fromSet('image-game-3.webp')]}], unranked: []};
  const WITH_TEMPLATE: StripList = {...ONE_ROW, template: {set: 'image-game', tag: 'all'}};

  it('returns version 2 with the set number and the tag after the item numbers when the list has a template', () => {
    expect(writeStripData(WITH_TEMPLATE, 20, NUMBERS)).toEqual({
      ok: true,
      bytes: sealed([0x50, 1, 1, 0, 1, 3, 0b10000000, 1, 3, ...utf8('all'), 2, ...utf8('Hi'), 1, ...utf8('S')], 20),
      written: {itemIds: true, ink: false, template: true, title: true, rowNames: true, tiles: false},
    });
  });

  it('returns the template with the list when readStripData reads a version 2 strip', () => {
    expect(readStripData(written(WITH_TEMPLATE, 20), NUMBERS)).toEqual({
      ok: true,
      list: {title: 'Hi', titleCut: false, rows: [{name: 'S', items: [{id: 'image-game-3.webp', ink: false}]}], unranked: [], template: {set: 'image-game', tag: 'all'}},
    });
  });

  it('returns version 1 without a template when the template needs more than the room', () => {
    const bytes = written(WITH_TEMPLATE, 13);
    expect(bytes[0] >> 5).toBe(STRIP_VERSION);
    expect(readStripData(bytes, NUMBERS)).toMatchObject({ok: true, list: {title: 'Hi'}});
    expect(readStripData(bytes, NUMBERS)).not.toHaveProperty('list.template');
  });

  it('returns version 1 without a template when the set of the template has no number', () => {
    const bytes = written({...ONE_ROW, template: {set: 'image-unknown', tag: 'all'}}, 20);
    expect(bytes[0] >> 5).toBe(STRIP_VERSION);
  });

  it('returns the list without a template when the reader knows no set of that number', () => {
    const bytes = written(WITH_TEMPLATE, 20);
    const result = readStripData(bytes, createItemNumbers([{id: 'image-old-0.webp', set: 'image-old'}]));
    expect(result).toMatchObject({ok: true, list: {title: 'Hi'}});
    expect(result).not.toHaveProperty('list.template');
  });

  it('returns the list without a template when a version 2 strip has an empty tag', () => {
    expect(readStripData(sealed([0x40, 1, 0, 0, 0, 0, 2, ...utf8('Hi'), 1, ...utf8('S')], 20), NUMBERS)).toEqual({
      ok: true,
      list: {title: 'Hi', titleCut: false, rows: [{name: 'S', items: []}], unranked: []},
    });
  });

  it('returns version 2 with an empty template and a tile measure for Unranked when the tiles measure Unranked too', () => {
    const tiles = {width: 400, perLine: 4, itemsLeft: 80, tileWidth: 60, tileHeight: 60, picture: {x: 0, y: 0, width: 60, height: 60}, rows: [{top: 0, shown: 1}, {top: 60, shown: 2}]};
    const list: StripList = {title: 'Hi', rows: [{name: 'S', items: [{ink: false}]}], unranked: [{ink: false}, {ink: false}], tiles};
    const bytes = written(list, 40);
    expect(bytes[0] >> 5).toBe(STRIP_TEMPLATE_VERSION);
    expect(readStripData(bytes)).toEqual({
      ok: true,
      list: {title: 'Hi', titleCut: false, rows: [{name: 'S', items: [{ink: false}]}], unranked: [{ink: false}, {ink: false}], tiles},
    });
  });

  it('returns version 1 with measures of the ranked rows only when the tiles measure the ranked rows only', () => {
    const tiles = {width: 400, perLine: 4, itemsLeft: 80, tileWidth: 60, tileHeight: 60, picture: {x: 0, y: 0, width: 60, height: 60}, rows: [{top: 0, shown: 1}]};
    const bytes = written({title: 'Hi', rows: [{name: 'S', items: [{ink: false}]}], unranked: [{ink: false}], tiles}, 40);
    expect(bytes[0] >> 5).toBe(STRIP_VERSION);
    expect(readStripData(bytes)).toMatchObject({ok: true, list: {tiles}});
  });
});
