import {type StripLook, type StripReading, registryItemNumbers} from '@/lib/strip';
import registry from '../../image-registry.lock.json';
import {readStripInPicture} from '../support/strip-pictures';
import {expect} from '../support/test';
import type {TierListPage} from './tier-list-page';

const ITEM_NUMBERS = registryItemNumbers(registry);
const ROW_GUTTER = 28;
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
      x: rows.x - ROW_GUTTER - STRIP,
      y: rows.y - ROWS_TOP_LINE - STRIP,
      width: rows.width + ROW_GUTTER + 2 * STRIP,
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

  async expectNoStrip() {
    await expect.poll(async () => {
      const rows = await this.rankedRowsBox();
      const column = await this.tierList.addRowButton.boundingBox();
      return rows.x - (column?.x ?? Number.NaN);
    }, {message: 'the distance from the left edge of the column to the rows'}).toBe(0);
  }
}
