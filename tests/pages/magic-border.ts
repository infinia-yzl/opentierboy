import {PNG} from 'pngjs';
import {type PictureReading, type ReadList, type StripLook, type StripReading, registryItemNumbers} from '@/lib/strip';
import registry from '../../image-registry.lock.json';
import {findStripInPicture, pictureSize, readStripInPicture} from '../support/strip-pictures';
import {pngFile} from '../support/snapshot-files';
import {expect} from '../support/test';
import type {TierListPage} from './tier-list-page';

const ITEM_NUMBERS = registryItemNumbers(registry);
const STRIP = 12;
const ROWS_TOP_LINE = 1;

export interface PageBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export class MagicBorder {
  constructor(private readonly tierList: TierListPage) {}

  private async rankedRowsBox(): Promise<PageBox> {
    const rows = this.tierList.tiers;
    const count = await rows.count();
    const first = await rows.first().boundingBox();
    const last = await rows.nth(count - 2).boundingBox();
    if (!first || !last) throw new Error('The ranked rows have no box on the page.');
    return {x: first.x, y: first.y, width: first.width, height: last.y + last.height - first.y};
  }

  async stripBox(): Promise<PageBox> {
    const rows = await this.rankedRowsBox();
    return {
      x: rows.x - STRIP,
      y: rows.y - ROWS_TOP_LINE - STRIP,
      width: rows.width + 2 * STRIP,
      height: rows.height + ROWS_TOP_LINE + 2 * STRIP,
    };
  }

  async read(look: StripLook): Promise<StripReading> {
    const box = await this.stripBox();
    const clip = {x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height)};
    return readStripInPicture(await this.tierList.page.screenshot({clip}), look, ITEM_NUMBERS, clip);
  }

  async expectList(look: StripLook, expected: StripReading) {
    await expect.poll(() => this.read(look), {message: `the list that the ${look} strip around the rows holds`}).toEqual(expected);
  }

  async expectListWithoutTitle(look: StripLook, expected: Omit<ReadList, 'title' | 'titleCut'>) {
    await expect.poll(async () => {
      const reading = await this.read(look);
      if (!reading.ok) return reading;
      const {title: _title, titleCut: _titleCut, ...rest} = reading.list;
      return {ok: true, list: rest};
    }, {message: `the list that the ${look} strip around the rows holds, apart from its title`}).toEqual({ok: true, list: expected});
  }

  async find(): Promise<PictureReading> {
    return findStripInPicture(await this.tierList.page.screenshot(), ITEM_NUMBERS);
  }

  private async foundOnPage(): Promise<{ok: false; code: string} | {ok: true; look: StripLook; list: ReadList; farthestEdge: number}> {
    const picture = await this.tierList.page.screenshot();
    const reading = findStripInPicture(picture, ITEM_NUMBERS);
    if (!reading.ok) return {ok: false, code: reading.code};
    const box = await this.stripBox();
    const scale = pictureSize(picture).width / (this.tierList.page.viewportSize()?.width ?? Number.NaN);
    const edges = [reading.box.left / scale - box.x, reading.box.top / scale - box.y, reading.box.right / scale - box.x - box.width, reading.box.bottom / scale - box.y - box.height];
    return {ok: true, look: reading.look, list: reading.list, farthestEdge: Math.max(...edges.map(Math.abs))};
  }

  async expectFound(look: StripLook, list: ReadList) {
    await expect.poll(async () => {
      const found = await this.foundOnPage();
      return found.ok ? {ok: true, look: found.look, list: found.list, edgesWithinTwoPixels: found.farthestEdge <= 2} : found;
    }, {message: `the ${look} strip that the reader finds in a screenshot of the page`}).toEqual({ok: true, look, list, edgesWithinTwoPixels: true});
  }

  async expectNotFound() {
    await expect.poll(async () => (await this.find()).ok, {message: 'whether the reader finds a list in a screenshot of the page'}).toBe(false);
  }

  openListButton(tileName: string) {
    return this.tierList.page.getByRole('button', {name: `Open the list in ${tileName}`, exact: true});
  }

  get foundListAnnouncement() {
    return this.tierList.page.getByRole('status').filter({hasText: 'This picture has a tier list.'});
  }

  async screenshotFile() {
    await this.tierList.page.mouse.move(0, 0);
    let picture: Buffer = Buffer.alloc(0);
    await expect.poll(async () => {
      picture = await this.tierList.page.screenshot();
      return findStripInPicture(picture, ITEM_NUMBERS).ok;
    }, {message: 'the reader should find the strip in a screenshot of the page'}).toBe(true);
    return pngFile('screenshot.png', picture);
  }

  async dropScreenshot(file: {name: string; mimeType: string; buffer: Buffer}) {
    await this.tierList.files.dropFile(file);
    await expect(this.tierList.itemIn('Unranked', 'screenshot'), 'the screenshot should be added at once').toBeVisible();
    await expect(this.openListButton('screenshot'), 'the tile should offer to open the list in the picture').toBeVisible();
  }

  async dropPictureAndWaitForCheck(file: {name: string; mimeType: string; buffer: Buffer}, tileName: string) {
    await this.tierList.files.dropFile(file);
    const tile = this.tierList.itemIn('Unranked', tileName);
    await expect(tile, 'the picture should be added at once').toBeVisible();
    await expect(tile, 'the check of the picture should end').not.toHaveAttribute('aria-busy', 'true');
  }

  async openListOfPicture() {
    const before = this.tierList.page.url();
    await this.openListButton('screenshot').click();
    await expect(this.tierList.page, 'the list of the picture should open').not.toHaveURL(before);
    await this.tierList.ready();
  }

  async meanColourOfPictureIn(tierName: string): Promise<number[]> {
    const tile = this.tierList.itemsIn(tierName).first();
    await expect(tile, `row ${tierName} should hold a tile`).toBeVisible();
    const png = PNG.sync.read(await tile.screenshot());
    const sums = [0, 0, 0];
    let count = 0;
    for (let y = Math.floor(png.height / 4); y < Math.ceil((png.height * 3) / 4); y++) {
      for (let x = Math.floor(png.width / 4); x < Math.ceil((png.width * 3) / 4); x++) {
        const at = (y * png.width + x) * 4;
        for (let channel = 0; channel < 3; channel++) sums[channel] += png.data[at + channel];
        count++;
      }
    }
    return sums.map((sum) => Math.round(sum / count));
  }

  async expectNoStrip() {
    await expect.poll(async () => {
      const rows = await this.rankedRowsBox();
      const column = await this.tierList.addRowButton.boundingBox();
      return rows.x - (column?.x ?? Number.NaN);
    }, {message: 'the distance from the left edge of the column to the rows'}).toBe(0);
  }
}
