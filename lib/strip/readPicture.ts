import type {ReadList} from './format';
import {type ItemNumbers, NO_ITEM_NUMBERS} from './itemNumbers';
import {type StripLook, type StripSide, STRIP_BAND_LINES, STRIP_LOOKS, STRIP_SIDES, STRIP_THICKNESS, stripColumnLength, stripLineRhythm, stripSideCells} from './layout';
import {type LightMap, type StripPicture, lightMapOf, meanLight, pictureFits, turnedLightMap} from './picture';
import {type Band, bandsOf, lineRhythms} from './rhythm';
import {readStrip} from './index';

export const FINDER_LIMITS = Object.freeze({
  bandsPerDirection: 24,
  candidates: 12,
  sameSides: 0.03,
  sameDirections: 0.04,
  directionWeight: 0.01,
  smallestBox: 40,
  clearSplit: 0.5,
});

export interface PictureBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface StripCandidate extends PictureBox {
  readonly periodAcross: number;
  readonly periodDown: number;
  readonly strength: number;
}

export type StripShapeRead = 'ring' | 'bands' | 'sideways bands';

export type PictureReading =
  | {
    readonly ok: true;
    readonly list: ReadList;
    readonly look: StripLook;
    readonly shape: StripShapeRead;
    readonly box: PictureBox;
    readonly inner: PictureBox;
    readonly columns: {readonly across: number; readonly down: number};
  }
  | {readonly ok: false; readonly code: 'picture-size' | 'no-strip' | 'damaged' | 'malformed'}
  | {readonly ok: false; readonly code: 'version'; readonly version: number};

function strongest(bands: readonly Band[]): Band[] {
  return [...bands].sort((a, b) => b.strength - a.strength).slice(0, FINDER_LIMITS.bandsPerDirection).sort((a, b) => a.from - b.from);
}

function near(first: number, second: number, share: number): boolean {
  return Math.abs(first - second) / first <= share;
}

export function stripCandidates(map: LightMap): StripCandidate[] {
  const rows = strongest(bandsOf(lineRhythms(map, 'rows')));
  const columns = strongest(bandsOf(lineRhythms(map, 'columns')));
  const found: StripCandidate[] = [];
  rows.forEach((top, index) => {
    for (const bottom of rows.slice(index + 1)) {
      if (!near(top.frequency, bottom.frequency, FINDER_LIMITS.sameSides) || bottom.to + 1 - top.from < FINDER_LIMITS.smallestBox) continue;
      columns.forEach((left, place) => {
        if (!near(top.frequency, left.frequency, FINDER_LIMITS.sameDirections)) return;
        for (const right of columns.slice(place + 1)) {
          if (!near(left.frequency, right.frequency, FINDER_LIMITS.sameSides) || right.to + 1 - left.from < FINDER_LIMITS.smallestBox) continue;
          found.push({
            left: left.from,
            top: top.from,
            right: right.to + 1,
            bottom: bottom.to + 1,
            periodAcross: 2 / (top.frequency + bottom.frequency),
            periodDown: 2 / (left.frequency + right.frequency),
            strength: top.strength + bottom.strength + left.strength + right.strength,
          });
        }
      });
    }
  });
  const rank = (candidate: StripCandidate): number =>
    candidate.strength / (1 + Math.abs(candidate.periodAcross - candidate.periodDown) / candidate.periodAcross / FINDER_LIMITS.directionWeight);
  return found.sort((a, b) => rank(b) - rank(a)).slice(0, FINDER_LIMITS.candidates);
}

type Direction = 'across' | 'down';

const SIDES_OF: Readonly<Record<Direction, readonly StripSide[]>> = {across: ['top', 'bottom'], down: ['right', 'left']};

function unitOf(box: PictureBox, direction: Direction, columns: number, look: StripLook): number {
  const length = direction === 'across' ? box.right - box.left : box.bottom - box.top;
  return length / (columns * stripColumnLength(look) + 2 * STRIP_THICKNESS);
}

function sideLights(map: LightMap, look: StripLook, columns: number, side: StripSide, box: PictureBox, into: Float64Array, start: number): boolean {
  const unit = unitOf(box, side === 'top' || side === 'bottom' ? 'across' : 'down', columns, look);
  const cells = sideCellsOf(look, columns);
  for (let index = 0; index < cells.length; index += 4) {
    const from = (STRIP_THICKNESS + cells[index]) * unit;
    const to = (STRIP_THICKNESS + cells[index + 1]) * unit;
    const nearEdge = cells[index + 2] * unit;
    const farEdge = cells[index + 3] * unit;
    let left: number;
    let right: number;
    let top: number;
    let bottom: number;
    if (side === 'top') [left, right, top, bottom] = [box.left + from, box.left + to, box.top + nearEdge, box.top + farEdge];
    else if (side === 'bottom') [left, right, top, bottom] = [box.right - to, box.right - from, box.bottom - farEdge, box.bottom - nearEdge];
    else if (side === 'right') [left, right, top, bottom] = [box.right - farEdge, box.right - nearEdge, box.top + from, box.top + to];
    else [left, right, top, bottom] = [box.left + nearEdge, box.left + farEdge, box.bottom - to, box.bottom - from];
    const x = Math.round(left);
    const y = Math.round(top);
    const endX = Math.max(x + 1, Math.round(right));
    const endY = Math.max(y + 1, Math.round(bottom));
    if (x < 0 || y < 0 || endX > map.width || endY > map.height) return false;
    into[start + index / 4] = meanLight(map, x, y, endX, endY);
  }
  return true;
}

const SIDE_CELLS = new Map<string, Float64Array>();

function sideCellsOf(look: StripLook, columns: number): Float64Array {
  const key = `${look} ${columns}`;
  const known = SIDE_CELLS.get(key);
  if (known !== undefined) return known;
  const cells = Float64Array.from(stripSideCells(look, columns * stripColumnLength(look)).flatMap(cell => [cell.from, cell.to, cell.near, cell.far]));
  if (SIDE_CELLS.size > 256) SIDE_CELLS.clear();
  SIDE_CELLS.set(key, cells);
  return cells;
}

export interface Split {
  readonly middle: number;
  readonly clearness: number;
}

export function splitOf(lights: ArrayLike<number>): Split {
  const count = lights.length;
  if (count === 0) return {middle: 0, clearness: 0};
  let low = Infinity;
  let high = -Infinity;
  let total = 0;
  let squares = 0;
  for (let index = 0; index < count; index++) {
    low = Math.min(low, lights[index]);
    high = Math.max(high, lights[index]);
    total += lights[index];
    squares += lights[index] * lights[index];
  }
  const spread = squares / count - (total / count) ** 2;
  let below = 0;
  for (let round = 0; round < 20; round++) {
    const middle = (low + high) / 2;
    let belowSum = 0;
    below = 0;
    for (let index = 0; index < count; index++) {
      if (lights[index] <= middle) {
        below++;
        belowSum += lights[index];
      }
    }
    if (below === 0 || below === count) return {middle, clearness: 0};
    const nextLow = belowSum / below;
    const nextHigh = (total - belowSum) / (count - below);
    if (nextLow === low && nextHigh === high) break;
    low = nextLow;
    high = nextHigh;
  }
  const clearness = spread <= 0 ? 0 : (below * (count - below) * (high - low) ** 2) / (count * count * spread);
  return {middle: (low + high) / 2, clearness};
}

interface Fit {
  readonly columns: number;
  readonly from: number;
  readonly to: number;
  readonly clearness: number;
}

function bestFit(map: LightMap, look: StripLook, direction: Direction, columns: number, box: PictureBox, reach: number): Fit {
  const perSide = sideCellsOf(look, columns).length / 4;
  const lights = new Float64Array(perSide * 2);
  const [first, second] = SIDES_OF[direction];
  const start = direction === 'across' ? box.left : box.top;
  const end = direction === 'across' ? box.right : box.bottom;
  let best: Fit = {columns, from: start, to: end, clearness: -1};
  for (let from = start - reach; from <= start + reach; from++) {
    for (let to = end - reach; to <= end + reach; to++) {
      const trial = direction === 'across' ? {...box, left: from, right: to} : {...box, top: from, bottom: to};
      if (!sideLights(map, look, columns, first, trial, lights, 0) || !sideLights(map, look, columns, second, trial, lights, perSide)) continue;
      const clearness = splitOf(lights).clearness;
      if (clearness > best.clearness) best = {columns, from, to, clearness};
    }
  }
  return best;
}

function columnChoices(estimate: number): number[] {
  const choices = new Set([Math.floor(estimate), Math.ceil(estimate), Math.round(estimate) - 1, Math.round(estimate) + 1]);
  return [...choices].filter(choice => choice >= 1).sort((a, b) => Math.abs(a - estimate) - Math.abs(b - estimate));
}

type Failure = Extract<PictureReading, {ok: false}>;

function readingOf(map: LightMap, look: StripLook, across: number, down: number, box: PictureBox, numbers: ItemNumbers): PictureReading {
  const counts = [across, down, across, down].map(columns => sideCellsOf(look, columns).length / 4);
  const lights = new Float64Array(counts.reduce((sum, count) => sum + count, 0));
  let start = 0;
  for (const [index, side] of STRIP_SIDES.entries()) {
    if (!sideLights(map, look, index % 2 === 0 ? across : down, side, box, lights, start)) return {ok: false, code: 'damaged'};
    start += counts[index];
  }
  const {middle} = splitOf(lights);
  let failure: Failure = {ok: false, code: 'damaged'};
  for (const inkIsBright of [true, false]) {
    const reading = readStrip(Array.from(lights, light => (light > middle === inkIsBright ? 1 : 0)), numbers);
    if (reading.ok) {
      const unit = unitOf(box, 'across', across, look);
      const unitDown = unitOf(box, 'down', down, look);
      const inner = {left: box.left + STRIP_THICKNESS * unit, right: box.right - STRIP_THICKNESS * unit, top: box.top + STRIP_THICKNESS * unitDown, bottom: box.bottom - STRIP_THICKNESS * unitDown};
      return {ok: true, list: reading.list, look, shape: 'ring', box, inner, columns: {across, down}};
    }
    if (reading.code === 'version') failure = reading;
    else if (reading.code === 'malformed' && failure.code === 'damaged') failure = {ok: false, code: 'malformed'};
  }
  return failure;
}

const SHIFTS = [0, -1, 1];

function ringReading(map: LightMap, numbers: ItemNumbers): PictureReading {
  const candidates = stripCandidates(map);
  if (candidates.length === 0) return {ok: false, code: 'no-strip'};
  let failure: Failure = {ok: false, code: 'damaged'};
  for (const candidate of candidates) {
    const box: PictureBox = {left: candidate.left, top: candidate.top, right: candidate.right, bottom: candidate.bottom};
    for (const look of STRIP_LOOKS) {
      const pitchAcross = candidate.periodAcross / stripLineRhythm(look);
      const pitchDown = candidate.periodDown / stripLineRhythm(look);
      const thickness = (STRIP_THICKNESS * (pitchAcross + pitchDown)) / 2 / stripColumnLength(look);
      const reach = Math.max(3, Math.round(thickness / 2));
      const fitsOf = (direction: Direction, length: number, pitch: number): Fit[] =>
        columnChoices((length - 2 * thickness) / pitch)
          .map(columns => bestFit(map, look, direction, columns, box, reach))
          .filter(fit => fit.clearness >= FINDER_LIMITS.clearSplit)
          .sort((a, b) => b.clearness - a.clearness);
      const acrossFits = fitsOf('across', box.right - box.left, pitchAcross);
      if (acrossFits.length === 0) continue;
      const downFits = fitsOf('down', box.bottom - box.top, pitchDown);
      for (const across of acrossFits) {
        for (const down of downFits) {
          const fitted: PictureBox = {left: across.from, right: across.to, top: down.from, bottom: down.to};
          const stepX = unitOf(fitted, 'across', across.columns, look) * stripColumnLength(look);
          const stepY = unitOf(fitted, 'down', down.columns, look) * stripColumnLength(look);
          for (const shiftX of SHIFTS) {
            for (const shiftY of SHIFTS) {
              const moved: PictureBox = {left: fitted.left + shiftX * stepX, right: fitted.right + shiftX * stepX, top: fitted.top + shiftY * stepY, bottom: fitted.bottom + shiftY * stepY};
              const reading = readingOf(map, look, across.columns, down.columns, moved, numbers);
              if (reading.ok) return reading;
              if (failure.code === 'damaged' && reading.code !== 'damaged') failure = reading;
            }
          }
        }
      }
    }
  }
  return failure;
}

export const BAND_LIMITS = Object.freeze({
  candidates: 12,
  sameThickness: 0.5,
  activeShare: 0.15,
  gapPeriods: 6,
  activeLevel: 0.8,
  edgeShare: 0.2,
  columnReach: 2,
  cornerInset: 1,
  closeClearness: 0.95,
  fitsTried: 3,
});

export interface BandCandidate {
  readonly top: Band;
  readonly bottom: Band;
  readonly period: number;
  readonly strength: number;
}

export function bandCandidates(map: LightMap): BandCandidate[] {
  const rows = strongest(bandsOf(lineRhythms(map, 'rows')));
  const found: BandCandidate[] = [];
  rows.forEach((top, index) => {
    for (const bottom of rows.slice(index + 1)) {
      if (!near(top.frequency, bottom.frequency, FINDER_LIMITS.sameSides) || bottom.from - top.to < FINDER_LIMITS.smallestBox) continue;
      const topThickness = top.to - top.from + 1;
      const bottomThickness = bottom.to - bottom.from + 1;
      if (Math.min(topThickness, bottomThickness) / Math.max(topThickness, bottomThickness) < BAND_LIMITS.sameThickness) continue;
      found.push({top, bottom, period: 2 / (top.frequency + bottom.frequency), strength: top.strength + bottom.strength});
    }
  });
  return found.sort((a, b) => b.strength - a.strength).slice(0, BAND_LIMITS.candidates);
}

interface Span {
  readonly from: number;
  readonly to: number;
}

export function activeSpan(map: LightMap, from: number, to: number, period: number): Span | null {
  const activity = new Float64Array(map.width);
  for (let x = 1; x < map.width; x++) {
    let sum = 0;
    for (let y = from; y <= to; y++) sum += Math.abs(map.light[y * map.width + x] - map.light[y * map.width + x - 1]);
    activity[x] = sum;
  }
  const reach = Math.max(1, Math.round(period));
  const smooth = new Float64Array(map.width);
  let running = 0;
  for (let x = 0; x < map.width + reach; x++) {
    if (x < map.width) running += activity[x];
    if (x - 2 * reach - 1 >= 0) running -= activity[x - 2 * reach - 1];
    const centre = x - reach;
    if (centre >= 0 && centre < map.width) smooth[centre] = running;
  }
  const sorted = Float64Array.from(smooth).sort();
  const level = sorted[Math.floor(sorted.length * BAND_LIMITS.activeLevel)] * BAND_LIMITS.activeShare;
  if (level <= 0) return null;
  let run: Span | null = null;
  let start = -1;
  let gap = 0;
  for (let x = 0; x <= map.width; x++) {
    const active = x < map.width && smooth[x] >= level;
    if (active) {
      if (start === -1) start = x;
      gap = 0;
    } else if (start !== -1) {
      gap++;
      if (gap > BAND_LIMITS.gapPeriods * reach || x === map.width) {
        const span = {from: start, to: x - gap};
        if (run === null || span.to - span.from > run.to - run.from) run = span;
        start = -1;
        gap = 0;
      }
    }
  }
  if (run === null) return null;
  const inside = Float64Array.from(activity.subarray(run.from, run.to + 1)).sort();
  const edge = inside[Math.floor(inside.length * BAND_LIMITS.activeLevel)] * BAND_LIMITS.edgeShare;
  let first = run.from;
  for (let x = Math.max(1, run.from - 2 * reach); x <= run.from + 2 * reach; x++) {
    if (activity[x] >= edge) {
      first = x - 1;
      break;
    }
  }
  let last = run.to;
  for (let x = Math.min(map.width - 1, run.to + 2 * reach); x >= run.to - 2 * reach; x--) {
    if (activity[x] >= edge) {
      last = x;
      break;
    }
  }
  return {from: first, to: last};
}

interface BandBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

function bandUnit(box: BandBox, look: StripLook, columns: number): number {
  return (box.right - box.left) / (columns * stripColumnLength(look) + 2 * STRIP_THICKNESS);
}

export function bandLights(map: LightMap, look: StripLook, columns: number, lines: number, box: BandBox, into: Float64Array): boolean {
  const unit = bandUnit(box, look, columns);
  const cells = sideCellsOf(look, columns);
  let at = 0;
  for (const band of ['top', 'bottom'] as const) {
    for (let line = 0; line < lines; line++) {
      for (let index = 0; index < cells.length; index += 4) {
        const from = (STRIP_THICKNESS + cells[index]) * unit;
        const to = (STRIP_THICKNESS + cells[index + 1]) * unit;
        const nearEdge = (line * STRIP_THICKNESS + cells[index + 2]) * unit;
        const farEdge = (line * STRIP_THICKNESS + cells[index + 3]) * unit;
        const [left, right, top, bottom] = band === 'top'
          ? [box.left + from, box.left + to, box.top + nearEdge, box.top + farEdge]
          : [box.right - to, box.right - from, box.bottom - farEdge, box.bottom - nearEdge];
        const x = Math.round(left);
        const y = Math.round(top);
        const endX = Math.max(x + 1, Math.round(right));
        const endY = Math.max(y + 1, Math.round(bottom));
        if (x < 0 || y < 0 || endX > map.width || endY > map.height) return false;
        into[at++] = meanLight(map, x, y, endX, endY);
      }
    }
  }
  return true;
}

function clearnessOf(map: LightMap, look: StripLook, columns: number, lines: number, box: BandBox, lights: Float64Array): number {
  return bandLights(map, look, columns, lines, box, lights) ? splitOf(lights).clearness : -1;
}

function bandsReading(map: LightMap, numbers: ItemNumbers, shape: StripShapeRead): PictureReading {
  const candidates = bandCandidates(map);
  if (candidates.length === 0) return {ok: false, code: 'no-strip'};
  let failure: Failure = {ok: false, code: 'damaged'};
  for (const candidate of candidates) {
    const topSpan = activeSpan(map, candidate.top.from, candidate.top.to, candidate.period);
    const bottomSpan = activeSpan(map, candidate.bottom.from, candidate.bottom.to, candidate.period);
    if (topSpan === null || bottomSpan === null) continue;
    const inkStart = (topSpan.from + bottomSpan.from) / 2;
    const inkEnd = (topSpan.to + bottomSpan.to) / 2 + 1;
    if (inkEnd - inkStart < FINDER_LIMITS.smallestBox) continue;
    for (const look of STRIP_LOOKS) {
      const pitch = candidate.period / stripLineRhythm(look);
      const unit = pitch / stripColumnLength(look);
      const start = Math.round(inkStart - BAND_LIMITS.cornerInset * unit);
      const end = Math.round(inkEnd + BAND_LIMITS.cornerInset * unit);
      const thickness = (candidate.top.to - candidate.top.from + candidate.bottom.to - candidate.bottom.from + 2) / 2;
      const guess = Math.round(thickness / (STRIP_THICKNESS * unit));
      const lineChoices = [guess, guess + 1, guess - 1].filter(lines => lines >= STRIP_BAND_LINES.fewest && lines <= STRIP_BAND_LINES.most);
      const reach = Math.max(2, Math.round(pitch / 2));
      for (const lines of lineChoices) {
        const fits: {columns: number; box: BandBox; clearness: number}[] = [];
        const estimate = (end - start - 2 * STRIP_THICKNESS * unit) / pitch;
        for (let columns = Math.max(1, Math.round(estimate) - BAND_LIMITS.columnReach); columns <= Math.round(estimate) + BAND_LIMITS.columnReach; columns++) {
          const lights = new Float64Array((sideCellsOf(look, columns).length / 4) * lines * 2);
          const length = columns * pitch + 2 * STRIP_THICKNESS * unit;
          let best = {columns, box: {left: start, right: start + length, top: candidate.top.from, bottom: candidate.bottom.to + 1}, clearness: -1};
          for (let left = start - reach; left <= start + reach; left++) {
            const box = {...best.box, left, right: left + length};
            const clearness = clearnessOf(map, look, columns, lines, box, lights);
            if (clearness > best.clearness) best = {columns, box, clearness};
          }
          const reachDown = Math.max(1, Math.round(2 * unit));
          const found = best.box;
          for (let right = Math.round(found.right) - 2; right <= Math.round(found.right) + 2; right++) {
            for (let top = candidate.top.from - reachDown; top <= candidate.top.from + reachDown; top++) {
              for (let bottom = candidate.bottom.to + 1 - reachDown; bottom <= candidate.bottom.to + 1 + reachDown; bottom++) {
                const box = {left: found.left, right, top, bottom};
                const clearness = clearnessOf(map, look, columns, lines, box, lights);
                if (clearness > best.clearness) best = {columns, box, clearness};
              }
            }
          }
          if (best.clearness >= FINDER_LIMITS.clearSplit) fits.push(best);
        }
        const clearest = Math.max(0, ...fits.map(fit => fit.clearness));
        const offSpan = (fit: {box: BandBox}): number => Math.abs(fit.box.left - start) + Math.abs(fit.box.right - end);
        const ranked = fits
          .filter(fit => fit.clearness >= clearest * BAND_LIMITS.closeClearness)
          .sort((first, second) => offSpan(first) - offSpan(second));
        for (const fit of ranked.slice(0, BAND_LIMITS.fitsTried)) {
          const {columns} = fit;
          const lights = new Float64Array((sideCellsOf(look, columns).length / 4) * lines * 2);
          const step = bandUnit(fit.box, look, columns) * stripColumnLength(look);
          for (const shift of SHIFTS) {
            const box = {...fit.box, left: fit.box.left + shift * step, right: fit.box.right + shift * step};
            if (!bandLights(map, look, columns, lines, box, lights)) continue;
            const {middle} = splitOf(lights);
            for (const inkIsBright of [true, false]) {
              const read = readStrip(Array.from(lights, light => (light > middle === inkIsBright ? 1 : 0)), numbers);
              if (read.ok) {
                const found = bandUnit(box, look, columns);
                const inner = {left: box.left, right: box.right, top: box.top + lines * STRIP_THICKNESS * found, bottom: box.bottom - lines * STRIP_THICKNESS * found};
                return {ok: true, list: read.list, look, shape, box, inner, columns: {across: columns, down: 0}};
              }
              if (read.code === 'version') failure = read;
              else if (read.code === 'malformed' && failure.code === 'damaged') failure = {ok: false, code: 'malformed'};
            }
          }
        }
      }
    }
  }
  return failure;
}

function turnedBack(box: PictureBox, width: number): PictureBox {
  return {left: width - box.bottom, right: width - box.top, top: box.left, bottom: box.right};
}

export function readStripInPicture(picture: StripPicture, numbers: ItemNumbers = NO_ITEM_NUMBERS): PictureReading {
  if (!pictureFits(picture)) return {ok: false, code: 'picture-size'};
  const map = lightMapOf(picture);
  const ring = ringReading(map, numbers);
  if (ring.ok) return ring;
  const upright = bandsReading(map, numbers, 'bands');
  if (upright.ok) return upright;
  const sideways = bandsReading(turnedLightMap(map), numbers, 'sideways bands');
  if (sideways.ok) return {...sideways, box: turnedBack(sideways.box, map.width), inner: turnedBack(sideways.inner, map.width)};
  const failures = [ring, upright, sideways] as Failure[];
  return failures.find(failure => failure.code === 'version')
    ?? failures.find(failure => failure.code === 'malformed')
    ?? failures.find(failure => failure.code === 'damaged')
    ?? {ok: false, code: 'no-strip'};
}
