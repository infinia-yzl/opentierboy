import type {Page, TestInfo} from '@playwright/test';
import {modelSut} from '../support/model-sut';
import {expect, expectTierNames, SHARED_LINKS, test} from '../support/test';
import {packageItemId, rankingState, templateItemCount, v3LinkJson, v3State} from '../support/links';
import {attachCoverage, MODEL_PART_TIMEOUT, walkModel, walkParts} from '../support/machines';
import type {TierListPage} from '../pages/tier-list-page';
import {historyModel, historyViewOf, MAX_VERSIONS, type HistoryEvent, type HistorySnapshot} from '../models/history';
import {writeLineModel, writeLineViewOf, WRITES_PER_WINDOW, type WriteLineEvent, type WriteLineSnapshot} from '../models/write-line';
import {leavingModel, leavingViewOf, type LeavingEvent, type LeavingSnapshot} from '../models/leaving';
import {serveImageSite} from '../support/image-sites';

const TANKS = '/rank/overwatch/tank';
const TANK_COUNT = templateItemCount('image-overwatch', 'tank');

test.describe('history', () => {
  test.describe('Back', () => {
    test('writes the change as its own history entry when the user goes Back right after it', async ({tierList, site, page}) => {
      await site.goto('/about');
      await tierList.goto(TANKS, rankingState('image-overwatch', {'': ['Mauga', 'Winston']}));
      const opened = page.url();
      const entries = await tierList.historyLength();

      await tierList.drag.moveItemWithKeyboard('Mauga', ['ArrowUp'], {waitForLink: false});
      await tierList.goBackNow();

      await expect(page).toHaveURL(opened);
      await expect(tierList.itemsIn('F')).toHaveCount(0);
      await expect(tierList.itemsIn(tierList.unranked)).toHaveText(['Mauga', 'Winston']);
      expect(await tierList.historyLength()).toBe(entries + 1);
      await tierList.goForward();
      await expect(tierList.itemsIn('F')).toHaveText(['Mauga']);
    });

    test('renders the list of the entry before when the user goes Back in the same task as a change', async ({tierList, page}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      const opened = page.url();
      const rows = await tierList.tiers.count();

      await tierList.rows.addTierRowAndGoBackInTheSameTask();

      await expect(page).toHaveURL(opened);
      await expect(tierList.tiers).toHaveCount(rows);
      await expect(tierList.itemsIn('S')).toHaveText(['Mauga']);
    });

  });

  test.describe('quick changes', () => {
    test('writes 1 history entry per move when the user makes 3 quick keyboard moves', async ({tierList, page}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {'': ['Mauga', 'Winston', 'Sigma']}));
      const entries = await tierList.historyLength();

      for (const name of ['Mauga', 'Winston', 'Sigma']) {
        await tierList.drag.moveItemWithKeyboard(name, ['ArrowUp'], {waitForLink: false});
      }
      await expect(tierList.itemsIn('F')).toHaveCount(3);
      await expect.poll(() => tierList.historyLength(), {message: 'one history entry per move'}).toBe(entries + 3);

      for (const count of [2, 1, 0]) {
        await tierList.goBack();
        await expect(tierList.itemsIn('F')).toHaveCount(count);
      }
    });

    test('writes 1 history entry per rename when the user renames row S twice quickly', async ({tierList, page}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      const entries = await tierList.historyLength();

      await tierList.rows.renameTier('S', 'First', 'First', {waitForLink: false});
      await tierList.rows.renameTier('First', 'Second', 'Second', {waitForLink: false});
      await expect.poll(() => tierList.historyLength(), {message: 'one history entry per rename'}).toBe(entries + 2);

      await tierList.goBack();
      await expect(tierList.tiers.first()).toHaveAccessibleName('First');
      await tierList.goBack();
      await expect(tierList.tiers.first()).toHaveAccessibleName('S');
    });
  });

  test.describe('template pages', () => {
    test('renders the template items, and writes no history entry, when the user goes Back to the template path', async ({tierList, page}) => {
      await tierList.goto(TANKS);
      await tierList.drag.dragItemToTier('Mauga', 'S');
      await tierList.drag.dragItemToTier('Winston', 'A');
      const entries = await tierList.historyLength();

      await tierList.goBack();
      await tierList.goBack();

      await expect(page).toHaveURL(/\/rank\/overwatch\/tank$/);
      await expect(tierList.itemsIn('S')).toHaveCount(0);
      await expect(tierList.itemsIn(tierList.unranked)).toHaveCount(TANK_COUNT);
      expect(await tierList.historyLength()).toBe(entries);
      await tierList.goForward();
      await expect(tierList.itemsIn('S')).toHaveText(['Mauga']);
      await expect(tierList.itemsIn('A')).toHaveCount(0);
    });
  });

  test.describe('opened links', () => {
    for (const id of ['link-001', 'link-012', 'link-002']) {
      const link = SHARED_LINKS.find((entry) => entry.id === id)!;
      test(`writes no new state parameter and no extra history entry when the page opens a ${link.format} link (${id})`, async ({tierList, site, page}) => {
        await site.goto('/about');
        const entries = await tierList.historyLength();

        await tierList.goto(link.path, link.state);
        await expect(tierList.title).toHaveText(link.expected.title);
        const opened = new URL(`${link.path}?state=${link.state}`, page.url()).href;
        expect(page.url()).toBe(opened);
        expect(await tierList.historyLength()).toBe(entries + 1);

        await tierList.setTitle('Changed');
        await tierList.goBack();
        await expect(page).toHaveURL(opened);
        await expect(tierList.title).toHaveText(link.expected.title);
      });
    }

    test('writes no new state parameter and no extra history entry when the page opens a titled v3 link', async ({tierList, site, page}) => {
      const state = v3State({
        t: 'My v3 list', tp: 5, lp: 'right',
        r: [['S', [packageItemId('image-overwatch', 'Mauga')]], ['A', []], ['B', []], ['C', []], ['F', []], ['', [packageItemId('image-overwatch', 'Winston')]]],
      });
      await site.goto('/about');
      const entries = await tierList.historyLength();

      await tierList.goto(TANKS, state);
      await expect(tierList.title).toHaveText('My v3 list');
      const opened = new URL(`${TANKS}?state=${state}`, page.url()).href;
      expect(page.url()).toBe(opened);
      expect(await tierList.historyLength()).toBe(entries + 1);

      await tierList.setTitle('Changed');
      await tierList.goBack();
      await expect(page).toHaveURL(opened);
      await expect(tierList.title).toHaveText('My v3 list');
    });
  });

  test.describe('label settings', () => {
    test('writes no history entry when the user chooses Top and Hide Labels with the mouse on a template page', async ({tierList, page}) => {
      await tierList.goto(TANKS);
      const entries = await tierList.historyLength();

      await tierList.rows.chooseLabelPosition('Top');
      await tierList.rows.setItemLabelsVisible(false);
      expect(await tierList.historyLength(), 'the settings replace the current entry').toBe(entries);
      const withSettings = page.url();
      await tierList.drag.dragItemToTier('Winston', 'A');

      await tierList.goBack();
      await expect(page).toHaveURL(withSettings);
      await expect(tierList.itemsIn('A')).toHaveCount(0);
      await tierList.rows.openRowOptions();
      await expect(tierList.rows.rowOption('Top')).toBeChecked();
      await expect(tierList.rows.rowOption('Hide Labels')).toBeChecked();
      await tierList.closeMenus();
    });

    test('renders the label position Top when the user goes Back and Forward after a list change', async ({tierList, page}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {'': ['Mauga', 'Winston', 'Sigma']}));
      await tierList.drag.dragItemToTier('Mauga', 'S');
      const firstChange = page.url();
      await tierList.drag.dragItemToTier('Winston', 'A');
      await tierList.rows.chooseLabelPosition('Top');
      const withTop = page.url();

      await tierList.goBack();
      await expect(page).toHaveURL(firstChange);
      await expect(tierList.itemsIn('A')).toHaveCount(0);
      await tierList.rows.openRowOptions();
      await expect(tierList.rows.rowOption('Top')).toBeChecked();
      await expect(tierList.rows.rowOption('Show Labels')).toBeChecked();
      await tierList.closeMenus();
      await expect.poll(() => tierList.rows.tierLabelIsAbove('S', 'Mauga')).toBe(true);

      await tierList.goForward();
      await expect(page).toHaveURL(withTop);
      await expect(tierList.itemsIn('A')).toHaveText(['Winston']);
      await tierList.rows.openRowOptions();
      await expect(tierList.rows.rowOption('Top')).toBeChecked();
      await expect(tierList.rows.rowOption('Show Labels')).toBeChecked();
      await tierList.closeMenus();
    });

    test('renders the label settings of the link when the user goes Back to the editor from another page', async ({tierList, site}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.rows.chooseLabelPosition('Right');
      await tierList.rows.setItemLabelsVisible(false);

      await site.goto('/about');
      await tierList.goBack();
      await expect(tierList.itemsIn('S')).toHaveText(['']);
      await tierList.rows.openRowOptions();
      await expect(tierList.rows.rowOption('Right')).toBeChecked();
      await expect(tierList.rows.rowOption('Hide Labels')).toBeChecked();
      await tierList.closeMenus();
    });

  });

  test.describe('model', () => {
    const TRAY = ['Mauga', 'Winston', 'Sigma'];
    const LIST = rankingState('image-overwatch', {S: ['Reinhardt'], '': TRAY});

    const historySut = (tierList: TierListPage, page: Page, testInfo: TestInfo) => {
      let opened = '';
      let entries = 0;
      let addresses: string[] = [];
      let wrote = false;
      const step = (writes: boolean, act: () => Promise<void>) => async () => {
        wrote = writes;
        await act();
      };
      const rowAIn = (link: string): unknown => {
        if (link === opened) return [];
        const {r: rows} = v3LinkJson(link) as {r: unknown[][]};
        return rows.find((row) => row.at(-2) === 'A')?.at(-1);
      };
      return modelSut<HistorySnapshot, HistoryEvent>(page, {
        reset: async () => {
          await tierList.openAfterBlankPage(TANKS, LIST);
          opened = page.url();
          entries = await tierList.historyLength();
          addresses = [opened];
          wrote = false;
        },
        events: {
          CHANGE_LIST: step(true, () => tierList.drag.dragFirstUnrankedItemToTier('A')),
          BROWSER_BACK: step(false, () => tierList.goBack()),
          BROWSER_FORWARD: step(false, () => tierList.goForward()),
          CHOOSE_TOP: step(true, () => tierList.rows.chooseLabelPositionWithKeyboard('Top')),
          CHOOSE_LEFT: step(true, () => tierList.rows.chooseLabelPositionWithKeyboard('Left')),
          HIDE_ITEM_LABELS: step(true, () => tierList.rows.setItemLabelsVisibleWithKeyboard(false)),
          SHOW_ITEM_LABELS: step(true, () => tierList.rows.setItemLabelsVisibleWithKeyboard(true)),
        },
        states: {
          '*': async (_page, snapshot) => {
            const {version, versions, labelPosition, itemLabels} = historyViewOf(snapshot);
            const rows: Readonly<Record<string, readonly string[]>> = {
              S: ['Reinhardt'], A: TRAY.slice(0, version - 1), B: [], C: [], F: [], Unranked: TRAY.slice(version - 1),
            };
            await expectTierNames(tierList, Object.keys(rows));
            for (const [row, names] of Object.entries(rows)) {
              await expect.poll(() => tierList.itemNamesIn(row), {message: `the items of row ${row}`}).toEqual(names);
            }
            await expect(tierList.itemsIn('S')).toHaveText([itemLabels ? 'Reinhardt' : '']);
            await expect.poll(() => tierList.rows.tierLabelIsAbove('S', 'Reinhardt'), {message: `the label of row S should sit ${labelPosition === 'top' ? 'above' : 'beside'} its items`})
              .toBe(labelPosition === 'top');
            await expect.poll(() => rowAIn(page.url()), {message: `the address should hold version ${version}`})
              .toEqual(TRAY.slice(0, version - 1).map((name) => packageItemId('image-overwatch', name)));
            if (wrote) addresses[version - 1] = page.url();
            else await expect(page, `the address of version ${version}`).toHaveURL(addresses[version - 1]);
            await expect.poll(() => tierList.historyLength(), {message: `the tab's history should hold ${versions} versions`})
              .toBe(entries + versions - 1);
          },
        },
        testInfo,
        step: (name, body) => test.step(name, body),
      });
    };

    test.describe.configure({retries: 0});
    for (const part of walkParts(historyModel)) {
      test(`renders each version of the list when the user walks every transition of changes, Back and Forward (${part.name})`, async ({tierList, page}, testInfo) => {
        expect(TRAY).toHaveLength(MAX_VERSIONS - 1);
        test.setTimeout(MODEL_PART_TIMEOUT);
        const coverage = await walkModel(historyModel, historySut(tierList, page, testInfo), part);
        await attachCoverage(testInfo, historyModel, coverage, part);
      });
    }
  });

  test.describe('write line', () => {
    const LINE_TRAY = ['Mauga', 'Winston', 'Sigma', 'Zarya'];
    const LINE_LIST = rankingState('image-overwatch', {S: ['Reinhardt'], '': LINE_TRAY});
    const rowAOf = (link: string, opened: string): unknown => {
      if (link === opened) return [];
      const {r: rows} = v3LinkJson(link) as {r: unknown[][]};
      return rows.find((row) => row.at(-2) === 'A')?.at(-1);
    };
    const idsOfVersion = (version: number) => LINE_TRAY.slice(0, version - 1).map((name) => packageItemId('image-overwatch', name));
    const expectScreen = async (tierList: TierListPage, version: number) => {
      await expect.poll(() => tierList.itemNamesIn('A'), {message: `row A of version ${version} on screen`}).toEqual(LINE_TRAY.slice(0, version - 1));
      await expect.poll(() => tierList.itemNamesIn('Unranked'), {message: `the unranked items of version ${version} on screen`}).toEqual(LINE_TRAY.slice(version - 1));
    };
    const expectAddress = async (page: Page, opened: string, version: number) => {
      await expect.poll(() => rowAOf(page.url(), opened), {message: `the address should hold version ${version}`}).toEqual(idsOfVersion(version));
    };

    const writeLineSut = (tierList: TierListPage, page: Page, testInfo: TestInfo) => {
      let opened = '';
      let entries = 0;
      return modelSut<WriteLineSnapshot, WriteLineEvent>(page, {
        reset: async () => {
          await tierList.openAfterBlankPage(TANKS, LINE_LIST);
          opened = page.url();
          entries = await tierList.historyLength();
        },
        events: {
          CHANGE_LIST: () => tierList.drag.dragFirstUnrankedItemToTierOnScreen('A'),
          WINDOW_PASSES: () => tierList.passHistoryWindow(),
          BROWSER_BACK: () => tierList.goBack(),
          BROWSER_FORWARD: () => tierList.goForward(),
          RELOAD_PAGE: () => tierList.reloadWithList(),
          HIDE_PAGE: () => tierList.hidePage(),
          SHOW_PAGE: () => tierList.showPage(),
        },
        states: {
          '*': async (_page, snapshot) => {
            const view = writeLineViewOf(snapshot);
            await expectScreen(tierList, view.screen);
            await expectAddress(page, opened, view.address);
            await expect.poll(() => tierList.historyLength(), {message: `the tab's history should hold ${view.entries} entries of the list`})
              .toBe(entries + view.entries - 1);
            await tierList.expectSavingToast(view.saving);
          },
        },
        testInfo,
        step: (name, body) => test.step(name, body),
      });
    };

    test.describe.configure({retries: 0});
    for (const part of walkParts(writeLineModel)) {
      test(`renders each change at once and writes each as its own history entry when the user walks the write line (${part.name})`, async ({tierList, page}, testInfo) => {
        expect(LINE_TRAY).toHaveLength(4);
        test.setTimeout(MODEL_PART_TIMEOUT);
        await tierList.prepareHistoryBudget(WRITES_PER_WINDOW);
        const coverage = await walkModel(writeLineModel, writeLineSut(tierList, page, testInfo), part);
        await attachCoverage(testInfo, writeLineModel, coverage, part);
      });
    }

    test('writes one history entry for each of 4 changes, in their order, when the budget has room for 2 writes per window', async ({tierList, page}) => {
      await tierList.prepareHistoryBudget(2);
      await tierList.openAfterBlankPage(TANKS, LINE_LIST);
      const opened = page.url();
      const newEntries = await tierList.countNewHistoryEntries();
      for (let change = 0; change < 4; change++) await tierList.drag.dragFirstUnrankedItemToTierOnScreen('A');
      await expectScreen(tierList, 5);
      await expectAddress(page, opened, 3);
      expect(await newEntries()).toBe(2);
      await tierList.passHistoryWindow();
      await expectAddress(page, opened, 5);
      expect(await newEntries()).toBe(4);
      for (const version of [4, 3, 2, 1]) {
        await tierList.goBack();
        await expectScreen(tierList, version);
        await expectAddress(page, opened, version);
      }
    });

    test('renders the new title at once and writes it after the window when the title changes while the budget is used up', async ({tierList, page}) => {
      await tierList.prepareHistoryBudget(1);
      await tierList.openAfterBlankPage(TANKS, LINE_LIST);
      await tierList.drag.dragFirstUnrankedItemToTier('A');
      const saved = page.url();
      await tierList.setTitleOnScreen('Waiting title');
      expect(page.url()).toBe(saved);
      await tierList.passHistoryWindow();
      await expect.poll(() => (v3LinkJson(page.url()) as {t?: string}).t, {message: 'the title in the address'}).toBe('Waiting title');
      await tierList.goBack();
      await expect(page).toHaveURL(saved);
      await expect(tierList.title).not.toHaveText('Waiting title');
    });

    test('writes a label setting without a new history entry when the setting changes while a change waits', async ({tierList, page}) => {
      await tierList.prepareHistoryBudget(1);
      await tierList.openAfterBlankPage(TANKS, LINE_LIST);
      const opened = page.url();
      const newEntries = await tierList.countNewHistoryEntries();
      await tierList.drag.dragFirstUnrankedItemToTier('A');
      await tierList.drag.dragFirstUnrankedItemToTierOnScreen('A');
      await tierList.rows.chooseLabelPositionOnScreen('Top');
      await expectScreen(tierList, 3);
      await expectAddress(page, opened, 2);
      await tierList.passHistoryWindow();
      await tierList.passHistoryWindow();
      await expectAddress(page, opened, 3);
      expect(await newEntries()).toBe(2);
      await expect.poll(() => tierList.rows.tierLabelIsAbove('S', 'Reinhardt'), {message: 'the label of row S should sit above its items'}).toBe(true);
    });

    test('renders the change on screen and writes it one window later when the browser refuses its write', async ({tierList, page}) => {
      await tierList.prepareListWriteRefusals();
      await tierList.prepareHistoryBudget(2);
      await tierList.openAfterBlankPage(TANKS, LINE_LIST);
      const opened = page.url();
      await tierList.refuseNextListWrite();
      await tierList.drag.dragFirstUnrankedItemToTierOnScreen('A');
      await expectScreen(tierList, 2);
      expect(page.url()).toBe(opened);
      await tierList.expectSavingToast([0, 1]);
      await tierList.passHistoryWindow();
      await expectAddress(page, opened, 2);
      await tierList.expectSavingToast(null);
      await tierList.goBack();
      await expectScreen(tierList, 1);
      await expect(page).toHaveURL(opened);
    });

    test('writes no address on Home, and renders the written list after Back, when the user goes Home while a change waits', async ({tierList, page}) => {
      await tierList.prepareHistoryBudget(1);
      await tierList.openAfterBlankPage(TANKS, LINE_LIST);
      const opened = page.url();
      await tierList.drag.dragFirstUnrankedItemToTier('A');
      await tierList.drag.dragFirstUnrankedItemToTierOnScreen('A');
      await expectScreen(tierList, 3);
      await expectAddress(page, opened, 2);
      const home = new URL('/', opened).href;
      await tierList.clickHomeNow();
      await expect(page).toHaveURL(home);
      await tierList.passHistoryWindow();
      await expect(page).toHaveURL(home);
      await tierList.goBack();
      await expectScreen(tierList, 2);
      await expectAddress(page, opened, 2);
    });

    test('renders the list of the entry, and writes no entry, when the user presses Back while only a label setting waits', async ({tierList, page}) => {
      await tierList.prepareHistoryBudget(1);
      await tierList.openAfterBlankPage(TANKS, LINE_LIST);
      const opened = page.url();
      const newEntries = await tierList.countNewHistoryEntries();
      await tierList.drag.dragFirstUnrankedItemToTier('A');
      await tierList.rows.chooseLabelPositionOnScreen('Top');
      await expect.poll(() => tierList.rows.tierLabelIsAbove('S', 'Reinhardt'), {message: 'the label of row S should sit above its items at once'}).toBe(true);
      await tierList.goBack();
      await expectScreen(tierList, 1);
      await expect(page).toHaveURL(opened);
      await tierList.passHistoryWindow();
      await expect(page).toHaveURL(opened);
      expect(await newEntries()).toBe(1);
    });

    test('renders the change on screen and writes it one window later when the browser ignores its write', async ({tierList, page}) => {
      await tierList.prepareListWriteRefusals();
      await tierList.prepareHistoryBudget(2);
      await tierList.openAfterBlankPage(TANKS, LINE_LIST);
      const opened = page.url();
      await tierList.refuseNextListWrite({silently: true});
      await tierList.drag.dragFirstUnrankedItemToTierOnScreen('A');
      await expectScreen(tierList, 2);
      expect(page.url()).toBe(opened);
      await tierList.passHistoryWindow();
      await expectAddress(page, opened, 2);
    });
  });

  test.describe('model: leaving', () => {
    const LEAVE_TRAY = ['Mauga', 'Winston'];
    const LEAVE_LIST = rankingState('image-overwatch', {'': LEAVE_TRAY});
    const DROPPED = 'https://i.imgur.com/red.png';
    const DROPPED_NAME = 'red';

    const leavingSut = (tierList: TierListPage, page: Page, testInfo: TestInfo) => {
      let trip: {release: () => Promise<void>} | null = null;
      let opened = '';
      let entries = 0;
      const releaseTrip = async () => {
        const hold = trip;
        trip = null;
        await hold?.release();
      };
      const sut = modelSut<LeavingSnapshot, LeavingEvent>(page, {
        reset: async () => {
          await releaseTrip();
          await tierList.openAfterBlankPage(TANKS, LEAVE_LIST, {onBlankPage: async () => {
            trip = await tierList.holdTripHome();
          }});
          opened = page.url();
          entries = await tierList.historyLength();
        },
        events: {
          CHANGE_LIST: () => tierList.drag.moveFirstUnrankedItemUpWithKeyboard(),
          CLICK_HOME: () => tierList.clickHomeNow(),
          DROP_IMAGE_LINK: () => tierList.linkImages.dropImageAddressAndWaitForItem(DROPPED, DROPPED_NAME),
          HOME_ANSWERS: () => releaseTrip(),
          BROWSER_BACK: () => tierList.goBack(),
        },
        states: {
          '*': async (_page, snapshot) => {
            const view = leavingViewOf(snapshot);
            if (view.page === 'home') {
              await expect(page, 'the visitor should be on Home').toHaveURL(/^[^?]*\/$/);
              await expect(tierList.tiers).toHaveCount(0);
              return;
            }
            await expect(page).toHaveURL(new RegExp(`${TANKS}\\?`));
            const changes = view.version - 1 + (view.imageAdded ? 1 : 0);
            await expect.poll(() => tierList.itemNamesIn('F')).toEqual(view.version === 2 ? ['Mauga'] : []);
            await expect.poll(() => tierList.itemNamesIn('Unranked'))
              .toEqual([...(view.version === 2 ? LEAVE_TRAY.slice(1) : LEAVE_TRAY), ...(view.imageAdded ? [DROPPED_NAME] : [])]);
            if (changes === 0) {
              expect(page.url(), 'the address should hold the list as opened').toBe(opened);
            } else {
              await expect(page).not.toHaveURL(opened);
            }
            await expect.poll(() => tierList.historyLength(), {message: 'one history entry per change, and one for Home after Back from it'})
              .toBe(entries + changes + (view.homeAhead ? 1 : 0));
          },
        },
        testInfo,
        step: (name, body) => test.step(name, body),
      });
      return {sut, releaseTrip};
    };

    test.describe.configure({retries: 0});
    for (const part of walkParts(leavingModel)) {
      test(`renders Home, or the editor with each change written, when the user clicks the link to Home (${part.name})`, async ({tierList, page}, testInfo) => {
        test.setTimeout(MODEL_PART_TIMEOUT);
        await serveImageSite(page, 'i.imgur.com');
        const {sut, releaseTrip} = leavingSut(tierList, page, testInfo);
        try {
          const coverage = await walkModel(leavingModel, sut, part);
          await attachCoverage(testInfo, leavingModel, coverage, part);
        } finally {
          await releaseTrip();
        }
      });
    }
  });
});
