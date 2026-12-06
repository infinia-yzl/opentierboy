import type {ReadList} from './format';
import {STRIP_THICKNESS} from './layout';
import type {PictureBox} from './readPicture';

export interface TileBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function tileBoxes(list: ReadList, box: PictureBox): (TileBox | null)[][] | null {
  const {tiles} = list;
  if (!tiles || tiles.width === 0 || box.right <= box.left) return null;
  const scale = (box.right - box.left) / (tiles.width + 2 * STRIP_THICKNESS);
  const left = box.left + STRIP_THICKNESS * scale;
  const top = box.top + STRIP_THICKNESS * scale;
  const pixels = (css: number): number => css * scale;
  const {picture, perLine} = tiles;
  const measured = tiles.rows.length > list.rows.length ? [...list.rows, {items: list.unranked}] : list.rows;
  return measured.map((row, rowIndex) => row.items.map((_, index) => {
    if (index >= tiles.rows[rowIndex].shown) return null;
    const column = index % perLine;
    const line = Math.floor(index / perLine);
    return {
      left: left + pixels(tiles.itemsLeft + column * tiles.tileWidth + picture.x),
      top: top + pixels(tiles.rows[rowIndex].top + line * tiles.tileHeight + picture.y),
      width: pixels(picture.width),
      height: pixels(picture.height),
    };
  }));
}
