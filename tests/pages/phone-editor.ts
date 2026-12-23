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

  rowTile(name: string): Locator {
    return this.rows.getByRole('button', {name, exact: true});
  }

  async touchDragTo(name: string, row: string, tile: Locator = this.dragTile(name)) {
    const from = await centerOf(tile);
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

  async rowNames(row: string): Promise<string[]> {
    const names = await this.rowGroup(row).getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') ?? ''));
    return names.filter(name => !name.startsWith('Place ') && !name.startsWith('+') && !name.startsWith('Show less'));
  }

  openRowButton(row: string): Locator {
    return this.rows.getByRole('button', {name: new RegExp(`^\\+\\d+ more, show every item in ${row}$`)});
  }

  showLessButton(row: string): Locator {
    return this.rows.getByRole('button', {name: `Show less of ${row}`, exact: true});
  }

  get tileToolbar(): Locator {
    return this.page.getByRole('toolbar');
  }

  async markTile(name: string) {
    await this.rowTile(name).evaluate((tile) => { (tile as HTMLElement & {marked?: boolean}).marked = true; });
  }

  async tileStillMarked(name: string): Promise<boolean> {
    return this.rowTile(name).evaluate((tile) => (tile as HTMLElement & {marked?: boolean}).marked === true);
  }

  async toolbarButtonNames(): Promise<string[]> {
    return this.tileToolbar.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') ?? ''));
  }

  toolbarButton(name: string): Locator {
    return this.tileToolbar.getByRole('button', {name, exact: true});
  }

  selectionNotice(name: string): Locator {
    return this.page.getByRole('group', {name: `${name} is selected`, exact: true});
  }

  get showAllUpNext(): Locator {
    return this.page.getByRole('button', {name: 'Show all of Up next', exact: true});
  }

  get upNextList(): Locator {
    return this.page.getByRole('group', {name: /^Up next, \d+ items?$/});
  }

  async upNextNames(): Promise<string[]> {
    const names = await this.upNextList.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') ?? ''));
    return names.map(name => name.replace(/, drag to a row$/, ''));
  }

  upNextTile(name: string): Locator {
    return this.upNextList.getByLabel(`${name}, drag to a row`, {exact: true});
  }

  get editRowsPanel(): Locator {
    return this.page.getByRole('dialog', {name: 'Edit rows', exact: true});
  }

  async openEditRows() {
    await this.moreButton.click();
    await this.page.getByRole('menuitem', {name: 'Edit rows', exact: true}).click();
    await expect(this.editRowsPanel).toBeVisible();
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

  get imageSitesNotice(): Locator {
    return this.page.getByRole('region', {name: 'Images from other sites'});
  }

  async changeLink(action: () => Promise<void>) {
    await changeAndWaitForLink(this.page, action);
  }

  get penButton(): Locator {
    return this.page.getByRole('button', {name: 'Pen', exact: true});
  }

  get penControls(): Locator {
    return this.page.getByRole('group', {name: 'Pen', exact: true});
  }

  inkColour(name: string): Locator {
    return this.penControls.getByRole('radio', {name, exact: true});
  }

  get removeLastNoteButton(): Locator {
    return this.penControls.getByRole('button', {name: 'Remove last note', exact: true});
  }

  get scribbleLayer(): Locator {
    return this.page.getByRole('group', {name: /^Scribbles: /});
  }

  async drawStrokeOn(target: Locator) {
    const box = await target.boundingBox();
    if (!box) throw new Error('The target of the stroke is not on screen.');
    const y = box.y + box.height / 2;
    const points = [0.5, 0.6, 0.7, 0.8].map((part) => ({x: box.x + box.width * part, y: y + (part * 40) % 12}));
    const event = (point: {x: number; y: number}) => ({pointerId: 7, pointerType: 'pen', isPrimary: true, button: 0, clientX: point.x, clientY: point.y, bubbles: true});
    await this.scribbleLayer.dispatchEvent('pointerdown', {...event(points[0]), buttons: 1});
    for (const point of points.slice(1)) await this.scribbleLayer.dispatchEvent('pointermove', {...event(point), buttons: 1});
    await this.scribbleLayer.dispatchEvent('pointerup', event(points[points.length - 1]));
  }

  rowOf(row: string): Locator {
    return this.rowGroup(row);
  }

  rowNameBox(row: string): Locator {
    return this.editRowsPanel.getByRole('textbox', {name: `Name of ${row}`, exact: true});
  }

  editRowButton(action: 'Move' | 'Remove', row: string, direction?: 'up' | 'down'): Locator {
    return this.editRowsPanel.getByRole('button', {name: direction ? `${action} ${row} ${direction}` : `${action} ${row}`, exact: true});
  }

  get addRowButton(): Locator {
    return this.editRowsPanel.getByRole('button', {name: 'Add row', exact: true});
  }

  get editRowsDone(): Locator {
    return this.editRowsPanel.getByRole('button', {name: 'Done', exact: true});
  }

  async editRowNames(): Promise<string[]> {
    return this.editRowsPanel.getByRole('listitem').evaluateAll(items => items.map(item => item.getAttribute('aria-label') ?? ''));
  }

  async stripFoundOnPage(): Promise<PictureReading> {
    return findStripInPicture(await this.page.screenshot(), ITEM_NUMBERS);
  }

  async pixelRatio(): Promise<{devicePixelRatio: number; resolution: boolean}> {
    return this.page.evaluate(() => ({devicePixelRatio: window.devicePixelRatio, resolution: window.matchMedia('(resolution: 3dppx)').matches}));
  }

  async scrollHeights(): Promise<{page: number; window: number}> {
    return this.page.evaluate(() => ({page: document.documentElement.scrollHeight, window: window.innerHeight}));
  }
}
