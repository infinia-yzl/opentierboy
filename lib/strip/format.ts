import {crc16} from './crc16';
import {type ItemNumbers, NO_ITEM_NUMBERS} from './itemNumbers';

export const STRIP_VERSION = 1;
export const STRIP_TEMPLATE_VERSION = 2;

export const STRIP_LIMITS = Object.freeze({
  maxRows: 99,
  maxItems: 5_000,
});

export const STANDARD_ROW_NAMES: Readonly<Record<number, readonly string[]>> = Object.freeze({
  3: Object.freeze(['S', 'A', 'B']),
  5: Object.freeze(['S', 'A', 'B', 'C', 'F']),
  7: Object.freeze(['SS', 'S', 'A', 'B', 'C', 'D', 'F']),
});

const FLAG_SET = 0x10;
const FLAG_STANDARD_NAMES = 0x08;
const FLAG_TITLE_CUT = 0x04;
const FLAG_NAMES_LEFT_OUT = 0x02;
const FLAG_INK = 0x01;
const CHECKSUM_BYTES = 2;
const MAX_VARINT = 0x3fff;
const MAX_NUMBER_BITS = 14;
const TITLE_GUARD_BYTES = 16;

export const MIN_DATA_BYTES = 4 + CHECKSUM_BYTES;

export interface StripItem {
  readonly id?: string;
  readonly ink: boolean;
}

export interface StripRow {
  readonly name: string;
  readonly items: readonly StripItem[];
}

export interface StripTileArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface StripTileRow {
  readonly top: number;
  readonly shown: number;
}

export interface StripTiles {
  readonly width: number;
  readonly perLine: number;
  readonly itemsLeft: number;
  readonly tileWidth: number;
  readonly tileHeight: number;
  readonly picture: StripTileArea;
  readonly rows: readonly StripTileRow[];
}

export interface StripTemplate {
  readonly set: string;
  readonly tag: string;
}

export interface StripList {
  readonly title: string;
  readonly rows: readonly StripRow[];
  readonly unranked: readonly StripItem[];
  readonly tiles?: StripTiles;
  readonly template?: StripTemplate;
}

export interface ReadItem {
  readonly id?: string;
  readonly ink: boolean;
}

export interface ReadRow {
  readonly name?: string;
  readonly items: readonly ReadItem[];
}

export interface ReadList {
  readonly title: string;
  readonly titleCut: boolean;
  readonly rows: readonly ReadRow[];
  readonly unranked: readonly ReadItem[];
  readonly tiles?: StripTiles;
  readonly template?: StripTemplate;
}

export interface Written {
  readonly itemIds: boolean;
  readonly ink: boolean;
  readonly template: boolean;
  readonly title: boolean;
  readonly rowNames: boolean;
  readonly tiles: boolean;
}

export type WriteResult =
  | {readonly ok: true; readonly bytes: Uint8Array; readonly written: Written}
  | {readonly ok: false; readonly code: 'no-room' | 'too-large'};

export type ReadResult =
  | {readonly ok: true; readonly list: ReadList}
  | {readonly ok: false; readonly code: 'damaged' | 'malformed'}
  | {readonly ok: false; readonly code: 'version'; readonly version: number};

function varint(value: number): number[] {
  if (!Number.isInteger(value) || value < 0 || value > MAX_VARINT) throw new RangeError('The number does not fit in two bytes.');
  return value < 0x80 ? [value] : [0x80 | (value & 0x7f), value >> 7];
}

function text(value: string): number[] {
  const bytes = new TextEncoder().encode(value);
  return bytes.length > MAX_VARINT ? [] : [...varint(bytes.length), ...bytes];
}

function cutText(value: string, room: number): number[] {
  const letters = Array.from(value);
  for (let count = letters.length; count > 0; count--) {
    const field = text(letters.slice(0, count).join(''));
    if (field.length > 0 && field.length <= room) return field;
  }
  return [0];
}

function sameNames(rows: readonly StripRow[]): boolean {
  const standard = STANDARD_ROW_NAMES[rows.length];
  return standard !== undefined && rows.every((row, index) => row.name === standard[index]);
}

function itemNumbersOf(items: readonly StripItem[], numbers: ItemNumbers): {readonly set: number; readonly values: readonly number[]} | undefined {
  const found = items.map(item => (item.id === undefined ? undefined : numbers.numberOf(item.id)));
  const counts = new Map<number, number>();
  for (const number of found) {
    if (number !== undefined) counts.set(number.set, (counts.get(number.set) ?? 0) + 1);
  }
  let set: number | undefined;
  counts.forEach((count, candidate) => {
    const best = set === undefined ? 0 : (counts.get(set) ?? 0);
    if (count > best || (count === best && set !== undefined && candidate < set)) set = candidate;
  });
  if (set === undefined) return undefined;
  const chosen = set;
  const values = found.map(number => (number !== undefined && number.set === chosen && number.item + 1 <= MAX_VARINT ? number.item + 1 : 0));
  return values.some(value => value !== 0) && chosen <= MAX_VARINT ? {set: chosen, values} : undefined;
}

function bitsNeeded(value: number): number {
  return Math.max(1, 32 - Math.clz32(value));
}

function packed(values: readonly number[], width: number): number[] {
  const bytes = new Array<number>(Math.ceil((values.length * width) / 8)).fill(0);
  values.forEach((value, index) => {
    for (let place = 0; place < width; place++) {
      const bit = index * width + place;
      if (((value >> (width - 1 - place)) & 1) === 1) bytes[bit >> 3] |= 0x80 >> (bit & 7);
    }
  });
  return bytes;
}

const ROW_TOP_SLACK = 1;

function regularTops(firstTop: number, gap: number, counts: readonly number[], perLine: number, tileHeight: number): number[] {
  const tops: number[] = [];
  let top = firstTop;
  for (const count of counts) {
    tops.push(top);
    top += Math.max(1, Math.ceil(count / perLine)) * tileHeight + gap;
  }
  return tops;
}

function regularGap(tiles: StripTiles, counts: readonly number[]): number | undefined {
  if (tiles.rows.some((row, index) => row.shown !== counts[index])) return undefined;
  const first = tiles.rows[0];
  if (!first) return 0;
  const gap = tiles.rows.length > 1 ? tiles.rows[1].top - first.top - Math.max(1, Math.ceil(counts[0] / tiles.perLine)) * tiles.tileHeight : 0;
  if (gap < 0) return undefined;
  const tops = regularTops(first.top, gap, counts, tiles.perLine, tiles.tileHeight);
  return tiles.rows.every((row, index) => Math.abs(row.top - tops[index]) <= ROW_TOP_SLACK) ? gap : undefined;
}

function tilesField(tiles: StripTiles | undefined, counts: readonly number[]): number[] {
  if (!tiles || tiles.rows.length !== counts.length) return [];
  const {picture} = tiles;
  const gap = regularGap(tiles, counts);
  const values = [
    tiles.perLine, tiles.width, tiles.itemsLeft, tiles.tileWidth, tiles.tileHeight,
    picture.x, picture.y, picture.width, picture.height, tiles.rows[0]?.top ?? 0,
    ...(gap === undefined ? [0, ...tiles.rows.flatMap(row => [row.top, row.shown])] : [gap + 1]),
  ];
  const fits = values.every(value => Number.isInteger(value) && value >= 0 && value <= MAX_VARINT);
  const shownFits = tiles.rows.every((row, index) => row.shown <= counts[index]);
  return fits && shownFits && tiles.perLine > 0 && tiles.tileWidth > 0 && tiles.tileHeight > 0 ? values.flatMap(varint) : [];
}

function templateField(template: StripTemplate | undefined, numbers: ItemNumbers): number[] {
  if (template === undefined || template.tag === '') return [];
  const set = numbers.setNumberOf(template.set);
  const tag = text(template.tag);
  return set === undefined || set > MAX_VARINT || tag.length === 0 ? [] : [...varint(set), ...tag];
}

const NO_TEMPLATE_FIELD: readonly number[] = [0, 0];

export function shownTitle(list: Pick<ReadList, 'title' | 'titleCut'>): string {
  return list.titleCut ? `${list.title.trimEnd()}...` : list.title;
}

export function writeStripData(list: StripList, room: number, numbers: ItemNumbers = NO_ITEM_NUMBERS): WriteResult {
  if (!Number.isInteger(room) || room < 0) throw new RangeError('The room must be a whole number of bytes.');
  const items = [...list.rows.flatMap(row => row.items), ...list.unranked];
  if (list.rows.length > STRIP_LIMITS.maxRows || items.length > STRIP_LIMITS.maxItems) return {ok: false, code: 'too-large'};

  const bytes: number[] = [0, ...varint(list.rows.length), ...list.rows.flatMap(row => varint(row.items.length)), ...varint(list.unranked.length)];
  const end = room - CHECKSUM_BYTES;
  if (bytes.length + 1 > end) return {ok: false, code: 'no-room'};
  let flags = 0;
  const add = (field: readonly number[]): boolean => {
    if (bytes.length + field.length + 1 > end) return false;
    bytes.push(...field);
    return true;
  };

  const numbered = itemNumbersOf(items, numbers);
  const width = bitsNeeded(Math.max(0, ...(numbered?.values ?? [])));
  const itemIds = numbered !== undefined && add([...varint(numbered.set), width, ...packed(numbered.values, width)]);
  if (itemIds) flags |= FLAG_SET;

  const ink = items.some(item => item.ink) && add(packed(items.map(item => (item.ink ? 1 : 0)), 1));
  if (ink) flags |= FLAG_INK;

  const templateBytes = templateField(list.template, numbers);
  const unrankedMeasured = list.unranked.length > 0 && list.tiles?.rows.length === list.rows.length + 1;
  const second = (templateBytes.length > 0 || unrankedMeasured) && add(templateBytes.length > 0 ? templateBytes : [...NO_TEMPLATE_FIELD]);
  const template = second && templateBytes.length > 0;

  const measuredCounts = [...list.rows.map(row => row.items.length), ...(second && unrankedMeasured ? [list.unranked.length] : [])];
  const measuredCount = measuredCounts.reduce((sum, count) => sum + count, 0);
  const everyMeasuredNumbered = itemIds && numbered.values.slice(0, measuredCount).every(value => value !== 0);
  const measuredTiles = list.tiles && !(second && unrankedMeasured) ? {...list.tiles, rows: list.tiles.rows.slice(0, list.rows.length)} : list.tiles;
  const measures = everyMeasuredNumbered || (second && list.unranked.length > 0 && !unrankedMeasured) ? [] : tilesField(measuredTiles, measuredCounts);
  const tiles = measures.length > 0 && bytes.length + measures.length + 1 <= end;
  const left = end - bytes.length - (tiles ? measures.length : 0);
  const whole = text(list.title);
  const standard = sameNames(list.rows);
  const names = standard ? [] : list.rows.map(row => text(row.name));
  const guard = whole.length === 0 ? TITLE_GUARD_BYTES : Math.min(whole.length, TITLE_GUARD_BYTES);
  const rowNames = names.length === 0 || (names.every(name => name.length > 0) && names.flat().length + guard <= left);
  if (standard) flags |= FLAG_STANDARD_NAMES;
  else if (!rowNames) flags |= FLAG_NAMES_LEFT_OUT;

  const titleRoom = left - (rowNames ? names.flat().length : 0);
  const title = whole.length > 0 && whole.length <= titleRoom;
  if (!title) flags |= FLAG_TITLE_CUT;
  bytes.push(...(title ? whole : cutText(list.title, titleRoom)));
  if (rowNames) bytes.push(...names.flat());
  if (tiles) bytes.push(...measures);

  const data = new Uint8Array(room);
  data.set(bytes);
  data[0] = ((second ? STRIP_TEMPLATE_VERSION : STRIP_VERSION) << 5) | flags;
  const checksum = crc16(data.subarray(0, end));
  data[end] = checksum >> 8;
  data[end + 1] = checksum & 0xff;
  return {ok: true, bytes: data, written: {itemIds, ink, template, title, rowNames, tiles}};
}

interface Cursor {
  readonly bytes: Uint8Array;
  readonly end: number;
  at: number;
  failed: boolean;
}

function readByte(cursor: Cursor): number {
  if (cursor.at >= cursor.end) {
    cursor.failed = true;
    return 0;
  }
  return cursor.bytes[cursor.at++];
}

function readVarint(cursor: Cursor): number {
  const low = readByte(cursor);
  if (low < 0x80) return low;
  const high = readByte(cursor);
  if (high === 0 || high >= 0x80) cursor.failed = true;
  return (low & 0x7f) | (high << 7);
}

function readBits(cursor: Cursor, count: number, width: number): number[] | undefined {
  const bytes = Array.from({length: Math.ceil((count * width) / 8)}, () => readByte(cursor));
  const bit = (index: number): number => (bytes[index >> 3] >> (7 - (index & 7))) & 1;
  for (let index = count * width; index < bytes.length * 8; index++) {
    if (bit(index) === 1) return undefined;
  }
  return Array.from({length: count}, (_, item) => {
    let value = 0;
    for (let place = 0; place < width; place++) value = (value << 1) | bit(item * width + place);
    return value;
  });
}

function readText(cursor: Cursor): string {
  const length = readVarint(cursor);
  if (cursor.failed || cursor.at + length > cursor.end) {
    cursor.failed = true;
    return '';
  }
  const bytes = cursor.bytes.subarray(cursor.at, cursor.at + length);
  cursor.at += length;
  try {
    return new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
  } catch {
    cursor.failed = true;
    return '';
  }
}

export function readStripData(data: Uint8Array, numbers: ItemNumbers = NO_ITEM_NUMBERS): ReadResult {
  if (data.length < MIN_DATA_BYTES) return {ok: false, code: 'damaged'};
  const end = data.length - CHECKSUM_BYTES;
  if (crc16(data.subarray(0, end)) !== ((data[end] << 8) | data[end + 1])) return {ok: false, code: 'damaged'};
  const version = data[0] >> 5;
  if (version !== STRIP_VERSION && version !== STRIP_TEMPLATE_VERSION) return {ok: false, code: 'version', version};
  const flags = data[0] & 0x1f;
  const cursor: Cursor = {bytes: data, end, at: 1, failed: false};
  const malformed = {ok: false, code: 'malformed'} as const;

  const rowCount = readVarint(cursor);
  if (cursor.failed || rowCount > STRIP_LIMITS.maxRows) return malformed;
  const counts = Array.from({length: rowCount + 1}, () => readVarint(cursor));
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (cursor.failed || total > STRIP_LIMITS.maxItems) return malformed;

  let ids: (string | undefined)[] = new Array<string | undefined>(total).fill(undefined);
  if ((flags & FLAG_SET) !== 0) {
    const set = readVarint(cursor);
    const width = readByte(cursor);
    if (cursor.failed || width > MAX_NUMBER_BITS) return malformed;
    const values = readBits(cursor, total, width);
    if (cursor.failed || values === undefined || bitsNeeded(Math.max(0, ...values)) !== width || values.every(value => value === 0)) return malformed;
    ids = values.map(value => (value === 0 ? undefined : numbers.idOf(set, value - 1)));
  }

  let inked: boolean[] = new Array<boolean>(total).fill(false);
  if ((flags & FLAG_INK) !== 0) {
    const marks = readBits(cursor, total, 1);
    if (cursor.failed || marks === undefined || marks.every(value => value === 0)) return malformed;
    inked = marks.map(value => value === 1);
  }

  let template: StripTemplate | undefined;
  if (version === STRIP_TEMPLATE_VERSION) {
    const setNumber = readVarint(cursor);
    const tag = readText(cursor);
    if (cursor.failed) return malformed;
    const set = tag === '' ? undefined : numbers.setOf(setNumber);
    if (set !== undefined) template = {set, tag};
  }

  const title = readText(cursor);
  const titleCut = (flags & FLAG_TITLE_CUT) !== 0;
  if (cursor.failed) return malformed;

  let rowNames: readonly (string | undefined)[] = new Array<string | undefined>(rowCount).fill(undefined);
  if ((flags & FLAG_STANDARD_NAMES) !== 0) {
    const standard = STANDARD_ROW_NAMES[rowCount];
    if (standard === undefined || (flags & FLAG_NAMES_LEFT_OUT) !== 0) return malformed;
    rowNames = standard;
  } else if ((flags & FLAG_NAMES_LEFT_OUT) === 0) {
    rowNames = Array.from({length: rowCount}, () => readText(cursor));
    if (cursor.failed) return malformed;
  }

  let tiles: StripTiles | undefined;
  if (cursor.at < end && data[cursor.at] !== 0) {
    const [perLine, width, itemsLeft, tileWidth, tileHeight, x, y, pictureWidth, pictureHeight, firstTop, gapCode] = Array.from({length: 11}, () => readVarint(cursor));
    const ranked = counts.slice(0, version === STRIP_TEMPLATE_VERSION && counts[rowCount] > 0 ? rowCount + 1 : rowCount);
    const tileRows = gapCode === 0
      ? Array.from({length: ranked.length}, () => ({top: readVarint(cursor), shown: readVarint(cursor)}))
      : regularTops(firstTop, gapCode - 1, ranked, Math.max(1, perLine), tileHeight).map((top, index) => ({top, shown: ranked[index]}));
    if (cursor.failed || perLine === 0 || tileWidth === 0 || tileHeight === 0 || tileRows.some((row, index) => row.shown > counts[index])) return malformed;
    tiles = {width, perLine, itemsLeft, tileWidth, tileHeight, picture: {x, y, width: pictureWidth, height: pictureHeight}, rows: tileRows};
  }

  if (data.subarray(cursor.at, end).some(byte => byte !== 0)) return malformed;

  const items: ReadItem[] = Array.from({length: total}, (_, index) => ({
    ...(ids[index] === undefined ? {} : {id: ids[index]}),
    ink: inked[index],
  }));
  const starts = counts.map((_, index) => counts.slice(0, index).reduce((sum, count) => sum + count, 0));
  const itemsOf = (index: number): ReadItem[] => items.slice(starts[index], starts[index] + counts[index]);
  const rows: ReadRow[] = rowNames.map((name, index) => ({...(name === undefined ? {} : {name}), items: itemsOf(index)}));
  return {
    ok: true,
    list: {title, titleCut, rows, unranked: itemsOf(rowCount), ...(tiles === undefined ? {} : {tiles}), ...(template === undefined ? {} : {template})},
  };
}
