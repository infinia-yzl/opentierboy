const FIELD_POLYNOMIAL = 0x11d;
const ORDER = 255;

function buildTables(): {readonly exp: Uint8Array; readonly log: Uint8Array} {
  const exp = new Uint8Array(ORDER * 2);
  const log = new Uint8Array(ORDER + 1);
  let value = 1;
  for (let power = 0; power < ORDER; power++) {
    exp[power] = value;
    exp[power + ORDER] = value;
    log[value] = power;
    value <<= 1;
    if (value > ORDER) value ^= FIELD_POLYNOMIAL;
  }
  return {exp, log};
}

const TABLES = buildTables();

export type Polynomial = readonly number[];

export function alphaPower(power: number): number {
  return TABLES.exp[((power % ORDER) + ORDER) % ORDER];
}

export function multiply(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return TABLES.exp[TABLES.log[a] + TABLES.log[b]];
}

export function inverse(a: number): number {
  if (a === 0) throw new RangeError('Zero has no inverse in GF(256).');
  return TABLES.exp[ORDER - TABLES.log[a]];
}

export function divide(a: number, b: number): number {
  return multiply(a, inverse(b));
}

export function degree(polynomial: Polynomial): number {
  for (let index = polynomial.length - 1; index >= 0; index--) {
    if (polynomial[index] !== 0) return index;
  }
  return -1;
}

export function trimmed(polynomial: Polynomial): Polynomial {
  return polynomial.slice(0, degree(polynomial) + 1);
}

export function addPolynomials(a: Polynomial, b: Polynomial): Polynomial {
  const sum = new Array<number>(Math.max(a.length, b.length)).fill(0);
  a.forEach((coefficient, index) => {
    sum[index] ^= coefficient;
  });
  b.forEach((coefficient, index) => {
    sum[index] ^= coefficient;
  });
  return sum;
}

export function multiplyPolynomials(a: Polynomial, b: Polynomial): Polynomial {
  if (a.length === 0 || b.length === 0) return [];
  const product = new Array<number>(a.length + b.length - 1).fill(0);
  a.forEach((left, i) => {
    b.forEach((right, j) => {
      product[i + j] ^= multiply(left, right);
    });
  });
  return product;
}

export function scalePolynomial(polynomial: Polynomial, factor: number): Polynomial {
  return polynomial.map(coefficient => multiply(coefficient, factor));
}

export function shiftPolynomial(polynomial: Polynomial, places: number): Polynomial {
  return [...new Array<number>(places).fill(0), ...polynomial];
}

export function evaluate(polynomial: Polynomial, x: number): number {
  let result = 0;
  for (let index = polynomial.length - 1; index >= 0; index--) {
    result = multiply(result, x) ^ polynomial[index];
  }
  return result;
}

export function derivative(polynomial: Polynomial): Polynomial {
  return polynomial.slice(1).map((coefficient, index) => (index % 2 === 0 ? coefficient : 0));
}

export function dividePolynomials(dividend: Polynomial, divisor: Polynomial): {readonly quotient: Polynomial; readonly remainder: Polynomial} {
  const divisorDegree = degree(divisor);
  if (divisorDegree < 0) throw new RangeError('The divisor polynomial is zero.');
  const remainder = [...dividend];
  const quotient = new Array<number>(Math.max(0, dividend.length - divisorDegree)).fill(0);
  const lead = inverse(divisor[divisorDegree]);
  for (let index = degree(remainder); index >= divisorDegree; index = degree(remainder)) {
    const factor = multiply(remainder[index], lead);
    quotient[index - divisorDegree] = factor;
    for (let place = 0; place <= divisorDegree; place++) {
      remainder[index - divisorDegree + place] ^= multiply(divisor[place], factor);
    }
  }
  return {quotient: trimmed(quotient), remainder: trimmed(remainder)};
}
