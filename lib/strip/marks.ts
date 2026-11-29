import {
  type StripLook,
  type StripPoint,
  type StripSide,
  STRIP_SIDES,
  STRIP_THICKNESS,
  stripPoint,
  stripSideCells,
  stripSideLength,
} from './layout';

export interface StripColours {
  readonly band: string;
  readonly one: string;
  readonly zero: string;
}

export const STRIP_COLOURS: Readonly<Record<StripLook, StripColours>> = Object.freeze({
  starry: {band: '#152f63', one: '#ffffff', zero: '#8bb5ee'},
  screentone: {band: '#fafaf9', one: '#111114', zero: '#111114'},
  speed: {band: '#fafaf9', one: '#111114', zero: '#111114'},
});

export interface StripShape {
  readonly d: string;
  readonly fill?: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
}

export interface StripDrawing {
  readonly width: number;
  readonly height: number;
  readonly band: StripShape;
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

function sideMarks(look: StripLook, side: StripSide, width: number, height: number, valueAt: (index: number) => number, first: number, paths: MarkPaths): number {
  const cells = stripSideCells(look, stripSideLength(side, width, height));
  cells.forEach((cell, index) => {
    const one = valueAt(first + index) === 1;
    const middle = (cell.from + cell.to) / 2;
    const point = (along: number, across: number): StripPoint => stripPoint(side, along, across, width, height);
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

export function stripDrawing(look: StripLook, width: number, height: number, cells: ArrayLike<number>): StripDrawing {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) throw new RangeError('The size of the list must be 0 or more.');
  const colours = STRIP_COLOURS[look];
  const outerWidth = width + 2 * STRIP_THICKNESS;
  const outerHeight = height + 2 * STRIP_THICKNESS;
  const paths: MarkPaths = {ones: [], zeros: []};
  let next = 0;
  for (const side of STRIP_SIDES) next = sideMarks(look, side, width, height, index => (cells[index] === 1 ? 1 : 0), next, paths);

  const half = STRIP_THICKNESS / 2;
  const corners = [
    {x: half, y: half},
    {x: outerWidth - half, y: half},
    {x: outerWidth - half, y: outerHeight - half},
    {x: half, y: outerHeight - half},
  ];
  const inner = `M${rounded(STRIP_THICKNESS)} ${rounded(STRIP_THICKNESS)}v${rounded(height)}h${rounded(width)}v${rounded(-height)}Z`;
  const stroked = look === 'speed';
  const shape = (d: string, colour: string): StripShape => (stroked ? {d, stroke: colour, strokeWidth: STROKE_WIDTH} : {d, fill: colour});
  return {
    width: outerWidth,
    height: outerHeight,
    band: {d: `M0 0h${rounded(outerWidth)}v${rounded(outerHeight)}h${rounded(-outerWidth)}Z${inner}`, fill: colours.band},
    corners: {d: corners.map(corner => sparkle(corner, CORNER_RADIUS)).join(''), fill: colours.one},
    marks: [shape(paths.zeros.join(''), colours.zero), shape(paths.ones.join(''), colours.one)].filter(mark => mark.d !== ''),
  };
}
