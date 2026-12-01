import {describe, expect, it} from 'vitest';
import type {ReadList} from '@/lib/strip/format';
import {tileBoxes} from '@/lib/strip/tiles';

const item = {ink: false};
const LIST: ReadList = {
  title: 'Maps',
  titleCut: false,
  rows: [{name: 'S', items: [item, item, item]}, {name: 'A', items: [item, item]}],
  unranked: [item],
  tiles: {
    width: 1600, perLine: 2, itemsLeft: 320, tileWidth: 400, tileHeight: 480,
    picture: {x: 0, y: 0, width: 400, height: 400},
    rows: [{top: 0, shown: 3}, {top: 960, shown: 1}],
  },
};

describe('tileBoxes', () => {
  it('returns the picture box of each tile in picture pixels when the strip box is twice the size of the list', () => {
    const boxes = tileBoxes(LIST, {left: 10, top: 20, right: 10 + (400 + 24) * 2, bottom: 900});
    expect(boxes).toEqual([
      [{left: 34 + 160, top: 44, width: 200, height: 200}, {left: 34 + 360, top: 44, width: 200, height: 200}, {left: 34 + 160, top: 44 + 240, width: 200, height: 200}],
      [{left: 34 + 160, top: 44 + 480, width: 200, height: 200}, null],
    ]);
  });

  it('returns null when the list lacks tile measures', () => {
    expect(tileBoxes({...LIST, tiles: undefined}, {left: 0, top: 0, right: 424, bottom: 300})).toBeNull();
  });
});
