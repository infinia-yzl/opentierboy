import {type StripLook, stripLayout} from '@/lib/strip';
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

export function drawStrip(picture: DrawnPicture, strip: DrawnStrip, ink: number): void {
  const layout = stripLayout(strip.look, strip.width, strip.height);
  const sizes = MARK_SIZES[strip.look];
  layout.cells.forEach((cell, index) => {
    const value = strip.cells[index];
    if (value === undefined) return;
    const size = value === 1 ? sizes.one : sizes.zero;
    const centreX = strip.left + (cell.x + cell.width / 2) * strip.scale;
    const centreY = strip.top + (cell.y + cell.height / 2) * strip.scale;
    const reachX = (cell.width / 2) * strip.scale * (strip.look === 'speed' ? 0.6 : size);
    const reachY = (cell.height / 2) * strip.scale * size;
    paint(picture, centreX - reachX, centreY - reachY, centreX + reachX, centreY + reachY, ink, (x, y) => Math.abs(x - centreX) / reachX + Math.abs(y - centreY) / reachY <= 1);
  });
  for (const corner of layout.corners) {
    const centreX = strip.left + (corner.x + corner.width / 2) * strip.scale;
    const centreY = strip.top + (corner.y + corner.height / 2) * strip.scale;
    const reach = (corner.width / 2) * strip.scale * 0.85;
    paint(picture, centreX - reach, centreY - reach, centreX + reach, centreY + reach, ink, (x, y) => Math.abs(x - centreX) + Math.abs(y - centreY) <= reach);
  }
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
