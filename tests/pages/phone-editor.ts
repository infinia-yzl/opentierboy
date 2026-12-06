import {expect, type Locator, type Page} from '@playwright/test';
import {type PictureReading, registryItemNumbers} from '@/lib/strip';
import registry from '../../image-registry.lock.json';
import {expectHydrated} from '../support/hydrated';
import {findStripInPicture} from '../support/strip-pictures';
import {centerOf, changeAndWaitForLink, UNTIL_STARTED} from './helpers';

const ITEM_NUMBERS = registryItemNumbers(registry);

export class PhoneEditor {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto(path: string, state?: string) {
    await this.page.goto(state ? `${path}?state=${state}` : path, UNTIL_STARTED);
    await expectHydrated(this.page);
    await expect(this.rows).toBeVisible();
  }

  get rows(): Locator {
    return this.page.getByRole('group', {name: 'Rows', exact: true});
  }

  get title(): Locator {
    return this.page.getByRole('heading', {level: 1});
  }

  get upNext(): Locator {
    return this.page.getByRole('region', {name: 'Up next', exact: true});
  }

  get nextInLine(): Locator {
    return this.page.getByRole('region', {name: 'Next in line', exact: true});
  }

  get everyItem(): Locator {
    return this.page.getByRole('region', {name: 'Every item', exact: true});
  }

  get ranked(): Locator {
    return this.page.getByRole('region', {name: 'Ranked', exact: true});
  }

  placeButton(row: string): Locator {
    return this.rows.getByRole('button', {name: new RegExp(`^Place .+ in ${row}$`)});
  }

  async placeIn(row: string) {
    await changeAndWaitForLink(this.page, () => this.placeButton(row).click());
  }

  rowGroup(row: string): Locator {
    return this.rows.getByRole('group', {name: new RegExp(`^${row}, \\d+ items?$`)});
  }

  dragTile(name: string): Locator {
    return this.page.getByLabel(`${name}, drag to a row`, {exact: true});
  }

  async touchDragTo(name: string, row: string) {
    const from = await centerOf(this.dragTile(name));
    const to = await centerOf(this.placeButton(row));
    const cdp = await this.page.context().newCDPSession(this.page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', point: {x: number; y: number} | null) =>
      cdp.send('Input.dispatchTouchEvent', {type, touchPoints: point ? [point] : []});
    await changeAndWaitForLink(this.page, async () => {
      await touch('touchStart', from);
      for (let step = 1; step <= 10; step++) await touch('touchMove', {x: from.x + (to.x - from.x) * step / 10, y: from.y + (to.y - from.y) * step / 10});
      await touch('touchEnd', null);
    });
  }

  get skipButton(): Locator {
    return this.nextInLine.getByRole('button', {name: 'Skip', exact: true});
  }

  get undoButton(): Locator {
    return this.page.getByRole('button', {name: 'Undo', exact: true});
  }

  get seeAllButton(): Locator {
    return this.page.getByRole('button', {name: /^See all \d+ items$/}).first();
  }

  get sheet(): Locator {
    return this.page.getByRole('dialog');
  }

  sheetItem(name: string): Locator {
    return this.sheet.getByRole('button', {name, exact: true});
  }

  sheetRowTarget(row: string): Locator {
    return this.sheet.getByRole('button', {name: `Move to ${row}`, exact: true});
  }

  async sheetRowNames(row: string): Promise<(string | null)[]> {
    return this.sheet.getByRole('list', {name: `Items in ${row}`, exact: true}).getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
  }

  get shareButton(): Locator {
    return this.page.getByRole('group', {name: 'Share', exact: true}).getByRole('button', {name: 'Share', exact: true});
  }

  get moreWaysToShare(): Locator {
    return this.page.getByRole('button', {name: 'More ways to share', exact: true});
  }

  get moreButton(): Locator {
    return this.page.getByRole('button', {name: 'More', exact: true});
  }

  async stripFoundOnPage(): Promise<PictureReading> {
    return findStripInPicture(await this.page.screenshot(), ITEM_NUMBERS);
  }

  async scrollHeights(): Promise<{page: number; window: number}> {
    return this.page.evaluate(() => ({page: document.documentElement.scrollHeight, window: window.innerHeight}));
  }
}
