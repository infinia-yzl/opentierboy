import {describe, expect, it} from 'vitest';
import {lightMapOf} from '@/lib/strip/picture';
import {type LineRhythms, RHYTHM_LIMITS, bandsOf, lineRhythms, powerOfTwoFor, spectrumMaker} from '@/lib/strip/rhythm';

function picture(width: number, height: number, light: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([light(x, y), light(x, y), light(x, y), 255], (y * width + x) * 4);
  }
  return {width, height, data};
}

function rhythms(lines: readonly (readonly [number, number])[]): LineRhythms {
  return {frequency: Float32Array.from(lines, line => line[0]), strength: Float32Array.from(lines, line => line[1])};
}

const quiet = (count: number): [number, number][] => Array.from({length: count}, () => [0.3, 1]);
const steady = (count: number, frequency: number, strength = 20): [number, number][] => Array.from({length: count}, () => [frequency, strength]);

describe('powerOfTwoFor', () => {
  it.each([[1, 2], [2, 2], [3, 4], [1024, 1024], [1025, 2048]])('returns %i as %i when asked for the smallest power of two that is not below it', (length, size) => {
    expect(powerOfTwoFor(length)).toBe(size);
  });
});

describe('spectrumMaker', () => {
  it('returns half the size as the level of bin 8, and 0 for the other bins, when given a cosine with 8 waves in 64 samples', () => {
    const real = Float32Array.from({length: 64}, (_, index) => Math.cos((2 * Math.PI * 8 * index) / 64));
    const imaginary = new Float32Array(64);
    spectrumMaker(64)(real, imaginary);
    const levels = Array.from(real, (value, index) => Math.hypot(value, imaginary[index]));
    expect(levels[8]).toBeCloseTo(32, 3);
    expect(levels[56]).toBeCloseTo(32, 3);
    expect(Math.max(...levels.filter((_, index) => index !== 8 && index !== 56))).toBeLessThan(1e-3);
  });

  it('returns the level in the sine part with a minus sign when given a sine with 3 waves in 16 samples', () => {
    const real = Float32Array.from({length: 16}, (_, index) => Math.sin((2 * Math.PI * 3 * index) / 16));
    const imaginary = new Float32Array(16);
    spectrumMaker(16)(real, imaginary);
    expect(real[3]).toBeCloseTo(0, 4);
    expect(imaginary[3]).toBeCloseTo(-8, 4);
  });

  it.each([0, 1, 3, 48, 2.5])('throws a RangeError when the size is %s', size => {
    expect(() => spectrumMaker(size)).toThrow(RangeError);
  });
});

describe('lineRhythms', () => {
  const striped = lightMapOf(picture(256, 64, (x, y) => (y >= 10 && y < 22 && x >= 20 && x < 236 && x % 8 < 4 ? 20 : 240)));

  it('returns 1 wave in 8 pixels and a strength above 20 for each row with a stripe every 8 pixels when the rows are read', () => {
    const found = lineRhythms(striped, 'rows');
    expect(found.frequency.length).toBe(64);
    for (let row = 10; row < 22; row++) {
      expect(1 / found.frequency[row], `row ${row}`).toBeCloseTo(8, 1);
      expect(found.strength[row], `row ${row}`).toBeGreaterThan(20);
    }
  });

  it('returns the strength 0 for each row of one colour when the rows are read', () => {
    const found = lineRhythms(striped, 'rows');
    expect(Array.from(found.strength.subarray(0, 10))).toEqual(new Array(10).fill(0));
    expect(Array.from(found.strength.subarray(22))).toEqual(new Array(42).fill(0));
  });

  it('returns 1 wave in 6 pixels for each column with a stripe every 6 pixels when the columns are read', () => {
    const map = lightMapOf(picture(64, 256, (x, y) => (x >= 30 && x < 40 && y % 6 < 3 ? 250 : 10)));
    const found = lineRhythms(map, 'columns');
    expect(found.frequency.length).toBe(64);
    for (let column = 30; column < 40; column++) expect(1 / found.frequency[column], `column ${column}`).toBeCloseTo(6, 1);
    expect(found.strength[29]).toBe(0);
    expect(found.strength[40]).toBe(0);
  });

  it('returns a period between two bins when the stripes repeat every 9 pixels', () => {
    const map = lightMapOf(picture(900, 48, (x) => (x % 9 < 4 ? 20 : 240)));
    const period = 1 / lineRhythms(map, 'rows').frequency[5];
    expect(Math.abs(period - 9)).toBeLessThan(0.008);
    expect(Math.abs(1024 / 114 - 9)).toBeGreaterThan(0.008);
  });
});

describe('bandsOf', () => {
  it('returns one band with the frequency and the strength of its strongest line when 12 lines have one rhythm', () => {
    const lines = [...quiet(5), ...steady(5, 0.125), [0.1251, 44] as [number, number], ...steady(6, 0.125), ...quiet(5)];
    const bands = bandsOf(rhythms(lines));
    expect(bands).toHaveLength(1);
    expect(bands[0].from).toBe(5);
    expect(bands[0].to).toBe(16);
    expect(bands[0].frequency).toBeCloseTo(0.1251, 5);
    expect(bands[0].strength).toBe(44);
  });

  it('returns one band across a gap of 8 quiet lines, and two bands across a gap of 9, when the period is 8 pixels', () => {
    const joined = bandsOf(rhythms([...steady(6, 0.125), ...quiet(8), ...steady(6, 0.125)]));
    expect(joined.map(band => [band.from, band.to])).toEqual([[0, 19]]);
    const apart = bandsOf(rhythms([...steady(6, 0.125), ...quiet(9), ...steady(6, 0.125)]));
    expect(apart.map(band => [band.from, band.to])).toEqual([[0, 5], [15, 20]]);
  });

  it('returns no band when the lines of one rhythm are fewer than three quarters of its period', () => {
    expect(bandsOf(rhythms([...quiet(3), ...steady(5, 0.125), ...quiet(20)]))).toEqual([]);
    expect(bandsOf(rhythms([...quiet(3), ...steady(6, 0.125), ...quiet(20)])).map(band => [band.from, band.to])).toEqual([[3, 8]]);
  });

  it('returns no band when the lines are weaker than 5 or their period is longer than 26 pixels', () => {
    expect(RHYTHM_LIMITS.weakestLine).toBe(5);
    expect(bandsOf(rhythms(steady(30, 0.125, 4.9)))).toEqual([]);
    expect(bandsOf(rhythms(steady(30, 0.125, 5)))).toHaveLength(1);
    expect(bandsOf(rhythms(steady(40, 1 / 26.5)))).toEqual([]);
    expect(bandsOf(rhythms(steady(40, 1 / 25.5)))).toHaveLength(1);
  });

  it('returns two bands when neighbouring lines differ by 0.004 waves per pixel or more', () => {
    const bands = bandsOf(rhythms([...steady(12, 0.125), ...steady(12, 0.1291)]));
    expect(bands.map(band => [band.from, band.to])).toEqual([[0, 11], [12, 23]]);
    expect(bandsOf(rhythms([...steady(12, 0.125), ...steady(12, 0.1289)])).map(band => [band.from, band.to])).toEqual([[0, 23]]);
  });

  it('returns the bands from the first line to the last when two rhythms alternate', () => {
    const bands = bandsOf(rhythms([...steady(12, 0.25), ...quiet(2), ...steady(12, 0.125), ...quiet(2), ...steady(12, 0.25)]));
    expect(bands.map(band => [band.from, band.to, band.frequency])).toEqual([[0, 11, 0.25], [14, 25, 0.125], [28, 39, 0.25]]);
  });
});
