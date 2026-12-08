import {describe, expect, it} from 'vitest';
import {PHONE_TILES, callScale, finishedFit, listHeight, openRowFit, rankingFit, rowHeight, shownCount, tilesPerLine} from '@/lib/phone/fit';

const WIDTH = 390;

describe('tilesPerLine', () => {
  it.each([[52, 6], [46, 7], [32, 10]])('returns %i px tiles as %i per line when the rows are 390 px wide', (size, count) => {
    expect(tilesPerLine(WIDTH, size)).toBe(count);
  });
});

describe('rowHeight', () => {
  it('returns 65 px when a row has one line of 52 px tiles', () => {
    expect(rowHeight(1, 52)).toBe(65);
  });

  it('returns 119 px when a row has two lines of 52 px tiles', () => {
    expect(rowHeight(2, 52)).toBe(119);
  });

  it('returns 45 px when a row has one line of 32 px tiles', () => {
    expect(rowHeight(1, 32)).toBe(45);
  });
});

describe('finishedFit', () => {
  it('returns 52 px tiles with room for the call to action when the short list leaves 112 px or more', () => {
    expect(finishedFit([6, 3, 3, 2, 0], WIDTH, 631)).toMatchObject({size: 52, call: true});
  });

  it('returns smaller tiles that fit every item when 64 items do not fit at 52 px', () => {
    const fit = finishedFit([12, 16, 17, 14, 5], WIDTH, 631);
    expect(fit.call).toBe(false);
    expect(fit.size).toBeLessThan(52);
    expect(fit.size).toBeGreaterThanOrEqual(PHONE_TILES.smallest);
    expect(fit.lineCap).toBe(Infinity);
    expect(fit.height).toBeLessThanOrEqual(631);
    expect(listHeight([12, 16, 17, 14, 5], WIDTH, fit.size + 1)).toBeGreaterThan(631);
  });

  it('returns 32 px tiles and a line cap that fits the room when 222 items do not fit even at 32 px', () => {
    const fit = finishedFit([52, 50, 49, 42, 29], WIDTH, 631);
    expect(fit).toMatchObject({size: 32, lineCap: 3, call: false});
    expect(fit.height).toBeLessThanOrEqual(631);
    expect(shownCount(52, fit)).toBe(29);
    expect(shownCount(20, fit)).toBe(20);
  });
});

describe('rankingFit', () => {
  it('returns one line of 52 px tiles per row when the list is being ranked', () => {
    const fit = rankingFit([12, 1, 1, 0, 0], WIDTH);
    expect(fit).toMatchObject({size: 52, lineCap: 1, perLine: 6, height: 325});
    expect(shownCount(12, fit)).toBe(5);
  });
});

describe('callScale', () => {
  it.each([[0, 112], [0.5, 196], [1, 280], [1, 400]])('returns the scale %s when the spare room is %i px', (scale, spare) => {
    expect(callScale(spare)).toBe(scale);
  });
});

describe('openRowFit', () => {
  it('returns 52 px tiles with room for every item when 12 items fit in two lines', () => {
    expect(openRowFit(12, WIDTH, 300)).toMatchObject({size: 52, lineCap: Infinity, height: 119, scroll: false});
  });

  it('returns smaller tiles when 40 items do not fit at 52 px', () => {
    const fit = openRowFit(40, WIDTH, 300);
    expect(fit.size).toBeLessThan(52);
    expect(fit.height).toBeLessThanOrEqual(300);
    expect(fit.scroll).toBe(false);
  });

  it('returns 32 px tiles that scroll within the room when 200 items do not fit at 32 px', () => {
    expect(openRowFit(200, WIDTH, 300)).toMatchObject({size: PHONE_TILES.smallest, height: 300, scroll: true});
  });
});
