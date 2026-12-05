/**
 * Security: the Content Security Policy, user text shown as plain text, and device pictures
 * that stay in the browser (product rule 5).
 */
import {expect, SHARED_LINKS, test} from '../support/test';
import {packageItemId, rankingState, v3State} from '../support/links';
import {BLUE_SQUARE, imageFile, noisePng, RED_SQUARE, serveImageSite} from '../support/image-sites';
import {pngFile, pngWithSnapshotText} from '../support/snapshot-files';
import {INDEX_ADDRESS, serveTemplateSite, templateEntry, templateFileAddress, templateIndex} from '../support/template-sites';
import {escapeRegExp} from '../support/regexp';
import {SCRIPTED_PASTE_SKIP, type SentRequest} from '../pages/tier-list-page';
import {type CaptureMethod} from '../pages/share-panel';

/**
 * User text is shown as text (review rules: cross-site scripting). Titles, row names and labels
 * come from links anyone can make, so each one here holds markup that would set
 * window.__otbInjected if the page ran it.
 */
const IMG_MARKUP = '<img src=x onerror="window.__otbInjected=1">';

const SCRIPT_MARKUP = '<script>window.__otbInjected=2</script>';

const CLOSING_MARKUP = '"></title></script><svg onload="window.__otbInjected=3">';

const TANKS = '/rank/overwatch/tank';

const LIST_WITH_MARKUP = v3State({
  t: `Title ${IMG_MARKUP}`,
  tp: 3,
  r: [
    [`S ${SCRIPT_MARKUP}`, [{i: 'image-unknown-gone.webp', c: `Item ${IMG_MARKUP}`}]],
    ['A', [{u: 'https://images.example.org/a.png', c: `Link ${CLOSING_MARKUP}`}]],
    ['B', []],
    ['', []],
  ],
});

function carriesPicture(request: SentRequest, picture: Buffer): boolean {
  const base64 = picture.toString('base64');
  const inAddress = [base64, encodeURIComponent(base64), 'data:image'].some((text) => request.url.includes(text));
  // The PNG signature, or the picture itself, as bytes or as base64 text.
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const inBody = request.body.includes(signature) || request.body.includes(picture) || request.body.includes(base64) || request.body.includes('data:image');
  return inAddress || inBody;
}

function expectNoPictureSent(requests: SentRequest[], pictures: Buffer[]) {
  // data: and blob: addresses stay in the browser; only network requests count.
  const network = requests.filter((request) => /^https?:/.test(request.url));
  expect(network.length).toBeGreaterThan(0);
  for (const request of network) {
    for (const picture of pictures) {
      expect(carriesPicture(request, picture), `${request.method} ${request.url}`).toBe(false);
    }
  }
}

test.describe('security', () => {
  test.describe('Content Security Policy', () => {
    test('writes no CSP violation report when the page opens home, a template, a blog article and a shared link', {tag: '@mobile'}, async ({tierList, site, cspViolations}) => {
      await site.gotoHome();
      await tierList.goto('/rank/overwatch/tank');
      await site.goto('/blog/overwatch-2-karq-tier-list-season-11');
      await expect(site.pageHeading).toBeVisible();
      await tierList.gotoLink(`${SHARED_LINKS[0].path}?state=${SHARED_LINKS[0].state}`);
      expect(await cspViolations()).toEqual([]);
    });

    test('writes no CSP violation report when the user adds a template index and opens a template from it', async ({tierList, page, cspViolations}) => {
      const state = v3State({t: 'CSP template', tp: 3, r: [['S', [{d: 'csp-template-red', c: 'Red'}]], ['A', []], ['B', []], ['', []]]});
      const payload = {version: 1, state, path: '/rank', images: [{id: 'csp-template-red', label: 'Red', dataUrl: `data:image/png;base64,${RED_SQUARE.toString('base64')}`}]};
      const file = pngWithSnapshotText(RED_SQUARE, JSON.stringify(payload));
      await serveTemplateSite(page, {[INDEX_ADDRESS]: templateIndex([templateEntry('csp', 'CSP template', file)]), [templateFileAddress('csp')]: file});
      await tierList.goto('/rank');
      await tierList.templates.open();
      await tierList.templates.addIndex(INDEX_ADDRESS);
      await tierList.templates.template('CSP template').click();
      await tierList.files.confirmOpenList();
      await expect(tierList.itemsIn('S')).toHaveText(['Red']);
      expect(await cspViolations()).toEqual([]);
    });

    test('writes a connect-src violation report and returns a refused request when the page asks a host outside the template hosts', async ({tierList, page, cspViolations}) => {
      await serveTemplateSite(page, {[INDEX_ADDRESS]: templateIndex([])});
      await tierList.goto('/rank');
      expect(await tierList.templates.connectTo(INDEX_ADDRESS)).toBe('answered');
      expect(await cspViolations()).toEqual([]);

      expect(await tierList.templates.connectTo('https://example.org/example/otb-templates/main/index.json')).toBe('refused');
      expect(await tierList.templates.connectTo('https://evil.raw.githubusercontent.com/a/b/c/index.json')).toBe('refused');
      expect(await tierList.templates.connectTo('https://objects.githubusercontent.com/a/b/c/index.json')).toBe('refused');

      const violations = await cspViolations();
      expect(violations).toHaveLength(3);
      for (const violation of violations) expect(violation).toMatch(/^connect-src blocked https:\/\/(example\.org|evil\.raw\.githubusercontent\.com|objects\.githubusercontent\.com)/);
    });

    test('writes no CSP violation report when the user draws a note and turns the switch "Include scribbles" off and on', async ({tierList, cspViolations}) => {
      await tierList.scribble.gotoWithScribble('/rank/overwatch/tank', rankingState('image-overwatch', {S: ['Mauga']}));
      await tierList.scribble.drawNoteAndWaitForInk(tierList.item('Mauga'), 1);
      await tierList.zen.setZenMode(false);
      await tierList.share.openSharePanel();

      await tierList.share.setIncludeScribbles(false);
      await tierList.share.setIncludeScribbles(true);

      expect(await cspViolations()).toEqual([]);
    });

    test('writes no CSP violation report when the user saves and opens a Freeze Frame and drops a picture', async ({tierList, site, page, cspViolations}) => {
      await tierList.goto('/rank/overwatch/tank', rankingState('image-overwatch', {S: ['Mauga']}, 'CSP snapshot'));
      await tierList.deviceImages.addItemsFromDevice([imageFile('red-square.png')]);
      await expect.poll(() => tierList.itemImageHasLoaded('red-square')).toBe(true);
      await tierList.share.capturePreview();
      const snapshot = await tierList.share.downloadCapturedImage();
      await page.keyboard.press('Escape');

      await tierList.goto('/rank');
      await tierList.files.dropFile(imageFile('blue-square.png'));
      await expect(tierList.itemsIn(tierList.unranked)).toHaveText(['blue-square']);
      await tierList.files.openFile(pngFile(snapshot.name, snapshot.buffer));
      await tierList.files.confirmOpenList();
      await expect.poll(() => tierList.itemImageHasLoaded('red-square')).toBe(true);

      await site.gotoHome();
      await expect(site.recentLinks.first()).toHaveText('CSP snapshot');
      expect(await cspViolations()).toEqual([]);
    });

    for (const method of ['html2canvas-pro', 'Original html2canvas'] as CaptureMethod[]) {
      test(`writes no CSP violation report when the user captures a Freeze Frame with ${method} with a link image and a device image`, async ({tierList, page, cspViolations}) => {
        await serveImageSite(page, 'i.imgur.com');
        const state = v3State({t: 'CSP', tp: 3, r: [
          ['S', [packageItemId('image-overwatch', 'Mauga'), {u: 'https://i.imgur.com/red.png', c: 'Link image'}]],
          ['A', []], ['B', []], ['', []],
        ]});
        await tierList.goto('/rank/overwatch/tank', state);
        await tierList.deviceImages.addItemsFromDevice([imageFile('red-square.png')]);
        await expect.poll(() => tierList.itemImageHasLoaded('Link image')).toBe(true);
        await expect.poll(() => tierList.itemImageHasLoaded('red-square')).toBe(true);

        await tierList.share.capturePreview(method);

        await expect(tierList.toast('Image captured successfully')).toBeVisible();
        expect(await cspViolations()).toEqual([]);
      });
    }
  });

  test.describe('user text', () => {
    test('renders markup as text in the editor, the tab title and Recently viewed when the page opens a link with markup', {tag: '@mobile'}, async ({tierList, site}) => {
      await tierList.goto(TANKS, LIST_WITH_MARKUP);

      await expect(tierList.title).toHaveText(`Title ${IMG_MARKUP}`);
      await expect(tierList.tier(`S ${SCRIPT_MARKUP}`)).toBeVisible();
      await expect(tierList.itemsIn(`S ${SCRIPT_MARKUP}`)).toHaveText([`Item ${IMG_MARKUP}`]);
      // A link image's tile also names its site under the label.
      await expect(tierList.itemsIn('A')).toContainText([`Link ${CLOSING_MARKUP}`]);
      await expect(tierList.page).toHaveTitle(new RegExp(escapeRegExp(`Title ${IMG_MARKUP}`)));
      expect(await tierList.injectedMarkupRan()).toBe(false);

      await site.gotoHome();
      await expect(site.recentLinks).toHaveText([`Title ${IMG_MARKUP}`]);
      expect(await tierList.injectedMarkupRan()).toBe(false);
    });

    test('renders markup as text in the title and a row label, also after a reload, when the user types it', async ({tierList}) => {
      await tierList.goto(TANKS);
      await tierList.setTitle(CLOSING_MARKUP);
      await tierList.rows.renameTier('S', SCRIPT_MARKUP);
      await expect(tierList.title).toHaveText(CLOSING_MARKUP);
      await expect(tierList.tier(SCRIPT_MARKUP)).toBeVisible();

      await tierList.reload();
      await expect(tierList.title).toHaveText(CLOSING_MARKUP);
      await expect(tierList.tier(SCRIPT_MARKUP)).toBeVisible();
      await expect(tierList.page).toHaveTitle(new RegExp(escapeRegExp(CLOSING_MARKUP)));
      expect(await tierList.injectedMarkupRan()).toBe(false);
    });

    test('renders the file name with markup as the item label when the user uploads a picture named with markup', async ({tierList}) => {
      await tierList.goto(TANKS);
      // The label is the name before its first dot, so the markup has none.
      await tierList.deviceImages.addItemsFromDevice([imageFile('<img src=x onerror=__otbInjected=4>.png')]);
      await expect(tierList.item('<img src=x onerror=__otbInjected=4>')).toBeVisible();
      expect(await tierList.injectedMarkupRan()).toBe(false);
    });

    test('returns the markup of the list HTML-escaped in the page when the request has a state parameter with markup', async ({page}) => {
      const response = await page.request.get(`${TANKS}?state=${encodeURIComponent(LIST_WITH_MARKUP)}`);
      expect(response.status()).toBe(200);
      const html = await response.text();
      // The server writes the title into the page (heading, <title>, link preview tags). Each
      // copy must be escaped, so the markup never appears as it was typed.
      for (const markup of [IMG_MARKUP, SCRIPT_MARKUP, CLOSING_MARKUP]) expect(html).not.toContain(markup);
      expect(html).toContain('Title &lt;img');
    });
  });

  test.describe('device images and the network', () => {
    test('writes no device image bytes to the network when the user uploads, drops and captures pictures', async ({tierList}) => {
      // A bigger picture than the test squares, so its bytes are unmistakable.
      const photo = noisePng(48, 48, 7);
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}, 'Private pictures'));
      const sent = tierList.recordRequests();

      await tierList.deviceImages.addItemsFromDevice([imageFile('photo.png', photo)]);
      await tierList.files.dropFile(imageFile('dropped.png', BLUE_SQUARE));
      await expect(tierList.itemsIn(tierList.unranked)).toContainText(['photo', 'dropped']);
      await expect.poll(() => tierList.itemImageHasLoaded('dropped')).toBe(true);
      await tierList.share.capturePreview();
      await tierList.share.downloadCapturedImage();

      expectNoPictureSent(sent(), [photo, BLUE_SQUARE]);
    });

    test('writes no pasted image bytes to the network when the user pastes a picture', async ({tierList, browserName}) => {
      test.skip(browserName === 'firefox', SCRIPTED_PASTE_SKIP);
      await tierList.goto(TANKS);
      const sent = tierList.recordRequests();

      await tierList.deviceImages.pasteImages([imageFile('pasted.png', RED_SQUARE)]);
      await expect(tierList.itemsIn(tierList.unranked)).toContainText(['pasted']);
      await expect.poll(() => tierList.itemImageHasLoaded('pasted')).toBe(true);
      await tierList.reload();
      await expect.poll(() => tierList.itemImageHasLoaded('pasted')).toBe(true);

      expectNoPictureSent(sent(), [RED_SQUARE]);
    });

    test('writes no image or snapshot file bytes to the network when the user opens a snapshot file', async ({tierList, openAsVisitor}) => {
      const photo = noisePng(40, 40, 11);
      await tierList.goto(TANKS, rankingState('image-overwatch', {S: ['Mauga']}, 'Shared pictures'));
      await tierList.deviceImages.addItemsFromDevice([imageFile('photo.png', photo)]);
      await expect.poll(() => tierList.itemImageHasLoaded('photo')).toBe(true);
      await tierList.share.capturePreview();
      const file = await tierList.share.downloadCapturedImage();

      const friend = await openAsVisitor('/rank');
      const sent = friend.recordRequests();
      await friend.files.openFile(pngFile(file.name, file.buffer));
      await friend.files.confirmOpenList();
      await expect(friend.itemsIn(friend.unranked)).toHaveText(['photo']);
      await expect.poll(() => friend.itemImageHasLoaded('photo')).toBe(true);

      // The file is itself a PNG: its bytes must not leave either.
      expectNoPictureSent(sent(), [file.buffer.subarray(0, 4096)]);
    });
  });
});
