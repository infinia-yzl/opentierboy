import {type StripLook, stripBandLayout, stripLayout} from '@/lib/strip';
import type {StripPicture} from '@/lib/strip';

export interface DrawnPicture extends StripPicture {
  readonly data: Uint8ClampedArray;
}

export interface DrawnStrip {
  readonly look: StripLook;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly cells: ArrayLike<number | undefined>;
}

const SAMPLES = 3;

export function blankPicture(width: number, height: number, page: number): DrawnPicture {
  const data = new Uint8ClampedArray(width * height * 4).fill(page);
  for (let at = 3; at < data.length; at += 4) data[at] = 255;
  return {width, height, data};
}

function paint(picture: DrawnPicture, left: number, top: number, right: number, bottom: number, ink: number, inside: (x: number, y: number) => boolean): void {
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(picture.height, Math.ceil(bottom)); y++) {
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(picture.width, Math.ceil(right)); x++) {
      let covered = 0;
      for (let row = 0; row < SAMPLES; row++) {
        for (let column = 0; column < SAMPLES; column++) {
          if (inside(x + (column + 0.5) / SAMPLES, y + (row + 0.5) / SAMPLES)) covered++;
        }
      }
      const share = covered / (SAMPLES * SAMPLES);
      const at = (y * picture.width + x) * 4;
      for (let channel = 0; channel < 3; channel++) picture.data[at + channel] = picture.data[at + channel] * (1 - share) + ink * share;
    }
  }
}

const MARK_SIZES: Readonly<Record<StripLook, {one: number; zero: number}>> = {
  starry: {one: 0.95, zero: 0.3},
  screentone: {one: 0.9, zero: 0.35},
  speed: {one: 0.9, zero: 0.4},
};

interface DrawnLayout {
  readonly width: number;
  readonly height: number;
  readonly corners: readonly {x: number; y: number; width: number; height: number}[];
  readonly cells: readonly {x: number; y: number; width: number; height: number}[];
}

function drawLayout(picture: DrawnPicture, layout: DrawnLayout, look: StripLook, place: {left: number; top: number; scale: number; turned: boolean}, cells: ArrayLike<number | undefined>, ink: number): void {
  const sizes = MARK_SIZES[look];
  const centreOf = (x: number, y: number): [number, number] => (place.turned
    ? [place.left + (layout.height - y) * place.scale, place.top + x * place.scale]
    : [place.left + x * place.scale, place.top + y * place.scale]);
  layout.cells.forEach((cell, index) => {
    const value = cells[index];
    if (value === undefined) return;
    const size = value === 1 ? sizes.one : sizes.zero;
    const [centreX, centreY] = centreOf(cell.x + cell.width / 2, cell.y + cell.height / 2);
    const [width, height] = place.turned ? [cell.height, cell.width] : [cell.width, cell.height];
    const alongIsX = place.turned ? false : true;
    const reachX = (width / 2) * place.scale * (look === 'speed' && alongIsX ? 0.6 : size);
    const reachY = (height / 2) * place.scale * (look === 'speed' && !alongIsX ? 0.6 : size);
    paint(picture, centreX - reachX, centreY - reachY, centreX + reachX, centreY + reachY, ink, (x, y) => Math.abs(x - centreX) / reachX + Math.abs(y - centreY) / reachY <= 1);
  });
  for (const corner of layout.corners) {
    const [centreX, centreY] = centreOf(corner.x + corner.width / 2, corner.y + corner.height / 2);
    const reach = (corner.width / 2) * place.scale * 0.85;
    paint(picture, centreX - reach, centreY - reach, centreX + reach, centreY + reach, ink, (x, y) => Math.abs(x - centreX) + Math.abs(y - centreY) <= reach);
  }
}

export function drawStrip(picture: DrawnPicture, strip: DrawnStrip, ink: number): void {
  drawLayout(picture, stripLayout(strip.look, strip.width, strip.height), strip.look, {left: strip.left, top: strip.top, scale: strip.scale, turned: false}, strip.cells, ink);
}

export interface DrawnBands extends DrawnStrip {
  readonly lines: number;
  readonly turned?: boolean;
}

export function drawBands(picture: DrawnPicture, strip: DrawnBands, ink: number): void {
  drawLayout(picture, stripBandLayout(strip.look, strip.width, strip.height, strip.lines), strip.look, {left: strip.left, top: strip.top, scale: strip.scale, turned: strip.turned ?? false}, strip.cells, ink);
}

export function fillBox(picture: DrawnPicture, left: number, top: number, right: number, bottom: number, colour: number): void {
  paint(picture, left, top, right, bottom, colour, () => true);
}

export function blurred(picture: DrawnPicture): DrawnPicture {
  const data = new Uint8ClampedArray(picture.data);
  for (let y = 0; y < picture.height; y++) {
    for (let x = 0; x < picture.width; x++) {
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0;
        let count = 0;
        for (let down = -1; down <= 1; down++) {
          for (let across = -1; across <= 1; across++) {
            const otherX = x + across;
            const otherY = y + down;
            if (otherX < 0 || otherY < 0 || otherX >= picture.width || otherY >= picture.height) continue;
            sum += picture.data[(otherY * picture.width + otherX) * 4 + channel];
            count++;
          }
        }
        data[(y * picture.width + x) * 4 + channel] = sum / count;
      }
    }
  }
  return {width: picture.width, height: picture.height, data};
}
