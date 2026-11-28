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

const SIDES: readonly StripSide[] = ['top', 'right', 'bottom', 'left'];

interface LocalBox {
  readonly from: number;
  readonly to: number;
  readonly near: number;
  readonly far: number;
}

function sideCells(look: StripLook, length: number): LocalBox[] {
  const shape = SHAPES[look];
  const columns = Math.floor(length / shape.along);
  const pitch = length / columns;
  const depth = STRIP_THICKNESS / shape.rows;
  const cells: LocalBox[] = [];
  for (let column = 0; column < columns; column++) {
    const rows = shape.zigzag ? [column % shape.rows] : Array.from({length: shape.rows}, (_, row) => row);
    for (const row of rows) {
      cells.push({from: column * pitch, to: (column + 1) * pitch, near: row * depth, far: (row + 1) * depth});
    }
  }
  return cells;
}

function placed(side: StripSide, box: LocalBox, width: number, height: number): StripCellPlace {
  const outerWidth = width + 2 * STRIP_THICKNESS;
  const outerHeight = height + 2 * STRIP_THICKNESS;
  const along = box.to - box.from;
  const across = box.far - box.near;
  if (side === 'top') return {side, x: STRIP_THICKNESS + box.from, y: box.near, width: along, height: across};
  if (side === 'right') return {side, x: outerWidth - box.far, y: STRIP_THICKNESS + box.from, width: across, height: along};
  if (side === 'bottom') return {side, x: STRIP_THICKNESS + width - box.to, y: outerHeight - box.far, width: along, height: across};
  return {side, x: box.near, y: STRIP_THICKNESS + height - box.to, width: across, height: along};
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
    cells: SIDES.flatMap(side => sideCells(look, side === 'top' || side === 'bottom' ? width : height).map(box => placed(side, box, width, height))),
  };
}

export function stripCellCount(look: StripLook, width: number, height: number): number {
  const shape = SHAPES[look];
  const perColumn = shape.zigzag ? 1 : shape.rows;
  return 2 * perColumn * (Math.max(0, Math.floor(width / shape.along)) + Math.max(0, Math.floor(height / shape.along)));
}
