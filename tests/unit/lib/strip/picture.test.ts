import {describe, expect, it} from 'vitest';
import {PICTURE_LIMITS, lightMapOf, meanLight, pictureFits} from '@/lib/strip/picture';

const sized = (width: number, height: number, length = width * height * 4) => ({width, height, data: {length}});

function picture(width: number, height: number, colour: (x: number, y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([...colour(x, y), 255], (y * width + x) * 4);
  }
  return {width, height, data};
}

describe('pictureFits', () => {
  it('returns true when each side is 48 to 4,096 pixels and the picture has 12,000,000 pixels or fewer', () => {
    expect(PICTURE_LIMITS).toEqual({minSide: 48, maxSide: 4096, maxPixels: 12_000_000});
    expect(pictureFits(sized(48, 48))).toBe(true);
    expect(pictureFits(sized(4096, 2929))).toBe(true);
    expect(pictureFits(sized(4000, 3000))).toBe(true);
  });

  it.each([
    ['a width of 47', sized(47, 48)],
    ['a height of 47', sized(48, 47)],
    ['a width of 4,097', sized(4097, 48)],
    ['a height of 4,097', sized(48, 4097)],
    ['12,000,001 pixels or more', sized(4096, 2930)],
    ['a width with a fraction', sized(48.5, 48)],
    ['a height with a fraction', sized(48, 48.5)],
    ['1 byte fewer than 4 bytes per pixel', sized(48, 48, 48 * 48 * 4 - 1)],
    ['1 byte more than 4 bytes per pixel', sized(48, 48, 48 * 48 * 4 + 1)],
  ])('returns false when the picture has %s', (_, candidate) => {
    expect(pictureFits(candidate)).toBe(false);
  });
});

describe('lightMapOf', () => {
  it('returns 0.299 red plus 0.587 green plus 0.114 blue for each pixel when given a picture', () => {
    const map = lightMapOf(picture(48, 48, (x, y) => (x === 2 && y === 1 ? [100, 0, 0] : x === 3 && y === 1 ? [0, 100, 0] : x === 4 && y === 1 ? [0, 0, 100] : [255, 255, 255])));
    expect(map.light[48 + 2]).toBeCloseTo(29.9, 4);
    expect(map.light[48 + 3]).toBeCloseTo(58.7, 4);
    expect(map.light[48 + 4]).toBeCloseTo(11.4, 4);
    expect(map.light[0]).toBeCloseTo(255, 4);
    expect([map.width, map.height, map.light.length, map.sums.length]).toEqual([48, 48, 48 * 48, 49 * 49]);
  });

  it('throws a RangeError when the picture is outside the limits', () => {
    expect(() => lightMapOf(picture(47, 48, () => [0, 0, 0]))).toThrow(RangeError);
  });
});

describe('meanLight', () => {
  it('returns the mean light of the pixels from the left and top edge up to the right and bottom edge when given a box', () => {
    const map = lightMapOf(picture(48, 48, (x, y) => [x + 2 * y, x + 2 * y, x + 2 * y]));
    expect(meanLight(map, 0, 0, 1, 1)).toBeCloseTo(0, 4);
    expect(meanLight(map, 5, 3, 6, 4)).toBeCloseTo(11, 4);
    expect(meanLight(map, 4, 2, 8, 5)).toBeCloseTo(5.5 + 2 * 3, 4);
    expect(meanLight(map, 0, 0, 48, 48)).toBeCloseTo(23.5 + 47, 3);
  });
});
