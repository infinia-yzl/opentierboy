import fs from 'node:fs/promises';
import {expect, type Locator, type Page, type Route} from '@playwright/test';
import {boxOf, scrollPosition, type Box} from './helpers';
import {LIST_CARD, PICTURE_FRAMES, pictureFrameParts, type PictureFrameName} from '@/lib/listCard/model';
import {type PictureReading, type StripLook, type StripReading, registryItemNumbers} from '@/lib/strip';
import registry from '../../image-registry.lock.json';
import {findCentredStripInPicture, findStripInPicture, pictureSize, readStripInPixels} from '../support/strip-pictures';
import {PNG} from 'pngjs';
import {expectOneNewToast} from './toasts';
import type {TierListPage} from './tier-list-page';

export class SharePanel {
  readonly tierList: TierListPage;
  readonly page: Page;

  constructor(tierList: TierListPage) {
    this.tierList = tierList;
    this.page = tierList.page;
  }

  get sharePanel(): Locator {
    return this.page.getByRole('dialog').filter({
      has: this.page.getByRole('heading', {name: 'Share', exact: true}),
    });
  }

  get capturedImage(): Locator {
    return this.sharePanel.getByRole('img', {name: 'Freeze Frame picture'});
  }

  get sizeButton(): Locator {
    return this.sharePanel.getByRole('button', {name: /^Picture size: /});
  }

  sizeOption(size: PictureSize): Locator {
    return this.page.getByRole('menuitemradio', {name: new RegExp(`^${size}`)});
  }

  get copyPictureButton(): Locator {
    return this.sharePanel.getByRole('button', {name: /^(Copy picture|Copied)$/});
  }

  get downloadButton(): Locator {
    return this.sharePanel.getByRole('button', {name: 'Save', exact: true});
  }

  get shareAsLinkButton(): Locator {
    return this.sharePanel.getByRole('button', {name: 'Share as link', exact: true});
  }

  get captureSteps(): Locator {
    return this.sharePanel.getByRole('list', {name: 'Capture steps'});
  }

  get captureStepRows(): Locator {
    return this.captureSteps.getByRole('listitem');
  }

  captureStep(name: CaptureStepName): Locator {
    return this.captureStepRows.filter({hasText: name});
  }

  async openSharePanel() {
    await this.tierList.shareButton.click();
    await expect(this.sharePanel).toBeVisible();
  }

  async chooseSize(size: PictureSize) {
    await this.sizeButton.click();
    await this.sizeOption(size).click();
    await expect(this.sizeButton).toHaveAccessibleName(`Picture size: ${size}`);
  }

  async capturePreview(size?: PictureSize) {
    if (!(await this.sharePanel.isVisible())) await this.openSharePanel();
    await this.untilPictureDrawn();
    if (size && size !== await this.chosenSize()) {
      const before = await this.pictureSource();
      await this.chooseSize(size);
      await this.untilPictureDrawn(before);
    }
  }

  async captureInOpenPanel() {
    await this.untilPictureDrawn();
  }

  private async chosenSize(): Promise<string> {
    const name = await this.sizeButton.textContent();
    return (name ?? '').replace('Picture size: ', '').trim();
  }

  private async pictureSource(): Promise<string | null> {
    return (await this.captureState()).picture;
  }

  private captureState(): Promise<CaptureState> {
    return this.capturedImage.or(this.captureStepRows).evaluateAll((elements) => ({
      picture: elements.find((element) => element instanceof HTMLImageElement)?.getAttribute('src') ?? null,
      steps: elements.filter((element) => element instanceof HTMLLIElement).map((row) => (row.textContent ?? '').replace(/\s+/g, ' ').trim()),
    }));
  }

  private async untilPictureDrawn(before: string | null = null) {
    let last: CaptureState | null = null;
    try {
      await expect.poll(async () => {
        last = await this.captureState();
        return last.picture !== null && last.picture !== before && last.steps.length === 0;
      }, {message: 'the share panel should show a newly drawn picture'}).toBe(true);
    } catch (error) {
      const state = last as CaptureState | null;
      const seen = state === null
        ? 'The page answered no read before the wait ended.'
        : `The last read of the page before the wait ended: capture steps: ${state.steps.join(', ') || 'none'}, ${state.picture === null ? 'no picture' : 'a picture'} in the share panel.`;
      throw new Error(`${(error as Error).message}\n${seen}`);
    }
    await expect(this.downloadButton).toBeEnabled();
  }

  async downloadCapturedImage(): Promise<{name: string; buffer: Buffer}> {
    await expect(this.downloadButton).toBeEnabled();
    const download = this.page.waitForEvent('download');
    await this.downloadButton.click();
    const file = await download;
    return {name: file.suggestedFilename(), buffer: await fs.readFile(await file.path())};
  }

  async stripFoundInDownloadedPicture(): Promise<PictureReading> {
    const {buffer} = await this.downloadCapturedImage();
    return findStripInPicture(buffer, registryItemNumbers(registry));
  }

  async stripInDownloadedPicture(look: StripLook, frame?: PictureFrameName): Promise<StripReading> {
    const numbers = registryItemNumbers(registry);
    const {buffer} = await this.downloadCapturedImage();
    if (frame) {
      const sizes = PICTURE_FRAMES[frame];
      const parts = pictureFrameParts(sizes);
      const band = {
        x: sizes.padding - 12,
        width: sizes.width - 2 * sizes.padding + 24,
        top: sizes.padding + parts.header + sizes.gap,
        bottom: sizes.height - sizes.padding - parts.footer - sizes.gap,
      };
      return findCentredStripInPicture(buffer, look, numbers, band, sizes.width);
    }
    const size = pictureSize(buffer);
    const scale = size.width / LIST_CARD.width;
    const card = {
      x: LIST_CARD.padding.x - 12,
      y: LIST_CARD.headerHeight - 12,
      width: LIST_CARD.width - 2 * LIST_CARD.padding.x + 24,
      height: size.height / scale - LIST_CARD.headerHeight - LIST_CARD.padding.bottom + 24,
    };
    return readStripInPixels(PNG.sync.read(buffer), look, numbers, card, scale);
  }

  async downloadCapturedImageWithoutList(): Promise<{name: string; buffer: Buffer}> {
    await expect(this.downloadButton).toBeEnabled();
    await this.downloadButton.click();
    const offer = this.tierList.toast('This list is too large to keep in the picture');
    await expect(offer).toContainText('Download the picture without the list?');
    const download = this.page.waitForEvent('download');
    await offer.getByRole('button', {name: 'Download picture'}).click();
    const file = await download;
    return {name: file.suggestedFilename(), buffer: await fs.readFile(await file.path())};
  }

  async readCopiedText() {
    const context = this.page.context();
    if (context.browser()?.browserType().name() === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      return;
    }
    await this.page.addInitScript(() => {
      const copied = window as unknown as {__otbCopiedText?: string};
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          ...navigator.clipboard,
          writeText: async (text: string) => {
            copied.__otbCopiedText = text;
          },
          write: async () => undefined,
        },
      });
    });
  }

  async clipboardText(): Promise<string> {
    return this.page.evaluate(async () => {
      const copied = (window as unknown as {__otbCopiedText?: string}).__otbCopiedText;
      return copied ?? navigator.clipboard.readText();
    });
  }

  async emptyClipboard() {
    await this.page.evaluate(() => navigator.clipboard.writeText(''));
  }

  async shareAsLink() {
    if (!(await this.sharePanel.isVisible())) await this.openSharePanel();
    await this.shareAsLinkInOpenPanel();
  }

  async shareAsLinkInOpenPanel() {
    await expectOneNewToast(this.page, () => this.shareAsLinkButton.click(), 'Link copied');
  }

  get linkToast(): Locator {
    return this.tierList.toast('Link copied');
  }

  async copiedLink(): Promise<string> {
    return this.clipboardText();
  }

  private async holdRequests(urls: RegExp): Promise<HeldRequests> {
    let open!: () => void;
    const released = new Promise<void>((resolve) => {
      open = resolve;
    });
    let held = 0;
    const handled: Promise<void>[] = [];
    const handler = (route: Route) => {
      held += 1;
      const done = released.then(() => route.fallback()).catch(() => undefined);
      handled.push(done);
      return done;
    };
    await this.page.route(urls, handler);
    return {
      held: () => held,
      release: async () => {
        open();
        await Promise.all(handled);
        if (!this.page.isClosed()) await this.page.unroute(urls, handler);
      },
    };
  }

  holdListCardFonts(): Promise<HeldRequests> {
    return this.holdRequests(LIST_CARD_FONTS);
  }

  holdListCardWordmark(): Promise<HeldRequests> {
    return this.holdRequests(LIST_CARD_WORDMARK);
  }

  async failListCardFonts() {
    await this.page.route(LIST_CARD_FONTS, (route) => route.abort());
  }

  async failListCardWordmark() {
    await this.page.route(LIST_CARD_WORDMARK, (route) => route.abort());
  }

  async holdPictureEncoder() {
    await this.page.addInitScript(() => {
      const gate = window as unknown as {__otbHeldPictures?: Array<() => void>; __otbHoldNextPicture?: boolean};
      gate.__otbHeldPictures = [];
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, ...args: Parameters<typeof encode>) {
        if (!gate.__otbHoldNextPicture) return encode.apply(this, args);
        gate.__otbHoldNextPicture = false;
        gate.__otbHeldPictures?.push(() => encode.apply(this, args));
      };
    });
  }

  private heldPictures(): Promise<number> {
    return this.page.evaluate(() => (window as unknown as {__otbHeldPictures?: unknown[]}).__otbHeldPictures?.length ?? 0);
  }

  async untilEncoderAsked(start: () => Promise<void>) {
    await this.setHoldNextPicture(true);
    await start();
    await expect.poll(() => this.heldPictures(), {message: 'the drawing should ask the encoder for its picture'}).toBe(1);
  }

  async openSharePanelHoldingDrawing() {
    const before = await this.heldPictures();
    await this.setHoldNextPicture(true);
    await this.openSharePanel();
    await expect(this.capturedImage.or(this.captureSteps)).toBeVisible();
    if (before === 0 && await this.captureSteps.isVisible()) {
      await expect.poll(() => this.heldPictures(), {message: 'the drawing should ask the encoder for its picture'}).toBe(1);
    }
    await this.setHoldNextPicture(false);
  }

  private async setHoldNextPicture(hold: boolean) {
    await this.page.evaluate((value) => {
      (window as unknown as {__otbHoldNextPicture?: boolean}).__otbHoldNextPicture = value;
    }, hold);
  }

  async releasePictureEncoder() {
    await this.page.evaluate(() => {
      const gate = window as unknown as {__otbHeldPictures?: Array<() => void>};
      gate.__otbHeldPictures?.splice(0).forEach((encode) => encode());
    });
  }

  async releasePictureEncoderUntilDrawn() {
    await this.releasePictureEncoder();
    await this.untilPictureDrawn();
  }

  async tileColorsOnScreen(itemName: string): Promise<{box: Box; colors: number}> {
    const tile = this.tierList.item(itemName);
    await tile.scrollIntoViewIfNeeded();
    await expect.poll(() => tile.getByRole('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
      {message: `the image of "${itemName}" should load`}).toBe(true);
    const box = await boxOf(tile);
    const scroll = await scrollPosition(this.page);
    const png = await this.page.screenshot({clip: box, animations: 'disabled'});
    const colors = await this.page.evaluate(countColors, {src: `data:image/png;base64,${png.toString('base64')}`});
    return {box: {...box, x: box.x + scroll.x, y: box.y + scroll.y}, colors};
  }

  async capturedCardTileColors(): Promise<number> {
    const src = await this.capturedImage.evaluate((img: HTMLImageElement) => img.currentSrc);
    const {padding, labelWidth, tileMax, width} = LIST_CARD;
    return this.page.evaluate(countColors, {src, column: {x: padding.x + labelWidth, y: 0, width: tileMax, height: tileMax}, cardWidth: width});
  }

  async capturedImageDetails(): Promise<CapturedImage> {
    await expect(this.capturedImage).toBeVisible();
    const details = await this.capturedImage.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const size = 64;
      const small = document.createElement('canvas');
      small.width = size;
      small.height = size;
      const smallContext = small.getContext('2d')!;
      smallContext.drawImage(img, 0, 0, size, size);
      const pixels = smallContext.getImageData(0, 0, size, size).data;
      const colors = new Set<string>();
      for (let index = 0; index < pixels.length; index += 4) {
        colors.add(`${pixels[index]},${pixels[index + 1]},${pixels[index + 2]},${pixels[index + 3]}`);
      }
      const full = document.createElement('canvas');
      full.width = img.naturalWidth;
      full.height = img.naturalHeight;
      const fullContext = full.getContext('2d')!;
      fullContext.drawImage(img, 0, 0);
      const [red, green, blue] = Array.from(fullContext.getImageData(2, 2, 1, 1).data);
      return {
        width: img.naturalWidth,
        height: img.naturalHeight,
        pageWidth: document.documentElement.clientWidth,
        pageHeight: document.documentElement.scrollHeight,
        devicePixelRatio: window.devicePixelRatio,
        distinctColors: colors.size,
        cornerBrightness: Math.round(0.299 * red + 0.587 * green + 0.114 * blue),
      };
    });
    return details;
  }

  async capturedPicture(): Promise<string> {
    const {buffer} = await this.downloadCapturedImage();
    return `data:image/png;base64,${buffer.toString('base64')}`;
  }

  async capturedPictureDifference(otherPicture: string): Promise<PictureDifference> {
    const picture = await this.capturedPicture();
    return this.page.evaluate(differenceBetween, {first: picture, second: otherPicture});
  }

  async closeSharePanelWithShareButton() {
    await this.tierList.shareButton.click();
    await expect(this.sharePanel).toBeHidden();
  }

  async clickOutsideSharePanel() {
    await this.tierList.unranked.getByRole('heading', {level: 2}).click();
    await expect(this.sharePanel).toBeHidden();
  }

  async closeSharePanelWithEscape() {
    await this.tierList.pressEscapeOnList();
    await expect(this.sharePanel).toBeHidden();
  }
}

const LIST_CARD_FONTS = /\/_next\/static\/media\/[^/]+\.woff2$/;
const LIST_CARD_WORDMARK = /\/brand\/otb-logo-wide\.png$/;

export interface HeldRequests {
  held: () => number;
  release: () => Promise<void>;
}

interface CaptureState {
  picture: string | null;
  steps: string[];
}

export const CAPTURE_STEP_NAMES = ['Loading images', 'Drawing the image', 'Saving the image'] as const;

export type CaptureStepName = typeof CAPTURE_STEP_NAMES[number];

export type PictureSize = 'Whole list' | 'YouTube and X' | 'Square post' | 'Instagram';

export interface PictureDifference {
  sizes: string;
  differentPixels: number;
  largestChange: number;
  where: Box | null;
}

async function differenceBetween({first, second}: {first: string; second: string}): Promise<PictureDifference> {
  const pixelsOf = async (src: string) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', {willReadFrequently: true})!;
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  };
  const [a, b] = await Promise.all([pixelsOf(first), pixelsOf(second)]);
  const sizes = `${a.width}x${a.height} and ${b.width}x${b.height}`;
  if (a.width !== b.width || a.height !== b.height) return {sizes, differentPixels: -1, largestChange: -1, where: null};
  let differentPixels = 0;
  let largestChange = 0;
  let left = a.width;
  let top = a.height;
  let right = -1;
  let bottom = -1;
  for (let index = 0; index < a.data.length; index += 4) {
    let change = 0;
    for (let channel = 0; channel < 4; channel++) change = Math.max(change, Math.abs(a.data[index + channel] - b.data[index + channel]));
    if (change === 0) continue;
    differentPixels += 1;
    largestChange = Math.max(largestChange, change);
    const pixel = index / 4;
    const x = pixel % a.width;
    const y = Math.floor(pixel / a.width);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  const where = differentPixels === 0 ? null : {x: left, y: top, width: right - left + 1, height: bottom - top + 1};
  return {sizes, differentPixels, largestChange, where};
}

export interface CapturedImage {
  width: number;
  height: number;
  pageWidth: number;
  pageHeight: number;
  devicePixelRatio: number;
  distinctColors: number;
  cornerBrightness: number;
}

async function countColors({src, column, cardWidth}: {src: string; column?: Box; cardWidth?: number}): Promise<number> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const count = (x: number, y: number, width: number, height: number) => {
    const pixels = context.getImageData(x, y, width, height).data;
    const colors = new Set<number>();
    for (let index = 0; index < pixels.length; index += 4) {
      colors.add(((pixels[index] >> 3) << 10) | ((pixels[index + 1] >> 3) << 5) | (pixels[index + 2] >> 3));
    }
    return colors.size;
  };
  if (!column) return count(0, 0, canvas.width, canvas.height);
  const scale = cardWidth ? image.naturalWidth / cardWidth : window.devicePixelRatio;
  const x = Math.round(column.x * scale);
  const width = Math.max(1, Math.round(column.width * scale));
  const height = Math.max(1, Math.round(column.height * scale));
  const step = Math.max(1, Math.round(height / 8));
  let best = 0;
  for (let y = 0; y + height <= canvas.height; y += step) {
    best = Math.max(best, count(x, y, width, height));
  }
  return best;
}
