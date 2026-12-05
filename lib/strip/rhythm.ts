import type {LightMap} from './picture';

export const RHYTHM_LIMITS = Object.freeze({
  shortestPeriod: 2.2,
  longestPeriod: 40,
  longestSidePeriod: 26,
  weakestLine: 5,
  sameRun: 0.004,
  sameBand: 0.03,
  thinnestBand: 0.75,
});

export interface Band {
  readonly from: number;
  readonly to: number;
  readonly frequency: number;
  readonly strength: number;
}

export interface LineRhythms {
  readonly frequency: Float32Array;
  readonly strength: Float32Array;
}

export function powerOfTwoFor(length: number): number {
  let size = 2;
  while (size < length) size *= 2;
  return size;
}

export function spectrumMaker(size: number): (real: Float32Array, imaginary: Float32Array) => void {
  if (!Number.isInteger(size) || size < 2 || (size & (size - 1)) !== 0) throw new RangeError('The size must be a power of two.');
  const bits = Math.log2(size);
  const reversed = new Uint32Array(size);
  for (let index = 0; index < size; index++) {
    let value = 0;
    for (let bit = 0; bit < bits; bit++) value |= ((index >> bit) & 1) << (bits - 1 - bit);
    reversed[index] = value;
  }
  const cosines = new Float64Array(size / 2);
  const sines = new Float64Array(size / 2);
  for (let index = 0; index < size / 2; index++) {
    cosines[index] = Math.cos((2 * Math.PI * index) / size);
    sines[index] = -Math.sin((2 * Math.PI * index) / size);
  }
  return (real, imaginary) => {
    for (let index = 0; index < size; index++) {
      const other = reversed[index];
      if (other > index) {
        const kept = real[index];
        real[index] = real[other];
        real[other] = kept;
        const keptToo = imaginary[index];
        imaginary[index] = imaginary[other];
        imaginary[other] = keptToo;
      }
    }
    for (let half = 1; half < size; half *= 2) {
      const step = size / (2 * half);
      for (let start = 0; start < size; start += 2 * half) {
        for (let offset = 0; offset < half; offset++) {
          const cosine = cosines[offset * step];
          const sine = sines[offset * step];
          const low = start + offset;
          const high = low + half;
          const realPart = real[high] * cosine - imaginary[high] * sine;
          const imaginaryPart = real[high] * sine + imaginary[high] * cosine;
          real[high] = real[low] - realPart;
          imaginary[high] = imaginary[low] - imaginaryPart;
          real[low] += realPart;
          imaginary[low] += imaginaryPart;
        }
      }
    }
  };
}

export function lineRhythms(map: LightMap, lines: 'rows' | 'columns'): LineRhythms {
  const length = lines === 'rows' ? map.width : map.height;
  const count = lines === 'rows' ? map.height : map.width;
  const size = powerOfTwoFor(length);
  const transform = spectrumMaker(size);
  const first = Math.max(3, Math.ceil(size / RHYTHM_LIMITS.longestPeriod));
  const last = Math.min(size / 2 - 1, Math.floor(size / RHYTHM_LIMITS.shortestPeriod));
  const taper = Float32Array.from({length}, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (length - 1)));
  const real = new Float32Array(size);
  const imaginary = new Float32Array(size);
  const levels = new Float32Array(Math.max(0, last - first + 1));
  const frequency = new Float32Array(count);
  const strength = new Float32Array(count);
  if (levels.length === 0) return {frequency, strength};
  const middle = levels.length >> 1;
  for (let line = 0; line < count; line++) {
    const start = lines === 'rows' ? line * map.width : line;
    const stride = lines === 'rows' ? 1 : map.width;
    let mean = 0;
    for (let index = 0; index < length; index++) mean += map.light[start + index * stride];
    mean /= length;
    real.fill(0);
    imaginary.fill(0);
    for (let index = 0; index < length; index++) real[index] = (map.light[start + index * stride] - mean) * taper[index];
    transform(real, imaginary);
    let peak = 0;
    let peakLevel = -1;
    for (let bin = first; bin <= last; bin++) {
      const level = Math.hypot(real[bin], imaginary[bin]);
      levels[bin - first] = level;
      if (level > peakLevel) {
        peakLevel = level;
        peak = bin;
      }
    }
    const before = peak > first ? levels[peak - first - 1] : peakLevel;
    const after = peak < last ? levels[peak - first + 1] : peakLevel;
    const bend = before - 2 * peakLevel + after;
    frequency[line] = (peak + (bend < 0 ? (0.5 * (before - after)) / bend : 0)) / size;
    levels.sort();
    strength[line] = peakLevel / (levels[middle] + 1e-6);
  }
  return {frequency, strength};
}

export function bandsOf(rhythms: LineRhythms): Band[] {
  const runs: Band[] = [];
  const count = rhythms.frequency.length;
  for (let from = 0; from < count; from++) {
    if (rhythms.strength[from] < RHYTHM_LIMITS.weakestLine) continue;
    let to = from;
    while (to + 1 < count && rhythms.strength[to + 1] >= RHYTHM_LIMITS.weakestLine && Math.abs(rhythms.frequency[to + 1] - rhythms.frequency[from]) < RHYTHM_LIMITS.sameRun) to++;
    let best = from;
    for (let line = from + 1; line <= to; line++) {
      if (rhythms.strength[line] > rhythms.strength[best]) best = line;
    }
    const frequency = rhythms.frequency[best];
    const strength = rhythms.strength[best];
    if (frequency > 0 && 1 / frequency <= RHYTHM_LIMITS.longestSidePeriod) runs.push({from, to, frequency, strength});
    from = to;
  }

  const groups: {frequency: number; runs: Band[]}[] = [];
  for (const run of [...runs].sort((a, b) => a.frequency - b.frequency)) {
    const group = groups.find(candidate => Math.abs(candidate.frequency - run.frequency) / run.frequency < RHYTHM_LIMITS.sameBand);
    if (group === undefined) {
      groups.push({frequency: run.frequency, runs: [run]});
    } else {
      group.runs.push(run);
      group.frequency = group.runs.reduce((strongest, member) => (member.strength > strongest.strength ? member : strongest)).frequency;
    }
  }

  const bands: Band[] = [];
  for (const group of groups) {
    const merged: Band[] = [];
    for (const run of [...group.runs].sort((a, b) => a.from - b.from)) {
      const before = merged[merged.length - 1];
      if (before !== undefined && run.from - before.to - 1 <= 1 / group.frequency) {
        merged[merged.length - 1] = {from: before.from, to: run.to, frequency: group.frequency, strength: Math.max(before.strength, run.strength)};
      } else {
        merged.push({from: run.from, to: run.to, frequency: group.frequency, strength: run.strength});
      }
    }
    bands.push(...merged.filter(band => band.to - band.from + 1 >= RHYTHM_LIMITS.thinnestBand / band.frequency));
  }
  return bands.sort((a, b) => a.from - b.from);
}
