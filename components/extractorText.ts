import {BORDER_LIMITS} from '@/lib/extract/borders';
import type {SessionNotice, SessionStatus} from '@/lib/extract/session';

export const EXTRACTOR_TEXT = Object.freeze({
  title: 'Extract items from a picture',
  description: 'Put a border around each item, then create a list with them.',
  drop: 'Drop or paste a picture here',
  choose: 'Choose a picture',
  opening: 'Opening the picture…',
  looking: 'Looking for items…',
  noneFound: 'No items found. Draw a border around one item.',
  lookingFailed: 'Items could not be found in this picture. Draw a border around one item.',
  findOfSize: 'Find items of this size',
  noMore: 'No more items of this size found.',
  sameSize: 'Same size for all',
  fit: 'Fit',
  inPicture: 'In the picture',
  whole: 'Whole item',
  square: 'Square cut',
  items: 'Items',
  stepItems: '1 Items',
  stepNames: '2 Names',
  maxBorders: `Up to ${BORDER_LIMITS.maxBorders} items in one picture.`,
  smallest: `An item is at least ${BORDER_LIMITS.smallestSide} pixels wide and tall.`,
  share: 'Your images stay in this browser. A link shares their names; a downloaded Freeze Frame shares the images too.',
  creating: 'Creating…',
  noneAdded: 'No images could be added.',
  tooLong: 'This list is too long for a link. Remove some items and try again.',
  busy: 'A list is being opened. Try again in a moment.',
});

export const foundText = (count: number) => (count === 1 ? '1 item found' : `${count} items found`);
export const moreFoundText = (count: number) => (count === 1 ? '1 more item found' : `${count} more items found`);
export const createText = (count: number) => (count === 1 ? 'Create a list with 1 item' : `Create a list with ${count} items`);

export function statusText(status: SessionStatus): string {
  switch (status.kind) {
    case 'idle':
      return '';
    case 'opening':
      return EXTRACTOR_TEXT.opening;
    case 'looking':
      return EXTRACTOR_TEXT.looking;
    case 'found':
      return foundText(status.count);
    case 'foundMore':
      return moreFoundText(status.count);
    case 'noneFound':
      return EXTRACTOR_TEXT.noneFound;
    case 'noMore':
      return EXTRACTOR_TEXT.noMore;
    case 'lookingFailed':
      return EXTRACTOR_TEXT.lookingFailed;
  }
}

export const noticeText = (notice: SessionNotice): string => EXTRACTOR_TEXT[notice];
