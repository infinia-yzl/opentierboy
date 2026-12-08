export const PHONE_TILES = Object.freeze({
  largest: 52,
  smallest: 32,
  gap: 2,
  rowPadding: 12,
  rowBorder: 1,
  label: 52,
  rowLeast: 64,
  smallRowLeast: 44,
  smallTile: 40,
  callRoom: 112,
});

export interface PhoneFit {
  readonly size: number;
  readonly lineCap: number;
  readonly perLine: number;
  readonly height: number;
  readonly call: boolean;
}

export function tilesPerLine(width: number, size: number): number {
  return Math.max(1, Math.floor((width - PHONE_TILES.label + PHONE_TILES.gap) / (size + PHONE_TILES.gap)));
}

export function rowHeight(lines: number, size: number): number {
  const least = size <= PHONE_TILES.smallTile ? PHONE_TILES.smallRowLeast : PHONE_TILES.rowLeast;
  return Math.max(least, lines * size + (lines - 1) * PHONE_TILES.gap + PHONE_TILES.rowPadding) + PHONE_TILES.rowBorder;
}

function linesOf(count: number, perLine: number, lineCap: number): number {
  return Math.min(lineCap, Math.max(1, Math.ceil(count / perLine)));
}

export function listHeight(counts: readonly number[], width: number, size: number, lineCap = Infinity): number {
  const perLine = tilesPerLine(width, size);
  return counts.reduce((sum, count) => sum + rowHeight(linesOf(count, perLine, lineCap), size), 0);
}

export function rankingFit(counts: readonly number[], width: number): PhoneFit {
  const size = PHONE_TILES.largest;
  return {size, lineCap: 1, perLine: tilesPerLine(width, size), height: listHeight(counts, width, size, 1), call: false};
}

export function finishedFit(counts: readonly number[], width: number, room: number): PhoneFit {
  const fit = (size: number, lineCap: number, call: boolean): PhoneFit => ({size, lineCap, perLine: tilesPerLine(width, size), height: listHeight(counts, width, size, lineCap), call});
  if (room - listHeight(counts, width, PHONE_TILES.largest) >= PHONE_TILES.callRoom) return fit(PHONE_TILES.largest, Infinity, true);
  for (let size = PHONE_TILES.largest; size >= PHONE_TILES.smallest; size--) {
    if (listHeight(counts, width, size) <= room) return fit(size, Infinity, false);
  }
  let lineCap = 1;
  while (listHeight(counts, width, PHONE_TILES.smallest, lineCap + 1) <= room && lineCap < Math.max(1, ...counts)) lineCap++;
  return fit(PHONE_TILES.smallest, lineCap, false);
}

export function shownCount(count: number, fit: PhoneFit): number {
  const room = fit.lineCap * fit.perLine;
  return count > room ? room - 1 : count;
}

export function callScale(spare: number): number {
  return Math.min(1, Math.max(0, (spare - PHONE_TILES.callRoom) / 168));
}

export const COLLAPSED_ROW = 37;

export function openRowFit(count: number, width: number, room: number): PhoneFit & {scroll: boolean} {
  for (let size = PHONE_TILES.largest; size >= PHONE_TILES.smallest; size--) {
    const perLine = tilesPerLine(width, size);
    const height = rowHeight(Math.max(1, Math.ceil(count / perLine)), size);
    if (height <= room) return {size, lineCap: Infinity, perLine, height, call: false, scroll: false};
  }
  const size = PHONE_TILES.smallest;
  return {size, lineCap: Infinity, perLine: tilesPerLine(width, size), height: Math.max(rowHeight(1, size), room), call: false, scroll: true};
}
