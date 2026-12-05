import {describe, expect, it} from 'vitest';
import {
  addPolynomials,
  alphaPower,
  degree,
  derivative,
  divide,
  dividePolynomials,
  evaluate,
  inverse,
  multiply,
  multiplyPolynomials,
  scalePolynomial,
  shiftPolynomial,
  trimmed,
} from '@/lib/strip/gf256';
import {seededRandom} from '../../support/random-states';

const ELEMENTS = Array.from({length: 255}, (_, index) => index + 1);

function randomPolynomial(random: () => number, length: number): number[] {
  return Array.from({length}, () => Math.floor(random() * 256));
}

describe('alphaPower', () => {
  it('returns 1, 2, 29 and 1 when the power is 0, 1, 8 and 255', () => {
    expect([0, 1, 8, 255].map(alphaPower)).toEqual([1, 2, 29, 1]);
  });

  it('returns 255 different values when the power runs from 0 to 254', () => {
    expect(new Set(Array.from({length: 255}, (_, power) => alphaPower(power))).size).toBe(255);
  });

  it('returns the inverse of the positive power when the power is negative', () => {
    for (let power = 1; power < 255; power++) expect(multiply(alphaPower(power), alphaPower(-power))).toBe(1);
  });
});

describe('multiply', () => {
  it('returns 0 when one factor is 0', () => {
    for (const value of ELEMENTS) expect([multiply(value, 0), multiply(0, value)]).toEqual([0, 0]);
  });

  it('returns 0x8f when 0x53 is multiplied by 0xca', () => {
    expect(multiply(0x53, 0xca)).toBe(0x8f);
  });

  it('returns the same product when the factors swap places and when a sum is multiplied', () => {
    const random = seededRandom(3);
    for (let index = 0; index < 2000; index++) {
      const [a, b, c] = randomPolynomial(random, 3);
      expect(multiply(a, b)).toBe(multiply(b, a));
      expect(multiply(a, b ^ c)).toBe(multiply(a, b) ^ multiply(a, c));
    }
  });
});

describe('inverse', () => {
  it('returns a value whose product with the element is 1 when given each non-zero element', () => {
    for (const value of ELEMENTS) expect(multiply(value, inverse(value))).toBe(1);
  });

  it('throws a RangeError when given 0', () => {
    expect(() => inverse(0)).toThrow(RangeError);
  });
});

describe('divide', () => {
  it('returns the first factor when a product is divided by the second factor', () => {
    const random = seededRandom(4);
    for (let index = 0; index < 2000; index++) {
      const a = Math.floor(random() * 256);
      const b = 1 + Math.floor(random() * 255);
      expect(divide(multiply(a, b), b)).toBe(a);
    }
  });
});

describe('degree and trimmed', () => {
  it('returns -1 and an empty polynomial when every coefficient is 0', () => {
    expect(degree([0, 0, 0])).toBe(-1);
    expect(trimmed([0, 0, 0])).toEqual([]);
  });

  it('returns 1 and the first 2 coefficients when the highest non-zero coefficient is at index 1', () => {
    expect(degree([5, 7, 0, 0])).toBe(1);
    expect(trimmed([5, 7, 0, 0])).toEqual([5, 7]);
  });
});

describe('polynomial arithmetic', () => {
  it('returns [3, 1, 2] when [1, 1] and [2, 0, 2] are added', () => {
    expect(addPolynomials([1, 1], [2, 0, 2])).toEqual([3, 1, 2]);
  });

  it('returns [2, 3, 1] when (x + 1) is multiplied by (x + 2)', () => {
    expect(multiplyPolynomials([1, 1], [2, 1])).toEqual([2, 3, 1]);
  });

  it('returns an empty polynomial when one factor is empty', () => {
    expect(multiplyPolynomials([], [1, 2])).toEqual([]);
  });

  it('returns [0, 0, 4, 5] when [4, 5] is shifted by 2 places', () => {
    expect(shiftPolynomial([4, 5], 2)).toEqual([0, 0, 4, 5]);
  });

  it('returns each coefficient times 2 when [1, 0x80] is scaled by 2', () => {
    expect(scalePolynomial([1, 0x80], 2)).toEqual([2, 0x1d]);
  });

  it('returns 0 when (x + 1)(x + 2) is evaluated at 1 and at 2, and 2 when evaluated at 0', () => {
    expect([1, 2, 0].map(x => evaluate([2, 3, 1], x))).toEqual([0, 0, 2]);
  });

  it('returns the coefficients of odd powers when a polynomial is differentiated', () => {
    expect(derivative([9, 8, 7, 6, 5])).toEqual([8, 0, 6, 0]);
  });

  it('returns a quotient and a remainder that rebuild the dividend when 500 random polynomials are divided', () => {
    const random = seededRandom(5);
    for (let index = 0; index < 500; index++) {
      const dividend = randomPolynomial(random, 1 + Math.floor(random() * 40));
      const divisor = [...randomPolynomial(random, Math.floor(random() * 12)), 1 + Math.floor(random() * 255)];
      const {quotient, remainder} = dividePolynomials(dividend, divisor);
      expect(degree(remainder)).toBeLessThan(degree(divisor));
      expect(trimmed(addPolynomials(multiplyPolynomials(quotient, divisor), remainder))).toEqual(trimmed(dividend));
    }
  });

  it('throws a RangeError when the divisor is zero', () => {
    expect(() => dividePolynomials([1, 2], [0])).toThrow(RangeError);
  });
});
