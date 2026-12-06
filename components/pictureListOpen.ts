import type {StripReader} from '@/components/useStripReader';
import {checkPictureFile} from '@/lib/extract/browser';
import type {SnapshotDeviceImage} from '@/lib/images/snapshotImport';
import {MAX_SNAPSHOT_LINK_CHARS, SNAPSHOT_MESSAGES, snapshotOpenedLinkLength} from '@/lib/snapshot/open';
import {type PictureCut, pictureListOf, withTemplateItems} from '@/lib/strip/pictureList';
import imagesetConfig from '@/imageset.config.json';
import {readTemplate, templateItemIds, templatePath} from '@/lib/listTemplate';
import type ImageSetConfig from '@/models/ImageSet';
import {encodeState, type CanonicalState} from '@/lib/state';
import {PICTURE_LIMITS, type PictureBox, type StripPicture, tileBoxes} from '@/lib/strip';

export interface ListInPicture {
  readonly list: CanonicalState;
  readonly state: string;
  readonly images: SnapshotDeviceImage[];
  readonly leftOut: number;
  readonly path?: string;
}

export type PictureListOutcome =
  | {readonly kind: 'list'; readonly found: ListInPicture}
  | {readonly kind: 'message'; readonly message: string}
  | {readonly kind: 'none'};

const NONE: PictureListOutcome = {kind: 'none'};

function readingPixels(loaded: ImageBitmap): {picture: StripPicture; factor: number} | null {
  const {maxSide, maxPixels} = PICTURE_LIMITS;
  const factor = Math.max(1, loaded.width / maxSide, loaded.height / maxSide, Math.sqrt((loaded.width * loaded.height) / maxPixels));
  const width = Math.floor(loaded.width / factor);
  const height = Math.floor(loaded.height / factor);
  if (width < PICTURE_LIMITS.minSide || height < PICTURE_LIMITS.minSide) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', {willReadFrequently: true});
  if (!context) return null;
  context.drawImage(loaded, 0, 0, width, height);
  const {data} = context.getImageData(0, 0, width, height);
  return {picture: {width, height, data}, factor: loaded.width / width};
}

function pngOf(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, 'image/png');
    } catch {
      resolve(null);
    }
  });
}

async function cutOut(loaded: ImageBitmap, cut: PictureCut): Promise<Blob | null> {
  const {left, top, width, height} = cut.box;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  context.drawImage(loaded, left, top, width, height, 0, 0, canvas.width, canvas.height);
  return pngOf(canvas);
}

export async function findListInPicture(file: File, read: StripReader): Promise<PictureListOutcome> {
  if (typeof createImageBitmap !== 'function') return NONE;
  const checked = await checkPictureFile(file);
  if (!checked.ok) return NONE;
  const loaded = await createImageBitmap(checked.blob).catch(() => null);
  if (!loaded) return NONE;
  try {
    const pixels = readingPixels(loaded);
    if (!pixels) return NONE;
    const reading = await read(pixels.picture);
    if (!reading) return NONE;
    if (!reading.ok) return reading.code === 'version' ? {kind: 'message', message: SNAPSHOT_MESSAGES.newer} : NONE;
    const {factor} = pixels;
    const box: PictureBox = {
      left: reading.inner.left * factor,
      top: reading.inner.top * factor,
      right: reading.inner.right * factor,
      bottom: reading.inner.bottom * factor,
    };
    const config = imagesetConfig as ImageSetConfig;
    const template = readTemplate(config, reading.list);
    const opened = pictureListOf(reading.list, tileBoxes(reading.list, box));
    const {cuts, leftOut} = opened;
    const list = template && reading.list.unranked.length === 0 ? withTemplateItems(opened.list, templateItemIds(config, template)) : opened.list;
    if (snapshotOpenedLinkLength(list, new Set(cuts.map((cut) => cut.id))) > MAX_SNAPSHOT_LINK_CHARS) {
      return {kind: 'message', message: SNAPSHOT_MESSAGES.tooLarge};
    }
    const images: SnapshotDeviceImage[] = [];
    for (const [index, cut] of cuts.entries()) {
      const blob = await cutOut(loaded, cut);
      if (!blob) return {kind: 'message', message: SNAPSHOT_MESSAGES.damaged};
      images.push({id: cut.id, label: `Picture ${index + 1}`, blob});
    }
    return {kind: 'list', found: {list, state: encodeState(list, {format: 3}), images, leftOut, ...(template ? {path: templatePath(config, template)} : {})}};
  } finally {
    loaded.close();
  }
}
