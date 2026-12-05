# Images from links and devices

For contributors and agents: how the editor handles images from a link and images from the
visitor's device (uploads and pasted images), the images that come from no image set.

## What people see

- **From a link** (Add images menu): paste an image address and an optional name. The editor
  checks the address and loads the image once. A refused address or an image that does not
  load gets a plain message. An image that does not load can still be added: it shows as a
  label tile (its name in place of the picture). A link image added without a name is named
  after its file (for example `74px-Abrams_vertical.png` gives "Abrams vertical"), or after
  its site when the address has no file name. The file is the last part of the address that
  ends like a picture file, so `.../Icon-Domina.png/revision/latest/scale-to-width-down/250`
  gives "Icon Domina"; an address without such a part is named after its last part. When
  another item of the list has that name, the new image gets the next free number ("Icon
  Domina 2"), so two different images never clash over a name the editor made
  (`linkImageLabels` in `lib/images/listImages.ts`). A name that the visitor typed is kept as
  typed, and an address that the list already holds adds no item ("No New Items"). A link
  image in a link without any label is named after its site.
- **Pasting** an image anywhere in the editor adds it like "From your device".
- **Dropping a link or pasting an image address** (#107) adds a link image, through the same
  checks as "From a link": the address must pass `checkLinkImageUrl`, and its image is loaded
  once (`checkImage`) and added only when it loads. The visitor chose the image, so its site may
  load on this page, as with "From a link" (`useLinkImageItems` in `components/useAddItems.ts`,
  which both use). An address that is not an image (a web page, a video) adds nothing and says
  nothing; only an image refused for its size gets a message. A drop of an image from another
  page uses the `<img>` addresses in the drop's HTML, else its link list (`text/uri-list`), else
  its text; a paste uses only the words that look like addresses (`https://...`, `data:`), so
  pasted sentences do nothing. One drop or paste adds at most 20 addresses (`MAX_LINKS_PER_ADD`)
  and reads at most 100,000 characters, and all its images are one change (one Back step). The
  server never fetches these addresses.
- **Zen** turns off adding items: dropped links and pasted addresses add nothing, and the drop
  overlay does not show. Dropped and pasted picture files are added in Zen, as before.
- **While something is dragged over the editor**, an overlay says where to drop it. An empty
  list shows a drop area in the Unranked tray, with Template, Upload and Link. The words about
  dropping and pasting (the overlay aside) show only with a mouse: on touch screens the drop
  area reads "Add images here", and the tile and menu hints hide.
- **Images from other sites**: when a list holds link images from sites that are not trusted,
  a notice lists those sites, with [Load] (for this page) and [Always allow these sites]
  (remembered in this browser). Until then, those items show as label tiles and the browser
  sends no request to those sites.
- **The site of a link image** shows on hover, in the right-click and long-press menu, and in
  the item's description for screen readers.
- **Uploads stay** after the tab closes (#86). They live in this browser only: other people who
  open the link see the placeholder image. An image the browser removed to make room shows as
  a label tile. When the browser cannot keep images, the editor says once that they last only
  for the tab.
- **Freeze Frame** draws link images when their site allows it, and label tiles otherwise.
- **Link previews** draw only image-set pictures. Every link image (from any site, trusted or
  not) and every upload is a label tile (owner decision, 2026-11-01). The server never fetches
  a link image's address.

| Module | What it does |
| --- | --- |
| `lib/images/linkImage.ts` | Checks an image address from a link. |
| `lib/images/trustedSites.ts` + `trusted-image-sites.json` | Sites whose images load without asking. |
| `scripts/check-trusted-sites.mjs` + `scripts/tracker-list.pin.json` | Fails when a trusted site is a known tracker. |
| `lib/images/deviceStore.ts` | Keeps images from the device in the browser (IndexedDB). |
| `lib/images/droppedLinks.ts` | Finds and checks the image addresses in dropped or pasted text. |
| `lib/images/imageCheck.ts` | Loads an image once to check it, and gives label-tile data. |
| `lib/images/prepareImage.ts` | Converts other image formats and large photos before they are kept. |
| `lib/images/legacyUploads.ts` | Moves uploads that older versions kept in localStorage into the store. |
| `lib/images/localLists.ts` | Always-allowed sites and removed images, in localStorage. |
| `lib/images/snapshotImport.ts` | Keeps the pictures of an opened Freeze Frame file in the store. |
| `lib/images/snapshotDownload.ts` | Puts the list and its device images into a Freeze Frame download. |
| `contexts/CustomImagesContext.tsx` | Connects all of this to the editor. |
| `lib/security/csp.ts` | Builds the Content Security Policy header (`next.config.ts` sends it). |
| `lib/images/messages.ts` | The messages people see when an image cannot be added. |

## Images from a link

The visitor's browser loads these images. Our server never fetches them.
`checkLinkImageUrl(address)` accepts an address only when all of these hold:

- It starts with `https://`. Other schemes (`http`, `data`, `javascript`, `blob`...) are refused.
- The host is a domain name. IP addresses are refused in every notation, also tricks such
  as `https://2130706433/` or `https://[::ffff:127.0.0.1]/`.
- The host is not `localhost`, a name without a dot (`router`), a private or reserved name
  (`.local`, `.internal`, `.lan`, `.home.arpa`, `.test`...) or a service that turns a name into
  an IP address (`127.0.0.1.nip.io`).
- There is no user name, no password and no port other than 443.
- It has at most 2,000 characters.

It returns the address in its normal form (store this one), the host, and the domain to show
people. International names appear in punycode (`xn--bcher-kva.de`), so a look-alike letter
from another alphabet cannot imitate a familiar site. A refused address comes with a reason
code, such as `ip-address` or `not-https`.

One limit: a public name can still point at a private address in DNS. The browser cannot
see that. This is acceptable because images from untrusted sites only load after the visitor
agrees.

## Trusted image sites

`trusted-image-sites.json` lists the sites whose images load without asking: thefinals.wiki,
cdn.deadlock.wiki, static.wikia.nocookie.net, upload.wikimedia.org and i.imgur.com.

- A host matches exactly. `i.imgur.com` does not match `imgur.com` or `x.i.imgur.com`.
- An entry with `"subdomains": true` also matches names under it. Only thefinals.wiki has it,
  because the wiki serves its images from `www.thefinals.wiki`. Such an entry must be a
  registrable domain: a public suffix such as `github.io` or `co.uk` would trust everyone's
  sites under it, so the file check and `npm run check:trusted-sites` refuse it.
- Every entry needs a `reason`.

To add a site, add an entry, then run `npm run check:trusted-sites`. The check fails when the
host, a parent name of it, or any name under its registrable domain is on the Disconnect
tracker list (https://github.com/disconnectme/disconnect-tracking-protection, file
`services.json`).

### Why the repository has no copy of the tracker list

The Disconnect list is under the CC BY-NC-SA 4.0 licence. That licence forbids commercial
use. OpenTierBoy is under the AGPL licence, which lets anyone fork it and use it
commercially. A copy of the list inside the repository would give those forks a file they may
not use. So the repository keeps only a pin: `scripts/tracker-list.pin.json` names the
repository, the commit, the file and its SHA-256.

The check downloads that exact file at that exact commit with git, into `.cache/tracker-list/`
(git ignores this folder). It refuses the file when the SHA-256 differs from the pin. Without
network it prints a warning and passes, so `npm run check` still works offline. In CI
(`CI=true`, which GitHub Actions sets) a failed download fails the check.

To move the pin to a newer list:

1. `git clone --depth 1 https://github.com/disconnectme/disconnect-tracking-protection.git`
2. In that clone, `git rev-parse HEAD` gives the commit and `sha256sum services.json` the SHA-256.
3. Put both, the commit date and today's date in `scripts/tracker-list.pin.json`.
4. Run `npm run check:trusted-sites`.

## Images from the device

`openDeviceStore()` keeps images in IndexedDB, in the visitor's browser only.

- Each image gets a local id of 16 letters, digits, `-` or `_`. A v3 link stores the id and
  the label. Other people who open the link do not have the image and see the placeholder
  image with the label.
- `isDeviceImageId` is the shared rule for these ids: 8 to 64 letters, digits, `-` or `_`,
  and never a name such as `__proto__`. The v3 link format and the snapshot file use the same
  function (amendment A40).
- The store keeps the image bytes, never a `blob:` URL.
- It accepts PNG, JPEG, WebP and GIF, judged by the file's first bytes, and refuses AVIF and
  HEIC itself (see below), as does the object URL registry. Other formats (SVG, BMP) must be
  converted first, for example drawn on a canvas and saved as PNG.
- The editor adds no AVIF or HEIC files ("AVIF and HEIC images cannot be added yet"): the size
  in their header (`ispe`) can differ from the size of the coded picture, and the browser
  reports the header's size. A 2 KB AVIF that says 100 x 100 can decode at 9,000 x 9,000.
  Checking the real size needs an AV1 or HEVC parser and the file's item locations (the AV1
  sequence header is usually in the item data, not in `av1C`). Old uploads of these types stay
  in localStorage instead of being dropped.
- Every image is decoded once before it is kept, and refused when it is wider or taller than
  8,192 pixels or larger than 32 megapixels. The size is checked before the pixels are
  decoded: from the file's header (PNG, GIF, WebP, JPEG; a GIF counts its first frame too), or
  else from the loaded image's natural size. A small file that declares a huge picture is
  refused at once, and the upload dialog shows no preview for it.
- **Object URLs only from the sniffed type.** The type the browser reports for a file comes
  from its name, and a `blob:` URL opened in a tab is a page of this site: a PNG named
  `evil.html` with a script after the picture would run that script. So every object URL is
  made from `new Blob([bytes], {type})` with the type sniffed from the bytes:
  `ObjectUrlRegistry.urlFor(id, blob, type)` for tiles (the type `put` returns) and
  `previewableImage` for the upload preview. A file that is not PNG, JPEG, WebP or GIF by its
  bytes gets no object URL: an image to convert (SVG, BMP) loads from a `data:` URL,
  which has no access to this site, and anything the browser does not call an image is
  refused.
- Limits: 5 MB per image, 100 MB and 2,000 images in total. When a new image does not fit,
  the images used least recently are removed first, but only images that are not in the list
  on screen in this tab: the editor passes the list's images, and images it has just handed
  out that the list does not show yet, as `keep`. It adds images one call at a time, so two
  quick pastes cannot remove each other's images. Each tab protects only its own list: an
  upload in another tab can remove an image this tab shows (it then shows its name only).
- When the browser itself has no room left, the editor removes the least recently used images
  that are not in the list on screen, in a transaction of their own, and tries once more. If
  nothing can make room, the image is refused ("Your browser has no room left to keep this
  image.") and nothing is removed.
- Without IndexedDB (private modes, blocked storage, the server) it keeps images in memory
  until the page closes. `store.persistent` is then false.
- Call it only from effects and event handlers, never while rendering
  (`contexts/CustomImagesContext.tsx` opens it in an effect).
- Uploads that older versions kept in localStorage (`customItems`) move into the store when the
  editor starts, under `legacy-<id>` when the id is too short (A42), so old links keep their
  images. The move never makes room (`put` with `evict: false`): when the store or the browser
  is full, the uploads that did not fit stay in localStorage for the next start, and no image
  is removed.

Safari deletes a site's stored data, IndexedDB included, after 7 days of Safari use without
a visit to that site (Intelligent Tracking Prevention). Web apps added to the home screen are
exempt. Other browsers may clear storage when the disk is nearly full. So device images are a
convenience. The link stays the only save, and the snapshot file (Freeze Frame download)
carries the images themselves.

## Checking that an image loads

`checkImage(address)` loads the image once, without sending a referrer. It gives up after 10
seconds and refuses images wider or taller than 8,192 pixels or larger than 32 megapixels.
A browser cannot cap the download size of an image from another site, so these are the caps
it can apply.

When an image fails, the result carries label-tile data: the item's label, or a name made
from the file name (`74px-Abrams_vertical.png` gives "Abrams vertical"), and the domain. The
editor and link previews name a link image without a label after its site (`itemDisplayLabel`
in `lib/images/listImages.ts`).

## Content Security Policy

`contentSecurityPolicyHeader()` builds this header:

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
img-src 'self' https: data: blob:; object-src 'none'; base-uri 'self';
frame-ancestors 'none'; form-action 'self'
```

- Decision A11 said to leave `script-src` out, so that the inline scripts of Next.js and
  next-themes keep working. Without `script-src`, browsers apply `default-src 'self'` to
  scripts and block those inline scripts. So the header states
  `script-src 'self' 'unsafe-inline'`, which keeps the intent of A11. The Appearance script
  (`APPEARANCE_SCRIPT` in `lib/appearance.ts`) is an inline script too.
- Fonts: next/font downloads the Google fonts at build time and serves them from the site
  itself. No font host is needed.
- Connections: the app talks to its own site and to the template hosts in
  `trusted-template-hosts.json` (`connect-src`, see `docs/reference/template-indices.md`). If link images
  are ever read with `fetch()`, `connect-src` must add `https:`. Reading a `data:` or `blob:`
  URL with `fetch()` (for example to re-encode snapshot images) needs `data:` and `blob:` in
  `connect-src` too.
- No `'unsafe-eval'` in production. zod 4 runs `new Function("")` when it builds a schema, to
  test whether eval works, and the browser reports that as a violation. So app code imports
  `z` from `lib/zod.ts` (`import * as z from '@/lib/zod'`), which turns that off (`jitless`).
  Never import from `zod` directly. `lib/zod.ts` re-exports only the zod functions the app
  uses, so the bundle holds only those: add a function to its list when a schema needs it.
- Options: `dev` (adds `'unsafe-eval'` for `next dev`), `vercelToolbar` (adds the Vercel
  Toolbar hosts for preview deployments), `reportOnly` (reports problems and blocks nothing,
  for a trial), `extend` (adds sources).
