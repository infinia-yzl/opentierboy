import {describe, expect, it} from 'vitest';
import {BORDER_LIMITS} from '@/lib/extract/borders';
import {
  bordersLocked,
  EMPTY_SESSION,
  type ExtractorSession,
  isBusy,
  orderedBorders,
  type SessionEvent,
  sessionStep,
  typedNames,
} from '@/lib/extract/session';

const PICTURE = {id: 1, name: 'heroes.png', url: 'blob:picture', width: 1000, height: 600};
const box = (x: number, y: number, width = 100, height = 150) => ({x, y, width, height});

const run = (...events: SessionEvent[]): ExtractorSession => events.reduce(sessionStep, EMPTY_SESSION);
const opened = (...events: SessionEvent[]) => run({type: 'opening', id: 1}, {type: 'opened', picture: PICTURE, looking: true}, ...events);
const withThree = (...events: SessionEvent[]) => opened({type: 'found', id: 1, boxes: [box(200, 0), box(0, 0), box(400, 0)]}, ...events);

describe('bordersLocked', () => {
  it('returns true when the picture opens and the search for items runs', () => {
    expect(bordersLocked(opened())).toBe(true);
  });

  it('returns false when the search has found the items', () => {
    expect(bordersLocked(withThree())).toBe(false);
  });

  it('returns true when the search for items of one size runs, and false when it ends', () => {
    expect(bordersLocked(withThree({type: 'looking', id: 1}))).toBe(true);
    expect(bordersLocked(withThree({type: 'looking', id: 1}, {type: 'foundMore', id: 1, boxes: [box(600, 0)]}))).toBe(false);
  });

  it('returns false when the search fails', () => {
    expect(bordersLocked(opened({type: 'found', id: 1, boxes: null}))).toBe(false);
  });
});

describe('sessionStep', () => {
  it('returns the opening status without the last error when a picture starts opening', () => {
    const session = run({type: 'opening', id: 1}, {type: 'refused', id: 1, message: 'a.txt: bad'}, {type: 'opening', id: 2});
    expect(session.status).toEqual({kind: 'opening'});
    expect(session.intakeError).toBeNull();
    expect(isBusy(session)).toBe(true);
  });

  it('returns the message and an idle status when the newest picture is refused', () => {
    const session = run({type: 'opening', id: 1}, {type: 'refused', id: 1, message: 'a.txt: bad'});
    expect(session.intakeError).toBe('a.txt: bad');
    expect(session.status).toEqual({kind: 'idle'});
  });

  it('returns the session unchanged when an older picture is refused or opened', () => {
    const before = run({type: 'opening', id: 1}, {type: 'opening', id: 2});
    expect(sessionStep(before, {type: 'refused', id: 1, message: 'old'})).toBe(before);
    expect(sessionStep(before, {type: 'opened', picture: PICTURE, looking: true})).toBe(before);
  });

  it('returns the picture with empty borders and a looking status when the picture opens', () => {
    const session = opened();
    expect(session.picture).toEqual(PICTURE);
    expect(session.borders).toEqual([]);
    expect(session.status).toEqual({kind: 'looking'});
  });

  it('returns the looking-failed status when the picture opens without pixels for the detector', () => {
    expect(run({type: 'opening', id: 1}, {type: 'opened', picture: PICTURE, looking: false}).status).toEqual({kind: 'lookingFailed'});
  });

  it('returns a border for each box and the found count when items are found', () => {
    const session = withThree();
    expect(session.borders).toHaveLength(3);
    expect(session.status).toEqual({kind: 'found', count: 3});
    expect(isBusy(session)).toBe(false);
  });

  it('returns the none-found status when the detector finds no box', () => {
    expect(opened({type: 'found', id: 1, boxes: []}).status).toEqual({kind: 'noneFound'});
  });

  it('returns the looking-failed status when the detector fails', () => {
    expect(opened({type: 'found', id: 1, boxes: null}).status).toEqual({kind: 'lookingFailed'});
  });

  it('returns the session unchanged when items are found for a closed picture', () => {
    const closed = opened({type: 'closed'});
    expect(sessionStep(closed, {type: 'found', id: 1, boxes: [box(0, 0)]})).toBe(closed);
  });

  it('returns the max-borders notice when more boxes are found than the limit', () => {
    const boxes = Array.from({length: BORDER_LIMITS.maxBorders + 5}, (_, index) => box((index % 30) * 30, Math.floor(index / 30) * 30, 25, 25));
    const session = run({type: 'opening', id: 1}, {type: 'opened', picture: {...PICTURE, width: 1000, height: 1000}, looking: true}, {type: 'found', id: 1, boxes});
    expect(session.borders).toHaveLength(BORDER_LIMITS.maxBorders);
    expect(session.notice).toBe('maxBorders');
  });

  it('returns the added count when items of one size add new borders', () => {
    const session = withThree({type: 'looking', id: 1}, {type: 'foundMore', id: 1, boxes: [box(0, 0), box(0, 300)]});
    expect(session.borders).toHaveLength(4);
    expect(session.status).toEqual({kind: 'foundMore', count: 1});
  });

  it('returns the no-more status when items of one size add no border', () => {
    expect(withThree({type: 'foundMore', id: 1, boxes: [box(0, 0)]}).status).toEqual({kind: 'noMore'});
  });

  it('returns the smallest notice and the same borders when a drawn box is too small', () => {
    const before = withThree();
    const session = sessionStep(before, {type: 'drawn', box: box(600, 300, 10, 10)});
    expect(session.borders).toBe(before.borders);
    expect(session.notice).toBe('smallest');
  });

  it('returns the drawn border selected with the focus on it when a box is drawn', () => {
    const session = withThree({type: 'drawn', box: box(600, 300)});
    const drawn = session.borders[session.borders.length - 1];
    expect(session.borders).toHaveLength(4);
    expect(session.selected).toBe(drawn.id);
    expect(session.focus).toBe(drawn.id);
  });

  it('returns the session unchanged when a drawn box covers a border', () => {
    const before = withThree();
    expect(sessionStep(before, {type: 'drawn', box: box(0, 0)})).toBe(before);
  });

  it('returns the next border in reading order selected when a border is removed', () => {
    const before = withThree();
    const [first, second] = orderedBorders(before);
    const session = sessionStep({...before, names: {[first.id]: 'Ana'}}, {type: 'removed', id: first.id});
    expect(session.borders).toHaveLength(2);
    expect(session.selected).toBe(second.id);
    expect(session.focus).toBe(second.id);
    expect(session.names).toEqual({});
  });

  it('returns no selection when the last border is removed', () => {
    const session = opened({type: 'found', id: 1, boxes: [box(0, 0)]});
    const after = sessionStep(session, {type: 'removed', id: session.borders[0].id});
    expect(after.selected).toBeNull();
    expect(after.focus).toBeNull();
  });

  it('returns the names in reading order when names are typed', () => {
    const session = withThree({type: 'named', names: ['Ana', '', 'Mei']});
    expect(typedNames(session, orderedBorders(session))).toEqual(['Ana', '', 'Mei']);
  });

  it('returns the new borders and the smallest notice when a change reaches the smallest size', () => {
    const before = withThree();
    const borders = before.borders.slice(1);
    const session = sessionStep(before, {type: 'changed', borders, atSmallest: true});
    expect(session.borders).toEqual(borders);
    expect(session.notice).toBe('smallest');
  });

  it('returns the focus cleared when the focus was moved', () => {
    const session = withThree({type: 'selected', id: 2, focus: true});
    expect(session.focus).toBe(2);
    expect(sessionStep(session, {type: 'focused'}).focus).toBeNull();
  });

  it('returns the error and creating off when creating fails', () => {
    const session = withThree({type: 'creating'}, {type: 'createFailed', message: 'No images could be added.'});
    expect(session.creating).toBe(false);
    expect(session.createError).toBe('No images could be added.');
  });

  it('returns the empty session with the fit and the same-size choice when the dialog closes', () => {
    const session = withThree({type: 'fit', fit: 'square'}, {type: 'sameSize', on: false}, {type: 'step', step: 'names'}, {type: 'closed'});
    expect(session).toEqual({...EMPTY_SESSION, fit: 'square', sameSize: false});
  });
});
