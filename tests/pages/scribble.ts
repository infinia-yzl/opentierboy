import {expect, type Locator, type Page} from '@playwright/test';
import {PNG} from 'pngjs';
import {boxOf, centerOfBox, menuClosedOnto, type Box, type Point} from './helpers';
import type {TierListPage} from './tier-list-page';

export type InkColourName = 'Red' | 'Blue' | 'Contrast';
export type Rgb = readonly [number, number, number];

export const INK_SUPPLY = 500;
const ZIGZAG_SPAN = 60;

export function notesName(count: number): string {
  return `Scribbles: ${count === 0 ? 'no notes' : count === 1 ? '1 note' : `${count} notes`}`;
}

export class Scribble {
  readonly tierList: TierListPage;
  readonly page: Page;

  constructor(tierList: TierListPage) {
    this.tierList = tierList;
    this.page = tierList.page;
  }

  get toggle(): Locator {
    return this.tierList.zen.zenBar.getByRole('button', {name: 'Scribble', exact: true});
  }

  get controls(): Locator {
    return this.page.getByRole('toolbar', {name: 'Scribble', exact: true});
  }

  get inkColourButton(): Locator {
    return this.controls.getByRole('button', {name: /^Ink colour: /});
  }

  get removeLastNoteButton(): Locator {
    return this.controls.getByRole('button', {name: 'Remove last note', exact: true});
  }

  get clearButton(): Locator {
    return this.controls.getByRole('button', {name: 'Clear scribbles', exact: true});
  }

  get inkStatus(): Locator {
    return this.controls.getByRole('status');
  }

  get inkNotice(): Locator {
    return this.page.getByRole('status').filter({hasText: 'The scribbles in this link could not be shown.'});
  }

  inkInAddress(): string | null {
    const value = new URL(this.page.url()).searchParams.get('ink');
    return value === null ? null : value.replace(/ /g, '+');
  }

  stateInAddress(): string | null {
    const value = new URL(this.page.url()).searchParams.get('state');
    return value === null ? null : value.replace(/ /g, '+');
  }

  async gotoWithInk(path: string, state: string | undefined, ink: string) {
    await this.tierList.goto(state ? `${path}?state=${state}&ink=${ink}` : `${path}?ink=${ink}`);
  }

  async drawNoteAndWaitForInk(target: Locator, notes: number) {
    const before = this.page.url();
    await this.drawCircleOn(target);
    await this.expectNotes(notes);
    await expect(this.page, 'the address should hold the new ink').not.toHaveURL(before);
  }

  async holdScribbleKey() {
    await this.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const keyboard = this.page.keyboard;
    await keyboard.down('d');
    await keyboard.down('d');
    await keyboard.down('d');
    await keyboard.down('d');
    await keyboard.up('d');
  }

  async strokeWithPointer(pointerType: 'touch' | 'pen', points: readonly Point[], end: 'pointerup' | 'pointercancel' | 'none' = 'pointerup') {
    const [first, ...rest] = points;
    const last = rest[rest.length - 1] ?? first;
    const event = (point: Point) => ({pointerId: 7, pointerType, isPrimary: true, button: 0, clientX: point.x, clientY: point.y, bubbles: true});
    await this.layer.dispatchEvent('pointerdown', {...event(first), buttons: 1});
    for (const point of rest) await this.layer.dispatchEvent('pointermove', {...event(point), buttons: 1});
    if (end !== 'none') await this.layer.dispatchEvent(end, event(last));
  }

  async movePointerAfterStroke(pointerType: 'touch' | 'pen', point: Point) {
    const event = {pointerId: 7, pointerType, isPrimary: true, button: 0, clientX: point.x, clientY: point.y, bubbles: true};
    await this.layer.dispatchEvent('pointermove', {...event, buttons: 1});
    await this.layer.dispatchEvent('pointerup', event);
  }

  async tickPointsAt(target: Locator, x: number, y: number): Promise<Point[]> {
    const from = await this.pointIn(target, x, y);
    return [from, {x: from.x + 12, y: from.y + 12}, {x: from.x + 30, y: from.y - 10}];
  }

  async placeOnTile(note: Locator, itemName: string): Promise<Box> {
    const [ink, tile] = await this.boxes(note, this.tierList.itemImage(itemName));
    const part = (value: number) => Math.round((value / tile.height) * 100) / 100;
    return {x: part(ink.x - tile.x), y: part(ink.y - tile.y), width: part(ink.width), height: part(ink.height)};
  }

  async expectPlaceOnTile(note: Locator, itemName: string, place: Box, message: string) {
    await expect.poll(async () => {
      const now = await this.placeOnTile(note, itemName);
      return Math.max(Math.abs(now.x - place.x), Math.abs(now.y - place.y), Math.abs(now.width - place.width), Math.abs(now.height - place.height));
    }, {message: `${message}: the note should be where it was on its tile, and as large`}).toBeLessThanOrEqual(0.02);
  }

  async prepareInkWriteRefusals() {
    await this.page.addInitScript(() => {
      const refusals = {left: 0};
      const inkOf = (address: string) => new URL(address, window.location.href).searchParams.get('ink');
      for (const name of ['pushState', 'replaceState'] as const) {
        const write = History.prototype[name];
        History.prototype[name] = function (this: History, data: unknown, unused: string, url?: string | URL | null) {
          const writesInk = url !== undefined && url !== null && inkOf(String(url)) !== inkOf(window.location.href);
          if (writesInk && refusals.left > 0) {
            refusals.left--;
            throw new DOMException('Too many calls to the history', 'SecurityError');
          }
          write.call(this, data, unused, url);
        };
      }
      Object.defineProperty(window, 'inkWriteRefusals', {value: refusals});
    });
  }

  async refuseNextInkWrite(writes = 1) {
    await this.page.evaluate((left) => {
      const refusals = (window as unknown as {inkWriteRefusals?: {left: number}}).inkWriteRefusals;
      if (!refusals) throw new Error('Call prepareInkWriteRefusals before the page opens.');
      refusals.left = left;
    }, writes);
  }

  async setInkWriteLimit(limit: {writes: number; windowMs: number} | null) {
    await this.page.evaluate(([key, value]) => {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }, ['otb-ink-write-limit', limit === null ? null : JSON.stringify(limit)] as const);
  }

  async drawNoteHeld(target: Locator, notes: number) {
    const before = this.page.url();
    await this.drawCircleOn(target);
    await this.expectNotes(notes);
    expect(this.page.url(), 'a held note should not be in the address yet').toBe(before);
  }

  async hidePage() {
    await this.page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'});
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }

  async expectCaptionUnder(itemName: string) {
    await expect.poll(async () => {
      const [item, picture] = await this.boxes(this.tierList.item(itemName), this.tierList.itemImage(itemName));
      return item.height - picture.height;
    }, {message: `the name of ${itemName} should sit under its tile`}).toBeGreaterThan(5);
  }

  get urlLengthWarning(): Locator {
    return this.page.getByRole('heading', {name: /SIDE-QUEST UNLOCKED/});
  }

  get layer(): Locator {
    return this.page.getByRole('group', {name: /^Scribbles: /});
  }

  get notes(): Locator {
    return this.layer.getByRole('img');
  }

  note(name: string): Locator {
    return this.layer.getByRole('img', {name, exact: true});
  }

  async expectNotes(count: number) {
    await expect(this.layer).toHaveAccessibleName(notesName(count));
  }

  async expectScribble(on: boolean) {
    await expect(this.toggle).toHaveAttribute('aria-pressed', String(on));
    await expect(this.controls).toHaveCount(on ? 1 : 0);
  }

  async setScribble(on: boolean) {
    await expect(this.toggle).toHaveAttribute('aria-pressed', String(!on));
    await this.toggle.click();
    await this.expectScribble(on);
  }

  async gotoWithScribble(path: string, state?: string) {
    await this.tierList.goto(path, state);
    await this.tierList.zen.setZenMode(true);
    await this.setScribble(true);
  }

  async pressScribbleKey() {
    await this.page.keyboard.press('d');
  }

  async tooltipOf(button: Locator): Promise<Locator> {
    await button.hover();
    const tooltip = this.page.getByRole('tooltip');
    await expect(tooltip).toBeVisible();
    return tooltip;
  }

  async press(points: readonly Point[]) {
    const [first, ...rest] = points;
    const mouse = this.page.mouse;
    await mouse.move(first.x, first.y);
    await mouse.down();
    for (const point of rest) await mouse.move(point.x, point.y);
  }

  async lift() {
    await this.page.mouse.up();
  }

  async draw(points: readonly Point[]) {
    await this.press(points);
    await this.lift();
  }

  async circleOf(target: Locator): Promise<Point[]> {
    const box = await boxOf(target);
    const centre = centerOfBox(box);
    const radius = Math.min(box.width, box.height) * 0.4;
    return Array.from({length: 13}, (_, index) => {
      const angle = (index / 12) * 2 * Math.PI;
      return {x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle)};
    });
  }

  async drawCircleOn(target: Locator) {
    await this.draw(await this.circleOf(target));
  }

  async drawTickAt(from: Point) {
    await this.draw([from, {x: from.x + 12, y: from.y + 12}, {x: from.x + 30, y: from.y - 10}]);
  }

  async pointIn(target: Locator, x: number, y: number): Promise<Point> {
    const box = await boxOf(target);
    return {x: box.x + box.width * x, y: box.y + box.height * y};
  }

  async lineAcross(target: Locator, y = 0.5): Promise<Point[]> {
    const box = await boxOf(target);
    const row = Math.floor(box.y + box.height * y) + 0.5;
    return Array.from({length: 15}, (_, index) => ({x: Math.floor(box.x + box.width * (0.15 + index * 0.05)) + 0.5, y: row}));
  }

  async slantedLineAcross(target: Locator, from = 0.35, to = 0.75): Promise<Point[]> {
    const box = await boxOf(target);
    return Array.from({length: 15}, (_, index) => ({
      x: Math.floor(box.x + box.width * (0.15 + index * 0.05)) + 0.5,
      y: Math.floor(box.y + box.height * (from + (to - from) * (index / 14))) + 0.5,
    }));
  }

  async lineAcrossAndBeyond(target: Locator): Promise<{line: Point[]; onPicture: Point[]; onRow: Point[]}> {
    const box = await boxOf(target);
    const line = await this.lineAcross(target);
    const {y} = line[0];
    const beyond = Array.from({length: 13}, (_, index) => ({x: Math.floor(box.x + box.width * (1 + index * 0.1)) + 0.5, y}));
    return {line: [...line, ...beyond], onPicture: [2, 5, 7, 9, 12].map((index) => line[index]), onRow: [5, 7, 9, 11].map((index) => beyond[index])};
  }

  async expectPictureLoaded(item: Locator) {
    await expect.poll(() => item.getByRole('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
      {message: 'the picture of the item has loaded'}).toBe(true);
  }

  async pixelColumnsAt(points: readonly Point[]): Promise<Rgb[][]> {
    const columns: Rgb[][] = [];
    for (const point of points) {
      const shot = await this.page.screenshot({
        clip: {x: Math.floor(point.x), y: Math.floor(point.y) - 1, width: 1, height: 3},
        scale: 'css',
      });
      const {data} = PNG.sync.read(shot);
      columns.push([0, 1, 2].map((row): Rgb => [data[row * 4], data[row * 4 + 1], data[row * 4 + 2]]));
    }
    return columns;
  }

  async settledPixelColumnsAt(points: readonly Point[]): Promise<Rgb[][]> {
    let last = await this.pixelColumnsAt(points);
    await expect.poll(async () => {
      const next = await this.pixelColumnsAt(points);
      const same = JSON.stringify(next) === JSON.stringify(last);
      last = next;
      return same;
    }, {message: 'two readings of the pixels in a row should be the same'}).toBe(true);
    return last;
  }

  async paintLayerFacts(): Promise<string> {
    return this.layer.evaluate((layer) => {
      const size = (element: Element) => {
        const {x, y, width, height} = element.getBoundingClientRect();
        return [x, y, width, height].map((value) => Math.round(value)).join(' ');
      };
      const paints = Array.from(layer.parentElement?.children ?? []).filter((element) => element !== layer && element.getAttribute('aria-hidden') === 'true');
      return [`top layer ${size(layer)}`, ...paints.map((paint) => {
        const style = getComputedStyle(paint);
        const inner = paint.firstElementChild;
        return `paint layer ${size(paint)}, its svg ${inner ? size(inner) : 'missing'}, blend ${style.mixBlendMode}, clip ${style.clipPath.slice(0, 60)}`;
      })].join('; ');
    });
  }

  async inkProbe(points: readonly Point[]): Promise<string> {
    const centre = async () => JSON.stringify((await this.pixelColumnsAt(points)).map((column) => column[1]));
    const onPaints = (change: 'clip' | 'blend') => this.layer.evaluate((layer, what) => {
      for (const element of Array.from(layer.parentElement?.children ?? [])) {
        if (element === layer || element.getAttribute('aria-hidden') !== 'true') continue;
        (element as HTMLElement).style.setProperty(what === 'clip' ? 'clip-path' : 'mix-blend-mode', what === 'clip' ? 'none' : 'normal', 'important');
      }
    }, change);
    const places = await this.layer.evaluate((layer) => {
      const box = (element: Element | null | undefined) => {
        if (!element) return 'missing';
        const {x, y, width, height} = element.getBoundingClientRect();
        return [x, y, width, height].map((value) => Math.round(value * 10) / 10).join(' ');
      };
      const paint = Array.from(layer.parentElement?.children ?? []).find((element) => element !== layer && element.getAttribute('aria-hidden') === 'true');
      const painted = paint?.firstElementChild?.firstElementChild;
      const stroke = painted?.firstElementChild;
      const style = stroke ? getComputedStyle(stroke) : null;
      const topNote = layer.firstElementChild?.firstElementChild;
      return `note in the top layer ${box(topNote)}; note in the first paint layer ${box(painted)}, transform ${painted?.getAttribute('transform')}, `
        + `its stroke ${box(stroke)}, d ${stroke?.getAttribute('d')?.slice(0, 80)}, stroke ${style?.stroke}, width ${style?.strokeWidth}, opacity ${style?.opacity}, display ${style?.display}, visibility ${style?.visibility}`;
    });
    const steps = [`sample points ${JSON.stringify(points)}`, places];
    await onPaints('clip');
    steps.push(`without the clip ${await centre()}`);
    await onPaints('blend');
    steps.push(`without the clip and the blending ${await centre()}`);
    await this.layer.evaluate((layer) => {
      (layer.firstElementChild as SVGElement | null)?.style.setProperty('opacity', '1', 'important');
    });
    steps.push(`with the notes of the top layer shown ${await centre()}`);
    const variants = ['a copy of the note', 'the stroke with the whole transform on the path', 'the stroke ten times as wide', 'the stroke with butt caps',
      'the stroke in a group that is only moved', 'a straight line in page pixels', 'the stroke as a child of the svg, as the pen draws it'];
    for (const [index, variant] of variants.entries()) {
      const fact = await this.layer.evaluate((layer, [which, samples]) => {
        const svgNs = 'http://www.w3.org/2000/svg';
        const paint = Array.from(layer.parentElement?.children ?? []).find((element) => element !== layer && element.getAttribute('aria-hidden') === 'true');
        const group = paint?.firstElementChild?.firstElementChild;
        const stroke = group?.firstElementChild;
        if (!(group instanceof SVGGElement) || !(stroke instanceof SVGPathElement)) return 'no note to copy';
        const transform = group.getAttribute('transform') ?? '';
        const [move, scale] = [transform.slice(0, transform.indexOf(')') + 1), transform.slice(transform.indexOf(')') + 1).trim()];
        const d = stroke.getAttribute('d') ?? '';
        const mark = (element: SVGElement, attributes: Record<string, string>) => {
          element.setAttribute('data-probe', '');
          for (const [name, value] of Object.entries({stroke: 'rgb(255, 0, 255)', fill: 'none', ...attributes})) element.setAttribute(name, value);
          return element;
        };
        const path = (attributes: Record<string, string>) => mark(document.createElementNS(svgNs, 'path'), {d, ...attributes});
        const inGroup = (groupTransform: string, child: SVGElement) => {
          const wrapper = document.createElementNS(svgNs, 'g');
          wrapper.setAttribute('data-probe', '');
          wrapper.setAttribute('transform', groupTransform);
          wrapper.append(child);
          return wrapper;
        };
        const base = layer.getBoundingClientRect();
        const [first, last] = [samples[0], samples[samples.length - 1]];
        const made = [
          () => mark(group.cloneNode(true) as SVGElement, {}),
          () => path({transform}),
          () => inGroup(transform, path({'stroke-width': '0.5'})),
          () => inGroup(transform, path({'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', style: 'stroke-linecap: butt; stroke-linejoin: miter'})),
          () => inGroup(move, path({transform: scale})),
          () => mark(document.createElementNS(svgNs, 'line'), {x1: String(first.x - base.left), y1: String(first.y - base.top), x2: String(last.x - base.left), y2: String(last.y - base.top), 'stroke-width': '4'}),
          () => path({transform: `${move} ${scale}`.trim()}),
        ][which]();
        layer.append(made);
        if (which > 0) return '';
        const ctm = stroke.getScreenCTM();
        const inStroke = samples.map((sample) => {
          if (!ctm) return 'no ctm';
          const point = new DOMPoint(sample.x, sample.y).matrixTransform(ctm.inverse());
          return stroke.isPointInStroke(point);
        });
        const box = stroke.getBBox();
        return ` (length ${Math.round(stroke.getTotalLength() * 100) / 100}, box ${[box.x, box.y, box.width, box.height].join(' ')}, ctm ${ctm ? [ctm.a, ctm.b, ctm.c, ctm.d, ctm.e, ctm.f].join(' ') : 'none'}, sample points in the stroke ${JSON.stringify(inStroke)})`;
      }, [index, points] as const);
      steps.push(`with ${variant}${fact} ${await centre()}`);
      await this.layer.evaluate((layer) => {
        for (const element of Array.from(layer.children)) if (element.hasAttribute('data-probe')) element.remove();
      });
    }
    const facts = await this.layer.evaluate((layer) => {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      for (const [name, value] of [['width', '100%'], ['height', '100%'], ['fill', 'rgb(0, 255, 0)'], ['stroke', 'none']]) rect.setAttribute(name, value);
      layer.append(rect);
      return `address ${location.search.slice(0, 40)}, history length ${history.length}`;
    });
    steps.push(`with a green rectangle drawn in the top layer (${facts}) ${await centre()}`);
    await this.layer.evaluate((layer) => {
      const cover = document.createElement('div');
      cover.style.cssText = 'position: absolute; inset: 0; z-index: 40; background-color: rgb(0, 0, 255);';
      layer.parentElement?.append(cover);
    });
    steps.push(`with a blue HTML box over the area ${await centre()}`);
    return steps.join('; ');
  }

  async dotAt(point: Point) {
    await this.draw([point]);
  }

  async pressToggle() {
    const pressed = await this.toggle.getAttribute('aria-pressed');
    await this.toggle.click();
    await this.expectScribble(pressed !== 'true');
  }

  async pressScribbleKeyOnList() {
    const pressed = await this.toggle.getAttribute('aria-pressed');
    await this.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await this.pressScribbleKey();
    await this.expectScribble(pressed !== 'true');
  }

  async pressOnItemAndMoveTo(itemName: string, tierName: string) {
    const [from, to] = await Promise.all([boxOf(this.tierList.item(itemName)), boxOf(this.tierList.tier(tierName))]);
    const start = centerOfBox(from);
    const end = centerOfBox(to);
    await this.press([start, {x: start.x + 10, y: start.y + 10}, {x: (start.x + end.x) / 2, y: (start.y + end.y) / 2}, end]);
  }

  zigzagFrom(start: Point, points: number): Point[] {
    return Array.from({length: points}, (_, index) => ({x: start.x + (index % 2) * ZIGZAG_SPAN, y: start.y + (index % 4 < 2 ? 0 : 6)}));
  }

  async chooseInkColour(name: InkColourName) {
    await this.inkColourButton.click();
    await this.page.getByRole('menuitemradio', {name, exact: true}).click();
    await expect(this.inkColourButton).toHaveAccessibleName(`Ink colour: ${name}`);
    await menuClosedOnto(this.page, this.inkColourButton);
  }

  async openInkColourMenu(): Promise<Locator> {
    await this.inkColourButton.click();
    const menu = this.page.getByRole('menu');
    await expect(menu).toBeVisible();
    return menu;
  }

  async removeLastNote() {
    await this.removeLastNoteButton.click();
  }

  async clear() {
    await this.clearButton.click();
  }

  async inkColoursOf(note: Locator): Promise<string[]> {
    return note.evaluate((element) => Array.from(element.children, (stroke) => getComputedStyle(stroke).stroke));
  }

  async inkTokens(): Promise<{dark: boolean; red: string; blue: string}> {
    return this.page.evaluate(() => {
      const root = document.documentElement;
      const token = (name: string) => getComputedStyle(root).getPropertyValue(name).trim();
      return {dark: root.classList.contains('dark'), red: token('--scribble-red'), blue: token('--scribble-blue')};
    });
  }

  async strokeCountOf(note: Locator): Promise<number> {
    return note.evaluate((element) => element.childElementCount);
  }

  async noteNames(): Promise<string[]> {
    return this.notes.evaluateAll((notes) => notes.map((note) => note.getAttribute('aria-label') ?? ''));
  }

  async controlNames(): Promise<string[]> {
    return this.controls.getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? ''));
  }

  async backgroundOf(button: Locator): Promise<string> {
    return button.evaluate((element) => getComputedStyle(element).backgroundColor);
  }

  async overlapOf(note: Locator, target: Locator): Promise<number> {
    const [ink, box] = await Promise.all([boxOf(note), boxOf(target)]);
    const width = Math.min(ink.x + ink.width, box.x + box.width) - Math.max(ink.x, box.x);
    const height = Math.min(ink.y + ink.height, box.y + box.height) - Math.max(ink.y, box.y);
    return width <= 0 || height <= 0 ? 0 : (width * height) / (ink.width * ink.height);
  }

  async boxes(...locators: Locator[]): Promise<Box[]> {
    return Promise.all(locators.map((locator) => boxOf(locator)));
  }
}
