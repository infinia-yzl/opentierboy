import type {StripTiles} from '@/lib/strip';

const QUARTERS = 4;

const quarters = (value: number): number => Math.max(0, Math.round(value * QUARTERS));

function stride(boxes: readonly DOMRect[], along: 'x' | 'y', size: number): number {
  const starts = [...new Set(boxes.map(box => Math.round(along === 'x' ? box.left : box.top)))].sort((a, b) => a - b);
  return starts.length > 1 ? starts[1] - starts[0] : size;
}

export function measureStripTiles(content: Element, rankedRows: number): StripTiles | undefined {
  const origin = content.getBoundingClientRect();
  if (origin.width <= 0 || rankedRows === 0) return undefined;
  const rows = Array.from(content.querySelectorAll('[data-tier-row]')).slice(0, rankedRows);
  const boxesOf = (row: Element) => Array.from(row.querySelectorAll('[data-strip-tile]'));
  const rowBoxes = rows.map(row => boxesOf(row).map(tile => tile.getBoundingClientRect()));
  const firstRow = rowBoxes.findIndex(boxes => boxes.length > 0);
  if (firstRow === -1) return undefined;
  const firstTile = boxesOf(rows[firstRow])[0];
  const first = rowBoxes[firstRow][0];
  const picture = (firstTile.querySelector('img') ?? firstTile).getBoundingClientRect();
  const inset = first.top - rows[firstRow].getBoundingClientRect().top;
  const lineOf = (boxes: readonly DOMRect[]) => boxes.filter(box => Math.abs(box.top - boxes[0].top) < 1);
  const widest = rowBoxes.reduce((best, boxes) => (boxes.length > 0 && lineOf(boxes).length > lineOf(best).length ? boxes : best), rowBoxes[firstRow]);
  const tallest = rowBoxes.find(boxes => boxes.length > lineOf(boxes).length) ?? rowBoxes[firstRow];
  return {
    width: quarters(origin.width),
    perLine: lineOf(widest).length,
    itemsLeft: quarters(first.left - origin.left),
    tileWidth: quarters(stride(lineOf(widest), 'x', first.width)),
    tileHeight: quarters(stride(tallest, 'y', first.height)),
    picture: {x: quarters(picture.left - first.left), y: quarters(picture.top - first.top), width: quarters(picture.width), height: quarters(picture.height)},
    rows: Array.from({length: rankedRows}, (_, index) => (
      rows[index] ? {top: quarters(rows[index].getBoundingClientRect().top - origin.top + inset), shown: rowBoxes[index].length} : {top: 0, shown: 0}
    )),
  };
}

export const sameStripTiles = (a: StripTiles | undefined, b: StripTiles | undefined): boolean => JSON.stringify(a) === JSON.stringify(b);
