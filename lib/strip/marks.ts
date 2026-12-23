import {
  type StripLocalBox,
  type StripLook,
  type StripPoint,
  STRIP_BANDS,
  STRIP_SIDES,
  STRIP_THICKNESS,
  stripBandLength,
  stripBandLayout,
  stripBandPoint,
  stripPoint,
  stripSideCells,
  stripSideLength,
} from './layout';

export type StripPart = 'corner' | 'zero' | 'one';

export type StripPaint = 'fill' | 'stroke';

export interface StripShape {
  readonly part: StripPart;
  readonly d: string;
  readonly paint: StripPaint;
  readonly strokeWidth?: number;
}

export interface StripDrawing {
  readonly width: number;
  readonly height: number;
  readonly corners: StripShape;
  readonly marks: readonly StripShape[];
}

const SPARKLE_RADIUS = 3;
const SPARKLE_WAIST = 0.36;
const FAINT_STAR_RADIUS = 0.85;
const LARGE_DOT_RADIUS = 2.7;
const SMALL_DOT_RADIUS = 1.1;
const STROKE_WIDTH = 1.9;
const STROKE_SLANT = 2.6;
const STROKE_START = 0.5;
const LONG_STROKE = 11;
const SHORT_STROKE = 4.5;
const CORNER_RADIUS = 5.2;

const rounded = (value: number): number => Math.round(value * 100) / 100;

const at = (point: StripPoint): string => `${rounded(point.x)} ${rounded(point.y)}`;

function sparkle(centre: StripPoint, radius: number): string {
  const points = Array.from({length: 8}, (_, index) => {
    const reach = index % 2 === 0 ? radius : radius * SPARKLE_WAIST;
    const angle = (index * Math.PI) / 4;
    return {x: centre.x + reach * Math.sin(angle), y: centre.y - reach * Math.cos(angle)};
  });
  return `M${points.map(at).join('L')}Z`;
}

function dot(centre: StripPoint, radius: number): string {
  const r = rounded(radius);
  return `M${at({x: centre.x - radius, y: centre.y})}a${r} ${r} 0 1 0 ${rounded(radius * 2)} 0a${r} ${r} 0 1 0 ${rounded(-radius * 2)} 0Z`;
}

interface MarkPaths {
  readonly ones: string[];
  readonly zeros: string[];
}

function marksAlong(look: StripLook, cells: readonly StripLocalBox[], point: (along: number, across: number) => StripPoint, valueAt: (index: number) => number, first: number, paths: MarkPaths): number {
  cells.forEach((cell, index) => {
    const one = valueAt(first + index) === 1;
    const middle = (cell.from + cell.to) / 2;
    if (look === 'speed') {
      const length = one ? LONG_STROKE : SHORT_STROKE;
      const start = point(middle + (STROKE_SLANT * length) / STRIP_THICKNESS - STROKE_SLANT / 2, STROKE_START);
      const end = point(middle - STROKE_SLANT / 2, STROKE_START + length);
      (one ? paths.ones : paths.zeros).push(`M${at(start)}L${at(end)}`);
      return;
    }
    const centre = point(middle, (cell.near + cell.far) / 2);
    if (look === 'starry') (one ? paths.ones : paths.zeros).push(one ? sparkle(centre, SPARKLE_RADIUS) : dot(centre, FAINT_STAR_RADIUS));
    else (one ? paths.ones : paths.zeros).push(dot(centre, one ? LARGE_DOT_RADIUS : SMALL_DOT_RADIUS));
  });
  return first + cells.length;
}

const markOf = (look: StripLook) => (part: StripPart, d: string): StripShape => (look === 'speed' ? {part, d, paint: 'stroke', strokeWidth: STROKE_WIDTH} : {part, d, paint: 'fill'});

const valueOf = (cells: ArrayLike<number>) => (index: number): number => (cells[index] === 1 ? 1 : 0);

export function stripDrawing(look: StripLook, width: number, height: number, cells: ArrayLike<number>): StripDrawing {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) throw new RangeError('The size of the list must be 0 or more.');
  const outerWidth = width + 2 * STRIP_THICKNESS;
  const outerHeight = height + 2 * STRIP_THICKNESS;
  const paths: MarkPaths = {ones: [], zeros: []};
  let next = 0;
  for (const side of STRIP_SIDES) {
    next = marksAlong(look, stripSideCells(look, stripSideLength(side, width, height)), (along, across) => stripPoint(side, along, across, width, height), valueOf(cells), next, paths);
  }

  const half = STRIP_THICKNESS / 2;
  const corners = [
    {x: half, y: half},
    {x: outerWidth - half, y: half},
    {x: outerWidth - half, y: outerHeight - half},
    {x: half, y: outerHeight - half},
  ];
  const mark = markOf(look);
  return {
    width: outerWidth,
    height: outerHeight,
    corners: {part: 'corner', d: corners.map(corner => sparkle(corner, CORNER_RADIUS)).join(''), paint: 'fill'},
    marks: [mark('zero', paths.zeros.join('')), mark('one', paths.ones.join(''))].filter(shape => shape.d !== ''),
  };
}

export function stripBandDrawing(look: StripLook, width: number, height: number, lines: number, cells: ArrayLike<number>): StripDrawing {
  const layout = stripBandLayout(look, width, height, lines);
  const paths: MarkPaths = {ones: [], zeros: []};
  const along = stripSideCells(look, stripBandLength(width));
  let next = 0;
  for (const band of STRIP_BANDS) {
    for (let line = 0; line < lines; line++) {
      next = marksAlong(look, along, (distance, across) => stripBandPoint(band, line, distance, across, width, height, lines), valueOf(cells), next, paths);
    }
  }
  const half = STRIP_THICKNESS / 2;
  const mark = markOf(look);
  return {
    width: layout.width,
    height: layout.height,
    corners: {part: 'corner', d: layout.corners.map(corner => sparkle({x: corner.x + half, y: corner.y + half}, CORNER_RADIUS)).join(''), paint: 'fill'},
    marks: [mark('zero', paths.zeros.join('')), mark('one', paths.ones.join(''))].filter(shape => shape.d !== ''),
  };
}
