import {PNG} from 'pngjs';
import {type ItemNumbers, type PictureReading, type StripLook, type StripReading, readStrip, readStripInPicture as readerOfTheApp, stripLayout} from '@/lib/strip';

function threshold(scores: readonly number[]): number {
  let low = Math.min(...scores);
  let high = Math.max(...scores);
  for (let round = 0; round < 20; round++) {
    const middle = (low + high) / 2;
    const below = scores.filter(score => score <= middle);
    const above = scores.filter(score => score > middle);
    if (below.length === 0 || above.length === 0) break;
    low = below.reduce((sum, score) => sum + score, 0) / below.length;
    high = above.reduce((sum, score) => sum + score, 0) / above.length;
  }
  return (low + high) / 2;
}

export interface StripBoxInPicture {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function readStripInPixels(png: PNG, look: StripLook, numbers: ItemNumbers, card: StripBoxInPicture, scale: number): StripReading {
  const layout = stripLayout(look, card.width - 24, card.height - 24);
  const scores = layout.cells.map(cell => {
    let sum = 0;
    let count = 0;
    for (let y = Math.round((card.y + cell.y) * scale); y < Math.round((card.y + cell.y + cell.height) * scale); y++) {
      for (let x = Math.round((card.x + cell.x) * scale); x < Math.round((card.x + cell.x + cell.width) * scale); x++) {
        const at = (y * png.width + x) * 4;
        sum += 0.299 * png.data[at] + 0.587 * png.data[at + 1] + 0.114 * png.data[at + 2];
        count++;
      }
    }
    return count === 0 ? 0 : sum / count;
  });
  if (scores.length === 0) return {ok: false, code: 'no-room'};
  const middle = threshold(scores);
  const brightIsInk = readStrip(scores.map(score => (score > middle ? 1 : 0)), numbers);
  return brightIsInk.ok ? brightIsInk : readStrip(scores.map(score => (score > middle ? 0 : 1)), numbers);
}

export function readStripInPicture(picture: Buffer, look: StripLook, numbers: ItemNumbers, card: {readonly width: number; readonly height: number}): StripReading {
  const png = PNG.sync.read(picture);
  return readStripInPixels(png, look, numbers, {x: 0, y: 0, width: card.width, height: card.height}, png.width / card.width);
}

export function findCentredStripInPicture(picture: Buffer, look: StripLook, numbers: ItemNumbers, band: {readonly x: number; readonly width: number; readonly top: number; readonly bottom: number}, pictureWidth: number): StripReading {
  const png = PNG.sync.read(picture);
  const scale = png.width / pictureWidth;
  for (let height = band.bottom - band.top + 24; height >= 48; height -= 0.5) {
    const y = (band.top + band.bottom - height) / 2;
    const reading = readStripInPixels(png, look, numbers, {x: band.x, y, width: band.width, height}, scale);
    if (reading.ok) return reading;
  }
  return {ok: false, code: 'damaged'};
}

export function findStripInPicture(picture: Buffer, numbers: ItemNumbers): PictureReading {
  const png = PNG.sync.read(picture);
  return readerOfTheApp({width: png.width, height: png.height, data: png.data}, numbers);
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function pictureSize(picture: Buffer): {readonly width: number; readonly height: number} {
  if (picture.length < 24 || !picture.subarray(0, 8).equals(PNG_SIGNATURE) || picture.toString('latin1', 12, 16) !== 'IHDR') {
    throw new TypeError('The picture is not a PNG file with its IHDR chunk first.');
  }
  return {width: picture.readUInt32BE(16), height: picture.readUInt32BE(20)};
}
