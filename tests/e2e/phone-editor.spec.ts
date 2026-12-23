import {packageItemId, rankingState, templateItemLabels, v3State} from '../support/links';
import {scanForViolations} from '../support/accessibility';
import {PhoneEditor} from '../pages/phone-editor';
import {expect, test} from '../support/test';

const TANKS = '/rank/overwatch/tank';
const FINALS = '/rank/reachthefinals/all';
const RANKING = rankingState('image-overwatch', {S: ['Winston'], A: ['D.Va'], '': ['Mauga', 'Zarya', 'Sigma']}, 'Tanks');
const RANKED = rankingState('image-overwatch', {S: ['Winston', 'Mauga'], A: ['D.Va'], C: ['Zarya']}, 'Tanks');
const FULL_ROW = rankingState('image-overwatch', {S: ['Winston', 'Mauga', 'D.Va', 'Sigma', 'Orisa', 'Roadhog', 'Reinhardt', 'Ramattra'], '': ['Zarya', 'Hazard']}, 'Tanks');
const FINALS_ITEMS = templateItemLabels('image-reachthefinals');
const ROW_NAMES = ['S', 'A', 'B', 'C', 'F'] as const;
const LONG_RANKED = rankingState('image-reachthefinals', Object.fromEntries(ROW_NAMES.map((row, index) => [row, FINALS_ITEMS.filter((_, at) => at % 5 === index)])), 'All of it');

const OTHER_SITE = v3State({t: 'Tanks', r: [
  ['tier-s', 'S', [packageItemId('image-overwatch', 'Winston')]], ['tier-a', 'A', []], ['uncategorized', '', [{u: 'https://images.example.org/red.png', c: 'Red square'}, packageItemId('image-overwatch', 'Mauga')]],
]});

const NO_PIXEL_RATIO_SKIP = "Playwright's Firefox does not apply deviceScaleFactor: the page reports a pixel ratio of 1";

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
    await expect.poll(() => phone.rowNames('S')).toEqual(['Winston', 'Mauga']);
  });

  test('renders the tile buttons for Winston with no new link when the user taps Winston in row S', {tag: '@mobile'}, async ({page}) => {
    await phone.goto(TANKS, RANKING);
    const before = page.url();

    await phone.rowTile('Winston').click();

    await expect(phone.tileToolbar).toHaveAccessibleName('Winston, in S, 1 of 1');
    await expect(phone.selectionNotice('Winston')).toBeVisible();
    await expect.poll(() => phone.rowNames('S')).toEqual(['Winston']);
    expect(page.url()).toBe(before);
  });

  test('renders Winston in row A and Mauga still up next when the user drags Winston from row S to row A', {tag: '@mobile'}, async ({browserName}) => {
    test.skip(browserName !== 'chromium', 'The test sends touch events through the Chrome DevTools Protocol.');
    await phone.goto(TANKS, RANKING);

    await phone.touchDragTo('Winston', 'A', phone.rowTile('Winston'));

    await expect(phone.upNext.getByText('Mauga', {exact: true})).toBeVisible();
    await expect.poll(() => phone.rowNames('A')).toEqual(['D.Va', 'Winston']);
    await expect.poll(() => phone.rowNames('S')).toEqual([]);
  });

  test('renders Mauga in row S when the user drags Mauga from Up next to row S with no pause first', {tag: '@mobile'}, async ({browserName}) => {
    test.skip(browserName !== 'chromium', 'The test sends touch events through the Chrome DevTools Protocol.');
    await phone.goto(TANKS, RANKING);

    await phone.touchDragTo('Mauga', 'S');

    await expect(phone.dragTile('Zarya')).toBeVisible();
    await expect.poll(() => phone.rowNames('S')).toEqual(['Winston', 'Mauga']);
  });

  test('renders Sigma in row A when the user drags Sigma from the queue to row A', {tag: '@mobile'}, async ({browserName}) => {
    test.skip(browserName !== 'chromium', 'The test sends touch events through the Chrome DevTools Protocol.');
    await phone.goto(TANKS, RANKING);

    await phone.touchDragTo('Sigma', 'A');

    await expect.poll(() => phone.rowNames('A')).toEqual(['D.Va', 'Sigma']);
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

  test('renders the same tile elements in every row when the user taps Winston in row S of a list being ranked', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);
    await phone.markTile('Winston');
    await phone.markTile('D.Va');

    await phone.rowTile('Winston').click();

    await expect(phone.tileToolbar).toBeVisible();
    expect(await phone.tileStillMarked('Winston')).toBe(true);
    expect(await phone.tileStillMarked('D.Va')).toBe(true);
  });

  test('renders More actions first, Done last and no Delete button in the tile buttons when the user taps Winston', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKED);

    await phone.rowTile('Winston').click();

    const names = await phone.toolbarButtonNames();
    expect(names[0]).toBe('More actions for Winston');
    expect(names.at(-1)).toBe('Done');
    expect(names).not.toContain('Delete Winston');
  });

  test('renders Winston after Mauga and then first in row A when the user taps Winston, Move right and Move to the row below', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKED);
    await phone.rowTile('Winston').click();

    await phone.changeLink(() => phone.toolbarButton('Move Winston right').click());
    await expect.poll(() => phone.rowNames('S')).toEqual(['Mauga', 'Winston']);
    await expect(phone.toolbarButton('Move Winston right')).toBeDisabled();
    await phone.changeLink(() => phone.toolbarButton('Move Winston to the row below').click());

    await expect.poll(() => phone.rowNames('A')).toEqual(['Winston', 'D.Va']);
    await expect(phone.tileToolbar).toHaveAccessibleName('Winston, in A, 1 of 2');
    await phone.selectionNotice('Winston').getByRole('button', {name: 'Done', exact: true}).click();
    await expect(phone.tileToolbar).toHaveCount(0);
  });

  test('renders every item of row S and slim rows for the rest when the user taps +3 in a row with eight items', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, FULL_ROW);
    await expect.poll(() => phone.rowNames('S')).toHaveLength(5);

    await phone.openRowButton('S').click();

    await expect.poll(() => phone.rowNames('S')).toEqual(['Winston', 'Mauga', 'D.Va', 'Sigma', 'Orisa', 'Roadhog', 'Reinhardt', 'Ramattra']);
    await expect(phone.rowOf('A')).toHaveText(/0 items/);
    await phone.showLessButton('S').click();
    await expect(phone.openRowButton('S')).toBeVisible();
  });

  test('renders a note and then no note when the user turns the pen on, draws on row S and taps Remove last note', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);

    await phone.penButton.click();
    await expect(phone.penButton).toHaveAttribute('aria-pressed', 'true');
    await phone.inkColour('Blue').click();
    await expect(phone.inkColour('Blue')).toHaveAttribute('aria-checked', 'true');
    await phone.drawStrokeOn(phone.rowOf('S'));
    await expect(phone.scribbleLayer).toHaveAccessibleName('Scribbles: 1 note');

    await phone.removeLastNoteButton.click();

    await expect(phone.scribbleLayer).toHaveAccessibleName('Scribbles: no notes');
    await expect(phone.removeLastNoteButton).toBeDisabled();
  });

  test('renders Mauga out of row S and then back when the user deletes Mauga from More actions and taps Undo', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKED);
    await phone.rowTile('Mauga').click();

    await phone.toolbarButton('More actions for Mauga').click();
    await phone.changeLink(() => phone.page.getByRole('menuitem', {name: 'Delete Mauga', exact: true}).click());

    await expect.poll(() => phone.rowNames('S')).toEqual(['Winston']);
    await expect(phone.tileToolbar).toHaveCount(0);
    await phone.undoButton.click();
    await expect.poll(() => phone.rowNames('S')).toEqual(['Winston', 'Mauga']);
  });

  test('renders Sigma up next when the user opens all of Up next, taps Sigma and taps Rank it next', {tag: '@mobile'}, async ({page}) => {
    await phone.goto(TANKS, RANKING);
    const before = page.url();

    await phone.showAllUpNext.click();
    await expect.poll(() => phone.upNextNames()).toEqual(['Mauga', 'Zarya', 'Sigma']);
    await phone.upNextTile('Sigma').click();
    await phone.page.getByRole('button', {name: 'Rank it next', exact: true}).click();

    await expect(phone.upNext.getByText('Sigma', {exact: true})).toBeVisible();
    expect(page.url()).toBe(before);
  });

  test('renders the new row names and order when the user renames row A, moves it up and removes row F in Edit rows', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);
    await phone.openEditRows();

    await phone.rowNameBox('A').fill('Great');
    await phone.changeLink(() => phone.rowNameBox('A').press('Enter'));
    await phone.changeLink(() => phone.editRowButton('Move', 'Great', 'up').click());
    await phone.changeLink(() => phone.editRowButton('Remove', 'F').click());

    await expect.poll(() => phone.editRowNames()).toEqual(['Great', 'S', 'B', 'C']);
    await phone.changeLink(() => phone.addRowButton.click());
    await expect.poll(() => phone.editRowNames()).toHaveLength(5);
    await phone.editRowsDone.click();
    await expect(phone.editRowsPanel).toHaveCount(0);
  });

  test('renders the notice "Images from other sites" with Load when the page opens a list with an image from an unknown site', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, OTHER_SITE);

    await expect(phone.imageSitesNotice).toBeVisible();
    await expect(phone.imageSitesNotice.getByRole('listitem')).toHaveText(['images.example.org']);
    await expect(phone.imageSitesNotice.getByRole('button', {name: 'Load', exact: true})).toBeVisible();
  });

  test('renders each ranked tile as a named button beside the place button when the page opens a list being ranked', {tag: '@mobile'}, async () => {
    await phone.goto(TANKS, RANKING);

    await expect(phone.placeButton('S')).toBeVisible();
    await expect(phone.placeButton('S').getByRole('button')).toHaveCount(0);
    await expect(phone.rows.getByRole('button', {name: 'Winston', exact: true})).toBeVisible();
  });

  for (const [what, open] of [
    ['a list being ranked', (p: PhoneEditor) => p.goto(TANKS, RANKING)],
    ['a ranked list', (p: PhoneEditor) => p.goto(TANKS, RANKED)],
    ['a selected tile', async (p: PhoneEditor) => { await p.goto(TANKS, RANKED); await p.rowTile('Winston').click(); await expect(p.tileToolbar).toBeVisible(); }],
    ['an open row', async (p: PhoneEditor) => { await p.goto(TANKS, FULL_ROW); await p.openRowButton('S').click(); await expect(p.showLessButton('S')).toBeVisible(); }],
    ['all of Up next', async (p: PhoneEditor) => { await p.goto(TANKS, RANKING); await p.showAllUpNext.click(); await expect(p.upNextList).toBeVisible(); }],
    ['Edit rows', async (p: PhoneEditor) => { await p.goto(TANKS, RANKING); await p.openEditRows(); }],
    ['the pen', async (p: PhoneEditor) => { await p.goto(TANKS, RANKING); await p.penButton.click(); await expect(p.penControls).toBeVisible(); }],
  ] as const) {
    test(`renders no WCAG 2.1 A or AA violation when the phone editor opens ${what}`, {tag: '@mobile'}, async () => {
      await open(phone);

      expect(await scanForViolations(phone.page)).toEqual([]);
    });
  }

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

    test('returns the list from a screenshot of the page through the reader when the page opens a ranked list', {tag: '@mobile'}, async ({browserName}) => {
      test.skip(browserName === 'firefox', NO_PIXEL_RATIO_SKIP);
      await phone.goto(TANKS, RANKED);

      expect(await phone.pixelRatio(), 'the pixel ratio that the page reports').toEqual({devicePixelRatio: 3, resolution: true});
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
