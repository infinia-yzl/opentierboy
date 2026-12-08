# Snapshot files and "Recently viewed"

For contributors and agents: two ways to keep lists on this device, the snapshot file and
"Recently viewed". They send nothing to a server.

- A snapshot file: a Freeze Frame picture that also holds the whole list (`lib/snapshot/`).
- "Recently viewed": the links this browser opened, with pins (`lib/recent/recentLinks.ts`).

## What people see

- **The Share button** shares in one click (`components/ShareButton.tsx`). It repeats the last
  choice of its menu, "More ways to share" (the arrow beside it): it copies the image at the last
  size, saves the image at that size, or copies the link. Its label says which: "Share", "Save
  image" or "Copy link". Each item of the menu does its job at once and becomes the new default,
  ticked in the menu. The browser keeps the choice in local storage (`otb-share`,
  `lib/share/shareChoice.ts`), so it lasts to the next visit. On a phone that can hand files to
  its own share menu, sharing the image opens that menu, with the image file that keeps the list.
- **The toast** after each action says what happened: "Image copied" (or "Image shared") and
  "Image saved" with a thumbnail of the image and its size, its ratio and its pixel size as small
  tags; "Link copied". Each toast has the button "More options", which opens the menu.
- **Unranked in the image:** the image shows the ranked rows. When nothing is ranked and
  Unranked has items, as in a template to rank, it shows Unranked as a last row too. When both
  have items, the toast of a copied or shared image has the main button "Include unranked
  (+N)" before "More options", and the "Fit to list" tag reads "all rows". The button draws the
  image again with Unranked and copies or shares it again, in place of the first one.
- **Save image** saves the image as a PNG file with the list inside: the link Share hands out,
  the editor page, and the device images the list uses, all as they were when the image was
  drawn. Each device image is drawn again at most 512 pixels on its longest side (256 when all
  images together are too large). When the list does not fit, or its link could get longer than
  13,000 characters once the file opens in another browser (see below), a message offers the
  picture without the list. The file name comes from the title (letters and digits of any
  script), or `tier-list.png`. Save exists because a copied image cannot carry the list (A10).
  Its toast says "Open it here to edit the list again."
- **While the image draws,** the button shows a spinner and repeats nothing on another click.
- **The sizes:** "Fit to list" (the default, 1200 pixels wide and
  as tall as the list), "Landscape" (16:9, 1200×675), "Square" (1:1, 1080×1080) or
  "Portrait" (4:5, 1080×1350) (`PICTURE_FRAMES` in `lib/listCard/model.ts`). A frame has the
  title on top and the wordmark, "No ads, no logins, no sign ups. Create yours today." and
  opentierboy.com at the bottom, and is drawn at exactly its size. It fits the list like a link
  preview: tiles shrink, then long rows end in "+N", then a bar counts the rows that do not fit.
  Its saved file is the same snapshot file, so it opens as the whole list.
- **Copy link** copies the link of the list. Link images travel in the link (it holds their
  addresses); device images stay on this device, so when the list has some, the toast "Link
  copied" says how many show only as labels and points to Save image.
- **Open a Freeze Frame…** (in the Add images menu), **dropping a file** onto the editor and
  **pasting** one open files the same way (`components/useSnapshotFiles.tsx`):
  - All three take the same files as "From your device", through the same code: a PNG, JPEG,
    WebP or GIF picture by its first bytes is stored as it is (within the pixel caps), and any
    other file the browser calls an image (SVG, BMP) is drawn again and stored as a plain picture.
    AVIF and HEIC files, by their type or by their bytes (a browser may give a .heic file no
    type), get the refusal of "From your device" ("AVIF and HEIC images cannot be added
    yet...") and nothing is stored. Other files get the message "This file is not a
    picture." Drops do nothing while a dialog, a menu or a list box is open. Files are handled
    one call at a time, in the order they arrive, so quick pastes each get added. Every add is
    one change, written into the address at once, so every add is its own Back step, however
    many files wait; the next file waits until the add is on screen. Waiting files are not added
    when Back or Forward shows another version of the list, or while a list file is being asked
    about or opened: a "Files not added" message names them. While that message is open, later
    refused files join it; once it closes, the next one is a new message with a new random id
    (`components/notAddedNotices.ts`, through `components/toastIds.ts`, which the tips and
    "Saving changes" use too), so the toast library never mixes it up with the closing
    one. When the visitor leaves the editor
    (a click on a link to another page), waiting files are dropped quietly, so no later add
    cancels that navigation. New files after the click are added, and the visitor stays.
  - A file with a list asks "Open the list in this file? Your current list stays one Back step
    away." Open list goes to the list with one new history entry: a list of this page opens in
    place (one write through the write line of `docs/reference/link-format.md`, no request), a
    list of another template path is another page (`router.push`). The item extractor's new
    list opens the same way: both go through one opener (`components/useOpenList.ts`), so only
    one list opens at a time. The dialog stays open,
    saying "Opening the list…", until the screen shows the list: nothing can change the list meanwhile, so no change cancels a navigation. Back or
    Forward during the opening ends it, and leaving the editor ends it without bringing the
    visitor back.
    The images go into the device store one call at a time with "From your device", with the
    same protection: nothing the list on screen shows, or that was just added, is removed to
    make room. An image this browser already holds under the file's own id is used as it is,
    quietly, whatever the file holds there: the file was made here, so the link stays the
    file's own (a file that reuses such an id on purpose can only show the visitor's own
    picture). Any other image is drawn again (at most 512 pixels) and stored under a
    content-addressed id (`snap-` and a SHA-256 prefix of the drawn bytes), and the list's `{d}`
    items follow. AVIF and HEIC images get the refusal of "From your device" (in the "Some
    images could not be added" message) and are never stored or decoded; their items show
    their names. Any other failure for one image (a browser that cannot show it) gets the usual
    "Your browser could not save the image.", and the list still opens. Opening the same file
    again stores nothing new and gives the same link; when the address already shows that list,
    nothing changes. Cancel changes nothing. Focus returns to the Add images button.
  - One picture without a snapshot list is added at once, and the Magic Border reader checks it
    afterwards. A picture with a readable strip gets a button "Open list" on its tile
    (`docs/reference/strip-format.md`, "Opening the list in a picture").
  - A PNG without a list, any other picture, and a PNG with bytes after its end or a damaged
    minor chunk become items, like "From your device".
  - Anything else shows a plain message (damaged, too large, made by a newer version). A list
    whose link (the `state` value) is longer than 13,000 characters is too large: with the page
    path and the site address the whole URL would pass Vercel's limit of about 14 KB (and
    `next start` answers 431 at about 15,850 characters). Opened in another browser, the file's
    images get longer ids (27 characters instead of 16), so the link grows. Download and opening
    both check the longest the link can get (`snapshotOpenedLinkLength` in
    `lib/snapshot/open.ts`: each image id replaced by a 27-character placeholder of random
    characters, plus 64 characters of room) before anything is stored, so every file the app
    writes opens again.
- **On the landing page**, "Your own list" has **Open a Freeze Frame** and a drop area (hidden on
  phones). They use the editor's file checks and messages (`components/HomeFileOpener.tsx`, with
  `isPictureFile` and `checkFile` from `components/useSnapshotFiles.tsx`) and the editor's
  device store, which the page loads only once a file is chosen or dropped:
  - A file with a list asks "Open the list in this file? This page stays one Back step away."
    Open list stores its images as in the editor and opens the list with one `router.push`; the
    editor then records it in Recently viewed. Cancel changes nothing, and focus returns to Open
    a Freeze Frame.
  - One picture with a Magic Border asks "Open the list in this picture? This page stays one
    Back step away." Open list opens its list at `/rank` with one `router.push`, as in the
    editor (`docs/reference/strip-format.md`, "Opening the list in a picture").
  - Other pictures are stored like "From your device" and start a new list: `/rank` with the
    blank list's rows and the pictures in Unranked, also with one `router.push`.
  - Files dropped elsewhere on the page do nothing (the browser does not leave the site).
- **Recently viewed** on the landing page, below "Create a New Tier List", shows the lists this
  browser opened, pinned ones first, with pin, unpin and remove, and a one-line hint to use
  bookmarks. It is hidden while empty. The editor records a list when it opens with a link that
  holds a list, and when a snapshot file's list arrives in the address. Edits, and Back and
  Forward inside the editor, record nothing. A list without its own title shows its page name,
  for example "OVERWATCH - Tank".

## How Freeze Frame takes the picture

The Share button's drawing (`drawImage` in `components/ShareButton.tsx`) goes through these
states. Each state ends on an event, never after a time. The button shows its spinner from the
click until the action ends; it is drawn on screen first (`lib/framePainted.ts`: two animation
frames, or at once when the page is hidden and renders nothing), before the long work can keep
the page from painting. A drawing is kept for the list, size, title and Magic Border it shows, so
a second action on the same list does not draw again.

1. **Preparing**. The list card renders hidden (`components/ListCard.tsx`). The drawing waits
   until every font face of the card (Geologica 400, 600 and 900) has loaded or failed, and every
   image of the card has loaded or failed (`lib/listCard/resources.ts`). A font face is asked by
   itself (`FontFace.load()`), so a missing fallback font cannot end the wait early. An image
   tells by `complete`, or by its `load` or `error` event. A link image is the one exception: its
   site may never answer, so it is checked under a network limit of 5 s (`checkImage` with CORS),
   and it becomes a label tile when the check fails.
2. **Drawing**. html2canvas-pro copies the page into a frame of its own and draws the card from the
   copy. The copy holds only the list card (`ignoreElements`), so the picture depends on nothing
   else on the page. The copy is a document of its own: it loads the style sheets and the fonts
   again. Before html2canvas reads the copy, the capture waits until each style sheet and each
   font face of the card has loaded or failed there too (`cloneSettled`). A style sheet link
   without its sheet is put in again first, so its `load` or `error` event cannot be missed.
   When html2canvas-pro fails, the original html2canvas draws the card instead.
3. **Encoding**. The browser encodes the canvas as a PNG (`canvas.toBlob`).
4. **Done or failed.** The action goes on with the image, or the toast "The image could not be
   drawn" offers Try again.

A font or an image that failed is drawn as it stands: the fallback font, or no picture.

## Snapshot file

A snapshot file is an ordinary PNG picture of the tier list. It also holds the list itself,
device images included. Opening the file in OpenTierBoy brings the list back.

Snapshot files that people saved must keep opening, exactly like old links. Treat the format
below as a contract.

### Where the list sits in the PNG

- One `iTXt` text chunk with the keyword `opentierboy`, just before the `IEND` chunk.
- The text is compressed with zlib (compression flag 1, method 0).
- The language tag and the translated keyword are empty.
- Image viewers skip text chunks, so the picture shows as usual.

Why `iTXt`: it holds UTF-8 text and can be compressed. `zTXt` holds Latin-1 text only, and
titles and labels can be in any language. `tEXt` cannot be compressed.

Copying the picture to the clipboard loses the chunk: browsers re-encode clipboard images.
Only a downloaded file keeps it.

### The text inside the chunk

JSON, for example:

```json
{"version":1,"state":"3.N4Ig...","path":"/rank/overwatch/tank","images":[{"id":"h3Kx9_Tq2LmZ-a8B","label":"My cat","dataUrl":"data:image/webp;base64,UklGR..."}]}
```

- `version`: the payload version. Today it is 1.
- `state`: the list, as the `?state=` value of a link in a versioned format (`3.` and up).
  Download writes the v3 link Share hands out, and opening reads it with `decodeState`, so the
  link format's checks and limits apply.
- `path` (optional): the editor page of the list. Opening the file goes there, or to `/rank`
  when it is missing. It follows the same rule as Recently viewed paths (`lib/rankPath.ts`).
- `images`: the device images the list uses. `id` is the image's local id (the `d` of a v3
  item). It follows the device id rule (`isDeviceImageId` in `lib/state/deviceId.ts`): 8 to 64
  characters from `A-Z a-z 0-9 - _`, and never a name such as `__proto__` or `constructor`.
  `dataUrl` is a base64 data URL of a PNG, JPEG, WebP or GIF picture. The first bytes must
  match the declared type. SVG is never accepted, because SVG can carry scripts. An AVIF or
  HEIC image (declared `image/avif`, `image/heic` or `image/heif`, or bytes that start with an
  ISO base media `ftyp` box whatever the declared type) passes the payload check without being
  read, so that opening the file can refuse it by name (`isAvifOrHeicDataUrl`). The app never
  writes one: `buildSnapshotPayload` refuses it.
- Only the first bytes of an image are checked. So the app re-encodes every image through a
  canvas before it stores or shows it: when it writes a snapshot, and again when it opens one.
- Unknown fields are ignored. A later version can add fields, and version 1 readers skip them.

### Limits

Reading a snapshot treats the file as untrusted. Writing refuses anything reading would
refuse, so every file the app writes opens again.

| What | Limit |
| --- | --- |
| File size | 25 MB (check `File.size` before reading the file) |
| Chunks in the file | 10,000 |
| One chunk | 25 MB (some encoders write all image data as one chunk) |
| The snapshot chunk, compressed | 12 MB |
| The text, decompressed | 10 MB |
| `state` | 1 M characters (the v3 decoder has tighter limits of its own) |
| Images | 500 |
| One image data URL | 2 M characters |
| All image data URLs together | 8 M characters |
| Image label | 1,000 characters |
| Image local id | the device id rule: 8 to 64 characters, letters, digits, `-`, `_` |
| Image size the header declares | 4096 pixels per side, 16 megapixels (read without decoding) |
| `path` | 512 characters, a plain `/rank` path |
| JSON values (objects, arrays and commas outside strings) | 100,000 (a list with 500 images has about 2,000) |

The reader also checks the PNG signature and the CRC of every chunk. It decompresses the text
in small steps and stops at 10 MB, so a tiny file that would expand to gigabytes costs a few
megabytes at most. Before it parses the JSON, it counts the values and the images, so a text
full of millions of tiny values is refused in milliseconds.

### Reasons a file does not open

`readSnapshotFile` returns a reason code. The UI can turn them into messages.

- `no-snapshot`: a valid PNG without a list. Offer to add it as an image item.
- `not-png`: not a PNG at all. It may still be a JPEG or WebP picture to add as an item.
- `bad-structure`, `bad-crc`: also offer to add it as an image item. An ordinary PNG with
  extra bytes after its end, or a damaged minor chunk, still shows as a picture. The image
  check of "From your device" decides.
- `unsupported-version`: made by a newer OpenTierBoy.
- `file-too-large`, `text-too-large`, `payload-too-large`: too big.
- Anything else (`truncated`, `chunk-too-large`, `too-many-chunks`, `duplicate-snapshot`,
  `bad-snapshot-chunk`, `bad-compression`, `bad-utf8`, `bad-json`, `invalid-payload`): the
  file is damaged or was not made by OpenTierBoy.
- `unsupported`: the browser has no Compression Streams API (very old browsers).

### Adding payload version 2

1. Keep the version 1 parser exactly as it is.
2. Add a parser for version 2 and pick the parser by `version`.
3. Write version 2 only when the app needs a field version 1 cannot hold. A new optional
   field does not need a new version, because version 1 readers ignore unknown fields.

## Recently viewed

A list of tier list links this browser opened. It lives in local storage under the key
`otb-recent-links`.

- Each entry has the page path (`/rank/<set>/<tag>`), the `state` value, the list title and
  the time it was opened.
- Opening the same link again moves it to the top. One entry per link. A trailing `/` and
  spaces for `+` count as the same link.
- Pinned links stay until they are unpinned or removed.
- At most 20 links can be pinned (`RECENT_PIN_LIMIT`). This number is open for your review
  of the UI. If you lower it later, the oldest pins beyond it become ordinary links.
- At most 30 unpinned links are kept (`RECENT_UNPINNED_LIMIT`). The oldest drop off first.
  A link the user just unpinned stays, even when it is the oldest.
- Links longer than 16,384 characters of state are not recorded. The 430-item test list has
  about 11,700 as a v0 or v1 link, and 6,381 as a v3 link.
- Titles are shortened to 200 characters.

Stored data is untrusted. Every read checks it with zod, and bad entries are dropped. Only the
first 100 stored entries are read. Only `/rank` paths are accepted, and no segment may be dots
alone (`..`, or `%2e%2e` encoded), so an entry can never leave `/rank`, point to another site
or run script.
If local storage is blocked or full, the list is empty and changes report
`storage-unavailable`. Nothing throws.
