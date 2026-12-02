# Proof log

Each row is one deliberate break. A walk or a test must turn red against it, which proves that the check reads the value.

Most breaks are a wrong expected value in a model file under `tests/models/`. The run was the walk of that model in Chromium, and `git checkout` restored the file afterwards.

Recorded on 2026-11-22. The model rows ran against commit `80d0c1f`, and their line numbers belong to that commit. Three rows say "fixed later": at `80d0c1f` their result was GREEN, and a later commit of the same pull request fixed the check.

"n steps" is the count of events before the state check failed.

## Totals

| Result | Rows |
|---|---|
| RED: the walk failed on the changed value | 260 |
| GREEN: the walk passed, so the check has a gap | 5 |

At `80d0c1f` the totals were 110 RED and 8 GREEN. The 98 rows of `write-line` were recorded on 2026-11-29 and 2026-11-30 and are all RED.

## Open gaps

| Models | Gap |
|---|---|
| `add-from-template`, `remove-and-undo`, `device-images`, `recently-viewed` | A state check asserts a toast where the model expects one. Where the model expects none it asserts nothing, since a toast of an earlier step can still show. |
| `device-images` | The field `browser` selects the tab that the check reads. A wrong `'this'` reads the main tab, which shows the same list. |

## Breaks outside the model files

| Break | Turned red |
|---|---|
| App: every label forced to the left (`components/DragDropTierList.tsx`) | The history walk, once its check read the label position (fixed later). Three hand-written tests in `history.spec.ts` and `share-panel.spec.ts`. |
| App: Undo puts a deleted item at the end of its row (`lib/tierList.ts`) | One unit test in `tierList.test.ts`. Part 1 of the remove-and-undo walk, at step 2. |
| App: a row stack shows on an empty row (`components/RowHandle.tsx`) | All 4 parts of the mouse-drag walk. |
| App: the pen ignores its write limit (`components/useScribble.ts`, 2026-11-28) | All 7 tests of "fast drawing" in `scribble.spec.ts`, and the ink-history walk. |
| App: pen off writes only when the limit allows it (`components/useScribble.ts`, 2026-11-28) | "writes every note to the entry of the run when the user turns Scribble off after notes past the limit", and the ink-history walk. |
| App: a hidden page writes nothing (`components/useScribble.ts`, 2026-11-28) | "writes the waiting note to the address when the page becomes hidden after a note past the limit" |
| App: opening the Share panel writes nothing (`components/ShareButton.tsx`, 2026-11-28) | "writes the unsaved note to the address and the copied link when the user opens Share after a refused pen-off write" |
| App: a refused ink write does not hand Next.js the address again (`components/useScribble.ts`, 2026-11-28) | 2 of the 5 tests of "refused history write" in `scribble.spec.ts`: the address held the refused ink, and with two refusals the page ended on the Next.js error screen. |
| App: the solid paint layer is not cut to the area outside the pictures, so solid ink covers them (`components/ScribbleLayer.tsx`, 2026-11-28) | The ink-over-pictures walk at step 5, and 2 of the 5 tests of "over pictures" in `scribble.spec.ts` (Contrast and Red over an item). |
| App: no tint layer over pictures (`components/ScribbleLayer.tsx`, 2026-11-28) | The ink-over-pictures walk at step 5, and "renders the picture with reversed brightness and a red tint under the stroke when Red ink crosses an item". |
| Test: "position 2 of 3" changed to "1 of 3" | "writes no history entry and no new URL when the user moves an item right and back with the keyboard and drops it" |
| Test: toast title changed | "renders the toast "Item restored" when the user clicks Undo in the toast "Item deleted"" |
| Test: "Show Labels" changed to "Hide Labels" | "renders row labels on top when the page opens a v3 link with lp top" |
| Test: expected item `first` changed to `second` | "renders the toast "Files not added" when the user pastes an image right after dropping a list file" |

## write-line

Recorded on 2026-11-29 and 2026-11-30. Each row changes one expected value of `VIEWS` in `tests/models/write-line.ts`, and the run was the walk of the write line in Chromium. The `saving` rows are the toast "Saving changes": `null` is a closed toast, and `[sent, total]` is the value and the maximum of its bar.

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| screen | write-line.ts:19 `opened` 1 -> 2 | RED | 0 steps: "row A of version 2 on screen" |
| address | :19 `opened` 1 -> 2 | RED | 0 steps: "the address should hold version 2" |
| entries | :19 `opened` 1 -> 2 | RED | 0 steps: "the tab's history should hold 2 entries of the list" |
| screen | :20 `oneSaved` 2 -> 1 | RED | 1 step: "row A of version 1 on screen" |
| address | :20 `oneSaved` 2 -> 1 | RED | 1 step: "the address should hold version 1" |
| entries | :20 `oneSaved` 2 -> 1 | RED | 1 step: "the tab's history should hold 1 entries of the list" |
| screen | :21 `twoSaved` 3 -> 2 | RED | 2 steps: "row A of version 2 on screen" |
| address | :21 `twoSaved` 3 -> 2 | RED | 2 steps: "the address should hold version 2" |
| entries | :21 `twoSaved` 3 -> 2 | RED | 2 steps: "the tab's history should hold 2 entries of the list" |
| screen | :22 `oneWaits` 4 -> 3 | RED | 3 steps: "row A of version 3 on screen" |
| address | :22 `oneWaits` 3 -> 2 | RED | 3 steps: "the address should hold version 2" |
| entries | :22 `oneWaits` 3 -> 2 | RED | 3 steps: "the tab's history should hold 2 entries of the list" |
| screen | :23 `twoWait` 5 -> 4 | RED | 4 steps: "row A of version 4 on screen" |
| address | :23 `twoWait` 3 -> 2 | RED | 4 steps: "the address should hold version 2" |
| entries | :23 `twoWait` 3 -> 2 | RED | 4 steps: "the tab's history should hold 2 entries of the list" |
| screen | :24 `fourSaved` 4 -> 3 | RED | 4 steps: "row A of version 3 on screen" |
| address | :24 `fourSaved` 4 -> 3 | RED | 4 steps: "the address should hold version 3" |
| entries | :24 `fourSaved` 4 -> 3 | RED | 4 steps: "the tab's history should hold 3 entries of the list" |
| screen | :25 `fiveSaved` 5 -> 4 | RED | 5 steps: "row A of version 4 on screen" |
| address | :25 `fiveSaved` 5 -> 4 | RED | 5 steps: "the address should hold version 4" |
| entries | :25 `fiveSaved` 5 -> 4 | RED | 5 steps: "the tab's history should hold 4 entries of the list" |
| screen | :26 `threeSaved` 3 -> 2 | RED | 5 steps: "row A of version 2 on screen" |
| address | :26 `threeSaved` 3 -> 2 | RED | 5 steps: "the address should hold version 2" |
| entries | :26 `threeSaved` 3 -> 2 | RED | 5 steps: "the tab's history should hold 2 entries of the list" |
| screen | :27 `backWithOne` 3 -> 2 | RED | 4 steps: "row A of version 2 on screen" |
| address | :27 `backWithOne` 2 -> 1 | RED | 4 steps: "the address should hold version 1" |
| entries | :27 `backWithOne` 3 -> 2 | RED | 4 steps: "the tab's history should hold 2 entries of the list" |
| screen | :28 `forwardOntoWaiting` 3 -> 2 | RED | 5 steps: "row A of version 2 on screen" |
| address | :28 `forwardOntoWaiting` 3 -> 2 | RED | 5 steps: "the address should hold version 2" |
| entries | :28 `forwardOntoWaiting` 3 -> 2 | RED | 5 steps: "the tab's history should hold 2 entries of the list" |
| screen | :29 `backWithTwo` 4 -> 3 | RED | 5 steps: "row A of version 3 on screen" |
| address | :29 `backWithTwo` 2 -> 1 | RED | 5 steps: "the address should hold version 1" |
| entries | :29 `backWithTwo` 3 -> 2 | RED | 5 steps: "the tab's history should hold 2 entries of the list" |
| screen | :30 `backTwice` 3 -> 2 | RED | 6 steps: "row A of version 2 on screen" |
| address | :30 `backTwice` 1 -> 2 | RED | 6 steps: "the address should hold version 2" |
| entries | :30 `backTwice` 3 -> 2 | RED | 6 steps: "the tab's history should hold 2 entries of the list" |
| screen | :31 `forwardWithTwo` 4 -> 3 | RED | 6 steps: "row A of version 3 on screen" |
| address | :31 `forwardWithTwo` 3 -> 2 | RED | 6 steps: "the address should hold version 2" |
| entries | :31 `forwardWithTwo` 3 -> 2 | RED | 6 steps: "the tab's history should hold 2 entries of the list" |
| screen | :32 `changeAfterBack` 5 -> 4 | RED | 6 steps: "row A of version 4 on screen" |
| address | :32 `changeAfterBack` 2 -> 1 | RED | 6 steps: "the address should hold version 1" |
| entries | :32 `changeAfterBack` 3 -> 2 | RED | 6 steps: "the tab's history should hold 2 entries of the list" |
| screen | :33 `halfSaved` 5 -> 4 | RED | 7 steps: "row A of version 4 on screen" |
| address | :33 `halfSaved` 4 -> 3 | RED | 7 steps: "the address should hold version 3" |
| entries | :33 `halfSaved` 4 -> 3 | RED | 7 steps: "the tab's history should hold 3 entries of the list" |
| screen | :34 `plainBack` 2 -> 1 | RED | 3 steps: "row A of version 1 on screen" |
| address | :34 `plainBack` 2 -> 1 | RED | 3 steps: "the address should hold version 1" |
| entries | :34 `plainBack` 3 -> 2 | RED | 3 steps: "the tab's history should hold 2 entries of the list" |
| screen | :35 `waitsAfterPlainBack` 3 -> 2 | RED | 4 steps: "row A of version 2 on screen" |
| address | :35 `waitsAfterPlainBack` 2 -> 1 | RED | 4 steps: "the address should hold version 1" |
| entries | :35 `waitsAfterPlainBack` 3 -> 2 | RED | 4 steps: "the tab's history should hold 2 entries of the list" |
| screen | :36 `reloaded` 3 -> 2 | RED | 5 steps: "row A of version 2 on screen" |
| address | :36 `reloaded` 3 -> 2 | RED | 5 steps: "the address should hold version 2" |
| entries | :36 `reloaded` 3 -> 2 | RED | 5 steps: "the tab's history should hold 2 entries of the list" |
| screen | :37 `savedWhenHidden` 5 -> 4 | RED | 5 steps: "row A of version 4 on screen" |
| address | :37 `savedWhenHidden` 5 -> 4 | RED | 5 steps: "the address should hold version 4" |
| entries | :37 `savedWhenHidden` 4 -> 3 | RED | 5 steps: "the tab's history should hold 3 entries of the list" |
| screen | :38 `shownAgain` 5 -> 4 | RED | 6 steps: "row A of version 4 on screen" |
| address | :38 `shownAgain` 5 -> 4 | RED | 6 steps: "the address should hold version 4" |
| entries | :38 `shownAgain` 4 -> 3 | RED | 6 steps: "the tab's history should hold 3 entries of the list" |
| screen | :39 `backAfterHidden` 3 -> 2 | RED | 7 steps: "row A of version 2 on screen" |
| address | :39 `backAfterHidden` 3 -> 2 | RED | 7 steps: "the address should hold version 2" |
| entries | :39 `backAfterHidden` 4 -> 3 | RED | 7 steps: "the tab's history should hold 3 entries of the list" |
| screen | :40 `savedWhenHiddenAfterBack` 4 -> 3 | RED | 6 steps: "row A of version 3 on screen" |
| address | :40 `savedWhenHiddenAfterBack` 4 -> 3 | RED | 6 steps: "the address should hold version 3" |
| entries | :40 `savedWhenHiddenAfterBack` 3 -> 2 | RED | 6 steps: "the tab's history should hold 2 entries of the list" |
| saving | :19 `opened` null -> [0, 1] | RED | 0 steps: "the bar should say that 0 of 1 changes are saved" |
| saving | :20 `oneSaved` null -> [0, 1] | RED | 1 step: "the bar should say that 0 of 1 changes are saved" |
| saving | :21 `twoSaved` null -> [0, 1] | RED | 2 steps: "the bar should say that 0 of 1 changes are saved" |
| saving sent | :22 `oneWaits` [0, 1] -> [1, 1] | RED | 3 steps: "the bar should say that 1 of 1 changes are saved" |
| saving total | :22 `oneWaits` [0, 1] -> [0, 2] | RED | 3 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :23 `twoWait` [0, 2] -> [1, 2] | RED | 4 steps: "the bar should say that 1 of 2 changes are saved" |
| saving total | :23 `twoWait` [0, 2] -> [0, 3] | RED | 4 steps: "the bar: aria-valuemax or its presence differs" |
| saving | :24 `fourSaved` null -> [0, 1] | RED | 6 steps: "the bar should say that 0 of 1 changes are saved" |
| saving | :25 `fiveSaved` null -> [0, 1] | RED | 5 steps: "the bar should say that 0 of 1 changes are saved" |
| saving | :26 `threeSaved` null -> [0, 1] | RED | 7 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :27 `backWithOne` [0, 1] -> [1, 1] | RED | 4 steps: "the bar should say that 1 of 1 changes are saved" |
| saving total | :27 `backWithOne` [0, 1] -> [0, 2] | RED | 4 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :28 `forwardOntoWaiting` [0, 1] -> [1, 1] | RED | 5 steps: "the bar should say that 1 of 1 changes are saved" |
| saving total | :28 `forwardOntoWaiting` [0, 1] -> [0, 2] | RED | 5 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :29 `backWithTwo` [0, 2] -> [1, 2] | RED | 5 steps: "the bar should say that 1 of 2 changes are saved" |
| saving total | :29 `backWithTwo` [0, 2] -> [0, 3] | RED | 5 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :30 `backTwice` [0, 2] -> [1, 2] | RED | 6 steps: "the bar should say that 1 of 2 changes are saved" |
| saving total | :30 `backTwice` [0, 2] -> [0, 3] | RED | 6 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :31 `forwardWithTwo` [0, 2] -> [1, 2] | RED | 6 steps: "the bar should say that 1 of 2 changes are saved" |
| saving total | :31 `forwardWithTwo` [0, 2] -> [0, 3] | RED | 6 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :32 `changeAfterBack` [0, 3] -> [1, 3] | RED | 6 steps: "the bar should say that 1 of 3 changes are saved" |
| saving total | :32 `changeAfterBack` [0, 3] -> [0, 4] | RED | 6 steps: "the bar: aria-valuemax or its presence differs" |
| saving sent | :33 `halfSaved` [2, 3] -> [3, 3] | RED | 7 steps: "the bar should say that 3 of 3 changes are saved" |
| saving total | :33 `halfSaved` [2, 3] -> [2, 4] | RED | 7 steps: "the bar: aria-valuemax or its presence differs" |
| saving | :34 `plainBack` null -> [0, 1] | RED | 3 steps: "the bar should say that 0 of 1 changes are saved" |
| saving sent | :35 `waitsAfterPlainBack` [0, 1] -> [1, 1] | RED | 4 steps: "the bar should say that 1 of 1 changes are saved" |
| saving total | :35 `waitsAfterPlainBack` [0, 1] -> [0, 2] | RED | 4 steps: "the bar: aria-valuemax or its presence differs" |
| saving | :36 `reloaded` null -> [0, 1] | RED | 5 steps: "the bar should say that 0 of 1 changes are saved" |
| saving | :37 `savedWhenHidden` null -> [0, 1] | RED | 5 steps: "the bar should say that 0 of 1 changes are saved" |
| saving | :38 `shownAgain` null -> [0, 1] | RED | 6 steps: "the bar should say that 0 of 1 changes are saved" |
| saving | :39 `backAfterHidden` null -> [0, 1] | RED | 7 steps: "the bar should say that 0 of 1 changes are saved" |
| saving | :40 `savedWhenHiddenAfterBack` null -> [0, 1] | RED | 6 steps: "the bar: aria-valuemax or its presence differs" |

### Breaks of the write line's code

Each row is one changed line of `lib/history/`, run against `tests/unit/lib/history/`. 31 rows, all RED. Four rows were GREEN at first and each got a test: a wake left after `clear`, the next entry as the decider, the entries ahead after a Forward to a link that the trail has not seen, and a new progress object for unchanged counts. Two rows first ran without an end, so the test clock now stops a wake that leads to the same wake again.

| Break | First test that turned red |
|---|---|
| `lib/history/budget.ts`: an entry exactly one window old still counts | "returns room again when a spent call is as old as the window" |
| `lib/history/budget.ts`: a write needs one spare call beyond its cost | "returns room until the calls of the window reach the limit when calls are spent" |
| `lib/history/budget.ts`: fill leaves the budget empty | "returns no room for a whole window when the budget is filled" |
| `lib/history/budget.ts`: roomAt answers one window from now | "returns the time at which enough of the oldest calls leave the window when asked for room" |
| `lib/history/budget.ts`: the stored budget may raise the limit | "returns the default limit when the stored value is "80"" |
| `lib/history/budget.ts`: a write costs 1 call | "returns 80 calls per 30 seconds, 2 calls for a write and 1 call for a step when read" |
| `lib/history/writeLine.ts`: the newest waiting write is sent first | "returns each waiting write sent as its own write, oldest first, when the window has room again" |
| `lib/history/writeLine.ts`: a refused write does not fill the budget | "returns the refused write at the front and a wake one whole window later when the browser refuses it" |
| `lib/history/writeLine.ts`: Back keeps the newest waiting write | "returns the left step at the front, and the line without its newest write, when Back arrives while 3 writes wait" |
| `lib/history/writeLine.ts`: Back does not put the left step in the line | "returns the left step at the front, and the line without its newest write, when Back arrives while 3 writes wait" |
| `lib/history/writeLine.ts`: Forward is handled as Back | "returns the line unchanged when Forward arrives while writes wait" |
| `lib/history/writeLine.ts`: a flush of replace writes pushes | "returns one replace of the newest list when the line is flushed while only replace writes wait" |
| `lib/history/writeLine.ts`: a refused flush empties the line | "returns the merged write as the only waiting write, sent one window later, when the browser refuses the flush" |
| `lib/history/writeLine.ts`: clear leaves the wake timer | "returns an empty line and nothing sent later when the line is cleared while writes wait" |
| `lib/history/writeLine.ts`: a step costs no call | "returns 1 call spent for a step when two steps and a write leave room for no second write" |
| `lib/history/writeLine.ts`: a sent write costs no call | "returns the third write as waiting, and its link as the newest, when the budget has room for 2 writes" |
| `lib/history/writeLine.ts`: a flush costs no call | "returns a later write as waiting when a flush has spent the calls of a write" |
| `lib/history/writeLine.ts`: a refused flush sets no wake | "returns the merged write as the only waiting write, sent one window later, when the browser refuses the flush" |
| `lib/history/trail.ts`: a push keeps the entries ahead | "returns the entries after the current one as dropped when a link is pushed after a step back" |
| `lib/history/trail.ts`: a replace changes nothing | "returns the replaced link as the current entry, and the entry before it unchanged, when the current entry is replaced" |
| `lib/history/trail.ts`: the same link on both sides reads as Forward | "returns the hint, or -1 without a hint, when the entry before and the entry after have the same link" |
| `lib/history/trail.ts`: a hint is ignored | "returns the hint, or -1 without a hint, when the entry before and the entry after have the same link" |
| `lib/history/trail.ts`: a link that lies only ahead reads as Back | "returns 1 when a step jumps forward over two entries" |
| `lib/history/trail.ts`: the next entry does not decide | "returns 1 when the next entry has the link and an entry further back has that link too" |
| `lib/history/trail.ts`: Back to an unknown link keeps the entries behind | "returns the entries after the current one as dropped when a link is pushed after a step back" |
| `lib/history/trail.ts`: Forward to an unknown link keeps the entries ahead | "returns the entries ahead as dropped when a step with the hint forward arrives on a link that the trail has not seen" |
| `lib/history/writeLine.ts`: the count of sent writes is not set back to 0 | "returns 0 of 1 when the first write joins the waiting ones" |
| `lib/history/writeLine.ts`: a sent write is not counted | "returns 2 of 3, and then no progress, when the windows pass while 3 writes wait" |
| `lib/history/writeLine.ts`: the progress is a new object on every change | "returns the same object when the line changes and the counts stay the same" |
| `lib/history/writeLine.ts`: the progress stays after the line is empty | "returns no progress when every write is sent at once" |
| `lib/history/writeLine.ts`: the total leaves the sent writes out | "returns 2 of 3, and then no progress, when the windows pass while 3 writes wait" |

Each row below is one changed line of the app, with a production build and the write line tests of `history.spec.ts` and `snapshot-files.spec.ts` in Chromium.

| Break | Result | Tests that turned red, or note |
|---|---|---|
| `contexts/TierContext.tsx`: the screen shows the list of the address while a write waits | RED | "renders each change at once and writes each as its own history entry when the user walks the write line"; "renders the change on screen and writes it one window later when the browser ignores its write" and 6 more |
| `contexts/TierContext.tsx`: an edit builds on the list of the address | RED | "renders each change at once and writes each as its own history entry when the user walks the write line"; "writes one history entry for each of 4 changes, in their order, when the budget has room for 2 writes per window" |
| `lib/history/browserLine.ts`: the line writes while the page unloads | GREEN | Open. Chromium ignores a history write while the page unloads, so the guard changes nothing there. The guard gives every browser the same outcome, and the state `reloaded` of the walk asserts that outcome. |
| `lib/history/browserLine.ts`: a waiting write that equals the address is pushed again | RED | "renders each change at once and writes each as its own history entry when the user walks the write line" |
| `lib/history/browserLine.ts`: an ignored write counts as sent | RED | "renders the change on screen and writes it one window later when the browser ignores its write" |
| `lib/history/browserLine.ts`: a hidden page writes nothing | RED | "renders each change at once and writes each as its own history entry when the user walks the write line" |
| `lib/history/browserLine.ts`: the line keeps its writes when the editor path is left | GREEN | Open. Another path has a store of its own, so the old line shows nowhere. The clear stops the old line’s timer. |
| `lib/history/browserLine.ts`: a thrown refusal counts as sent | RED | "renders the change on screen and writes it one window later when the browser refuses its write" |
| `components/SavingToast.tsx`: the bar says the total as its value | RED | "renders each change at once and writes each as its own history entry when the user walks the write line"; "renders the change on screen and writes it one window later when the browser refuses its write" |
| `components/SavingToast.tsx`: the toast stays open after the line is empty | RED | "renders each change at once and writes each as its own history entry when the user walks the write line"; "renders the change on screen and writes it one window later when the browser refuses its write" |
| `contexts/TierContext.tsx`: the store reports no progress | RED | "renders each change at once and writes each as its own history entry when the user walks the write line"; "renders the change on screen and writes it one window later when the browser refuses its write" |
| `components/SavingToast.tsx`: the bar counts one change too many | RED | "renders each change at once and writes each as its own history entry when the user walks the write line"; "renders the change on screen and writes it one window later when the browser refuses its write" |
| `components/SavingToast.tsx`: the drawn width of the green fill | Not run | Open. The checks read the value and the maximum of the bar from its accessible attributes. The drawn width has no check. |

## zen-layout

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| layoutOf (layout) | zen-layout.ts:22 `zen.on` -> `zen.on === 'wide' ? 'tall' : zen.on` | RED | 11 steps: Layout button name expected "Layout: 9:16", got "Layout: 16:9" |
| listChangedIn | :26 `=== 'changed'` -> `=== 'opened'` | RED | 0 steps: items of row A expected 1 item, got none (toHaveText) |
| ZEN_FRAME_NAMES.editor | :10 `null` -> `'Frame 16:9'` | RED | frame region "Frame 16:9" not found (first editor state) |
| ZEN_FRAME_NAMES.wide | :11 `'Frame 16:9'` -> `'Frame 16:10'` | RED | 11 steps: Frame accessible name expected "Frame 16:10", got "Frame 16:9" |
| ZEN_FRAME_NAMES.tall | :12 `'Frame 9:16'` -> `'Frame 9:17'` | RED | 19 steps: expected "Frame 9:17", got "Frame 9:16" |
| ZEN_FRAME_NAMES.overlay | :13 `'Frame 16:9'` -> `'Frame 16:10'` | RED | 26 steps: expected "Frame 16:10", got "Frame 16:9" |
| ZEN_LAYOUT_NAMES.editor | :6 `'Editor'` -> `'16:9'` | RED | Layout button expected "Layout: 16:9", got "Layout: Editor" |
| ZEN_LAYOUT_NAMES.wide | :6 `'16:9'` -> `'9:16'` | RED | 11 steps: expected "Frame 16:9", got "Frame 9:16" |
| ZEN_LAYOUT_NAMES.tall | :6 `'9:16'` -> `'Editor'` | RED | 19 steps: Frame 9:16 not found |
| ZEN_LAYOUT_NAMES.overlay | :6 `'Overlay · green key'` -> `'16:9'` | RED | 26 steps: frame cover colour expected rgb(0, 177, 64), got rgb(255, 255, 255) |

## zen-order

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| RANKING_ORDER_NAMES.pickFreely | zen-order.ts:6 `'Pick freely'` -> `'In order'` | RED | Ranking order button expected "Ranking order: In order", got "Pick freely" |
| RANKING_ORDER_NAMES.inOrder | :6 `'In order'` -> `'Shuffle'` | RED | 5 steps: Up next item expected "Mauga", got "Sigma" |
| RANKING_ORDER_NAMES.shuffle | :6 `'Shuffle'` -> `'Pick freely'` | RED | 9 steps: heading expected "Up next", got "Unranked" |
| orderOf | :16 inOrder reported as 'shuffle' | RED | 5 steps: expected "Ranking order: Shuffle", got "In order" |
| queueHiddenIn | :20 `=== 'hidden'` -> `=== 'shown'` | RED | 5 steps: list "Queue (hidden)" not found |

## zen-steps

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| step | zen-steps.ts:19 `Number(match[1])` -> `=== 2 ? 3 : ...` | RED | step count text expected "3 / 2", got "2 / 2" |
| total | :19 `Number(match[2])` -> `+ 1` | RED | 0 steps: expected "1 / 2", got "1 / 1" |

## history

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| version | history.ts:16 `Number(match[1])` -> `=== 2 ? 3 : ...` | RED | "the items of row A" differs |
| versions | :16 `Number(match[2])` -> `+ 1` | RED | 0 steps: tab history should hold 2 versions, expected 3 got 2 |
| labelPosition | App break: every label forced to the left in `components/DragDropTierList.tsx` | RED | 7 steps: "the label of row S should sit above its items". Fixed later: at `80d0c1f` the check ignored the position. |
| itemLabels | :16 `=== 'shown'` -> `=== 'hidden'` | RED | 0 steps: row S items text expected/received differ (toHaveText) |

## leaving

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| page | leaving.ts:28 `'home.fromOpened': {page: 'home'}` -> `editor(1)` | RED | 2 steps (CLICK_HOME, HOME_ANSWERS, BROWSER_BACK path): toHaveURL of the editor address failed on Home |
| version | :22 `'editing.changed': editor(2)` -> `editor(1)` | RED | row F / items list differ (toEqual) |
| imageAdded | :21 `editor(1, {imageAdded: true})` -> `editor(1)` | RED | 2 steps: Unranked items, 1 extra item (dropped image) received |
| homeAhead | :30 `'back.opened': editor(1, {homeAhead: true})` -> `editor(1)` | RED | 3 steps: history entries expected 12, got 13 |

## editor-rows

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| rows (name) | editor-rows.ts:32 `empty('B')` -> `empty('Z')` in `one` | RED | 4 steps: tier 1 name expected "Z", got "B" |
| rows (items) | :34 five: S items `['Mauga']` -> `[]` | RED | 1 step: items in tier "S" differ |
| rows (order) | :29 three: `empty('A','B')` -> `empty('B','A')` | RED | 1 step: tier 2 name expected "B", got "A" |
| canAdd (false -> true) | :26 nineteen `false` -> `true` | RED | 0 steps: Add row expected enabled, got disabled |
| canAdd (true -> false) | :32 `one` add `false` | RED | 4 steps: Add row expected disabled, got enabled |

## tips

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| shown (value) | tips.ts:30 linkSaveToast.nothingWaits `'linkSave'` -> `'firstDrag'` | RED | 2 steps: first-drag tip not visible |
| shown (null) | :33 noTip.firstDragSeen `null` -> `'linkSave'` | RED | 19 steps: link-save toast not visible |
| stored.seen (list) | :30 deviceImagesToast seen without 'device-images' | RED | 7 steps: stored tips toEqual differs (extra id received) |
| stored.seen (list, noTip) | :34 noTip.linkSaveSeen `seen('first-drag')` | RED | 3 steps: stored toEqual differs |
| stored.seen (null) | :36 tipsOff `seen: null` -> `[]` | RED | 27 steps: stored toEqual differs |
| stored.off | :36 tipsOff `off: true` -> `false` | RED | 25 steps: stored toEqual differs |

## tips-shared-list

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| shown (value) | tips-shared-list.ts:13 sharedListTip `'sharedList'` -> `'linkSave'` | RED | 0 steps: link-save toast not visible |
| shown (null) | :16 noTip.nothingSeen `null` -> `'sharedList'` | RED | 13 steps: shared-list tip not visible |
| stored.seen (list) | :17 noTip.sharedListSeen `seen('shared-list')` -> `seen()` | RED | 1 step: stored toEqual differs |
| stored.seen (null) | :20 tipsOff `seen: []` | RED | 24 steps: stored toEqual differs |
| stored.off | :20 tipsOff `off: false` | RED | 24 steps: stored toEqual differs |

## appearance

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| mode | appearance.ts:31 light reported as 'dark' | RED | 1 step: body background expected rgb(12,10,9), got white |
| font | :32 modern reported as 'classic' | RED | 0 steps: font-family expected /Nunito Sans/, got Geologica |
| gameColours | :33 `=== 'on'` -> `=== 'off'` | RED | 0 steps: Share colour expected rgb(13,98,181), got rgb(182,61,11) |
| tileSize | :34 compact/comfortable swapped | RED | 0 steps: tile width expected 48, got 80 |
| labelsShown | :35 `'WithLabels'` -> `'WithoutLabels'` | RED | 0 steps: caption expected hidden, got visible |
| STORED_THEME.light | :40 `['light']` -> `['dark']` | RED | 1 step: "the stored theme" false |
| STORED_THEME.dark | :41 `['dark']` -> `['light']` | RED | 3 steps: "the stored theme" false |
| STORED_THEME.system | :42 `[null, 'system']` -> `['light']` | RED | 0 steps: "the stored theme" false |

## add-from-template

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| sets | add-from-template.ts:30 both `['tank','support']` -> `['tank']` | RED | 7 steps: Unranked item count expected 13, got 24 |
| picker (value) | :35 'picker.packages' `'Packages'` -> `'OVERWATCH'` | RED | 1 step: OVERWATCH picker page not found |
| picker (null) | :34 closed `null` -> `'Packages'` | RED | 0 steps: Packages page not found |
| toast (value) | :38 tankAdded `'Items Added'` -> `'No New Items'` | RED | 3 steps: "No New Items" toast not found |
| toast (value 2) | :40 nothingAdded -> `'Items Added'` | RED | 5 steps: Undo button of "Items Added" not found |
| toast (null -> toast) | :34 closed `null` -> `'Items Added'` | RED | 0 steps: Undo button not found |
| toast (toast -> null) | :38 tankAdded `'Items Added'` -> `null` | GREEN | Open. The check asserts a toast where the model expects one. Where the model expects none it asserts nothing, since a toast of an earlier step can still show. |
| TEMPLATE_SETS.tank.example | :7 `'Mauga'` -> `'Mercy'` | RED | 3 steps: "Mercy" in Unranked expected 1, got 0 |
| TEMPLATE_SETS.tank.tag | :7 `'tank'` -> `'sup'` | RED | 3 steps: Unranked count expected 11, got 13 |
| TEMPLATE_SETS.support.example | :7 `'Mercy'` -> `'Mauga'` | RED | 3 steps: "Mauga" expected 0, got 1 |

## remove-and-undo

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| rows (oneItemDeleted) | remove-and-undo.ts:28 `S: ...slice(1)` -> `slice(0, 1)` | RED | 1 step: row S texts differ |
| rows (itemsReset) | :29 Unranked `.sort()` -> `.sort().reverse()` | RED | 1 step: Unranked texts differ |
| rows (allItemsRemoved) | :30 Unranked `[]` -> `['Reinhardt']` | RED | 2 steps: Unranked expected 3 items fewer |
| rows (restored) | :68 restored rows -> `ROWS_AFTER[removal]` | RED | 2 steps: row S differs |
| rows (opened) | :60 `before.rows` -> `ROWS_AFTER.oneItemDeleted` | RED | 0 steps: row S differs |
| asOpened | :60 `asOpened: true` -> `false` | RED | 0 steps: page expected not to have the opened URL |
| dialog | :62 `path === 'confirming'` -> `'opened'` | RED | 0 steps: alertdialog count expected 1, got 0 |
| toastWithUndo (text) | :22 oneItemDeleted `'Item deleted'` -> `'Items Reset'` | RED | 1 step: Undo button in "Items Reset" toast not found |
| toastWithUndo (toast -> null) | :72 `path === 'undoOffered' && removal !== 'allItemsRemoved' ? ... : null` (also tried whole field `null`) | GREEN | Open. The check asserts a toast where the model expects one. Where the model expects none it asserts nothing, since a toast of an earlier step can still show. |
| newEntries | :73 `path.startsWith('undone.') ? 2 : 1` -> `1 : 1` | RED | 2 steps: expected 3 history entries, got 4 |
| newEntries (0) | :62 opened `newEntries: 0` -> `1` | RED | 0 steps: expected 3, got 2 |

## link-images

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| heldImages | link-images.ts:38 `first` heldImages [BLUE] -> [NAVY] | RED | 0 steps: Navy tile not found (expectLabelTiles toContainText images.example.org) |
| addedImages | :39 `greenAdded` addedImages [GREEN] -> [NAVY] | RED | 1 step: poll of requests to the other site expected ArrayContaining blue+navy, got green+blue |
| trustedImages | :38 `first` trustedImages [RED] -> [GREEN] | RED | 0 steps: "Green should load" |
| waiting | :48 `waiting: site === 'waiting'` -> `!==` | RED | 0 steps: notice region "Images from other sites" expected count 0, got 1 |
| answer | :47 `site === 'waiting' ? null` -> `? 'answering'` | RED | 0 steps: "images.example.org should hold its answer" |

## link-dialog

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| dialog (closed vs empty/refused/...) | link-dialog.ts:30 `'open.empty'` {dialog:'empty'} -> {dialog:'refused'} | RED | 1 step: dialog alert expected /starts with https:\/\//, not found |
| added (closed, null vs image) | :28 `closed` added null -> {image: PICTURE, picture: true} | RED | 0 steps: Unranked tray expected count 1, got 0 |
| added.image | :37 `'added.picture'` image PICTURE -> WEB_PAGE | RED | 21 steps: Unranked item "Broken" not visible |
| added.picture | :37 `'added.picture'` picture true -> false | RED | 21 steps: tile "Green" expected to contain i.imgur.com, got "Green" |
| checking.image | :32 `'open.checkingPicture'` image PICTURE -> WEB_PAGE | RED | 7 steps: "the address typed should be https://upload.wikimedia.org/broken.png" |
| failed.message | :35 `'open.notAPicture'` regex /^The image did not load -> /^Zzz did not load | RED | 3 steps: alert text expected /^Zzz did not load.../ |

## device-images

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| browser | :28 `'thisBrowser.redUnranked'` 'this' -> 'new' | RED | 5 steps: "the new browser should be open" (shown page is null) |
| browser (opposite direction) | :32 `'newBrowser.redUnranked'` 'new' -> 'this' (also tried `newBrowser.redRanked`) | GREEN | Open. The value selects the tab that the check reads, and the main tab shows the same list. |
| ranked | :29 `'thisBrowser.redRanked'` ['red'] -> [] | RED | 6 steps: tier S items expected only Mauga, got Mauga + red-square |
| unranked | :28 `'thisBrowser.redUnranked'` ['red'] -> ['blue'] | RED | 5 steps: Unranked items text mismatch |
| toast | :23 `'thisBrowser.noImages'` toast false -> true | RED | 0 steps: "Items Added" toast not found |
| toast (opposite direction) | :24 `'thisBrowser.redAdded'` toast true -> false | GREEN | Open. The check asserts a toast where the model expects one. Where the model expects none it asserts nothing, since a toast of an earlier step can still show. |

## share-panel

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| tab | share-panel.ts:28 `open === 'urlTab' ? 'URL' : 'Image'` swapped | RED | 1 step: tab "Image" aria-selected expected true, got false |
| captured | :29 `picture !== 'none'` -> `=== 'none'` | RED | 11 steps: "Captured tier list" image not visible |
| pictureDeviceImages | :30 `deviceImagesIn(picture, now)` -> 0 | RED | 21 steps: "the list in the downloaded file" (only read after DOWNLOAD) |
| clipboardDeviceImages | :31 `deviceImagesIn(clipboard, now)` -> 0 | RED | 14 steps: "the list in the copied link" |
| deviceImages | :32 `deviceImages: now` -> 0 | RED | 4 steps: Unranked count expected 13, got 14 |
| capturing | share-panel.ts:32 `capturing` -> `capturing: false` | RED | 3 steps: list "Capture steps" expected count 0, got 1 |
| tab while capturing | :27 `panel.capturing` -> `'imageTab'` | RED | 4 steps: tab "Image" not found (the panel is closed after Escape) |

The two rows on capturing were recorded on 2026-11-25, when the machine got its capturing state. Their line numbers belong to the commit that added it.

## shared-link

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| list | shared-link.ts:54 `list` -> opposite list (rows left as is) | RED | 0 steps: "the link in the address bar" |
| rows | :39 and :45 row S items ['Mauga', RED.label] -> [RED.label, 'Mauga'] (both lists, one sed) | RED | 0 steps: "items in S" |
| deviceImageKept | :54 `browser === 'maker'` -> `!== 'maker'` | RED | 0 steps: "My cat should show the placeholder" |
| waiting | :54 `site === 'waiting'` -> `!==` | RED | 0 steps: notice region expected count 0, got 1 |

## freeze-frame-load

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| browser | freeze-frame-load.ts:37 `'newBrowser.fileList.otherSiteWaits'` 'new' -> 'same' | RED | 7 steps: "no request should reach images.example.org while its image waits" (reads the wrong tab's requests; the state's page itself is unchanged). Note: this field only selects the request log and two count checks. |
| list | :25 `'sameBrowser.editor.listMade'` 'mixedBag' -> 'changed' | RED | 0 steps: title expected "Changed later", got "Mixed bag" |
| link | :27 `'sameBrowser.editor.fileSaved'` 'fileOwn' -> 'newPictureId' | RED | 2 steps: picture id expected /^snap-/, got a plain id |
| dialog | :33 `'sameBrowser.home.asking'` 'home' -> 'editor' | RED | 4 steps: dialog expected "Your current list stays one Back step away." got the home text |
| captured | :26 `'sameBrowser.editor.captured'` true -> false | RED | 1 step: URL expected home pattern /^[^?]*\/$/ |
| otherSite | :25 `'sameBrowser.editor.listMade'` 'loads' -> 'waits' | RED | 0 steps: items in tier "A" (label tile instead of picture) |

## snapshot-files

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| list | snapshot-files.ts:25 `'editor.fileList'` list 'fileList' -> 'ownList' | RED | 9 steps: heading expected "Before", got "Snapshot list" |
| dialog | :18 `'editor.before.lists.ownList'` dialog null -> 'asking' | RED | 0 steps: dialog "Open the list in this file?" not found |
| message | :21 `'editor.before.brokenFileMessage'` 'brokenFile' -> 'notAPicture' | RED | 29 steps: toast "...: This file is not a picture." not visible |

## recently-viewed

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| pinned | recently-viewed.ts:30 `'tanksPinned.supportUnlisted'` view('tanks', null) -> view('support', null) | RED | 5 steps: recent links text mismatch |
| recent | :28 `'nonePinned.tanksRecent'` view(null,'tanks') -> view(null,'support') | RED | 1 step: recent links text mismatch |
| pinRefused | :31 `'tanksPinned.supportRecent'` false -> true | RED | 6 steps: toast "You can pin up to 20 lists" expected count 1, got 0 |
| pinRefused (opposite direction) | :32 `'tanksPinned.supportPinRefused'` true -> false | GREEN | Open. The check asserts a toast where the model expects one. Where the model expects none it asserts nothing, since a toast of an earlier step can still show. |
| recentLinkNames order (helper) | :54 added a second `...(recent ...)` before OTHER_RECENT_LISTS | RED | 1 step: recent links text mismatch |

## keyboard-drag

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| shownIn | keyboard-drag.ts:30 `carrying(...)`: `shownIn: over` -> `from` | RED | 6 steps: items in row A |
| linkIn | :30 `carrying(...)`: `linkIn: from` -> `over` | RED | 6 steps: "the link should hold the tile in its row" (expected A, got Unranked) |
| `carried` | :30 `carrying(...)`: `carried: true` -> false | RED | Fixed later. 1 step: held handles expected 0, got 1. |
| `carried` (opposite) | :29 `resting(...)`: `carried: false` -> true | RED | Fixed later. 0 steps: held handles expected 1, got 0. |
| heard | :34 `Dropped ${item} in` -> `on` | RED | 7 steps: announcer text expected "Dropped Mauga on row A..." got "in" |
| order | :25 `aFirst` ['A','S','Unranked'] -> ['A','Unranked','S'] | RED | 6 steps: "tier 2 name" expected Unranked, got S |

## mouse-drag

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| items | :26 `'winstonInS.maugaFirst'` rows([M,W]..) -> rows([W,M]..) (also `winstonInA.maugaInS` W moved to Unranked: RED at 22 steps, items in tier "A") | RED | 10 steps: items in tier "S" |
| order | :36 `aFirst` ['A','S','Unranked'] -> ['A','Unranked','S'] | RED | 14 steps: "tier 2 name" expected Unranked, got S |

## scribble

Recorded on 2026-11-26, and again the same day once the notes were saved in the address.

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| NOTE_COUNTS.blank | scribble.ts:10 `blank: 0` -> `1` | RED | address expected to match `/[?&]ink=1\./`, got the address without an ink value |
| NOTE_COUNTS.oneNote | :10 `oneNote: 1` -> `2` | RED | ink layer expected "Scribbles: 2 notes", got "Scribbles: 1 note" |
| NOTE_COUNTS.twoNotes | :10 `twoNotes: 2` -> `1` | RED | ink layer expected "Scribbles: 1 note", got "Scribbles: 2 notes" |
| penOf | :20 'penOn' reported as 'penOff' | RED | button "Scribble" pressed expected "false", got "true" |
| penOf (Zen off) | :20 'zenOff' reported as 'penOff' | RED | 0 steps: button "Scribble" not found |

## share-scribbles

Recorded on 2026-11-26, against the commit that adds the model.

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| SCRIBBLES_LINES.included | share-scribbles.ts:20 `'… shares your scribbles too'` -> `'… shares your scribbles'` | RED | switch description expected "Every button below shares your scribbles", got "… scribbles too" |
| SCRIBBLES_LINES.leftOut | :21 the line of `leftOut` -> the line of `included` | RED | switch description expected "… shares your scribbles too", got "… shares the list without your scribbles" |
| scribbles | :29 'included' and 'leftOut' swapped | RED | switch `aria-checked` expected "false", got "true" |
| scribbles (none) | :29 'none' reported as 'included' | RED | ink layer "Scribbles: 1 note" not found |
| clipboardScribbles | :30 `=== 'clipboardWith'` -> `=== 'clipboardWithout'` | RED | "the ink value in the copied link" expected null, got the ink value |
| open | :28 `=== 'open'` -> `=== 'closed'` | RED | the Share panel expected visible |

## ink-history

Recorded on 2026-11-28, against the commit that adds the model. Each edit changes one state of `INK_HISTORY_VIEWS` (notes, step, total, list changed).

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| runOfTwoNotes | ink-history.ts:24 `view(2, 2, 2)` -> `view(2, 3, 3)` | RED | step count expected "3 / 3", got "2 / 2" |
| runWithoutNotes | :25 `view(0, 2, 2)` -> `view(0, 1, 1)` | RED | step count expected "1 / 1", got "2 / 2" |
| backFromRun | :26 `view(0, 1, 2)` -> `view(2, 1, 2)` | RED | 3 steps: ink layer expected "Scribbles: 2 notes", got "Scribbles: no notes" |
| forwardOnRun | :27 `view(2, 2, 2)` -> `view(0, 2, 2)` | RED | 4 steps: ink layer expected "Scribbles: no notes", got "Scribbles: 2 notes" |
| runAfterForward | :28 `view(3, 3, 3)` -> `view(3, 2, 2)` | RED | 5 steps: step count expected "2 / 2", got "3 / 3" |
| listChanged | :29 `view(2, 3, 3, true)` -> `view(2, 2, 2, true)` | RED | 6 steps: step count expected "2 / 2", got "3 / 3" |
| listChanged (the list) | :29 `view(2, 3, 3, true)` -> `view(2, 3, 3)` | RED | 6 steps: Winston expected in row C, not found |
| runAfterListChange | :30 `view(3, 4, 4, true)` -> `view(3, 3, 3, true)` | RED | 7 steps: step count expected "3 / 3", got "4 / 4" |
| backFromListChange | :31 `view(2, 2, 3)` -> `view(0, 2, 3)` | RED | 4 steps: ink layer expected "Scribbles: no notes", got "Scribbles: 2 notes" |
| reloaded | :32 `view(1, 2, 2)` -> `view(1, 1, 1)` | RED | step count expected "1 / 1", got "2 / 2" |
| runAfterReload | :33 `view(2, 3, 3)` -> `view(2, 2, 2)` | RED | step count expected "2 / 2", got "3 / 3" |
| noteNotWritten (the address) | :22 `inkInAddress: false` -> `true` | RED | address expected to match `/[?&]ink=1\./`, got the address without an ink value |
| noteNotWritten | :22 `view(1, 1, 1)` -> `view(1, 2, 2)` | RED | step count expected "2 / 2", got "1 / 1" |
| noteWaiting (the address, later the same day) | ink-history.ts:25 `notesInAddress: 1` removed, so 2 | RED | 4 steps: "the notes in the ink value of the address" expected 2, got 1 |
| noteWaiting | :25 `view(2, 2, 2)` -> `view(1, 2, 2)` | RED | 4 steps: ink layer expected "Scribbles: 1 note", got "Scribbles: 2 notes" |
| runOfTwoNotes (the address) | :26 `view(2, 2, 2)` with `notesInAddress: 1` | RED | 2 steps: "the notes in the ink value of the address" expected 1, got 2 |
| backFromWaitingNote | :29 `view(0, 1, 2)` -> `view(2, 1, 2)` | RED | 3 steps: ink layer expected "Scribbles: 2 notes", got "Scribbles: no notes" |
| forwardWithoutWaitingNote | :30 `view(1, 2, 2)` -> `view(2, 2, 2)` | RED | 4 steps: ink layer expected "Scribbles: 2 notes", got "Scribbles: 1 note" |
| DRAW_NOTE_PAST_LIMIT (app) | App break: the pen ignores its write limit in `components/useScribble.ts` | RED | "a held note should not be in the address yet" |
| PEN_OFF_AND_ON (app) | App break: pen off writes only when the limit allows it | RED | "pen off should write the waiting note" |

On 2026-12-01 ink moved into the line of history writes, and the pen's own write limit with `DRAW_NOTE_PAST_LIMIT` and `PEN_OFF_AND_ON` left the model: the two rows above and the rows of `components/useScribble.ts` under "Breaks outside the model files" describe code that is gone. A refused note now waits for `WINDOW_PASSES`, and each state also says whether a write waits (`waiting`). These rows ran against the commit that made the change.

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| twoNotesNotWritten | :25 `view(2, 1, 1)` -> `view(1, 1, 1)` | RED | 2 steps: ink layer expected "Scribbles: 1 note", got "Scribbles: 2 notes" |
| twoNotesNotWritten (the toast) | :25 `waiting: true` -> `false` | RED | 2 steps: the toast "Saving changes" expected 0, got 1 |
| noteWaiting (the toast) | :27 `waiting: true` -> `false` | RED | 4 steps: the toast "Saving changes" expected 0, got 1 |
| DRAW_NOTE (app) | App break: the line writes every ink change as a new entry (`lib/history/browserLine.ts`, `writeInk`) | RED | step count expected "2 / 2", got "3 / 3" |
| List write with the ink of the address (app) | App break: a change to the list writes the ink as the address holds it, without `inkOfNextListWrite` (`contexts/TierContext.tsx`) | RED | 2 tests of "text after the ink value" and 2 of "unreadable ink" in `scribble.spec.ts` |

On 2026-12-02 three fixes from the review of this pull request got their breaks. The app rows ran the named test of `scribble.spec.ts` in Chromium against a new build; the line row ran `tests/unit/lib/history/writeLine.test.ts`. Every file was restored afterwards.

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| Forward while a replace waits (line) | `lib/history/writeLine.ts` `stepped`: Forward returns at once, as before the fix | RED | 2 tests; first: "returns the line from its first push when Forward arrives while a replace write of the left step waits" |
| Hidden page with a waiting list change (app) | `lib/history/browserLine.ts` `onHidden`: the merged list change leaves the run open | RED | "writes a later note as its own entry when the page became hidden while a list change and a note waited": entries expected 3, got 2 |
| Return from the back-forward cache (app) | `lib/history/browserLine.ts` `onShow`: the line that ends the run removed | RED | "writes a later note as its own entry when the browser restores the page from its back-forward cache": entries expected 2, got 1 |

## ink-over-pictures

Recorded on 2026-11-28, in Chromium. The walk reads the screen's pixels at 5 points on a picture and at 4 points on its row. The rows of `STROKES` and `INK_NAMES` ran against commit `7d97bf9`, before the hue check changed; they do not read a hue. The three rows of `PICTURE_LOOKS` ran again against the hue check of commit `fcdcd9a`. The two breaks of the app in the table above ran against commit `4c438b8`.

| Field | Edit | Result | First failing message, or note |
|---|---|---|---|
| STROKES.clean | ink-over-pictures.ts:11 `clean: 0` -> `1` | RED | ink layer expected "Scribbles: 1 note", got "Scribbles: no notes" |
| STROKES.crossed | :11 `crossed: 1` -> `0` | RED | 5 steps: ink layer expected "Scribbles: no notes", got "Scribbles: 1 note" |
| INK_NAMES.red | :14 `red: 'Red'` -> `'Blue'` | RED | ink colour button expected "Ink colour: Blue", got "Ink colour: Red" |
| INK_NAMES.blue | :14 `blue: 'Blue'` -> `'Contrast'` | RED | ink colour button expected "Ink colour: Contrast", got "Ink colour: Blue" |
| INK_NAMES.contrast | :14 `contrast: 'Contrast'` -> `'Red'` | RED | ink colour button expected "Ink colour: Red", got "Ink colour: Contrast" |
| PICTURE_LOOKS.red | :17 `'reversed with a red hue'` -> `'the plain negative'` (also -> `'reversed with a blue hue'`: RED, 0 of 5) | RED | 5 steps: "the sample points where the picture under the stroke shows the plain negative" expected 5, got 0 |
| PICTURE_LOOKS.blue | :18 `'reversed with a blue hue'` -> `'reversed with a red hue'` | RED | "the sample points where the picture under the stroke shows reversed with a red hue" expected 5, got 0 |
| PICTURE_LOOKS.contrast | :19 `'the plain negative'` -> `'reversed with a blue hue'` (also -> `'reversed with a red hue'`: RED, 0 of 5) | RED | expected 5, got 0. The first check of a hue only asked for the strongest channel, and this break stayed GREEN against it: the plain negative of this picture is bluish. The check now compares the hue itself with the hue of the ink (fixed the same day) |
