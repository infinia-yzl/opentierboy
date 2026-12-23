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

  get shareGroup(): Locator {
    return this.page.getByRole('group', {name: 'Share', exact: true});
  }

  get mainButton(): Locator {
    return this.shareGroup.getByRole('button', {name: /^(Share|Save image|Copy link)$/});
  }

  get moreButton(): Locator {
    return this.shareGroup.getByRole('button', {name: 'More ways to share', exact: true});
  }

  get menu(): Locator {
    return this.page.getByRole('menu', {name: 'More ways to share', exact: true});
  }

  menuItem(name: ShareMenuItem): Locator {
    return this.menu.getByRole('menuitemradio', {name: new RegExp(`^${name}`)});
  }

  get includeUnrankedButton(): Locator {
    return this.page.getByRole('region', {name: /^Notifications\b/}).getByRole('button', {name: /^Include unranked \(\+\d+\)$/});
  }

  get moreOptionsButton(): Locator {
    return this.page.getByRole('region', {name: /^Notifications\b/}).getByRole('button', {name: 'More options'});
  }

  async openMenu() {
    await this.moreButton.click();
    await expect(this.menu).toBeVisible();
  }

  async closeMenu() {
    await this.page.keyboard.press('Escape');
    await expect(this.menu).toBeHidden();
  }

  async chooseInMenu(name: ShareMenuItem) {
    if (!(await this.menu.isVisible())) await this.openMenu();
    await this.menuItem(name).click();
    await expect(this.menu).toBeHidden();
  }

  async forgetShareChoice() {
    await this.page.evaluate(() => localStorage.removeItem('otb-share'));
    await this.tierList.reload();
  }

  async allowClipboard() {
    const context = this.page.context();
    if (context.browser()?.browserType().name() === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      return;
    }
    await this.page.evaluate(() => {
      const copied = window as unknown as {__otbCopiedText?: string; __otbCopiedImages?: number};
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            copied.__otbCopiedText = text;
            copied.__otbCopiedImages = 0;
          },
          write: async (items: ClipboardItem[]) => {
            await Promise.all(items.map((item) => item.getType('image/png')));
            copied.__otbCopiedImages = (copied.__otbCopiedImages ?? 0) + 1;
          },
          readText: async () => copied.__otbCopiedText ?? '',
        },
      });
    });
  }

  async readCopiedText() {
    const context = this.page.context();
    if (context.browser()?.browserType().name() === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      return;
    }
    await this.page.addInitScript(() => {
      const copied = window as unknown as {__otbCopiedText?: string; __otbCopiedImages?: number};
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            copied.__otbCopiedText = text;
            copied.__otbCopiedImages = 0;
          },
          write: async (items: ClipboardItem[]) => {
            await Promise.all(items.map((item) => item.getType('image/png')));
            copied.__otbCopiedImages = (copied.__otbCopiedImages ?? 0) + 1;
          },
          readText: async () => copied.__otbCopiedText ?? '',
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

  async copiedImageCount(): Promise<number> {
    return this.page.evaluate(async () => {
      const copied = (window as unknown as {__otbCopiedImages?: number}).__otbCopiedImages;
      if (copied !== undefined) return copied;
      const items = await navigator.clipboard.read();
      return items.filter((item) => item.types.includes('image/png')).length;
    });
  }

  shareToast(title: ShareToastTitle): Locator {
    return this.tierList.toast(title);
  }

  get sharedImage(): Locator {
    return this.page.getByRole('region', {name: /^Notifications\b/}).getByRole('img', {name: 'The shared image'});
  }

  async capturePreview(size: PictureSize = 'Fit to list') {
    await this.allowClipboard();
    await expectOneNewToast(this.page, () => this.chooseInMenu(size), 'Image copied');
    await expect(this.shareToast('Image copied')).toContainText(size);
  }

  async shareWithMainButton(title: ShareToastTitle) {
    await this.allowClipboard();
    await expectOneNewToast(this.page, () => this.mainButton.click(), title);
  }

  async shareAsLink() {
    await this.allowClipboard();
    await expectOneNewToast(this.page, () => this.chooseInMenu('Copy link'), 'Link copied');
  }

  get linkToast(): Locator {
    return this.shareToast('Link copied');
  }

  async copiedLink(): Promise<string> {
    return this.clipboardText();
  }

  async downloadCapturedImage(): Promise<{name: string; buffer: Buffer}> {
    const download = this.page.waitForEvent('download');
    await this.chooseInMenu('Save image');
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
    await this.chooseInMenu('Save image');
    const offer = this.tierList.toast('This list is too large to keep in the picture');
    await expect(offer).toContainText('Download the picture without the list?');
    const download = this.page.waitForEvent('download');
    await offer.getByRole('button', {name: 'Download picture'}).click();
    const file = await download;
    return {name: file.suggestedFilename(), buffer: await fs.readFile(await file.path())};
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
    await this.page.evaluate(() => {
      (window as unknown as {__otbHoldNextPicture?: boolean}).__otbHoldNextPicture = true;
    });
    await start();
    await expect.poll(() => this.heldPictures(), {message: 'the drawing should ask the encoder for its picture'}).toBe(1);
  }

  async releasePictureEncoder() {
    await this.page.evaluate(() => {
      const gate = window as unknown as {__otbHeldPictures?: Array<() => void>};
      gate.__otbHeldPictures?.splice(0).forEach((encode) => encode());
    });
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
    const src = await this.capturedPicture();
    const {padding, labelWidth, tileMax, width} = LIST_CARD;
    return this.page.evaluate(countColors, {src, column: {x: padding.x + labelWidth, y: 0, width: tileMax, height: tileMax}, cardWidth: width});
  }

  async capturedImageDetails(): Promise<CapturedImage> {
    const src = await this.capturedPicture();
    return this.page.evaluate(async (pictureSource: string) => {
      const img = new Image();
      img.src = pictureSource;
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
    }, src);
  }

  async capturedPicture(): Promise<string> {
    const {buffer} = await this.downloadCapturedImage();
    return `data:image/png;base64,${buffer.toString('base64')}`;
  }

  async capturedPictureDifference(otherPicture: string): Promise<PictureDifference> {
    const picture = await this.capturedPicture();
    return this.page.evaluate(differenceBetween, {first: picture, second: otherPicture});
  }
}

const LIST_CARD_FONTS = /\/_next\/static\/media\/[^/]+\.woff2$/;
const LIST_CARD_WORDMARK = /\/brand\/otb-logo-wide\.png$/;

export interface HeldRequests {
  held: () => number;
  release: () => Promise<void>;
}

export type PictureSize = 'Fit to list' | 'Landscape' | 'Square' | 'Portrait';

export type ShareMenuItem = PictureSize | 'Save image' | 'Copy link';

export type ShareToastTitle = 'Image copied' | 'Image saved' | 'Link copied';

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
