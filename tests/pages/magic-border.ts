import {PNG} from 'pngjs';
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
    return readStripInPicture(await this.tierList.page.screenshot({clip}), look, ITEM_NUMBERS);
  }

  async probe(): Promise<Record<string, unknown>> {
    const page = this.tierList.page;
    const rows = this.tierList.tiers;
    const count = await rows.count();
    const first = await rows.first().boundingBox();
    const last = await rows.nth(count - 2).boundingBox();
    const column = await this.tierList.addRowButton.boundingBox();
    const dom = await page.evaluate(() => {
      const wrapper = document.querySelector('[data-magic-border]');
      const svg = wrapper?.querySelector('svg');
      const content = wrapper?.lastElementChild;
      const rect = (element: Element | null | undefined) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return [box.x, box.y, box.width, box.height];
      };
      return {
        look: wrapper?.getAttribute('data-magic-border') ?? null,
        wrapper: rect(wrapper),
        svg: rect(svg),
        content: rect(content),
        viewBox: svg?.getAttribute('viewBox') ?? null,
        paths: svg ? Array.from(svg.querySelectorAll('path'), path => (path.getAttribute('d') ?? '').length) : null,
        ratio: window.devicePixelRatio,
        htmlClass: document.documentElement.className,
      };
    });
    const box = await this.stripBox();
    const clip = {x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height)};
    const picture = PNG.sync.read(await page.screenshot({clip}));
    const lum = (x: number, y: number) => {
      const at = (y * picture.width + x) * 4;
      return Math.round(0.299 * picture.data[at] + 0.587 * picture.data[at + 1] + 0.114 * picture.data[at + 2]);
    };
    const whole = dom.wrapper ? PNG.sync.read(await page.screenshot({clip: {x: Math.floor(dom.wrapper[0]) - 4, y: Math.floor(dom.wrapper[1]) - 4, width: 40, height: 24}})) : null;
    const wholeLum = whole ? Array.from({length: 24}, (_, y) => Array.from({length: 40}, (_, x) => {
      const at = (y * whole.width + x) * 4;
      return Math.round((0.299 * whole.data[at] + 0.587 * whole.data[at + 1] + 0.114 * whole.data[at + 2]) / 26);
    }).join('')) : null;
    const readings = Object.fromEntries(await Promise.all((['starry', 'screentone', 'speed'] as const).map(async look => [look, (await this.read(look)).ok])));
    return {
      first, last, column, dom, box, clip,
      picture: [picture.width, picture.height],
      topRow: Array.from({length: 40}, (_, x) => lum(x, 6)),
      leftColumn: Array.from({length: 24}, (_, y) => lum(6, y)),
      aroundCorner: wholeLum,
      readings,
    };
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
