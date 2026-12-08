import type {Page, TestInfo} from '@playwright/test';
import type {StripReading} from '@/lib/strip';
import {
  LOOK_NAMES, magicBorderModel, magicBorderViewOf, STORED_LOOK, type MagicBorderEvent, type MagicBorderLook, type MagicBorderSnapshot, type MagicBorderView,
} from '../models/magic-border';
import type {SitePage} from '../pages/site-page';
import type {TierListPage} from '../pages/tier-list-page';
import {imageFile} from '../support/image-sites';
import {packageItemId, rankingState, templateItemLabels} from '../support/links';
import {attachCoverage, MODEL_PART_TIMEOUT, walkModel, walkParts} from '../support/machines';
import {modelSut} from '../support/model-sut';
import {pngFile, pngWithoutSnapshot} from '../support/snapshot-files';
import {expect, test} from '../support/test';

const TANKS = '/rank/overwatch/tank';
const FINALS = '/rank/reachthefinals/all';
const BLANK_LIST = '/rank';
const TITLE = 'Tanks, season 9';
const RANKED = {S: ['Winston', 'D.Va'], A: ['Zarya'], C: ['Roadhog', 'Orisa', 'Sigma']};
const UNRANKED = ['Ramattra', 'Mauga'];
const LIST = rankingState('image-overwatch', {...RANKED, '': UNRANKED}, TITLE);
const OTHER_RANKED = {S: ['Mauga'], A: ['Sigma', 'Winston']};
const OTHER_LIST = rankingState('image-overwatch', {...OTHER_RANKED, '': ['Zarya']}, 'Tanks, season 10');
const RANKED_NAMES = [...RANKED.S, ...RANKED.A, ...RANKED.C];
const TANKS_NOT_RANKED = templateItemLabels('image-overwatch', 'tank').filter((label) => !RANKED_NAMES.includes(label));
const LOOKS: MagicBorderLook[] = ['starry', 'screentone', 'speed'];

const items = (names: readonly string[]) => names.map((name) => ({id: packageItemId('image-overwatch', name), ink: false}));

const HELD_LIST: StripReading = {
  ok: true,
  list: {
    title: TITLE,
    titleCut: false,
    rows: [
      {name: 'S', items: items(RANKED.S)},
      {name: 'A', items: items(RANKED.A)},
      {name: 'B', items: []},
      {name: 'C', items: items(RANKED.C)},
      {name: 'F', items: []},
    ],
    unranked: [],
    template: {set: 'image-overwatch', tag: 'tank'},
  },
};

test.describe('magic border', () => {
  test.describe('strip', () => {
    for (const look of LOOKS) {
      test(`renders a ${look} strip with the title, the rows and each item in it when the user chooses ${LOOK_NAMES[look]}`, async ({site, tierList}) => {
        await tierList.goto(TANKS, LIST);
        await site.appearanceMenuReady();
        if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
        await tierList.magicBorder.expectList(look, HELD_LIST);
      });
    }

    test.describe('2 device pixels per CSS pixel', () => {
      test.use({deviceScaleFactor: 2});

      for (const look of LOOKS) {
        test(`renders a ${look} strip with the list in it when the screen has 2 device pixels per CSS pixel`, async ({site, tierList}) => {
          await tierList.goto(TANKS, LIST);
          await site.appearanceMenuReady();
          if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
          await tierList.magicBorder.expectList(look, HELD_LIST);
        });
      }
    });

    for (const look of LOOKS) {
      test(`renders a ${look} strip with the list in it when the page is in dark mode`, async ({page, site, tierList}) => {
        await page.emulateMedia({colorScheme: 'dark'});
        await tierList.goto(TANKS, LIST);
        await site.appearanceMenuReady();
        if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
        await tierList.magicBorder.expectList(look, HELD_LIST);
      });
    }

    test('renders the grip of row A to the left of the strip, and the list in the strip, when the pointer is over row A', async ({tierList}) => {
      await tierList.goto(TANKS, LIST);
      await tierList.tier('A').hover();
      await expect(tierList.rowGrip('A')).toBeVisible();
      const grip = await tierList.sizeOf(tierList.rowGrip('A'));
      expect(grip.width).toBe(36);
      await tierList.magicBorder.expectList('starry', HELD_LIST);
    });

    test('renders a strip with the list in it when the pointer is over the grip of row A', async ({tierList}) => {
      await tierList.goto(TANKS, LIST);
      await tierList.tier('A').hover();
      await tierList.rowGrip('A').hover();
      await tierList.magicBorder.expectList('starry', HELD_LIST);
    });

    test('renders a strip with the new title in it when the user renames the list', async ({tierList}) => {
      await tierList.goto(TANKS, LIST);
      await tierList.magicBorder.expectList('starry', HELD_LIST);
      await tierList.setTitle('Tanks, season 10');
      await tierList.magicBorder.expectList('starry', {ok: true, list: {...(HELD_LIST.ok ? HELD_LIST.list : null)!, title: 'Tanks, season 10'}});
    });

    test('renders a strip with the rows and the template in it at its new size when the window becomes 900 px wide', async ({page, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await tierList.magicBorder.expectList('starry', HELD_LIST);
      const before = await tierList.magicBorder.stripBox();
      await page.setViewportSize({width: 900, height: 720});
      await expect.poll(async () => (await tierList.magicBorder.stripBox()).width).toBeLessThan(before.width);
      const {title: _title, titleCut: _titleCut, ...rest} = HELD_LIST.ok ? HELD_LIST.list : {title: '', titleCut: false, rows: [], unranked: []};
      await tierList.magicBorder.expectListWithoutTitle('starry', rest);
    });
  });

  test.describe('freeze frame', () => {
    for (const look of LOOKS) {
      test(`renders a ${look} strip with the list in it in the Freeze Frame picture when the user chooses ${LOOK_NAMES[look]}`, async ({site, tierList}) => {
        await tierList.goto(TANKS, LIST);
        await site.appearanceMenuReady();
        if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
        await tierList.share.capturePreview();
        expect(await tierList.share.stripInDownloadedPicture(look)).toEqual(HELD_LIST);
      });
    }

    for (const [frame, name] of [['Landscape', 'landscape'], ['Square', 'square'], ['Portrait', 'portrait']] as const) {
      test(`renders a strip with the list in it in the ${frame} picture when the user chooses that size`, async ({tierList}) => {
        await tierList.goto(TANKS, LIST);
        await tierList.share.capturePreview(frame);
        expect(await tierList.share.stripInDownloadedPicture('starry', name)).toEqual(HELD_LIST);
      });
    }

    test('renders a picture without a strip when Magic Border is off', async ({site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      await site.chooseMagicBorder('Off');
      await site.turnMagicBorderOffButton.click();
      await tierList.share.capturePreview();
      for (const look of LOOKS) expect((await tierList.share.stripInDownloadedPicture(look)).ok, `the picture read as ${look}`).toBe(false);
    });
  });

  test.describe('reader', () => {
    for (const look of LOOKS) {
      test(`renders a ${look} strip that the reader finds in a screenshot of the whole page when the user chooses ${LOOK_NAMES[look]}`, async ({site, tierList}) => {
        await tierList.goto(TANKS, LIST);
        await site.appearanceMenuReady();
        if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
        await tierList.magicBorder.expectFound(look, HELD_LIST.list);
      });

      test(`renders a ${look} strip that the reader finds in a screenshot of the whole page when the page is in dark mode`, async ({page, site, tierList}) => {
        await page.emulateMedia({colorScheme: 'dark'});
        await tierList.goto(TANKS, LIST);
        await site.appearanceMenuReady();
        if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
        await tierList.magicBorder.expectFound(look, HELD_LIST.list);
      });

      test(`renders a Freeze Frame picture in which the reader finds the ${look} strip when the user chooses ${LOOK_NAMES[look]}`, async ({site, tierList}) => {
        await tierList.goto(TANKS, LIST);
        await site.appearanceMenuReady();
        if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
        await tierList.share.capturePreview();
        expect(await tierList.share.stripFoundInDownloadedPicture()).toMatchObject({ok: true, look, list: HELD_LIST.list});
      });
    }

    test.describe('2 device pixels per CSS pixel', () => {
      test.use({deviceScaleFactor: 2});

      for (const look of LOOKS) {
        test(`renders a ${look} strip that the reader finds in a screenshot when the screen has 2 device pixels per CSS pixel`, async ({site, tierList}) => {
          await tierList.goto(TANKS, LIST);
          await site.appearanceMenuReady();
          if (look !== 'starry') await site.chooseMagicBorder(LOOK_NAMES[look]);
          await tierList.magicBorder.expectFound(look, HELD_LIST.list);
        });
      }
    });

    for (const [frame] of [['Landscape'], ['Square'], ['Portrait']] as const) {
      test(`renders a ${frame} picture in which the reader finds the strip when the user chooses that size`, async ({tierList}) => {
        await tierList.goto(TANKS, LIST);
        await tierList.share.capturePreview(frame);
        expect(await tierList.share.stripFoundInDownloadedPicture()).toMatchObject({ok: true, look: 'starry', list: HELD_LIST.list});
      });
    }

    test('renders a page and a Freeze Frame picture in which the reader finds no list when Magic Border is off', async ({site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      await site.chooseMagicBorder('Off');
      await site.turnMagicBorderOffButton.click();
      await tierList.magicBorder.expectNotFound();
      await tierList.share.capturePreview();
      expect((await tierList.share.stripFoundInDownloadedPicture()).ok).toBe(false);
    });
  });

  test.describe('opening', () => {
    test('renders the list of a screenshot, one Back step away, when the user drops it and clicks "Open list" on its tile', async ({site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      const screenshot = await tierList.magicBorder.screenshotFile();
      await tierList.goto(TANKS, OTHER_LIST);
      await tierList.magicBorder.dropScreenshot(screenshot);
      await expect(tierList.magicBorder.foundListAnnouncement).toBeVisible();
      await tierList.magicBorder.openListOfPicture();
      expect(await Promise.all(['S', 'A', 'C', 'Unranked'].map((row) => tierList.itemNamesIn(row)))).toEqual([RANKED.S, RANKED.A, RANKED.C, TANKS_NOT_RANKED]);
      await tierList.goBack();
      expect(await Promise.all(['S', 'A', 'Unranked'].map((row) => tierList.itemNamesIn(row)))).toEqual([OTHER_RANKED.S, OTHER_RANKED.A, ['Zarya', 'screenshot']]);
      await expect(tierList.magicBorder.openListButton('screenshot')).toBeVisible();
    });

    test('renders the ranked items by name and the rest of the template in Unranked when a shared 77-item list opens', async ({site, tierList}) => {
      const ranked = {S: ['AKM'], A: ['ARN-220', 'BREACH CHARGE', 'CL-40']};
      const pool = templateItemLabels('image-reachthefinals').filter((label) => ![...ranked.S, ...ranked.A].includes(label)).slice(0, 73);
      await tierList.goto(FINALS, rankingState('image-reachthefinals', {...ranked, '': pool}, 'THE FINALS - All Items'));
      await site.appearanceMenuReady();
      const {buffer} = await tierList.share.downloadCapturedImage();
      await tierList.goto(BLANK_LIST);
      await tierList.magicBorder.dropScreenshot(pngFile('screenshot.png', pngWithoutSnapshot(buffer)));
      await tierList.magicBorder.openListOfPicture();
      expect(await Promise.all(['S', 'A', 'Unranked'].map((row) => tierList.itemNamesIn(row)))).toEqual([ranked.S, ranked.A, pool]);
      expect(new URL(tierList.page.url()).pathname).toBe('/rank/the-finals/all');
    });

    test('renders the shared Unranked items, without the rest of the template, when an image of a list with nothing ranked opens', async ({site, tierList}) => {
      const pool = ['Zarya', 'Sigma', 'Mauga'];
      await tierList.goto(TANKS, rankingState('image-overwatch', {'': pool}, 'Rank these tanks'));
      await site.appearanceMenuReady();
      const {buffer} = await tierList.share.downloadCapturedImage();
      await tierList.goto(BLANK_LIST);
      await tierList.magicBorder.dropScreenshot(pngFile('screenshot.png', pngWithoutSnapshot(buffer)));
      await tierList.magicBorder.openListOfPicture();
      expect(await Promise.all(['S', 'Unranked'].map((row) => tierList.itemNamesIn(row)))).toEqual([[], pool]);
    });

    test('renders the picture as an item without "Open list" when the user drops a picture without a border', async ({tierList}) => {
      await tierList.goto(TANKS, OTHER_LIST);
      await tierList.magicBorder.dropPictureAndWaitForCheck(imageFile('red-square.png'), 'red-square');
      await expect(tierList.magicBorder.openListButton('red-square')).toHaveCount(0);
    });

    test('renders the list of a screenshot in the editor, one Back step from the home page, when the user drops it there', async ({site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      const screenshot = await tierList.magicBorder.screenshotFile();
      await site.gotoHome();
      await site.openListOfPicture(screenshot);
      await tierList.ready();
      expect(await Promise.all(['S', 'A', 'C', 'Unranked'].map((row) => tierList.itemNamesIn(row)))).toEqual([RANKED.S, RANKED.A, RANKED.C, TANKS_NOT_RANKED]);
      await tierList.goBack();
      await expect(site.openFreezeFrameButton).toBeVisible();
    });

    test('renders an upload cut out of the screenshot without its label when the user opens the list of the screenshot', async ({site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      await tierList.deviceImages.addItemsFromDevice([imageFile('red-square.png')]);
      await tierList.drag.moveItemWithKeyboard('red-square', ['ArrowUp']);
      expect(await tierList.itemNamesIn('F')).toEqual(['red-square']);
      const screenshot = await tierList.magicBorder.screenshotFile();
      await tierList.goto(TANKS, OTHER_LIST);
      await tierList.magicBorder.dropScreenshot(screenshot);
      await tierList.magicBorder.openListOfPicture();
      expect(await tierList.itemNamesIn('F')).toEqual(['Picture 1 of 1 in row F']);
      const [red, green, blue] = await tierList.magicBorder.meanColourOfPictureIn('F');
      expect({red: red > 200, green: green < 60, blue: blue < 60}, `the mean colour ${red}, ${green}, ${blue} should be red`).toEqual({red: true, green: true, blue: true});
    });
  });

  test.describe('warning', () => {
    test('renders the warning with the focus on the button that leaves the border on when the user chooses Off', async ({site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      await site.chooseMagicBorder('Off');
      await expect(site.magicBorderWarning).toBeVisible();
      await expect(site.magicBorderWarning).toContainText('Some features will stop working.');
      await expect(site.keepMagicBorderButton).toBeFocused();
      await expect(site.dontRemindCheckbox).not.toBeChecked();
      await site.keepMagicBorderButton.click();
      await expect(site.magicBorderWarning).toBeHidden();
      await tierList.magicBorder.expectList('starry', HELD_LIST);
    });

    test('renders no strip and no warning on the next Off when the user ticks the checkbox and turns the border off', async ({site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      await site.chooseMagicBorder('Off');
      await site.dontRemindCheckbox.check();
      await site.turnMagicBorderOffButton.click();
      await tierList.magicBorder.expectNoStrip();
      await site.chooseMagicBorder('Screentone');
      await tierList.magicBorder.expectList('screentone', HELD_LIST);
      await site.chooseMagicBorder('Off');
      await expect(site.magicBorderWarning).toBeHidden();
      await tierList.magicBorder.expectNoStrip();
    });

    test('renders the strip and Starry checked when the user closes the warning with Escape', async ({page, site, tierList}) => {
      await tierList.goto(TANKS, LIST);
      await site.appearanceMenuReady();
      await site.chooseMagicBorder('Off');
      await expect(site.magicBorderWarning).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(site.magicBorderWarning).toBeHidden();
      await tierList.magicBorder.expectList('starry', HELD_LIST);
      expect(await site.checkedMagicBorder()).toEqual(['Starry']);
    });
  });

  test.describe('model', () => {
    const expectMagicBorder = async (site: SitePage, tierList: TierListPage, view: MagicBorderView) => {
      if (view.warning === 'closed') {
        await expect(site.magicBorderWarning).toBeHidden();
      } else {
        await expect(site.magicBorderWarning).toBeVisible();
        await expect(site.keepMagicBorderButton).toBeVisible();
        if (view.warning === 'ticked') await expect(site.dontRemindCheckbox).toBeChecked();
        else await expect(site.dontRemindCheckbox).not.toBeChecked();
      }
      if (view.warning === 'closed') {
        if (view.look === 'off') await tierList.magicBorder.expectNoStrip();
        else await tierList.magicBorder.expectList(view.look, HELD_LIST);
      }
      expect(await site.storedValue('otb-magic-border'), 'the stored Magic Border').toBe(STORED_LOOK[view.look]);
      expect(await site.storedValue('otb-magic-border-reminder'), 'the stored reminder').toBe(view.reminds ? null : 'off');
      if (view.warning === 'closed') expect(await site.checkedMagicBorder(), 'the checked Magic Border choice').toEqual([LOOK_NAMES[view.look]]);
    };

    const magicBorderSut = (site: SitePage, tierList: TierListPage, page: Page, testInfo: TestInfo) => {
      const inAppearanceMenu = (choose: () => Promise<void>) => async () => {
        await site.appearanceMenuReady();
        await choose();
      };
      return modelSut<MagicBorderSnapshot, MagicBorderEvent>(page, {
        reset: async () => {
          await tierList.openAsNewBrowser(TANKS, LIST);
          await site.appearanceMenuReady();
        },
        events: {
          CHOOSE_STARRY: inAppearanceMenu(() => site.chooseMagicBorder('Starry')),
          CHOOSE_SCREENTONE: inAppearanceMenu(() => site.chooseMagicBorder('Screentone')),
          CHOOSE_SPEED_LINES: inAppearanceMenu(() => site.chooseMagicBorder('Speed lines')),
          CHOOSE_OFF: inAppearanceMenu(() => site.chooseMagicBorder('Off')),
          TICK_DONT_REMIND: () => site.dontRemindCheckbox.check(),
          UNTICK_DONT_REMIND: () => site.dontRemindCheckbox.uncheck(),
          KEEP: () => site.keepMagicBorderButton.click(),
          TURN_OFF: () => site.turnMagicBorderOffButton.click(),
          RELOAD: async () => {
            await tierList.reload();
            await site.appearanceMenuReady();
          },
        },
        states: {
          '*': (_page, snapshot) => expectMagicBorder(site, tierList, magicBorderViewOf(snapshot)),
        },
        testInfo,
        step: (name, body) => test.step(name, body),
      });
    };

    test.describe.configure({retries: 0});
    for (const part of walkParts(magicBorderModel)) {
      test(`renders each state of the magic border machine when the user walks every transition (${part.name})`, async ({site, tierList, page}, testInfo) => {
        test.setTimeout(MODEL_PART_TIMEOUT);
        const coverage = await walkModel(magicBorderModel, magicBorderSut(site, tierList, page, testInfo), part);
        await attachCoverage(testInfo, magicBorderModel, coverage, part);
      });
    }
  });
});
