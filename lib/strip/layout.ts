export const STRIP_THICKNESS = 12;

export const STRIP_LOOKS = ['starry', 'screentone', 'speed'] as const;

export type StripLook = (typeof STRIP_LOOKS)[number];

export type StripSide = 'top' | 'right' | 'bottom' | 'left';

export interface StripBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface StripCellPlace extends StripBox {
  readonly side: StripSide;
}

export interface StripLayout {
  readonly width: number;
  readonly height: number;
  readonly corners: readonly StripBox[];
  readonly cells: readonly StripCellPlace[];
}

interface LookShape {
  readonly along: number;
  readonly rows: number;
  readonly zigzag: boolean;
}

const SHAPES: Readonly<Record<StripLook, LookShape>> = Object.freeze({
  starry: {along: 4, rows: 2, zigzag: true},
  screentone: {along: 6, rows: 2, zigzag: false},
  speed: {along: 4, rows: 1, zigzag: false},
});

export interface StripLocalBox {
  readonly from: number;
  readonly to: number;
  readonly near: number;
  readonly far: number;
}

export interface StripPoint {
  readonly x: number;
  readonly y: number;
}

export const STRIP_SIDES: readonly StripSide[] = ['top', 'right', 'bottom', 'left'];

export function stripSideLength(side: StripSide, width: number, height: number): number {
  return side === 'top' || side === 'bottom' ? width : height;
}

export function stripPoint(side: StripSide, along: number, across: number, width: number, height: number): StripPoint {
  const outerWidth = width + 2 * STRIP_THICKNESS;
  const outerHeight = height + 2 * STRIP_THICKNESS;
  if (side === 'top') return {x: STRIP_THICKNESS + along, y: across};
  if (side === 'right') return {x: outerWidth - across, y: STRIP_THICKNESS + along};
  if (side === 'bottom') return {x: STRIP_THICKNESS + width - along, y: outerHeight - across};
  return {x: across, y: STRIP_THICKNESS + height - along};
}

export function stripColumnLength(look: StripLook): number {
  return SHAPES[look].along;
}

export function stripLineRhythm(look: StripLook): number {
  return SHAPES[look].zigzag ? SHAPES[look].rows : 1;
}

export function stripSideCells(look: StripLook, length: number): StripLocalBox[] {
  const shape = SHAPES[look];
  const columns = Math.floor(length / shape.along);
  const pitch = length / columns;
  const depth = STRIP_THICKNESS / shape.rows;
  const cells: StripLocalBox[] = [];
  for (let column = 0; column < columns; column++) {
    const rows = shape.zigzag ? [column % shape.rows] : Array.from({length: shape.rows}, (_, row) => row);
    for (const row of rows) {
      cells.push({from: column * pitch, to: (column + 1) * pitch, near: row * depth, far: (row + 1) * depth});
    }
  }
  return cells;
}

function placed(side: StripSide, box: StripLocalBox, width: number, height: number): StripCellPlace {
  const first = stripPoint(side, box.from, box.near, width, height);
  const second = stripPoint(side, box.to, box.far, width, height);
  return {side, x: Math.min(first.x, second.x), y: Math.min(first.y, second.y), width: Math.abs(second.x - first.x), height: Math.abs(second.y - first.y)};
}

export function stripLayout(look: StripLook, width: number, height: number): StripLayout {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) throw new RangeError('The size of the list must be 0 or more.');
  const outerWidth = width + 2 * STRIP_THICKNESS;
  const outerHeight = height + 2 * STRIP_THICKNESS;
  const corner = (x: number, y: number): StripBox => ({x, y, width: STRIP_THICKNESS, height: STRIP_THICKNESS});
  return {
    width: outerWidth,
    height: outerHeight,
    corners: [corner(0, 0), corner(outerWidth - STRIP_THICKNESS, 0), corner(outerWidth - STRIP_THICKNESS, outerHeight - STRIP_THICKNESS), corner(0, outerHeight - STRIP_THICKNESS)],
    cells: STRIP_SIDES.flatMap(side => stripSideCells(look, stripSideLength(side, width, height)).map(box => placed(side, box, width, height))),
  };
}

export function stripCellCount(look: StripLook, width: number, height: number): number {
  const shape = SHAPES[look];
  const perColumn = shape.zigzag ? 1 : shape.rows;
  return 2 * perColumn * (Math.max(0, Math.floor(width / shape.along)) + Math.max(0, Math.floor(height / shape.along)));
}

export const STRIP_BAND_LINES = Object.freeze({fewest: 1, most: 3});

export type StripBand = 'top' | 'bottom';

export interface StripBandPlace extends StripBox {
  readonly band: StripBand;
  readonly line: number;
}

export interface StripBandLayout {
  readonly width: number;
  readonly height: number;
  readonly corners: readonly StripBox[];
  readonly cells: readonly StripBandPlace[];
}

function checkedBands(width: number, height: number, lines: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) throw new RangeError('The size of the list must be 0 or more.');
  if (!Number.isInteger(lines) || lines < STRIP_BAND_LINES.fewest || lines > STRIP_BAND_LINES.most) throw new RangeError('A band has 1 to 3 lines.');
}

export function stripBandLength(width: number): number {
  return Math.max(0, width - 2 * STRIP_THICKNESS);
}

export function stripBandPoint(band: StripBand, line: number, along: number, across: number, width: number, height: number, lines: number): StripPoint {
  const outerHeight = height + 2 * lines * STRIP_THICKNESS;
  if (band === 'top') return {x: STRIP_THICKNESS + along, y: line * STRIP_THICKNESS + across};
  return {x: STRIP_THICKNESS + stripBandLength(width) - along, y: outerHeight - line * STRIP_THICKNESS - across};
}

export const STRIP_BANDS: readonly StripBand[] = ['top', 'bottom'];

export function stripBandLayout(look: StripLook, width: number, height: number, lines: number): StripBandLayout {
  checkedBands(width, height, lines);
  const outerHeight = height + 2 * lines * STRIP_THICKNESS;
  const length = stripBandLength(width);
  const cells: StripBandPlace[] = [];
  const corners: StripBox[] = [];
  for (const band of STRIP_BANDS) {
    for (let line = 0; line < lines; line++) {
      const y = band === 'top' ? line * STRIP_THICKNESS : outerHeight - (line + 1) * STRIP_THICKNESS;
      corners.push({x: 0, y, width: STRIP_THICKNESS, height: STRIP_THICKNESS}, {x: width - STRIP_THICKNESS, y, width: STRIP_THICKNESS, height: STRIP_THICKNESS});
      for (const box of stripSideCells(look, length)) {
        const first = stripBandPoint(band, line, box.from, box.near, width, height, lines);
        const second = stripBandPoint(band, line, box.to, box.far, width, height, lines);
        cells.push({band, line, x: Math.min(first.x, second.x), y: Math.min(first.y, second.y), width: Math.abs(second.x - first.x), height: Math.abs(second.y - first.y)});
      }
    }
  }
  return {width, height: outerHeight, corners, cells};
}

export function stripBandCellCount(look: StripLook, width: number, lines: number): number {
  const shape = SHAPES[look];
  const perColumn = shape.zigzag ? 1 : shape.rows;
  return 2 * lines * perColumn * Math.max(0, Math.floor(stripBandLength(width) / shape.along));
}
