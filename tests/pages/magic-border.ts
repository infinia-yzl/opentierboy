import {type PictureReading, type ReadList, type StripLook, type StripReading, registryItemNumbers} from '@/lib/strip';
import registry from '../../image-registry.lock.json';
import {findStripInPicture, pictureSize, readStripInPicture} from '../support/strip-pictures';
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

  async expectNoStrip() {
    await expect.poll(async () => {
      const rows = await this.rankedRowsBox();
      const column = await this.tierList.addRowButton.boundingBox();
      return rows.x - (column?.x ?? Number.NaN);
    }, {message: 'the distance from the left edge of the column to the rows'}).toBe(0);
  }
}
