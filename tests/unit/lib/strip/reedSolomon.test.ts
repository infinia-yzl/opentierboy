import {describe, expect, it} from 'vitest';
import {MAX_CODE_BYTES, addCheckBytes, recoverData} from '@/lib/strip/reedSolomon';
import {seededRandom} from '../../support/random-states';

const hex = (bytes: Uint8Array): string => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

interface Trial {
  readonly data: Uint8Array;
  readonly code: Uint8Array;
  readonly check: number;
  readonly places: number[];
}

function trial(random: () => number): Trial {
  const total = 4 + Math.floor(random() * 252);
  const check = 1 + Math.floor(random() * (total - 1));
  const data = Uint8Array.from({length: total - check}, () => Math.floor(random() * 256));
  const places = Array.from({length: total}, (_, index) => index);
  for (let index = total - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [places[index], places[other]] = [places[other], places[index]];
  }
  return {data, code: addCheckBytes(data, check), check, places};
}

function damaged(code: Uint8Array, places: readonly number[], random: () => number): Uint8Array {
  const copy = Uint8Array.from(code);
  for (const place of places) copy[place] ^= 1 + Math.floor(random() * 255);
  return copy;
}

describe('addCheckBytes', () => {
  it.each([
    ['OpenTierBoy', 10, '4f70656e54696572426f79eb7e286e5b628277ebbe'],
    ['\u0000\u0001\u0002\u0003\u0004\u0005\u0006\u0007\u0008\u0009\u000a\u000b\u000c\u000d\u000e\u000f', 16, '000102030405060708090a0b0c0d0e0f17c11f84f45319a5ef8793a14baa57ba'],
    ['\u0000\u0000\u0000\u0000\u0001', 5, '00000000011fc63f9374'],
  ])('returns the code of the reference encoder when given %j with %i check bytes', (text, check, expected) => {
    expect(hex(addCheckBytes(Uint8Array.from(text, letter => letter.charCodeAt(0)), check))).toBe(expected);
  });

  it('returns the data bytes first when a code is built', () => {
    const data = Uint8Array.from([9, 8, 7, 6]);
    expect(Array.from(addCheckBytes(data, 4).subarray(0, 4))).toEqual([9, 8, 7, 6]);
  });

  it('throws a RangeError when the code has over 255 bytes, has 0 check bytes or has 0 data bytes', () => {
    expect(() => addCheckBytes(new Uint8Array(200), 56)).toThrow(RangeError);
    expect(() => addCheckBytes(new Uint8Array(10), 0)).toThrow(RangeError);
    expect(() => addCheckBytes(new Uint8Array(0), 4)).toThrow(RangeError);
    expect(MAX_CODE_BYTES).toBe(255);
  });
});

describe('recoverData', () => {
  it('returns the data and 0 changed bytes when the code is whole', () => {
    const random = seededRandom(21);
    for (let index = 0; index < 100; index++) {
      const {data, code, check} = trial(random);
      expect(recoverData(code, check)).toEqual({ok: true, data, changed: 0});
    }
  });

  it('returns the data when half as many bytes as the check bytes are wrong at unknown places', () => {
    const random = seededRandom(22);
    for (let index = 0; index < 600; index++) {
      const {data, code, check, places} = trial(random);
      const wrong = places.slice(0, Math.floor(check / 2));
      expect(recoverData(damaged(code, wrong, random), check), `trial ${index}`).toEqual({ok: true, data, changed: wrong.length});
    }
  });

  it('returns the data when as many bytes as the check bytes are lost at known places', () => {
    const random = seededRandom(23);
    for (let index = 0; index < 600; index++) {
      const {data, code, check, places} = trial(random);
      const lost = places.slice(0, check);
      const result = recoverData(damaged(code, lost, random), check, lost);
      expect(result.ok && Array.from(result.data), `trial ${index}`).toEqual(Array.from(data));
    }
  });

  it('returns the data when twice the wrong bytes plus the lost bytes equal the check bytes', () => {
    const random = seededRandom(24);
    for (let index = 0; index < 1500; index++) {
      const {data, code, check, places} = trial(random);
      const lost = places.slice(0, Math.floor(random() * (check + 1)));
      const wrong = places.slice(lost.length, lost.length + Math.floor((check - lost.length) / 2));
      const result = recoverData(damaged(code, [...lost, ...wrong], random), check, lost);
      expect(result.ok && Array.from(result.data), `trial ${index}`).toEqual(Array.from(data));
    }
  });

  it('returns the data when a whole run of bytes at the start is lost and the bytes there are 0', () => {
    const data = Uint8Array.from({length: 55}, (_, index) => index * 3);
    const code = addCheckBytes(data, 55);
    const lost = Array.from({length: 55}, (_, index) => index);
    const cut = Uint8Array.from(code);
    cut.fill(0, 0, 55);
    const result = recoverData(cut, 55, lost);
    expect(result.ok && Array.from(result.data)).toEqual(Array.from(data));
  });

  it('returns ok false when 1 more byte is lost than the check bytes cover', () => {
    const data = Uint8Array.from({length: 20}, (_, index) => index);
    const code = addCheckBytes(data, 10);
    expect(recoverData(code, 10, Array.from({length: 11}, (_, index) => index))).toEqual({ok: false});
  });

  it('returns ok false, or a code within reach of the damaged bytes, when 1 more byte is wrong than the check bytes cover', () => {
    const random = seededRandom(25);
    let refused = 0;
    for (let index = 0; index < 400; index++) {
      const {code, check, places} = trial(random);
      const reach = Math.floor(check / 2);
      const bad = damaged(code, places.slice(0, reach + 1), random);
      const result = recoverData(bad, check);
      if (!result.ok) {
        refused++;
        continue;
      }
      const nearest = addCheckBytes(result.data, check);
      expect(nearest.filter((byte, place) => byte !== bad[place]).length, `trial ${index}`).toBeLessThanOrEqual(reach);
    }
    expect(refused).toBeGreaterThan(300);
  });

  it('returns the data when the same lost place is named twice', () => {
    const data = Uint8Array.from([1, 2, 3, 4, 5, 6]);
    const code = addCheckBytes(data, 2);
    const cut = Uint8Array.from(code);
    cut[3] = 0;
    cut[4] = 0;
    const result = recoverData(cut, 2, [3, 3, 4, 4]);
    expect(result.ok && Array.from(result.data)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('throws a RangeError when a lost place lies outside the code or the sizes are wrong', () => {
    const code = addCheckBytes(Uint8Array.from([1, 2, 3]), 3);
    expect(() => recoverData(code, 3, [6])).toThrow(RangeError);
    expect(() => recoverData(code, 3, [-1])).toThrow(RangeError);
    expect(() => recoverData(code, 6)).toThrow(RangeError);
    expect(() => recoverData(new Uint8Array(256), 100)).toThrow(RangeError);
  });
});
