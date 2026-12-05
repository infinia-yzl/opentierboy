import type {Page, TestInfo} from '@playwright/test';
import {modelSut} from '../support/model-sut';
import {expect, test} from '../support/test';
import {circleNoteOn, inkValue, packageItemId, rankingState, v3LinkJson, v3State} from '../support/links';
import {escapeRegExp} from '../support/regexp';
import {imageFile, serveImageSite} from '../support/image-sites';
import {attachCoverage, MODEL_PART_TIMEOUT, walkModel, walkParts} from '../support/machines';
import {snapshotTextOf} from '../support/snapshot-files';
import type {TierListPage} from '../pages/tier-list-page';
import type {PictureSize} from '../pages/share-panel';
import {sharePanelModel, sharePanelViewOf, type SharePanelEvent, type SharePanelSnapshot, type SharePanelView} from '../models/share-panel';

const TANKS = '/rank/overwatch/tank';

test.describe('share panel', () => {
  test.describe('share link', () => {
    test('renders the picture, the size "Whole list", Copy picture, Save and Share as link when the user opens the share panel', {tag: '@mobile'}, async ({tierList}) => {
      await tierList.goto(TANKS);

      await tierList.share.openSharePanel();

      await tierList.share.captureInOpenPanel();
      await expect(tierList.share.capturedImage).toBeVisible();
      await expect(tierList.share.sizeButton).toHaveAccessibleName('Picture size: Whole list');
      await expect(tierList.share.copyPictureButton).toBeEnabled();
      await expect(tierList.share.downloadButton).toBeEnabled();
      await expect(tierList.share.shareAsLinkButton).toBeVisible();
    });

    test('writes the v3 link of the list to the clipboard when the user clicks Share as link', {tag: '@mobile'}, async ({
      tierList,
      openAsVisitor,
    }) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));

      await tierList.share.shareAsLink();

      const link = await tierList.share.copiedLink();
      expect(link).toMatch(new RegExp(`^${escapeRegExp(new URL(TANKS, tierList.page.url()).href)}\\?state=3\\.[^&]+$`));
      const friend = await openAsVisitor(link);
      await expect(friend.itemsIn('S')).toHaveText(['Mauga']);
    });

    test('writes the list and label settings on screen to the clipboard link when the user clicks Share as link after Back', async ({
      tierList,
      openAsVisitor,
    }) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {'': ['Mauga', 'Winston']}));
      await tierList.drag.dragItemToTier('Mauga', 'S');
      await tierList.rows.chooseLabelPosition('Top');
      await tierList.goBack();
      await expect(tierList.itemsIn('S')).toHaveCount(0);

      await tierList.share.shareAsLink();

      const friend = await openAsVisitor(await tierList.share.copiedLink());
      await expect(friend.itemsIn('S')).toHaveCount(0);
      await expect(friend.itemsIn(friend.unranked)).toHaveText(['Mauga', 'Winston']);
      await friend.rows.openRowOptions();
      await expect(friend.rows.rowOption('Top')).toBeChecked();
      await expect(friend.rows.rowOption('Show Labels')).toBeChecked();
      await friend.closeMenus();
    });

    test('writes the latest list to the clipboard when the user clicks Share as link right after 3 quick moves', async ({
      tierList,
      openAsVisitor,
    }) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {'': ['Mauga', 'Winston', 'Sigma']}));
      for (const name of ['Mauga', 'Winston', 'Sigma']) {
        await tierList.drag.moveItemWithKeyboard(name, ['ArrowUp'], {waitForLink: false});
      }
      await tierList.share.shareAsLink();

      const friend = await openAsVisitor(await tierList.share.copiedLink());
      await expect(friend.itemsIn('F')).toHaveCount(3);
    });

    test('writes the label position and label visibility to the share link when the user changes them', async ({tierList, openAsVisitor}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.rows.chooseLabelPosition('Top');
      await tierList.rows.setItemLabelsVisible(false);

      const friend = await openAsVisitor(await tierList.shareLink());
      await friend.rows.openRowOptions();
      await expect(friend.rows.rowOption('Top')).toBeChecked();
      await expect(friend.rows.rowOption('Hide Labels')).toBeChecked();
      await friend.closeMenus();
      await expect.poll(() => friend.rows.tierLabelIsAbove('S', 'Mauga')).toBe(true);
      await expect(friend.item('Mauga')).toHaveText('');
    });

    test('renders row labels on top when the page opens a v3 link with lp top', {tag: '@mobile'}, async ({tierList}) => {
      const mauga = packageItemId('image-overwatch', 'Mauga');
      await tierList.goto(TANKS, v3State({tp: 5, lp: 'top', r: [['S', [mauga]], ['A', []], ['B', []], ['C', []], ['F', []], ['', []]]}));

      await tierList.rows.openRowOptions();

      await expect(tierList.rows.rowOption('Top')).toBeChecked();
      await expect(tierList.rows.rowOption('Show Labels')).toBeChecked();
      await tierList.closeMenus();
      await expect.poll(() => tierList.rows.tierLabelIsAbove('S', 'Mauga')).toBe(true);
      await expect(tierList.item('Mauga')).toHaveText('Mauga');
    });

    test('renders the label settings of the link, also after a reload, when the page opens /rank/?state= with lp and sl', {tag: '@mobile'}, async ({tierList}) => {
      const mauga = packageItemId('image-overwatch', 'Mauga');
      await tierList.goto('/rank/', v3State({t: 'Blank list', tp: 5, lp: 'top', sl: false, r: [['S', [mauga]], ['A', []], ['B', []], ['C', []], ['F', []], ['', []]]}));

      await expect(tierList.title).toHaveText('Blank list');
      await tierList.rows.openRowOptions();
      await expect(tierList.rows.rowOption('Top')).toBeChecked();
      await expect(tierList.rows.rowOption('Hide Labels')).toBeChecked();
      await tierList.closeMenus();
      await expect.poll(() => tierList.rows.tierLabelIsAbove('S', 'Mauga')).toBe(true);

      await tierList.reload();
      await tierList.rows.openRowOptions();
      await expect(tierList.rows.rowOption('Top')).toBeChecked();
      await expect(tierList.rows.rowOption('Hide Labels')).toBeChecked();
      await tierList.closeMenus();
      await expect(tierList.item('Mauga')).toHaveText('');
    });
  });

  test.describe('your own pictures', () => {
    test('renders the toast "Link copied" without a note when the user clicks Share as link on a list with only image-set items', {tag: '@mobile'}, async ({tierList}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga'], A: ['Winston']}));

      await tierList.share.shareAsLink();

      await expect(tierList.share.linkToast).toHaveText('Link copied');
    });

    test('renders the note for 1 picture in the toast when the user clicks Share as link after adding a device image', async ({tierList}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.deviceImages.addItemsFromDevice([imageFile('red-square.png')]);

      await tierList.share.shareAsLink();

      await expect(tierList.share.linkToast).toContainText('One of your pictures shows only as a label. Save the picture to keep it.');
    });

    test('renders the note for 3 pictures in the toast when the user clicks Share as link with 3 device images and 1 link image', {tag: '@mobile'}, async ({tierList, page}) => {
      await tierList.share.readCopiedText();
      await serveImageSite(page, 'i.imgur.com');
      await tierList.goto(TANKS, v3State({t: 'Both', tp: 3, r: [
        ['S', [{u: 'https://i.imgur.com/red.png', c: 'Red'}, {d: 'NeverHere1234567', c: 'Cat'}]],
        ['A', [{d: 'NeverHere7654321', c: 'Dog'}]], ['B', []], ['', [{d: 'NeverHere0000001', c: 'Bird'}]],
      ]}));

      await tierList.share.shareAsLink();

      await expect(tierList.share.linkToast).toContainText('3 of your pictures show only as labels. Save the picture to keep them.');
    });
  });

  test.describe('scribbles', () => {
    const LIST = rankingState('image-overwatch', {S: ['Mauga'], '': ['Sigma']});
    const INK = inkValue([circleNoteOn('image-overwatch', 'Mauga')]);
    const LINK_WITH_INK = `${TANKS}?state=${LIST}&ink=${INK}`;
    const inkOf = (link: string) => new URL(link).searchParams.get('ink')?.replace(/ /g, '+') ?? null;

    test('writes the link without an ink value when the user clicks Share as link on a list without scribbles', async ({tierList}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, LIST);

      await tierList.share.shareAsLink();

      expect(inkOf(await tierList.share.copiedLink())).toBeNull();
    });

    test('writes the link with the ink value to the clipboard when the user clicks Share as link on a list with scribbles', async ({tierList, openAsVisitor}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(LINK_WITH_INK);
      await tierList.scribble.expectNotes(1);

      await tierList.share.shareAsLink();

      const link = await tierList.share.copiedLink();
      expect(link).toMatch(new RegExp(`^${escapeRegExp(new URL(TANKS, tierList.page.url()).href)}\\?state=3\\.[^&]+&ink=1\\.[^&]+$`));
      expect(inkOf(link)).toBe(INK);
      const friend = await openAsVisitor(link);
      await expect(friend.itemsIn('S')).toHaveText(['Mauga']);
      await friend.scribble.expectNotes(1);
    });

    test('writes the canonical ink alone to the clipboard when the user clicks Share as link on a page with text after its ink', async ({tierList, page}) => {
      const tail = encodeURIComponent(') [x](https://evil.example) @everyone\n# hi&foo=bar#frag');
      await tierList.share.readCopiedText();
      await tierList.goto(`${LINK_WITH_INK}${tail}`);
      await tierList.scribble.expectNotes(1);
      const clean = new RegExp(`^${escapeRegExp(new URL(TANKS, page.url()).href)}\\?state=3\\.[A-Za-z0-9+$-]+&ink=${escapeRegExp(INK)}$`);

      await tierList.share.shareAsLink();

      expect(await tierList.share.copiedLink()).toMatch(clean);
    });
  });

  test.describe('picture', () => {
    test('renders a new picture of the size "YouTube and X" when the user chooses it in the share panel', {tag: '@mobile'}, async ({tierList}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));

      await tierList.share.capturePreview('YouTube and X');

      await expect(tierList.share.sizeButton).toHaveAccessibleName('Picture size: YouTube and X');
      const picture = await tierList.share.capturedImageDetails();
      expect({width: picture.width, height: picture.height}).toEqual({width: 1200, height: 675});
    });

    test('renders the same picture without new capture steps when the user closes and opens the share panel', async ({tierList}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.share.capturePreview();
      const before = await tierList.share.capturedImage.getAttribute('src');
      await tierList.share.closeSharePanelWithShareButton();

      await tierList.share.openSharePanel();

      await expect(tierList.share.capturedImage).toHaveAttribute('src', before!);
      await expect(tierList.share.captureSteps).toHaveCount(0);
    });

    test('renders "Copied" on the copy button when the user clicks Copy picture', async ({tierList}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.share.capturePreview();

      await tierList.share.copyPictureButton.click();

      await expect(tierList.share.copyPictureButton).toHaveText('Copied');
    });

    test('renders the toast "Picture saved" when the user clicks Save', async ({tierList}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.share.capturePreview();

      await tierList.share.downloadCapturedImage();

      await expect(tierList.toast('Picture saved')).toContainText('Open it here to edit the list again.');
    });
  });

  test.describe('model', () => {
    const STEPS_WHILE_ENCODING = ['Loading images Done', 'Drawing the image Done', 'Saving the image Step 3 of 3'];

    const listOfState = (state: string) => {
      const {r: rows} = v3LinkJson(`https://opentierboy.com${TANKS}?state=${state}`) as {r: unknown[][]};
      const itemsOf = (row: unknown[]) => (row.at(-1) as unknown[])
        .map((item) => (typeof item === 'object' && item !== null && 'd' in item ? {c: (item as unknown as {c: string}).c} : item));
      return {ranked: rows.slice(0, -1).flatMap((row) => itemsOf(row)), unranked: itemsOf(rows.at(-1)!)};
    };

    const sharePanelSut = (tierList: TierListPage, page: Page, testInfo: TestInfo) => {
      let added = 0;
      let opened: string[] = [];
      let deviceImages: string[] = [];
      let downloaded: {name: string; buffer: Buffer} | null = null;
      let size: PictureSize = 'Whole list';
      let copiedDeviceImages: 0 | 1 | null = null;
      const expectedList = (count: 0 | 1) => ({ranked: [], unranked: [...opened, ...deviceImages.slice(0, count).map((c) => ({c}))]});

      const expectSharePanel = async (view: SharePanelView) => {
        if (view.panel === 'closed') {
          await expect(tierList.share.sharePanel).toBeHidden();
          await expect(tierList.shareButton).toBeEnabled();
        }
        if (view.panel === 'drawing') {
          await expect(tierList.share.captureStepRows).toHaveText(STEPS_WHILE_ENCODING);
          await expect(tierList.share.captureStep('Saving the image')).toHaveAttribute('aria-current', 'step');
          await expect(tierList.share.capturedImage).toHaveCount(0);
          await expect(tierList.share.copyPictureButton).toBeDisabled();
          await expect(tierList.share.downloadButton).toBeDisabled();
        }
        if (view.panel === 'ready') {
          await expect(tierList.share.capturedImage).toBeVisible();
          await expect(tierList.share.captureSteps).toHaveCount(0);
          await expect(tierList.share.copyPictureButton).toBeEnabled();
          await expect(tierList.share.downloadButton).toBeEnabled();
          const picture = await tierList.share.capturedImageDetails();
          if (size === 'YouTube and X') expect({width: picture.width, height: picture.height}).toEqual({width: 1200, height: 675});
          else expect(picture.height).not.toBe(675);
        }
        if (view.panel !== 'closed') await expect(tierList.share.sizeButton).toHaveAccessibleName(`Picture size: ${size}`);
        await expect(tierList.itemsIn(tierList.unranked)).toHaveCount(opened.length + view.deviceImages);
        if (copiedDeviceImages === null) {
          await expect.poll(() => tierList.share.clipboardText()).toBe('');
          return;
        }
        const link = await tierList.share.copiedLink();
        expect(link).toMatch(new RegExp(`^${escapeRegExp(new URL(TANKS, page.url()).href)}\\?state=3\\.`));
        expect(listOfState(new URL(link).searchParams.get('state') ?? ''), 'the list in the copied link').toEqual(expectedList(copiedDeviceImages));
      };

      return modelSut<SharePanelSnapshot, SharePanelEvent>(page, {
        reset: async () => {
          await tierList.goto(TANKS);
          await tierList.share.emptyClipboard();
          const names = await tierList.itemNamesIn('Unranked');
          opened = names.map((name) => packageItemId('image-overwatch', name));
          deviceImages = [];
          downloaded = null;
          size = 'Whole list';
          copiedDeviceImages = null;
        },
        events: {
          OPEN_SHARE_PANEL: () => tierList.share.openSharePanelHoldingDrawing(),
          CLOSE_WITH_SHARE_BUTTON: () => tierList.share.closeSharePanelWithShareButton(),
          PRESS_ESCAPE: () => tierList.share.closeSharePanelWithEscape(),
          CLICK_OUTSIDE: () => tierList.share.clickOutsideSharePanel(),
          CHOOSE_SIZE: async () => {
            size = size === 'Whole list' ? 'YouTube and X' : 'Whole list';
            await tierList.share.untilEncoderAsked(() => tierList.share.chooseSize(size));
          },
          ENCODER_ANSWERS: () => tierList.share.releasePictureEncoderUntilDrawn(),
          SHARE_AS_LINK: async () => {
            await tierList.share.shareAsLinkInOpenPanel();
            copiedDeviceImages = deviceImages.length === 0 ? 0 : 1;
          },
          ADD_DEVICE_IMAGE: async () => {
            const name = `picture-${++added}`;
            await tierList.deviceImages.addItemsFromDeviceAndWaitForLink([imageFile(`${name}.png`)]);
            deviceImages.push(name);
          },
          DOWNLOAD: async () => {
            downloaded = await tierList.share.downloadCapturedImage();
          },
        },
        states: {
          '*': async (_page, snapshot) => {
            const view = sharePanelViewOf(snapshot);
            await expectSharePanel(view);
            if (!downloaded) return;
            const file = downloaded;
            downloaded = null;
            expect(file.name).toMatch(/\.png$/);
            const payload = JSON.parse(snapshotTextOf(file.buffer) ?? 'null') as {path: string; state: string; images: {id: string; label: string}[]};
            expect(payload.path).toBe(TANKS);
            expect(listOfState(payload.state), 'the list in the saved file').toEqual(expectedList(view.deviceImages));
            expect(payload.images.map((image) => image.label), 'the device images in the saved file').toEqual(deviceImages.slice(0, view.deviceImages));
          },
        },
        testInfo,
        step: (name, body) => test.step(name, body),
      });
    };

    test.describe.configure({retries: 0});
    for (const part of walkParts(sharePanelModel)) {
      test(`renders each state of the share panel machine when the user walks every transition (${part.name})`, async ({tierList, page}, testInfo) => {
        test.setTimeout(MODEL_PART_TIMEOUT);
        await tierList.share.readCopiedText();
        await tierList.share.holdPictureEncoder();
        const coverage = await walkModel(sharePanelModel, sharePanelSut(tierList, page, testInfo), part);
        await attachCoverage(testInfo, sharePanelModel, coverage, part);
      });
    }
  });
});
