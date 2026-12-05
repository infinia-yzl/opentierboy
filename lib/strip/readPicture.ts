import type {ReadList} from './format';
import {type ItemNumbers, NO_ITEM_NUMBERS} from './itemNumbers';
import {type StripLook, type StripSide, STRIP_LOOKS, STRIP_SIDES, STRIP_THICKNESS, stripColumnLength, stripLineRhythm, stripSideCells} from './layout';
import {type LightMap, type StripPicture, lightMapOf, meanLight, pictureFits} from './picture';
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

export type PictureReading =
  | {readonly ok: true; readonly list: ReadList; readonly look: StripLook; readonly box: PictureBox; readonly columns: {readonly across: number; readonly down: number}}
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
    if (reading.ok) return {ok: true, list: reading.list, look, box, columns: {across, down}};
    if (reading.code === 'version') failure = reading;
    else if (reading.code === 'malformed' && failure.code === 'damaged') failure = {ok: false, code: 'malformed'};
  }
  return failure;
}

const SHIFTS = [0, -1, 1];

export function readStripInPicture(picture: StripPicture, numbers: ItemNumbers = NO_ITEM_NUMBERS): PictureReading {
  if (!pictureFits(picture)) return {ok: false, code: 'picture-size'};
  const map = lightMapOf(picture);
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
