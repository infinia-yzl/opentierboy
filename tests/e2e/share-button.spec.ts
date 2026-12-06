import fs from 'node:fs/promises';
import type {Download, Page, TestInfo} from '@playwright/test';
import {modelSut} from '../support/model-sut';
import {expect, test} from '../support/test';
import {circleNoteOn, inkValue, packageItemId, rankingState, v3State} from '../support/links';
import {escapeRegExp} from '../support/regexp';
import {imageFile, serveImageSite} from '../support/image-sites';
import {attachCoverage, MODEL_PART_TIMEOUT, walkModel, walkParts} from '../support/machines';
import type {TierListPage} from '../pages/tier-list-page';
import type {ShareMenuItem} from '../pages/share-panel';
import {shareButtonModel, shareButtonViewOf, type ShareButtonEvent, type ShareButtonSnapshot, type ShareButtonView} from '../models/share-button';

const TANKS = '/rank/overwatch/tank';

test.describe('share button', () => {
  test.describe('one click', () => {
    test('renders the menu with 4 sizes, Save image and Copy link, and Fit to list ticked, when the user opens it', {tag: '@mobile'}, async ({tierList}) => {
      await tierList.goto(TANKS);

      await tierList.share.openMenu();

      await expect(tierList.share.menu.getByRole('menuitemradio')).toHaveText([
        /^Fit to list/, /^Landscape/, /^Square/, /^Portrait/, /^Save image/, /^Copy link/,
      ]);
      await expect(tierList.share.menuItem('Fit to list')).toHaveAttribute('aria-checked', 'true');
    });

    test('writes the image to the clipboard and renders "Image copied" with the size when the user clicks Share', {tag: '@mobile'}, async ({tierList}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));

      await tierList.share.shareWithMainButton('Image copied');

      await expect(tierList.share.shareToast('Image copied')).toContainText('Fit to list');
      await expect(tierList.share.shareToast('Image copied')).toContainText('every item');
      await expect(tierList.share.sharedImage).toBeVisible();
    });

    test('renders the size and its tags in the toast, and the button "Share", when the user chooses Landscape', async ({tierList}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));

      await tierList.share.capturePreview('Landscape');

      await expect(tierList.share.shareToast('Image copied')).toContainText('Landscape16:91200 × 675');
      await expect(tierList.share.mainButton).toHaveText('Share');
      await tierList.share.openMenu();
      await expect(tierList.share.menuItem('Landscape')).toHaveAttribute('aria-checked', 'true');
    });

    test('renders the button "Include unranked (+2)" and the tag "all rows" when the user shares a list with 2 items in Unranked', async ({tierList}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga'], '': ['Zarya', 'Sigma']}));

      await tierList.share.shareWithMainButton('Image copied');

      await expect(tierList.share.includeUnrankedButton).toHaveText('Include unranked (+2)');
      await expect(tierList.share.shareToast('Image copied')).toContainText('Fit to listall rows');
    });

    test('writes a new image to the clipboard and renders the tag "every item" when the user clicks "Include unranked (+2)"', async ({tierList}) => {
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga'], '': ['Zarya', 'Sigma']}));
      await tierList.share.shareWithMainButton('Image copied');
      await tierList.share.emptyClipboard();

      await tierList.share.includeUnrankedButton.click();

      await expect.poll(() => tierList.share.copiedImageCount(), {message: 'an image on the clipboard'}).toBe(1);
      await expect(tierList.share.shareToast('Image copied')).toContainText('Fit to listevery item');
      await expect(tierList.share.includeUnrankedButton).toBeHidden();
    });

    test('renders the toast without "Include unranked" when the user shares a list with nothing ranked', async ({tierList}) => {
      await tierList.goto(TANKS);

      await tierList.share.shareWithMainButton('Image copied');

      await expect(tierList.share.shareToast('Image copied')).toContainText('Fit to listevery item');
      await expect(tierList.share.includeUnrankedButton).toBeHidden();
    });

    test('renders the share menu when the user clicks More options in the toast', async ({tierList}) => {
      await tierList.goto(TANKS);
      await tierList.share.shareWithMainButton('Image copied');

      await tierList.share.moreOptionsButton.click();

      await expect(tierList.share.menu).toBeVisible();
      await expect(tierList.share.menuItem('Fit to list')).toHaveAttribute('aria-checked', 'true');
    });
  });

  test.describe('share link', () => {
    test('writes the v3 link of the list to the clipboard when the user chooses Copy link', {tag: '@mobile'}, async ({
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

    test('writes the list and label settings on screen to the clipboard link when the user chooses Copy link after Back', async ({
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

    test('writes the latest list to the clipboard when the user chooses Copy link right after 3 quick moves', async ({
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

  test.describe('your own images', () => {
    test('renders the toast "Link copied" without a note when the user chooses Copy link on a list with only image-set items', {tag: '@mobile'}, async ({tierList}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga'], A: ['Winston']}));

      await tierList.share.shareAsLink();

      await expect(tierList.share.linkToast).toHaveText(/^Link copiedMore options$/);
    });

    test('renders the note for 1 image in the toast when the user chooses Copy link after adding a device image', async ({tierList}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.deviceImages.addItemsFromDevice([imageFile('red-square.png')]);

      await tierList.share.shareAsLink();

      await expect(tierList.share.linkToast).toContainText('One of your images shows only as a label. Save the image to keep it.');
    });

    test('renders the note for 3 images in the toast when the user chooses Copy link with 3 device images and 1 link image', {tag: '@mobile'}, async ({tierList, page}) => {
      await tierList.share.readCopiedText();
      await serveImageSite(page, 'i.imgur.com');
      await tierList.goto(TANKS, v3State({t: 'Both', tp: 3, r: [
        ['S', [{u: 'https://i.imgur.com/red.png', c: 'Red'}, {d: 'NeverHere1234567', c: 'Cat'}]],
        ['A', [{d: 'NeverHere7654321', c: 'Dog'}]], ['B', []], ['', [{d: 'NeverHere0000001', c: 'Bird'}]],
      ]}));

      await tierList.share.shareAsLink();

      await expect(tierList.share.linkToast).toContainText('3 of your images show only as labels. Save the image to keep them.');
    });
  });

  test.describe('scribbles', () => {
    const LIST = rankingState('image-overwatch', {S: ['Mauga'], '': ['Sigma']});
    const INK = inkValue([circleNoteOn('image-overwatch', 'Mauga')]);
    const LINK_WITH_INK = `${TANKS}?state=${LIST}&ink=${INK}`;
    const inkOf = (link: string) => new URL(link).searchParams.get('ink')?.replace(/ /g, '+') ?? null;

    test('writes the link without an ink value when the user chooses Copy link on a list without scribbles', async ({tierList}) => {
      await tierList.share.readCopiedText();
      await tierList.goto(TANKS, LIST);

      await tierList.share.shareAsLink();

      expect(inkOf(await tierList.share.copiedLink())).toBeNull();
    });

    test('writes the link with the ink value to the clipboard when the user chooses Copy link on a list with scribbles', async ({tierList, openAsVisitor}) => {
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

    test('writes the canonical ink alone to the clipboard when the user chooses Copy link on a page with text after its ink', async ({tierList, page}) => {
      const tail = encodeURIComponent(') [x](https://evil.example) @everyone\n# hi&foo=bar#frag');
      await tierList.share.readCopiedText();
      await tierList.goto(`${LINK_WITH_INK}${tail}`);
      await tierList.scribble.expectNotes(1);
      const clean = new RegExp(`^${escapeRegExp(new URL(TANKS, page.url()).href)}\\?state=3\\.[A-Za-z0-9+$-]+&ink=${escapeRegExp(INK)}$`);

      await tierList.share.shareAsLink();

      expect(await tierList.share.copiedLink()).toMatch(clean);
    });
  });

  test.describe('model', () => {
    const LIST = rankingState('image-overwatch', {S: ['Mauga'], '': ['Sigma']});
    const pngSize = (png: Buffer) => ({width: png.readUInt32BE(16), height: png.readUInt32BE(20)});
    type Action = 'click' | 'image' | 'save' | 'link';
    const KIND_OF_BUTTON: Record<ShareButtonView['button'], Exclude<Action, 'click'>> = {'Share': 'image', 'Save image': 'save', 'Copy link': 'link'};

    const shareButtonSut = (tierList: TierListPage, page: Page, testInfo: TestInfo) => {
      let acted: Action | null = null;
      let downloads: Download[] = [];
      let checkedDownloads = 0;
      const onDownload = (download: Download) => {
        downloads.push(download);
      };

      const act = (action: Exclude<Action, 'click'>, item: ShareMenuItem) => async () => {
        await tierList.share.allowClipboard();
        await tierList.share.emptyClipboard();
        await tierList.share.chooseInMenu(item);
        acted = action;
      };

      const expectOutcome = async (kind: Exclude<Action, 'click'>, view: ShareButtonView) => {
        if (kind === 'image') {
          await expect.poll(() => tierList.share.copiedImageCount(), {message: 'an image on the clipboard'}).toBe(1);
          await expect(tierList.share.shareToast('Image copied')).toContainText(view.size);
          return;
        }
        if (kind === 'link') {
          await expect.poll(() => tierList.share.copiedLink(), {message: 'a link on the clipboard'}).not.toBe('');
          await expect(tierList.share.linkToast).toBeVisible();
          expect(await tierList.share.copiedLink()).toMatch(new RegExp(`^${escapeRegExp(new URL(TANKS, page.url()).href)}\\?state=3\\.`));
          return;
        }
        await expect(tierList.share.shareToast('Image saved')).toContainText(view.size);
        await expect.poll(() => downloads.length, {message: 'a new download'}).toBe(checkedDownloads + 1);
        const file = await fs.readFile(await downloads[checkedDownloads].path());
        checkedDownloads += 1;
        const size = pngSize(file);
        if (view.size === 'Landscape') expect(size, 'the saved image').toEqual({width: 1200, height: 675});
        else expect(size.height, 'the saved image of the whole list').not.toBe(675);
      };

      return modelSut<ShareButtonSnapshot, ShareButtonEvent>(page, {
        reset: async () => {
          page.off('download', onDownload);
          page.on('download', onDownload);
          downloads = [];
          checkedDownloads = 0;
          acted = null;
          await tierList.goto(TANKS, LIST);
          await tierList.share.forgetShareChoice();
        },
        events: {
          CLICK_SHARE: async () => {
            await tierList.share.allowClipboard();
            await tierList.share.emptyClipboard();
            await tierList.share.mainButton.click();
            acted = 'click';
          },
          RELOAD: async () => {
            await tierList.reload();
            acted = null;
          },
          CHOOSE_FIT_TO_LIST: act('image', 'Fit to list'),
          CHOOSE_LANDSCAPE: act('image', 'Landscape'),
          CHOOSE_SAVE: act('save', 'Save image'),
          CHOOSE_LINK: act('link', 'Copy link'),
        },
        states: {
          '*': async (_page, snapshot) => {
            const view = shareButtonViewOf(snapshot);
            await expect(tierList.share.mainButton).toHaveText(view.button);
            if (acted !== null) {
              const kind = acted === 'click' ? KIND_OF_BUTTON[view.button] : acted;
              acted = null;
              await expectOutcome(kind, view);
            }
            await tierList.share.openMenu();
            await expect(tierList.share.menuItem(view.ticked)).toHaveAttribute('aria-checked', 'true');
            await tierList.share.closeMenu();
          },
        },
        testInfo,
        step: (name, body) => test.step(name, body),
      });
    };

    test.describe.configure({retries: 0});
    for (const part of walkParts(shareButtonModel)) {
      test(`renders each state of the share button machine when the user walks every transition (${part.name})`, async ({tierList, page}, testInfo) => {
        test.setTimeout(MODEL_PART_TIMEOUT);
        await tierList.share.readCopiedText();
        const coverage = await walkModel(shareButtonModel, shareButtonSut(tierList, page, testInfo), part);
        await attachCoverage(testInfo, shareButtonModel, coverage, part);
      });
    }
  });
});
