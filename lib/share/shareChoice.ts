import {PICTURE_FRAMES, type PictureFrameName} from '@/lib/listCard/model';

export type ImageSize = 'whole' | PictureFrameName;

export type ShareChoice = ImageSize | 'save' | 'link';

export type ShareAction = 'image' | 'save' | 'link';

export interface StoredShare {
  readonly choice: ShareChoice;
  readonly size: ImageSize;
}

export const SHARE_STORAGE_KEY = 'otb-share';

export const DEFAULT_SHARE: StoredShare = Object.freeze({choice: 'whole', size: 'whole'});

export const IMAGE_SIZES: readonly ImageSize[] = Object.freeze(['whole', 'landscape', 'square', 'portrait']);

export interface ImageSizeInfo {
  readonly label: string;
  readonly ratio: string;
  readonly resolution: string | null;
}

const resolutionOf = (name: PictureFrameName) => `${PICTURE_FRAMES[name].width} × ${PICTURE_FRAMES[name].height}`;

export const IMAGE_SIZE_INFO: Readonly<Record<ImageSize, ImageSizeInfo>> = Object.freeze({
  whole: {label: 'Whole list', ratio: 'all rows', resolution: null},
  landscape: {label: 'YouTube and X', ratio: '16:9', resolution: resolutionOf('landscape')},
  square: {label: 'Square post', ratio: '1:1', resolution: resolutionOf('square')},
  portrait: {label: 'Instagram', ratio: '4:5', resolution: resolutionOf('portrait')},
});

const CHOICES: ReadonlySet<string> = new Set<ShareChoice>([...IMAGE_SIZES, 'save', 'link']);

export const isImageSize = (value: string): value is ImageSize => (IMAGE_SIZES as readonly string[]).includes(value);

export const actionOf = (choice: ShareChoice): ShareAction => (isImageSize(choice) ? 'image' : choice);

export function parseStoredShare(text: string | null): StoredShare {
  if (text === null || text.length > 64) return DEFAULT_SHARE;
  const [choice, size] = text.split(' ');
  if (!CHOICES.has(choice) || !isImageSize(size ?? '')) return DEFAULT_SHARE;
  return {choice: choice as ShareChoice, size: size as ImageSize};
}

export function storedShareText(stored: StoredShare): string | null {
  return stored.choice === DEFAULT_SHARE.choice && stored.size === DEFAULT_SHARE.size ? null : `${stored.choice} ${stored.size}`;
}

export function chooseShare(stored: StoredShare, choice: ShareChoice): StoredShare {
  return {choice, size: isImageSize(choice) ? choice : stored.size};
}
