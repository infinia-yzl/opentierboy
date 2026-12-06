import {packageItemId, rankingState, templateItemLabels} from '../support/links';
import {PhoneEditor} from '../pages/phone-editor';
import {expect, test} from '../support/test';

const TANKS = '/rank/overwatch/tank';
const FINALS = '/rank/reachthefinals/all';
const RANKING = rankingState('image-overwatch', {S: ['Winston'], A: ['D.Va'], '': ['Mauga', 'Zarya', 'Sigma']}, 'Tanks');
const RANKED = rankingState('image-overwatch', {S: ['Winston', 'Mauga'], A: ['D.Va'], C: ['Zarya']}, 'Tanks');
const FINALS_ITEMS = templateItemLabels('image-reachthefinals');
const ROW_NAMES = ['S', 'A', 'B', 'C', 'F'] as const;
const LONG_RANKED = rankingState('image-reachthefinals', Object.fromEntries(ROW_NAMES.map((row, index) => [row, FINALS_ITEMS.filter((_, at) => at % 5 === index)])), 'All of it');

const items = (names: readonly string[]) => names.map((name) => ({id: packageItemId('image-overwatch', name), ink: false}));

test.describe('phone editor', () => {
  test.use({viewport: {width: 390, height: 844}});

  let phone: PhoneEditor;
  test.beforeEach(({page}) => {
    phone = new PhoneEditor(page);
  });

  test('renders the rows, Mauga up next, and Skip and Undo when the page opens a list on a phone', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);

    await expect(phone.title).toHaveText('Tanks');
    await expect(phone.placeButton('S')).toBeVisible();
    await expect(phone.placeButton('F')).toBeVisible();
    await expect(phone.upNext.getByText('Mauga', {exact: true})).toBeVisible();
    await expect(phone.skipButton).toBeVisible();
    await expect(phone.undoButton).toBeVisible();
  });

  test('renders Zarya up next and Mauga in row S when the user taps row S', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);

    await phone.placeIn('S');

    await expect(phone.upNext.getByText('Zarya', {exact: true})).toBeVisible();
    await phone.seeAllButton.click();
    await expect.poll(() => phone.sheetRowNames('S')).toEqual(['Winston', 'Mauga']);
  });

  test('renders Mauga in row S when the user drags Mauga from Up next to row S with no pause first', {tag: '@mobile'}, async ({browserName}) => {
    test.skip(browserName !== 'chromium', 'The test sends touch events through the Chrome DevTools Protocol.');
    await phone.goto(TANKS, RANKING);

    await phone.touchDragTo('Mauga', 'S');

    await expect(phone.dragTile('Zarya')).toBeVisible();
    await phone.seeAllButton.click();
    await expect.poll(() => phone.sheetRowNames('S')).toEqual(['Winston', 'Mauga']);
  });

  test('renders Sigma in row A when the user drags Sigma from the queue to row A', {tag: '@mobile'}, async ({browserName}) => {
    test.skip(browserName !== 'chromium', 'The test sends touch events through the Chrome DevTools Protocol.');
    await phone.goto(TANKS, RANKING);

    await phone.touchDragTo('Sigma', 'A');

    await phone.seeAllButton.click();
    await expect.poll(() => phone.sheetRowNames('A')).toEqual(['D.Va', 'Sigma']);
  });

  test('renders Zarya up next and writes no new link when the user taps Skip', {tag: '@mobile'}, async ({page}) => {
    await phone.goto(TANKS, RANKING);
    const before = page.url();

    await phone.skipButton.click();

    await expect(phone.upNext.getByText('Zarya', {exact: true})).toBeVisible();
    expect(page.url()).toBe(before);
  });

  test('renders Mauga up next again when the user taps row S and then Undo', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);
    await phone.placeIn('S');
    await expect(phone.upNext.getByText('Zarya', {exact: true})).toBeVisible();

    await phone.undoButton.click();

    await expect(phone.upNext.getByText('Mauga', {exact: true})).toBeVisible();
  });

  test('renders Sigma in row A when the user taps Sigma and then row A in the sheet', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);
    await phone.seeAllButton.click();

    await phone.sheetItem('Sigma').click();
    await expect(phone.sheet.getByRole('status')).toHaveText(/Moving Sigma\. Tap a row\./);
    await phone.sheetRowTarget('A').click();

    await expect.poll(() => phone.sheetRowNames('A')).toEqual(['D.Va', 'Sigma']);
  });

  test('renders "All 4 ranked" with Share and More ways to share under the rows when every item is ranked', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKED);

    await expect(phone.ranked.getByText('All 4 ranked', {exact: true})).toBeVisible();
    await expect(phone.shareButton).toBeVisible();
    await expect(phone.moreWaysToShare).toBeVisible();
    await expect(phone.rowGroup('S')).toBeVisible();
  });

  test('renders every row of a long ranked list with no page scroll when the page opens it', {tag: '@mobile'}, async () => {
    await phone.goto(FINALS, LONG_RANKED);

    await expect(phone.rowGroup('F')).toBeInViewport({ratio: 1});
    await expect(phone.everyItem).toBeInViewport({ratio: 1});
    const heights = await phone.scrollHeights();
    expect(heights.page).toBeLessThanOrEqual(heights.window);
  });

  test.describe('3 device pixels per CSS pixel', () => {
    test.use({deviceScaleFactor: 3});

    test('returns the list from a screenshot of the page through the reader when the page opens a ranked list', {tag: '@mobile'}, async () => {
      await phone.goto(TANKS, RANKED);

      await expect.poll(async () => {
        const reading = await phone.stripFoundOnPage();
        return reading.ok ? {shape: reading.shape, title: reading.list.title, rows: reading.list.rows.map(row => row.items)} : reading;
      }, {message: 'the strip that the reader finds in a screenshot of the phone editor'}).toEqual({
        shape: 'bands',
        title: 'Tanks',
        rows: [items(['Winston', 'Mauga']), items(['D.Va']), [], items(['Zarya']), []],
      });
    });
  });

  test.describe('sideways', () => {
    test.use({viewport: {width: 844, height: 390}});

    test('renders Up next beside the rows when the phone screen is turned sideways', {tag: '@mobile'}, async ({isMobile}) => {
      test.skip(!isMobile, 'Only a touch screen held sideways shows the sideways layout.');
      await phone.goto(TANKS, RANKING);

      const rows = await phone.rows.boundingBox();
      const upNext = await phone.upNext.boundingBox();
      expect(rows && upNext && upNext.x >= rows.x + rows.width).toBe(true);
    });

    test('returns the list from a screenshot of the page through the reader when the phone screen is turned sideways', {tag: '@mobile'}, async ({isMobile}) => {
      test.skip(!isMobile, 'Only a touch screen turned sideways shows the sideways layout.');
      await phone.goto(TANKS, RANKED);

      await expect.poll(async () => {
        const reading = await phone.stripFoundOnPage();
        return reading.ok ? {shape: reading.shape, rows: reading.list.rows.map(row => row.items)} : reading;
      }, {message: 'the strip that the reader finds in a screenshot of the sideways phone editor'}).toEqual({
        shape: 'sideways bands',
        rows: [items(['Winston', 'Mauga']), items(['D.Va']), [], items(['Zarya']), []],
      });
    });
  });
});
