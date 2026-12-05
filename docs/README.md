# Docs

This index lists each doc, who it is for and what it covers. The rules for working in this
repository are in `CLAUDE.md`, and the guide to the end-to-end tests is `tests/README.md`.

| Doc | For | What it covers |
| --- | --- | --- |
| [maintainers/repository-settings.md](maintainers/repository-settings.md) | the owner | GitHub and Vercel settings that only the owner can change, including image set updates |
| [maintainers/releasing.md](maintainers/releasing.md) | the owner | versions, releases and rollbacks |
| [reference/link-format.md](reference/link-format.md) | contributors and agents | link format v3: the JSON, tier ids, decoder checks, limits, and how the app writes and reads links |
| [reference/images.md](reference/images.md) | contributors and agents | images from links and devices, trusted image sites, the device image store and the Content Security Policy |
| [reference/snapshot-files.md](reference/snapshot-files.md) | contributors and agents | snapshot files (a Freeze Frame PNG with the list inside) and Recently viewed |
| [reference/template-indices.md](reference/template-indices.md) | contributors and agents | community templates: the index format, the allowed hosts, the security rules and the block list |
| [reference/strip-format.md](reference/strip-format.md) | contributors and agents | the strip around a tier list: its bytes, the protection, item numbers, what the reader checks, and the golden codes |
| [reference/extractor.md](reference/extractor.md) | contributors and agents | the item extractor: its dialog, the checks on the picture, the detector in `lib/extract`, limits and tests |
| [reference/drag-and-drop.md](reference/drag-and-drop.md) | contributors and agents | the dnd-kit fork in `packages/dnd-kit`, the adapter in `lib/dnd`, and drag performance |
| [reference/scribble.md](reference/scribble.md) | contributors and agents | Scribble, the pen of Zen: the pen controls, ink as a limited supply, notes and their anchors, the `ink=` value of the address (format version 1), history, and the Share panel's switch |
| `media/` | the README | the feature GIFs of the README (`npm run record:gifs` records them) |
