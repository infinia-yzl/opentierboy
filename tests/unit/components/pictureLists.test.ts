import {describe, expect, it} from 'vitest';
import type {ListInPicture} from '@/components/pictureListOpen';
import {createPictureListStore} from '@/components/pictureLists';

const FOUND: ListInPicture = {list: {version: 3, tiers: []}, state: '3.x', images: [], leftOut: 0};

describe('createPictureListStore', () => {
  it('returns the state of each tile, and one call of the listener per change, when tiles are checked and found', () => {
    const store = createPictureListStore();
    let calls = 0;
    store.subscribe(() => calls++);
    store.set('a', {kind: 'checking'});
    store.set('b', {kind: 'checking'});
    store.set('a', {kind: 'found', found: FOUND, opening: false});
    store.set('b', undefined);
    expect([store.get('a'), store.get('b'), calls]).toEqual([{kind: 'found', found: FOUND, opening: false}, undefined, 4]);
  });

  it('returns every found tile as not opening, and the other tiles unchanged, when the opening stops', () => {
    const store = createPictureListStore();
    const checking = {kind: 'checking'} as const;
    store.set('a', {kind: 'found', found: FOUND, opening: true});
    store.set('b', checking);
    store.stopOpening();
    expect([store.get('a'), store.get('b')]).toEqual([{kind: 'found', found: FOUND, opening: false}, checking]);
  });

  it('returns no call of the listener when the opening stops while no tile opens a list', () => {
    const store = createPictureListStore();
    store.set('a', {kind: 'found', found: FOUND, opening: false});
    let calls = 0;
    store.subscribe(() => calls++);
    store.stopOpening();
    store.set('a', store.get('a'));
    expect(calls).toBe(0);
  });
});
