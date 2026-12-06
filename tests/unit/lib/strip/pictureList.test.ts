import {describe, expect, it} from 'vitest';
import {decodeState, encodeState} from '@/lib/state';
import type {ReadList, TileBox} from '@/lib/strip';
import {pictureListOf, withTemplateItems} from '@/lib/strip/pictureList';

const box = (left: number): TileBox => ({left, top: 10, width: 40, height: 40});
const upload = {ink: false};
const setItem = {id: 'image-overwatch-ana.webp', ink: false};

function readList(rows: ReadList['rows'], unranked: ReadList['unranked'] = []): ReadList {
  return {title: 'Heroes', titleCut: false, rows, unranked};
}

describe('pictureListOf', () => {
  it('returns a cut for each uploaded picture in Unranked when the boxes have a row for Unranked', () => {
    const read = readList([{name: 'S', items: [setItem]}], [upload, setItem]);
    const {list, cuts, leftOut} = pictureListOf(read, [[box(0)], [box(0), box(50)]]);
    expect(list.tiers.at(-1)).toEqual({id: 'uncategorized', name: '', items: [{kind: 'device', id: 'border-0001', content: ''}, {id: 'image-overwatch-ana.webp'}]});
    expect([cuts, leftOut]).toEqual([[{id: 'border-0001', box: box(0)}], 0]);
  });

  it('returns image-set items by id and a cut for each uploaded picture when every tile has a box', () => {
    const read = readList([{name: 'S', items: [setItem, upload]}, {name: 'A', items: [upload]}, {name: 'B', items: []}]);
    const {list, cuts, leftOut} = pictureListOf(read, [[box(0), box(50)], [box(0)], []]);
    expect(list).toEqual({
      version: 3,
      title: 'Heroes',
      rowTemplate: '3rows',
      tiers: [
        {id: 'tier-s', name: 'S', items: [{id: 'image-overwatch-ana.webp'}, {kind: 'device', id: 'border-0001', content: ''}]},
        {id: 'tier-a', name: 'A', items: [{kind: 'device', id: 'border-0002', content: ''}]},
        {id: 'tier-b', name: 'B', items: []},
        {id: 'uncategorized', name: '', items: []},
      ],
    });
    expect(cuts).toEqual([{id: 'border-0001', box: box(50)}, {id: 'border-0002', box: box(0)}]);
    expect(leftOut).toBe(0);
  });

  it('returns the uploaded pictures without a box as left out when the picture hides them', () => {
    const read = readList([{name: 'S', items: [upload, upload]}], [upload, setItem]);
    const {list, cuts, leftOut} = pictureListOf(read, [[box(0), null]]);
    expect(list.tiers.map((tier) => tier.items)).toEqual([[{kind: 'device', id: 'border-0001', content: ''}], [{id: 'image-overwatch-ana.webp'}]]);
    expect(cuts).toHaveLength(1);
    expect(leftOut).toBe(2);
  });

  it('returns every uploaded picture as left out when the border lacks tile measures', () => {
    const {list, cuts, leftOut} = pictureListOf(readList([{name: 'S', items: [upload, setItem]}]), null);
    expect(list.tiers[0].items).toEqual([{id: 'image-overwatch-ana.webp'}]);
    expect([cuts, leftOut]).toEqual([[], 1]);
  });

  it('returns the title with "..." at its end when the border cut the title', () => {
    const {list} = pictureListOf({...readList([{name: 'S', items: []}]), title: 'Tanks, sea', titleCut: true}, []);
    expect(list.title).toBe('Tanks, sea...');
  });

  it('returns numbered tier ids and a custom template when the row count matches no template', () => {
    const {list} = pictureListOf({...readList([{items: []}, {name: 'Good', items: []}]), title: ''}, []);
    expect(list).toEqual({
      version: 3,
      rowTemplate: 'custom',
      tiers: [{id: 'tier-1', name: '', items: []}, {id: 'tier-2', name: 'Good', items: []}, {id: 'uncategorized', name: '', items: []}],
    });
  });

  it('returns a list whose v3 link decodes to the same list when the list has cut pictures', () => {
    const read = readList([{name: 'S', items: [setItem, upload]}, {name: 'A', items: []}, {name: 'B', items: [upload]}]);
    const {list} = pictureListOf(read, [[box(0), box(50)], [], [box(0)]]);
    expect(decodeState(encodeState(list, {format: 3}))).toEqual({...list, labelPosition: 'left', showLabels: true});
  });
});

describe('withTemplateItems', () => {
  const LIST = {
    version: 3 as const,
    tiers: [
      {id: 'tier-s', name: 'S', items: [{id: 'image-a-two.webp'}]},
      {id: 'uncategorized', name: '', items: [{id: 'image-a-four.webp'}]},
    ],
  };

  it('returns the template items that the list lacks at the end of Unranked, in template order, when a template is given', () => {
    const ids = ['image-a-one.webp', 'image-a-two.webp', 'image-a-three.webp', 'image-a-four.webp'];
    expect(withTemplateItems(LIST, ids).tiers.map(tier => tier.items.map(item => item.id))).toEqual([
      ['image-a-two.webp'],
      ['image-a-four.webp', 'image-a-one.webp', 'image-a-three.webp'],
    ]);
  });

  it('returns the same list when every template item is already in it', () => {
    expect(withTemplateItems(LIST, ['image-a-two.webp', 'image-a-four.webp'])).toBe(LIST);
  });
});
