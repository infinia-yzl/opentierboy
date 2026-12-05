import type {StripTiles} from '@/lib/strip';

const whole = (value: number): number => Math.max(0, Math.round(value));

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
  const captionTops = rows.flatMap(row => boxesOf(row).flatMap(tile => {
    const caption = tile.querySelector('[data-strip-caption]');
    return caption ? [caption.getBoundingClientRect().top - tile.getBoundingClientRect().top] : [];
  }));
  const pictureBottom = Math.min(picture.bottom - first.top, ...captionTops);
  const inset = first.top - rows[firstRow].getBoundingClientRect().top;
  const lineOf = (boxes: readonly DOMRect[]) => boxes.filter(box => Math.abs(box.top - boxes[0].top) < 1);
  const widest = rowBoxes.reduce((best, boxes) => (boxes.length > 0 && lineOf(boxes).length > lineOf(best).length ? boxes : best), rowBoxes[firstRow]);
  const tallest = rowBoxes.find(boxes => boxes.length > lineOf(boxes).length) ?? rowBoxes[firstRow];
  const across = stride(lineOf(widest), 'x', first.width);
  const area = firstTile.closest('[data-strip-tiles]')?.getBoundingClientRect();
  const room = area && across > 0 ? Math.floor((area.right - first.left - first.width + 0.5) / across) + 1 : 0;
  return {
    width: whole(origin.width),
    perLine: Math.max(lineOf(widest).length, room),
    itemsLeft: whole(first.left - origin.left),
    tileWidth: whole(across),
    tileHeight: whole(stride(tallest, 'y', first.height)),
    picture: {x: whole(picture.left - first.left), y: whole(picture.top - first.top), width: whole(picture.width), height: whole(pictureBottom - (picture.top - first.top))},
    rows: Array.from({length: rankedRows}, (_, index) => (
      rows[index] ? {top: whole(rows[index].getBoundingClientRect().top - origin.top + inset), shown: rowBoxes[index].length} : {top: 0, shown: 0}
    )),
  };
}

export const sameStripTiles = (a: StripTiles | undefined, b: StripTiles | undefined): boolean => JSON.stringify(a) === JSON.stringify(b);
