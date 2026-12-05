import {
  type Polynomial,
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
} from './gf256';

export const MAX_CODE_BYTES = 255;

export type Recovered =
  | {readonly ok: true; readonly data: Uint8Array; readonly changed: number}
  | {readonly ok: false};

function generator(checkBytes: number): Polynomial {
  let polynomial: Polynomial = [1];
  for (let power = 0; power < checkBytes; power++) {
    polynomial = multiplyPolynomials(polynomial, [alphaPower(power), 1]);
  }
  return polynomial;
}

function checkSizes(totalBytes: number, checkBytes: number): void {
  if (!Number.isInteger(totalBytes) || !Number.isInteger(checkBytes)) throw new RangeError('Byte counts must be whole numbers.');
  if (totalBytes > MAX_CODE_BYTES) throw new RangeError(`A code has at most ${MAX_CODE_BYTES} bytes.`);
  if (checkBytes < 1 || checkBytes >= totalBytes) throw new RangeError('A code needs at least 1 check byte and 1 data byte.');
}

function asPolynomial(bytes: Uint8Array): number[] {
  return Array.from(bytes).reverse();
}

export function addCheckBytes(data: Uint8Array, checkBytes: number): Uint8Array {
  checkSizes(data.length + checkBytes, checkBytes);
  const {remainder} = dividePolynomials(shiftPolynomial(asPolynomial(data), checkBytes), generator(checkBytes));
  const code = new Uint8Array(data.length + checkBytes);
  code.set(data);
  for (let index = 0; index < checkBytes; index++) {
    code[data.length + index] = remainder[checkBytes - 1 - index] ?? 0;
  }
  return code;
}

function syndromes(received: Polynomial, checkBytes: number): number[] {
  return Array.from({length: checkBytes}, (_, power) => evaluate(received, alphaPower(power)));
}

function lostDegrees(totalBytes: number, lost: readonly number[]): number[] {
  const degrees = new Set<number>();
  for (const index of lost) {
    if (!Number.isInteger(index) || index < 0 || index >= totalBytes) throw new RangeError('A lost byte lies outside the code.');
    degrees.add(totalBytes - 1 - index);
  }
  return Array.from(degrees);
}

export function recoverData(code: Uint8Array, checkBytes: number, lost: readonly number[] = []): Recovered {
  checkSizes(code.length, checkBytes);
  const total = code.length;
  const erased = lostDegrees(total, lost);
  if (erased.length > checkBytes) return {ok: false};

  const received = asPolynomial(code);
  const syndrome = syndromes(received, checkBytes);
  if (syndrome.every(value => value === 0)) return {ok: true, data: code.slice(0, total - checkBytes), changed: 0};

  const erasureLocator = erased.reduce<Polynomial>((polynomial, power) => multiplyPolynomials(polynomial, [1, alphaPower(power)]), [1]);
  const modified = trimmed(multiplyPolynomials(syndrome, erasureLocator).slice(0, checkBytes));

  let previousRemainder: Polynomial = shiftPolynomial([1], checkBytes);
  let remainder: Polynomial = modified;
  let previousCofactor: Polynomial = [];
  let cofactor: Polynomial = [1];
  while (2 * degree(remainder) >= checkBytes + erased.length) {
    const step = dividePolynomials(previousRemainder, remainder);
    const nextCofactor = trimmed(addPolynomials(previousCofactor, multiplyPolynomials(step.quotient, cofactor)));
    previousRemainder = remainder;
    remainder = step.remainder;
    previousCofactor = cofactor;
    cofactor = nextCofactor;
  }

  const lead = cofactor[0] ?? 0;
  if (lead === 0) return {ok: false};
  const errorLocator = scalePolynomial(cofactor, inverse(lead));
  const evaluator = scalePolynomial(remainder, inverse(lead));
  if (2 * degree(errorLocator) + erased.length > checkBytes) return {ok: false};

  const locator = trimmed(multiplyPolynomials(errorLocator, erasureLocator));
  const slope = derivative(locator);
  const fixed = Uint8Array.from(code);
  let changed = 0;
  for (let power = 0; power < total; power++) {
    const point = alphaPower(-power);
    if (evaluate(locator, point) !== 0) continue;
    const below = evaluate(slope, point);
    if (below === 0) return {ok: false};
    const magnitude = multiply(alphaPower(power), divide(evaluate(evaluator, point), below));
    if (magnitude !== 0) changed++;
    fixed[total - 1 - power] ^= magnitude;
  }
  if (syndromes(asPolynomial(fixed), checkBytes).some(value => value !== 0)) return {ok: false};
  return {ok: true, data: fixed.slice(0, total - checkBytes), changed};
}
