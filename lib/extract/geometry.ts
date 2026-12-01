export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Box extends Point, Size {}

export interface ScoredBox extends Box {
  readonly score: number;
}

export const clamp = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), high);

export function scaleBox(box: Box, factor: number): Box {
  return {x: box.x * factor, y: box.y * factor, width: box.width * factor, height: box.height * factor};
}

export function overlapShare(a: Box, b: Box): number {
  const across = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const down = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return (across * down) / Math.min(a.width * a.height, b.width * b.height);
}

export function readingOrder<T extends Box>(boxes: readonly T[]): T[] {
  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: T[][] = [];
  for (const box of sorted) {
    const row = rows[rows.length - 1];
    const centre = box.y + box.height / 2;
    if (row && centre < row[0].y + row[0].height && centre > row[0].y) row.push(box);
    else rows.push([box]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
}
