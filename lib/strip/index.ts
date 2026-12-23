import {type ReadResult, type StripList, type Written, MIN_DATA_BYTES, readStripData, writeStripData} from './format';
import {type ItemNumbers, NO_ITEM_NUMBERS} from './itemNumbers';
import {MAX_CODE_BYTES, addCheckBytes, recoverData} from './reedSolomon';

export type {ReadItem, ReadList, ReadResult, ReadRow, StripItem, StripList, StripRow, StripTemplate, StripTileArea, StripTileRow, StripTiles, Written} from './format';
export type {TileBox} from './tiles';
export {tileBoxes} from './tiles';
export {STANDARD_ROW_NAMES, STRIP_LIMITS, STRIP_TEMPLATE_VERSION, STRIP_VERSION, shownTitle} from './format';
export type {ItemNumber, ItemNumbers, NumberedItem} from './itemNumbers';
export {NO_ITEM_NUMBERS, createItemNumbers, registryItemNumbers} from './itemNumbers';
export type {StripBand, StripBandLayout, StripBandPlace, StripBox, StripCellPlace, StripLayout, StripLook, StripSide} from './layout';
export {STRIP_BAND_LINES, STRIP_LOOKS, STRIP_THICKNESS, stripBandCellCount, stripBandLayout, stripCellCount, stripLayout} from './layout';
export type {StripPicture} from './picture';
export {PICTURE_LIMITS} from './picture';
export type {PictureBox, PictureReading, StripShapeRead} from './readPicture';
export {readStripInPicture} from './readPicture';
export type {StripDrawing, StripPaint, StripPart, StripShape} from './marks';
export {stripBandDrawing, stripDrawing} from './marks';

export interface CodeShape {
  readonly total: number;
  readonly data: number;
  readonly check: number;
}

export type Cell = 0 | 1 | undefined;

export type StripCells =
  | {readonly ok: true; readonly cells: Uint8Array; readonly shape: CodeShape; readonly written: Written}
  | {readonly ok: false; readonly code: 'no-room' | 'too-large'};

export type StripReading = ReadResult | {readonly ok: false; readonly code: 'no-room'};

const MASK_SEED = 0x4f544231;

function maskBytes(): Uint8Array {
  const bytes = new Uint8Array(MAX_CODE_BYTES);
  let state = MASK_SEED;
  for (let index = 0; index < bytes.length; index++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    bytes[index] = state & 0xff;
  }
  return bytes;
}

export const STRIP_MASK: Uint8Array = maskBytes();

export function codeShape(cells: number): CodeShape | undefined {
  if (!Number.isInteger(cells) || cells < 0) throw new RangeError('The number of cells must be a whole number.');
  const total = Math.min(MAX_CODE_BYTES, Math.floor(cells / 8));
  const data = Math.floor(total / 2);
  return data < MIN_DATA_BYTES ? undefined : {total, data, check: total - data};
}

export function writeStrip(list: StripList, cells: number, numbers: ItemNumbers = NO_ITEM_NUMBERS): StripCells {
  const shape = codeShape(cells);
  if (shape === undefined) return {ok: false, code: 'no-room'};
  const data = writeStripData(list, shape.data, numbers);
  if (!data.ok) return data;
  const code = addCheckBytes(data.bytes, shape.check).map((byte, index) => byte ^ STRIP_MASK[index]);
  const bits = shape.total * 8;
  const values = Uint8Array.from({length: cells}, (_, index) => {
    const bit = index % bits;
    return (code[bit >> 3] >> (7 - (bit & 7))) & 1;
  });
  return {ok: true, cells: values, shape, written: data.written};
}

function cellAt(cells: ArrayLike<number | undefined>, index: number): Cell {
  const value = cells[index];
  return value === 0 || value === 1 ? value : undefined;
}

export function readStrip(cells: ArrayLike<number | undefined>, numbers: ItemNumbers = NO_ITEM_NUMBERS): StripReading {
  const shape = codeShape(cells.length);
  if (shape === undefined) return {ok: false, code: 'no-room'};
  const bits = shape.total * 8;
  const code = new Uint8Array(shape.total);
  const lost: number[] = [];
  for (let byte = 0; byte < shape.total; byte++) {
    let known = true;
    for (let place = 0; place < 8; place++) {
      let value: Cell;
      for (let index = byte * 8 + place; index < cells.length && value === undefined; index += bits) value = cellAt(cells, index);
      if (value === undefined) known = false;
      else code[byte] |= value << (7 - place);
    }
    code[byte] ^= STRIP_MASK[byte];
    if (!known) lost.push(byte);
  }
  const recovered = recoverData(code, shape.check, lost);
  return recovered.ok ? readStripData(recovered.data, numbers) : {ok: false, code: 'damaged'};
}
