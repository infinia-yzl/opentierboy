import {CARD_INK, ITEM_NUMBERS, stripListOf} from '@/components/magicBorderList';
import {measureStripTiles} from '@/components/stripTiles';
import {type StripLook, type StripTemplate, type StripTiles, STRIP_THICKNESS, stripCellCount, stripDrawing, writeStrip} from '@/lib/strip';
import type Tier from '@/models/Tier';

export interface CardRowsBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly tiles?: StripTiles;
}

export function rowsBoxOf(card: Element, rankedRows: number): CardRowsBox | null {
  const rows = card.querySelector('[data-list-card-rows]');
  if (!rows) return null;
  const outer = card.getBoundingClientRect();
  const inner = rows.getBoundingClientRect();
  if (inner.width <= 0 || inner.height <= 0) return null;
  const tiles = measureStripTiles(rows, rankedRows);
  return {x: inner.x - outer.x, y: inner.y - outer.y, width: inner.width, height: inner.height, ...(tiles ? {tiles} : {})};
}

export function drawStripOnCanvas(canvas: HTMLCanvasElement, scale: number, look: StripLook, rows: CardRowsBox, title: string, tiers: readonly Tier[], template?: StripTemplate, withUnranked = false): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const cells = writeStrip(stripListOf(title, tiers, rows.tiles, template, withUnranked), stripCellCount(look, rows.width, rows.height), ITEM_NUMBERS);
  const drawing = stripDrawing(look, rows.width, rows.height, cells.ok ? cells.cells : []);
  const ink = CARD_INK[look];
  context.save();
  context.setTransform(scale, 0, 0, scale, (rows.x - STRIP_THICKNESS) * scale, (rows.y - STRIP_THICKNESS) * scale);
  for (const shape of [...drawing.marks, drawing.corners]) {
    const colour = shape.part === 'zero' ? ink.zero : ink.one;
    const path = new Path2D(shape.d);
    if (shape.paint === 'stroke') {
      context.strokeStyle = colour;
      context.lineWidth = shape.strokeWidth ?? 1;
      context.stroke(path);
    } else {
      context.fillStyle = colour;
      context.fill(path);
    }
  }
  context.restore();
}
