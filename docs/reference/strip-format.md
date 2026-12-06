# The strip format

For contributors and agents: the bytes that the strip around a tier list holds, how they are
protected, and how `lib/strip` writes and reads them.

The strip is a thin border of small marks around a list. It holds the ranking, so that a
screenshot or a video frame of the list can open as a list again. This doc covers the bytes
only. The drawing of the marks and the reading of a picture are separate steps.

The format is a contract, like the link format: a picture that exists must keep opening.
Format versions 1 and 2 never change their meaning. The golden codes in `tests/fixtures/strip/`
are append-only.

Version 2 is version 1 with one more field: the template of the list (see "The template"). The
writer uses version 2 only when it writes that field, so a list without a template gives the same
bytes as before. The reader reads both versions.

## From a list to cells

1. `writeStripData` (`lib/strip/format.ts`) writes the list as data bytes.
2. `addCheckBytes` (`lib/strip/reedSolomon.ts`) appends the check bytes.
3. `writeStrip` (`lib/strip/index.ts`) combines each byte of the code with the byte of the mask
   at the same place (XOR), and turns the result into cells: one bit per cell, the highest bit
   of each byte first. A strip with more cells than the code has bits holds the same bytes
   again, from the first bit.

The mask gives every list an even pattern of both marks, also a list whose data bytes are
mostly 0. `STRIP_MASK` holds its 255 bytes: the low 8 bits of each state of a 32-bit xorshift
generator (shifts 13, 17 and 5) that starts at 0x4F544231. Its first bytes are 184, 58, 75, 241.

The cells run clockwise from the top left corner of the list (see "The cells of each look"). A cell holds 0 or 1.

`readStrip` goes the other way. It takes one value per cell: 0, 1, or `undefined` for a cell
that could not be read. A cell without a value takes the value of its copy further along the
strip when one exists. A byte with a cell that is still unknown counts as lost.

## The cells of each look

`stripLayout(look, width, height)` (`lib/strip/layout.ts`) gives the place of every cell around a
list of the given size. One unit is a twelfth of the thickness of the strip, so the strip is 12
units thick at any zoom. The result is a card of the list size plus 12 units on each side, with a
corner mark of 12 by 12 units in each corner.

| Look | Columns | Cells of a column | Cells around a list of 1,176 by 648 units |
| --- | --- | --- | --- |
| `starry` | 4 units wide | 1 cell of 6 units: the outer row for even columns, the inner row for odd columns | 912 |
| `screentone` | 6 units wide | 2 cells of 6 units: the outer cell, then the inner cell | 1,216 |
| `speed` | 4 units wide | 1 cell of 12 units | 912 |

- The sides follow each other clockwise: the top side from left to right, the right side from
  top to bottom, the bottom side from right to left, the left side from bottom to top. Each side
  is the top side turned around the card, so the outer row is at the edge of the card.
- A side holds as many whole columns as its length allows. The columns then share the whole
  side, so a column is a little wider than its nominal width when the length is not a multiple
  of it. A reader that knows the corners of a side and the number of columns knows every cell.

A list of 1,176 by 648 units is a card of 1,200 by 672: 912 cells are a code of 114 bytes with
57 data bytes, and 1,216 cells are a code of 152 bytes with 76 data bytes.

## The band layout, for phones

`stripBandLayout(look, width, height, lines)` (`lib/strip/layout.ts`) places the cells of a
strip that lies in two bands, above and below a list of the given size, with no strip on its
left and right sides. Each band holds 1 to 3 lines, and each line is one side of the usual
strip: 12 units thick, with the columns of the look between a corner box of 12 by 12 units at
each end. The cells run line by line: the top band's lines from the outer line inward, each
from left to right, then the bottom band's lines from the outer line inward, each from right
to left. The bottom band is the top band turned around the list. `stripBandCellCount` counts
the cells, and `stripBandDrawing` (`lib/strip/marks.ts`) draws them with the marks below.

A list of 780 by 660 units in bands of 3 lines holds 1,134 starry or speed cells (a code of
141 bytes with 70 data bytes) and 1,512 screentone cells.

The phone editor turns the bands around when the phone lies sideways: the bands then sit left
and right of the rows, and the drawing is the upright one turned a quarter turn clockwise, so
the top band lies on the right.

## The marks

`stripDrawing(look, width, height, cells)` (`lib/strip/marks.ts`) gives the SVG paths of a
strip: a sparkle in each corner and one mark per cell. Sizes are in units. The strip has no
band: the marks lie on the colour of the page.

| Look | Value 1 | Value 0 |
| --- | --- | --- |
| `starry` | a sparkle with 4 points, radius 3 | a dot of radius 0.85 in a paler colour |
| `screentone` | a dot of radius 2.7 | a dot of radius 1.1 |
| `speed` | a slanted stroke of 11 units from the outer edge | the same stroke with 4.5 units |

`components/MagicBorder.tsx` colours the marks by the mode of the page:

| Look | Light mode | Dark mode |
| --- | --- | --- |
| `starry` | sparkles `#152f63`, dots `#9db4d8` | sparkles `#ffffff`, dots `#5f7396` |
| `screentone`, `speed` | ink `#111114` | ink `#fafaf9` |

In every look the cell of value 1 has more ink than the cell of value 0. The ink is darker
than the page in light mode and brighter in dark mode, so a reader tries both. `starry` and
`speed` have the same columns, and a reader that takes a whole column as one cell reads both.

## The size of the code

`codeShape(cells)` gives the sizes for a strip:

| Value | Rule |
| --- | --- |
| Code bytes | the number of cells divided by 8, rounded down, 255 at most |
| Data bytes | half of the code bytes, rounded down |
| Check bytes | the other code bytes |

A strip needs 96 cells or more (12 code bytes, 6 data bytes). The writer and the reader both
derive the sizes from the number of cells, so the code holds no length field.

## Protection

- Reed-Solomon over GF(256), with the field polynomial 0x11D and the generator element 2. The
  generator polynomial has the roots 2^0 to 2^(check bytes - 1). The code is the data bytes
  followed by the check bytes. These are the parameters of QR codes.
- `recoverData` restores the data when twice the number of wrong bytes plus the number of
  lost bytes is at most the number of check bytes. One whole side of the strip can be lost.
- The last 2 data bytes are a CRC-16 of the data bytes before them (CRC-16/CCITT-FALSE:
  polynomial 0x1021, start value 0xFFFF, high byte first). `readStripData` refuses bytes
  with a wrong checksum as `damaged`.

## The data bytes

Numbers are written in 1 byte when they are below 128. A larger number, up to 16,383, takes
2 bytes: the low 7 bits with the high bit set, then the other bits. A text is the number of its
UTF-8 bytes, then the bytes.

| # | Field | Present | Content |
| --- | --- | --- | --- |
| 1 | Version and flags | always | 1 byte. The 3 high bits are the version, 1. The 5 low bits are the flags below |
| 2 | Rows | always | the number of ranked rows, 0 to 99 |
| 3 | Items in each row | always | one number per ranked row, top to bottom |
| 4 | Unranked items | always | one number |
| 5 | Item numbers | flag 0x10 | the set number, then 1 byte with the bits per item (1 to 14), then one value per item, packed without gaps. 0 means that the item has no number; any other value is the item number plus 1 |
| 6 | Ink map | flag 0x01 | 1 bit per item, 1 for an item with scribbles over it |
| 6a | Template | version 2 | the set number, then the tag as a text (see "The template") |
| 7 | Title | always | a text. Flag 0x04 says that the title was cut to fit |
| 8 | Row names | when flags 0x08 and 0x02 are both off | one text per ranked row |
| 9 | Tile measures | when its first byte is not 0 | where each tile of the ranked rows sits, in whole CSS pixels (see "Tile measures") |
| 10 | Checksum | always | 2 bytes |

Items are in reading order everywhere: the rows from top to bottom, each from its first item
to its last, then the unranked items. The app writes Unranked only when the picture shows it; otherwise field 4
is 0, because those items are not in the picture and their numbers would take the room that the
ranked items need (`stripListOf` in `components/magicBorderList.ts`). A reader still reads unranked items when a
strip holds them. Bits are packed from the highest bit of each byte. Bytes
between the last field and the checksum are 0.

| Flag | Meaning |
| --- | --- |
| 0x10 | field 5 is present |
| 0x08 | the rows have the standard names: S, A, B for 3 rows; S, A, B, C, F for 5 rows; SS, S, A, B, C, D, F for 7 rows |
| 0x04 | the title was cut |
| 0x02 | the row names did not fit and are left out |
| 0x01 | field 6 is present |

### What the writer leaves out

The room is known only when the strip is drawn, so the writer fills it in the order of the
fields:

- Fields 1 to 4 and the length byte of the title must fit. If they do not fit, the writer
  returns `no-room` and the strip holds no list.
- Field 5 and field 6 are written whole or left out.
- Field 9 is written whole or left out, and it comes before the title and the row names. The
  writer adds it only when a ranked item has no item number, because the reader needs it only
  to cut such a picture out of a screenshot. A list of image-set items keeps its whole title.
- The row names are written whole or left out. They are written when they fit together with
  the whole title, or together with 16 bytes of a longer title (its length byte and 15 bytes
  of text).
- The title has the room that is left. A title that does not fit is cut after a whole letter,
  and flag 0x04 is set. `shownTitle` returns a cut title with `...` at its end, without a
  space before the dots.
- The strip holds no item names. An item of an image set has its name through its item number.
  An item with an own picture has no name on the strip, because the names of a whole list of
  own pictures need several times the room of the strip, and a strip with some of the names
  would treat lists unequally.

`writeStripData` reports what it wrote in `written`.

### The template

A list on a template page (`/rank/<set>/<tag>`, `pageTemplate` in `lib/listTemplate.ts`) records
that page: the set by its set number (the same number as in field 5), and the tag by its name,
such as `all` or `weapon`. A tag name stays right when an image set adds tags. The writer adds
the field after field 6 when it fits, before the title, so on a crowded strip the title is cut
first. It leaves the field out, and writes version 1, when the set has no number or the field does
not fit. An empty tag (the bytes 0 and 0) means no template: the writer uses it when it writes
version 2 for the tile measures of Unranked alone. A set number that the reader does not know
gives the list without a template.

In version 2, field 9 also measures Unranked when Unranked has items: one more row of measures
after the ranked rows. The image of the Share button draws Unranked when it has no ranked items,
or when the person chooses "Include unranked", and the strip then holds the Unranked items too
(`stripListOf` in `components/magicBorderList.ts`). When the tiles do not measure Unranked, a
version 2 strip with unranked items has no field 9.

### Item numbers

An item of an image set is written as a number. `registryItemNumbers` (`lib/strip/itemNumbers.ts`)
derives the numbers from the order of the ids in `image-registry.lock.json`: a set has the
number of its first appearance, and an item has its place among the ids of its set. New ids go
at the end of that file, so a number never changes. `tests/fixtures/strip/item-numbers.json`
records the number of every id, and the fixture test fails when an id moves.

A list holds the numbers of one set: the set with the most items in the list, or the lower set
number when two sets have the same count. Other items have the value 0.

A reader that does not know a number returns that item without an id. This happens when the
picture is newer than the reader.

### Tile measures

Field 9 is a list of numbers: the tiles on one line of a row, the width of the rows, the left
edge of the first tile, the distance from one tile to the next across and down, the box of the
picture inside a tile (left, top, width, height), and the top of the first row. All values are
CSS pixels from the top-left corner of the rows. The picture box ends where the highest caption
of a tile starts, so a cut picture has no label in it. The list card draws picture tiles without
captions, so a picture cut from Freeze Frame or a link preview is whole.

The last number says how the other rows follow:

- **1 or more:** the rows follow the line rule. Each row is as many lines of tiles as its items
  need (at least 1), then a gap of this number minus 1 pixels. Every tile of the row is shown.
  The writer uses this form when every row top is within 1 pixel of the rule.
- **0:** one top and one count of shown tiles follows for each ranked row. The list card of
  Freeze Frame needs this form, because a row may show fewer tiles than it has items.

`tileBoxes` (`lib/strip/tiles.ts`) turns the measures and the box that the reader found into
the box of every tile in picture pixels. The scale is the width of that box divided by the
width of the rows plus the two strips.

## What the reader checks

A picture is untrusted input. `readStrip` and `readStripData` return a result and do not throw
on any bytes.

| Code | Meaning |
| --- | --- |
| `no-room` | the strip has fewer than 96 cells |
| `damaged` | too many bytes are wrong or lost, or the checksum is wrong |
| `version` | the checksum is right and the version is another one than 1 |
| `malformed` | the checksum is right and the fields break a rule below |

The reader refuses bytes as `malformed` when a field runs past the end, a number uses 2 bytes
where 1 byte is enough, a text is invalid UTF-8, the list has more than 99 ranked rows or more
than 5,000 items, the standard-names flag is set for another number of rows than 3, 5 or 7 or
together with flag 0x02, the bits per item are wider than the largest value needs, every item
number is 0, the ink map has every bit 0, a spare bit after the last item is 1, the tile
measures give 0 tiles on a line or a tile of 0 pixels, a row shows more tiles than it has
items, or a byte of the padding is not 0.

Every name and the title are plain text. Code that shows them renders them as text.

## Reading a picture

`readStripInPicture(picture, numbers)` (`lib/strip/readPicture.ts`) finds the strip in the
pixels of a screenshot, a video frame or a Freeze Frame picture and returns the list. The
picture is plain RGBA data (`{width, height, data}`), so the function runs in a browser, in a
worker and in a test alike. A picture is untrusted input: the function returns a result for
any pixels.

| Step | Code | What it does |
| --- | --- | --- |
| 1 | `picture.ts` | checks the size (each side 48 to 4,096 px, 12,000,000 px at most) and makes the light of every pixel, with sums that give the mean light of any box in one step |
| 2 | `rhythm.ts` | finds, for every row and every column of pixels, the strongest rhythm between 2.2 and 40 px (a Fourier transform of the line), and joins neighbouring lines of one rhythm into bands. A side of a strip shows as a band, because its marks repeat at one distance |
| 3 | `stripCandidates` | pairs a top band and a bottom band with a left band and a right band of the same rhythm. Their outer edges are the box of a candidate. The 12 best candidates go on: a candidate ranks by the strength of its rhythm, divided by 1 plus how far its rhythm across and its rhythm down differ, in steps of 1 %. The marks of a strip repeat at the same distance both ways, and other patterns in a screenshot, such as rows of tiles, often do not |
| 4 | `readStripInPicture` | tries each look. The rhythm tells the width of a column, and the box tells the number of columns (the nearest numbers are tried). For each direction it moves both edges until the cells split most clearly into two groups of light |
| 5 | `readStripInPicture` | reads every cell as the lighter or the darker group, with ink as the bright side and as the dark side, and gives the cells to `readStrip`. The checksum decides. It also tries the box one whole column to each side, because a strip of equal columns looks the same there |

When no ring of four sides gives a list, the reader looks for the band layout:

| Step | Code | What it does |
| --- | --- | --- |
| 6 | `bandCandidates` | pairs two row bands of the same rhythm and of similar thickness, one above the other |
| 7 | `activeSpan` | finds where the marks of each band start and end from the change of light along it, then the first and last ink, which is the corner mark at each end |
| 8 | `readStripInPicture` | tries each look and the line count that the band thickness gives (and one more and one fewer), and column counts near the length; for each it moves the left edge, then the right edge and the outer edges of the bands, until the cells split most clearly. Among fits that split about as clearly, the one whose ends lie nearest the corner marks goes first, because a strip of equal columns splits as clearly at a wrong column count |
| 9 | `readStripInPicture` | turns the picture a quarter turn and reads it again, for a strip with its bands left and right of the list |

The result is the list, the look, the shape (`ring`, `bands` or `sideways bands`), the box of the
strip in the picture, the box of the list inside it and the columns, or one of the codes below.
The boxes of the tiles are measured from the box of the list (`tileBoxes`).

| Code | Meaning |
| --- | --- |
| `picture-size` | the picture is outside the size limits |
| `no-strip` | no four bands of one rhythm form a box |
| `damaged` | a box was found, and no reading of it has a right checksum |
| `version`, `malformed` | a reading has a right checksum, and `readStripData` refuses it |

Measured on 29 November 2026 (`tests/unit/lib/strip/readPicture.test.ts` and the "reader" tests
of `tests/e2e/magic-border.spec.ts`): the three looks are read from screenshots of the editor
in light and dark mode at 1 and 2 device pixels per CSS pixel, from the Freeze Frame picture
and its three frames, and from pictures drawn at 0.75 to 3 pixels per unit, also blurred. A
screenshot of 1920 x 1080 takes about 0.4 seconds, one of 2560 x 2880 about 1.5 seconds.

Not built yet: a picture that has lost a side of the strip, a tilted or warped picture (a
photo), and marks that are narrower than about 2.5 px (a video of low definition).

## Magic Border: the strip in the app

- The setting is "Magic Border" in the Appearance menu: Starry (the default), Screentone,
  Speed lines and Off. It is a view setting of this browser, like the font: a class on `<html>`
  (`magic-border-screentone`, `magic-border-speed`, `magic-border-off`), kept in local storage
  under `otb-magic-border` and set before the page paints by `APPEARANCE_SCRIPT`. It writes no
  link and no history entry.
- Choosing Off opens the warning "Turn Magic Border off?" with the focus on Keep. "Don't remind
  me again" is saved under `otb-magic-border-reminder` only together with "Turn off".
- `components/MagicBorder.tsx` draws the strip around the ranked rows of the editor
  (`components/DragDropTierList.tsx`). It measures the rows, writes the list of the page into
  that many cells and draws them again when the list or the size changes. The strip is 12 CSS
  pixels thick, is hidden from assistive technology and takes no pointer events.
- The strip lies directly around the rows. Outside Zen's frame layouts the rows are inset by its
  12 pixels; in a frame layout they keep their designed size and the strip lies in the 12
  pixels around them.
- A row grip stays hidden until the pointer is over its row, as without the strip. Its dots
  then show to the left of the strip. With the pointer on the grip, the grip takes the colour
  of the row across the strip (`components/RowHandle.tsx`).
- **Freeze Frame.** The picture has the strip around the rows of the list card, in the look of
  the setting and in the dark-mode colours, since the card is dark. `components/ShareButton.tsx`
  measures the rows of the card and `drawStripOnCanvas` (`components/magicBorderCanvas.ts`) draws
  the paths onto the captured canvas, so both capture methods give the same strip. The strip holds
  the whole list, also when the card shows a part of it ("+2 more rows"). Link previews have no
  strip. With Off the picture has none either.
- **Phones.** `components/PhoneMagicBorder.tsx` draws the band layout around the rows of the
  phone editor: above and below them upright, left and right of them sideways. The bands have 3
  lines at 2.5 device pixels per CSS pixel or more (a unit of 0.5 CSS pixels, so a band is 18
  pixels thick), 3 lines of 0.75 pixels from 1.5 device pixels, and 2 lines of 1 pixel below
  that. A unit is then about 1.5 device pixels or more.
- Items of an image set are written by their numbers. Scribbles are not in the ink map yet.
- The strip holds the tile measures of the rows it surrounds. `components/stripTiles.ts`
  measures the elements marked `data-tier-row`, `data-strip-tiles` (the tiles of a row),
  `data-strip-tile` and `data-strip-caption`, in the editor and in the list card alike. The
  editor measures again after each change to the rows, so a tile that is still settling after a
  drag never stays in the measures.

## Opening the list in a picture

A person drops, pastes or opens one picture in the editor, the same three ways as a Freeze
Frame file, or opens or drops it on the landing page (`components/HomeFileOpener.tsx`). A
Freeze Frame file opens by its own path and keeps its labels. Any other single picture goes to
the reader:

1. `findListInPicture` (`components/pictureListOpen.ts`) decodes the picture with
   `createImageBitmap`, shrinks it to the reader's size limits and hands the pixels to a worker
   (`components/stripReaderWorker.ts`, through `components/useStripReader.ts`), because reading
   a large screenshot takes up to about 2 seconds. Without workers the reading runs on the page.
2. When the reader finds a list, `pictureListOf` (`lib/strip/pictureList.ts`) builds it. Items
   of an image set come back by their numbers. Every other ranked item is cut out of the
   picture at its tile box and becomes a picture from this device with an empty label. Screen
   readers name such a tile by its place ("Picture 2 of 3 in row S", `unlabelledTileName` in
   `lib/dnd/labels.ts`). A title that the strip cut opens with "..." at its end. The
   strip holds only the ranked rows, and a ranked item whose tile the picture hides is left out.
   When the list comes from a template, it opens on the template's page. When the strip also
   holds no unranked items, Unranked is rebuilt: every item of the template that the list does
   not hold goes there, in the template's order (`withTemplateItems`). A strip with unranked
   items keeps its own Unranked, so a hand-picked part of a template stays that part. The template is the one the strip names (version 2), or, for a
   strip without one, the template page whose title equals the list's whole title
   (`readTemplate` in `lib/listTemplate.ts`). Without a template, Unranked opens empty. Items
   that someone removed from the template before sharing come back in Unranked.
3. **In the editor** the picture is added to Unranked at once, as any picture, and the reader
   runs after it (`components/usePictureLists.tsx`, its store in `components/pictureLists.ts`).
   While the reader runs, the tile is `aria-busy` and a scan line moves down it: a band of the
   primary colour with a line at its lower edge (`.tile-scan-line` in `app/globals.css`). With
   reduced motion the tile is dimmed and says "Checking…". When the reader finds a list, a
   button "Open list" sits on the tile's top left corner. It is the tile's sibling, because the
   tile is a button for dragging, and it hides during a drag. A status message for screen
   readers says that the picture has a tier list. "Open list" stores the cut pictures like the
   images of a Freeze Frame file (`importDeviceImages`: drawn again, at most 512 pixels,
   content-addressed ids) and opens the list through the shared opener, with one Back step: on
   the template's page when the list comes from a template, else on the current page. Back shows the list with the screenshot tile and its button. When
   items are left out, a message says how many.
4. **On the landing page** the page asks "Open the list in this picture?", with the count of
   items left out, because the page has no list to add the picture to. "Open list" opens the
   list on the template's page when it comes from a template, else at `/rank`.

A picture without a readable strip stays an ordinary item.

## Limits

## Limits

`STRIP_LIMITS` equals the limits of the link format (`V3_LIMITS` in `lib/state/limits.ts`): 99
ranked rows and the unranked row, and 5,000 items. A list beyond them gets `too-large` from the
writer.

## Tests

- `tests/unit/lib/strip/`: one test file per source file. The Reed-Solomon tests hold three
  codes from a reference encoder.
- `tests/unit/fixtures/strip.test.ts`: every golden code of `tests/fixtures/strip/v1.json`
  opens as its recorded list, also with half of the code lost.
- `tests/e2e/phone-editor.spec.ts`: a screenshot of the phone editor, upright and sideways, is
  read back by the reader of the app.
- `tests/e2e/magic-border.spec.ts`: a screenshot of the editor is read back by
  `tests/support/strip-pictures.ts` in each look, and the list equals the list on the page. The
  same reader opens the downloaded Freeze Frame picture, whole and in each picture frame. The
  machine `tests/machines/magic-border.ts` describes the setting and the warning.
- The reader of pictures has unit tests on pictures that the tests draw themselves
  (`tests/support/strip-drawn.ts`). The "reader" tests of the spec give it a screenshot of the
  whole page and the downloaded Freeze Frame picture, without the place of the strip.
- `tests/unit/rules/plain-modules.test.ts`: `lib/strip` imports its own files only and uses no
  browser or Node global, so it runs in the browser, on the server and in a worker.
