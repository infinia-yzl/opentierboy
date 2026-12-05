# Strip fixtures

The strip around a tier list holds the list as bytes (`docs/reference/strip-format.md`). A
picture of a list that was made today must keep opening, like a shared link. These files are
append-only: `npm run check:fixtures` fails when an entry changes, moves or disappears.

| File | Holds |
| --- | --- |
| `v1.json` | Codes of format version 1 and the list that each one stands for. `cells` is the number of cells of the strip, `code` is the bytes that the cells hold, in hex (the data bytes and the check bytes, combined with the mask), `list` is what `readStrip` returns. |
| `v2.json` | Codes of format version 2, which adds the template of the list, in the same shape as `v1.json`. |
| `item-numbers.json` | The set number and the item number of every item id, as the strip writes them. The numbers come from the order of the ids in `image-registry.lock.json`. |

`tests/unit/fixtures/strip.test.ts` reads both files.

A failing entry of `v1.json` or `v2.json` means that the reader changed what an old picture opens as: fix
the reader. A failing entry of `item-numbers.json` means that an id moved inside
`image-registry.lock.json`: new ids go at the end of that file, where
`npm run check:images -- --update` puts them.

Add an entry at the end of a file for a new case or a new id. Entries for new ids are
optional: the test checks the ids that are recorded.
