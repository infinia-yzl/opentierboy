import React, {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {createPortal, flushSync} from 'react-dom';
import Image from 'next/image';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import {Button} from "@/components/ui/button";
import {DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import {CheckIcon, ChevronDownIcon, DownloadIcon, ImageIcon, Link2Icon, Share2Icon, UpdateIcon} from '@radix-ui/react-icons';
import {toast} from 'sonner';
import {useTierContext} from "@/contexts/TierContext";
import {useCustomImages} from "@/contexts/CustomImagesContext";
import {linkImageCounts} from "@/lib/images/listImages";
import {checkImage} from "@/lib/images/imageCheck";
import {snapshotDownloadFile} from "@/lib/images/snapshotDownload";
import {type Capture, useSnapshotDownload} from "@/components/useSnapshotDownload";
import {usePathname} from "next/navigation";
import {ListCard} from "@/components/ListCard";
import {listCardFont} from "@/components/listCardFont";
import {useListCardData} from "@/components/useListCardData";
import {type ListCardData} from "@/lib/listCard/model";
import {onOpenSharePanel, useTips} from "@/components/useTips";
import {cn} from "@/lib/utils";
import {fontFacesSettled, imageSettled, styleSheetSettled} from "@/lib/listCard/resources";
import {framePainted} from "@/lib/framePainted";
import {useScribble} from "@/components/useScribble";
import {loadOriginalCapture, loadProCapture} from "@/components/secondaryModules";
import {drawStripOnCanvas, rowsBoxOf} from "@/components/magicBorderCanvas";
import {useMagicBorder} from "@/components/useAppearance";
import {useShareChoice} from "@/components/useShareChoice";
import {actionOf, IMAGE_SIZE_INFO, IMAGE_SIZES, type ImageSize, type ShareChoice} from "@/lib/share/shareChoice";
import {pageTemplate} from "@/lib/listTemplate";
import imagesetConfig from "@/imageset.config.json";
import type ImageSetConfig from "@/models/ImageSet";

async function prepareLinkImagesForCapture(): Promise<(clonedDocument: Document) => void> {
  const urls = Array.from(new Set(Array.from(document.querySelectorAll<HTMLImageElement>('img[data-link-image]'))
    .map((image) => image.dataset.linkImage ?? '')
    .filter((url) => url !== '')));
  const results = await Promise.all(urls.map((url) => checkImage(url, {crossOrigin: 'anonymous', limits: {timeoutMs: 5_000}})));
  const withoutCors = new Set(urls.filter((_, index) => !results[index].ok));
  return (clonedDocument: Document) => {
    clonedDocument.querySelectorAll<HTMLImageElement>('img[data-link-image]').forEach((image) => {
      if (!withoutCors.has(image.dataset.linkImage ?? '')) return;
      const tile = clonedDocument.createElement('div');
      tile.textContent = image.alt;
      tile.setAttribute('style', 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:12px;line-height:1.2;text-align:center;overflow:hidden;');
      image.replaceWith(tile);
    });
  };
}

const CARD_LOGO = '/brand/otb-logo-wide.png';

const MAX_CANVAS_PIXELS = 16_000_000;
function captureScale(width: number, height: number): number {
  const wanted = window.devicePixelRatio >= 2 ? 2 : 1;
  return width * height * wanted * wanted <= MAX_CANVAS_PIXELS ? wanted : 1;
}

async function cardSettled(card: HTMLElement): Promise<void> {
  const images = Array.from(card.querySelectorAll('img')).filter((image) => image.dataset.linkImage === undefined);
  await Promise.all([fontFacesSettled(document.fonts, listCardFont.style.fontFamily), ...images.map(imageSettled)]);
}

async function cloneSettled(clonedDocument: Document): Promise<void> {
  const links = Array.from(clonedDocument.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]:not([disabled])'));
  await Promise.all(links.map(styleSheetSettled));
  await fontFacesSettled(clonedDocument.fonts, listCardFont.style.fontFamily);
}

function pngOf(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

type DrawingMethod = 'pro' | 'original';

const DRAWING_METHODS: readonly DrawingMethod[] = ['pro', 'original'];

interface DrawArea {
  x: number;
  y: number;
  width: number;
  height: number;
  scrollX: number;
  scrollY: number;
  windowWidth: number;
  windowHeight: number;
}

interface DrawOptions {
  scale: number;
  area: DrawArea;
  onclone: (clonedDocument: Document) => Promise<void>;
  ignoreElements: (node: Element) => boolean;
}

async function drawWith(method: DrawingMethod, element: HTMLElement, {scale, area, onclone, ignoreElements}: DrawOptions): Promise<HTMLCanvasElement> {
  if (method === 'pro') {
    const html2canvasPro = await loadProCapture();
    return html2canvasPro(element, {scale, useCORS: true, onclone, ignoreElements, ...area});
  }
  const canvas = document.createElement("canvas");
  canvas.width = area.width * scale;
  canvas.height = area.height * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to get 2D context");
  const originalDrawImage = ctx.drawImage.bind(ctx);

  // @ts-ignore
  ctx.drawImage = function (image, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (image instanceof HTMLImageElement && sw && sh && dw && dh) {
      if (sw / dw < sh / dh) {
        const _dh = dh;
        dh = sh * (dw / sw);
        dy = dy + (_dh - dh) / 2;
      } else {
        const _dw = dw;
        dw = sw * (dh / sh);
        dx = dx + (_dw - dw) / 2;
      }
    }
    return originalDrawImage(image, sx, sy, sw, sh, dx, dy, dw, dh);
  };
  const html2canvas = await loadOriginalCapture();
  await html2canvas(element, {canvas, scale, useCORS: true, onclone, ignoreElements, ...area});
  return canvas;
}

const SIZE_GLYPHS: Readonly<Record<ImageSize, {width: number; height: number}>> = {
  whole: {width: 14, height: 11},
  landscape: {width: 16, height: 9},
  square: {width: 12, height: 12},
  portrait: {width: 10, height: 13},
};

function SizeGlyph({size}: {size: ImageSize}) {
  return (
    <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
      <span className="rounded-[2px] border-[1.5px] border-current" style={SIZE_GLYPHS[size]}/>
    </span>
  );
}

function SizeTag({children}: {children: React.ReactNode}) {
  return <span className="rounded bg-muted px-1.5 py-px text-[11px] tabular-nums text-muted-foreground">{children}</span>;
}

const COARSE_QUERY = '(pointer: coarse)';

function subscribeToCoarsePointer(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const query = window.matchMedia(COARSE_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function browserSharesImages(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || !window.matchMedia?.(COARSE_QUERY).matches) return false;
  const probe = new File([new Uint8Array(0)], 'tier-list.png', {type: 'image/png'});
  return navigator.canShare({files: [probe]});
}

function ownImagesNote(count: number): string | undefined {
  if (count === 0) return undefined;
  if (count === 1) return 'One of your images shows only as a label. Save the image to keep it.';
  return `${count} of your images show only as labels. Save the image to keep them.`;
}

const SHARE_TOAST = 'share';

interface ShareToastProps {
  title: string;
  size?: ImageSize;
  detail?: string;
  preview?: string;
  include?: {readonly count: number; readonly onClick: () => void};
  onMore: () => void;
}

function ShareToast({title, size, detail, preview, include, onMore}: ShareToastProps) {
  const info = size ? IMAGE_SIZE_INFO[size] : null;
  const ratio = info && size === 'whole' && include ? 'all rows' : info?.ratio;
  return (
    <div className="flex w-(--width) items-start gap-3 rounded-lg border bg-background p-3 text-foreground shadow-lg">
      {preview ? (
        <Image src={preview} alt="The shared image" width={72} height={48} unoptimized className="h-12 w-[72px] shrink-0 rounded bg-black object-cover"/>
      ) : (
        <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
          <Link2Icon className="h-4 w-4"/>
        </span>
      )}
      <div className="flex min-w-0 grow flex-col gap-0.5">
        <p className="text-sm font-semibold">{title}</p>
        {info && (
          <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
            {info.label}
            <SizeTag>{ratio}</SizeTag>
            {info.resolution && <SizeTag>{info.resolution}</SizeTag>}
          </p>
        )}
        {detail && <p className="text-[13px] leading-snug text-muted-foreground">{detail}</p>}
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {include && (
            <Button size="sm" data-dismissible="false" className="h-7 bg-foreground px-2 text-xs text-background hover:bg-foreground/90" onClick={include.onClick}>
              {`Include unranked (+${include.count})`}
            </Button>
          )}
          <Button variant="outline" size="sm" data-dismissible="false" className="h-7 px-2 text-xs" onClick={onMore}>
            More options
          </Button>
        </div>
      </div>
    </div>
  );
}

const MAIN_BUTTON = {
  image: {label: 'Share', Icon: Share2Icon},
  save: {label: 'Save image', Icon: DownloadIcon},
  link: {label: 'Copy link', Icon: Link2Icon},
} as const;

interface ShareButtonProps {
  title: string;
  variant?: 'split' | 'call';
  className?: string;
}

const ShareButton: React.FC<ShareButtonProps> = ({title, variant = 'split', className}) => {
  const {shareLink, tiers} = useTierContext();
  const {ink} = useScribble();
  const {isPackageItem, readDeviceImages} = useCustomImages();
  const ownImages = linkImageCounts(tiers, isPackageItem).device;
  const pathname = usePathname();
  const [magicBorder] = useMagicBorder();
  const listCard = useListCardData();
  const [card, setCard] = useState<ListCardData | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [stored, choose] = useShareChoice();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => onOpenSharePanel(() => setMenuOpen(true)), []);
  const tipRing = useTips().current === 'link-save';
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const drawn = useRef<{key: string; image: Capture} | null>(null);
  const sharesImages = useSyncExternalStore(subscribeToCoarsePointer, browserSharesImages, () => false);
  const downloadSnapshot = useSnapshotDownload();

  const rankedCount = tiers.slice(0, -1).reduce((sum, tier) => sum + tier.items.length, 0);
  const unrankedCount = tiers.at(-1)?.items.length ?? 0;

  const drawImage = useCallback(async (size: ImageSize, withUnranked: boolean): Promise<Capture> => {
    const key = [shareLink, pathname, title, size, magicBorder, withUnranked].join('\n');
    if (drawn.current?.key === key) return drawn.current.image;
    const shown = {state: shareLink, path: pathname, title};
    const data = listCard(size === 'whole' ? undefined : size, withUnranked);
    try {
      flushSync(() => setCard(data));
      const element = cardRef.current;
      if (!element) throw new Error('The list card did not render');
      const [prepareLinkImages] = await Promise.all([prepareLinkImagesForCapture(), cardSettled(element)]);
      const rowsBox = rowsBoxOf(element, Math.max(0, tiers.length - 1) + (withUnranked ? 1 : 0));
      const onclone = async (clonedDocument: Document) => {
        prepareLinkImages(clonedDocument);
        const clonedCard = clonedDocument.querySelector<HTMLElement>('[data-list-card]');
        if (clonedCard) clonedCard.style.visibility = 'visible';
        await cloneSettled(clonedDocument);
      };
      const ignoreElements = (node: Element) => node.parentElement === document.body && node !== element;
      const scale = data.frame ? 1 : captureScale(data.width, data.height);
      const area = {
        x: 0, y: 0, width: data.width, height: data.height, scrollX: -window.scrollX, scrollY: -window.scrollY,
        windowWidth: Math.max(data.width, window.innerWidth), windowHeight: Math.max(data.height, window.innerHeight),
      };
      let canvas: HTMLCanvasElement | null = null;
      for (const method of DRAWING_METHODS) {
        try {
          canvas = await drawWith(method, element, {scale, area, onclone, ignoreElements});
          break;
        } catch (error) {
          console.error(`Error drawing the image with the ${method} method:`, error);
        }
      }
      if (!canvas) throw new Error('No drawing method could draw the image');
      if (magicBorder !== 'off' && rowsBox) drawStripOnCanvas(canvas, scale, magicBorder, rowsBox, title, tiers, pageTemplate(imagesetConfig as ImageSetConfig, pathname), withUnranked);
      const blob = await pngOf(canvas);
      if (!blob) throw new Error('The browser could not encode the image');
      const image = {picture: blob, ...shown};
      drawn.current = {key, image};
      return image;
    } finally {
      setCard(null);
    }
  }, [shareLink, pathname, title, listCard, magicBorder, tiers]);

  const showMore = useCallback(() => {
    toast.dismiss(SHARE_TOAST);
    setMenuOpen(true);
  }, []);

  const showToast = useCallback((props: Omit<ShareToastProps, 'onMore' | 'preview'>, image?: Capture) => {
    const preview = image ? URL.createObjectURL(image.picture) : undefined;
    const release = () => {
      if (preview) URL.revokeObjectURL(preview);
    };
    toast.custom(() => <ShareToast {...props} preview={preview} onMore={showMore}/>, {id: SHARE_TOAST, onDismiss: release, onAutoClose: release});
  }, [showMore]);

  const drawingFailed = useCallback((retry: () => void) => {
    toast.error('The image could not be drawn', {action: {label: 'Try again', onClick: retry}});
  }, []);

  const shareImage = useCallback(async (size: ImageSize, retry: () => void, withUnranked: boolean, includeUnranked: () => void) => {
    const drawing = drawImage(size, withUnranked);
    const include = withUnranked || unrankedCount === 0 ? undefined : {count: unrankedCount, onClick: includeUnranked};
    if (sharesImages) {
      let image: Capture;
      try {
        image = await drawing;
      } catch (error) {
        console.error('Error drawing the image:', error);
        drawingFailed(retry);
        return;
      }
      const result = await snapshotDownloadFile(image, {readDeviceImages});
      const file = new File([result.ok ? result.file : image.picture], result.fileName, {type: 'image/png'});
      const share = async () => {
        try {
          await navigator.share({files: [file], title});
          showToast({title: 'Image shared', size, include}, image);
        } catch (error) {
          if ((error as Error).name === 'AbortError') return;
          if ((error as Error).name === 'NotAllowedError') {
            toast('Your image is ready', {id: SHARE_TOAST, action: {label: 'Share', onClick: () => void share()}});
            return;
          }
          console.error('Error sharing the image:', error);
          toast.error('The image could not be shared', {action: {label: 'Save image', onClick: () => void downloadSnapshot(image)}});
        }
      };
      await share();
      return;
    }
    const written = navigator.clipboard.write([new ClipboardItem({'image/png': drawing.then((image) => image.picture)})]);
    let image: Capture;
    try {
      image = await drawing;
    } catch (error) {
      console.error('Error drawing the image:', error);
      written.catch(() => undefined);
      drawingFailed(retry);
      return;
    }
    try {
      await written;
      showToast({title: 'Image copied', size, include}, image);
    } catch (error) {
      console.error('Error copying the image:', error);
      toast.error('The image could not be copied', {action: {label: 'Save image', onClick: () => void downloadSnapshot(image)}});
    }
  }, [drawImage, unrankedCount, sharesImages, readDeviceImages, title, showToast, drawingFailed, downloadSnapshot]);

  const saveImage = useCallback(async (size: ImageSize, retry: () => void, withUnranked: boolean) => {
    let image: Capture;
    try {
      image = await drawImage(size, withUnranked);
    } catch (error) {
      console.error('Error drawing the image:', error);
      drawingFailed(retry);
      return;
    }
    if (await downloadSnapshot(image)) {
      showToast({title: 'Image saved', size, detail: 'Open it here to edit the list again.'}, image);
    }
  }, [drawImage, downloadSnapshot, showToast, drawingFailed]);

  const copyLink = useCallback(async () => {
    const link = `${window.location.origin}${window.location.pathname}?state=${shareLink}`;
    const url = ink !== null ? `${link}&ink=${ink}` : link;
    try {
      await navigator.clipboard.writeText(url);
      showToast({title: 'Link copied', detail: ownImagesNote(ownImages)});
    } catch (error) {
      console.error('Error copying the link:', error);
      toast.error('The link could not be copied', {description: 'Copy it from the address bar.'});
    }
  }, [shareLink, ink, ownImages, showToast]);

  const runRef = useRef<(choice: ShareChoice, size: ImageSize, withUnranked?: boolean) => void>(() => undefined);

  const run = useCallback((choice: ShareChoice, size: ImageSize, include = false) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const action = actionOf(choice);
    const withUnranked = include || (rankedCount === 0 && unrankedCount > 0);
    const retry = () => runRef.current(choice, size, withUnranked);
    const includeUnranked = () => runRef.current(choice, size, true);
    if (action !== 'link') flushSync(() => setBusy(true));
    const work = action === 'image' ? shareImage(size, retry, withUnranked, includeUnranked) : action === 'save' ? saveImage(size, retry, withUnranked) : copyLink();
    const painted = action === 'link' ? Promise.resolve() : framePainted(document, window);
    void painted.then(() => work).finally(() => {
      busyRef.current = false;
      setBusy(false);
    });
  }, [rankedCount, unrankedCount, shareImage, saveImage, copyLink]);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  const pick = (choice: ShareChoice) => {
    const next = choose(choice);
    run(next.choice, next.size);
  };

  const menuContent = (
    <DropdownMenuContent align="end" className="w-64">
      <DropdownMenuLabel className="text-xs font-semibold text-muted-foreground">
        {sharesImages ? 'Share the image' : 'Copy the image'}
      </DropdownMenuLabel>
      <DropdownMenuPrimitive.RadioGroup value={stored.choice}>
        {IMAGE_SIZES.map((size) => (
          <ShareMenuItem key={size} value={size} onSelect={() => pick(size)}>
            <SizeGlyph size={size}/>
            <span className="grow">{IMAGE_SIZE_INFO[size].label}</span>
            <span className="text-xs text-muted-foreground">{IMAGE_SIZE_INFO[size].ratio}</span>
          </ShareMenuItem>
        ))}
        <DropdownMenuSeparator/>
        <ShareMenuItem value="save" onSelect={() => pick('save')}>
          <DownloadIcon aria-hidden="true" className="h-4 w-4 shrink-0"/>
          <span className="grow">Save image</span>
        </ShareMenuItem>
        <ShareMenuItem value="link" onSelect={() => pick('link')}>
          <Link2Icon aria-hidden="true" className="h-4 w-4 shrink-0"/>
          <span className="grow">Copy link</span>
        </ShareMenuItem>
      </DropdownMenuPrimitive.RadioGroup>
    </DropdownMenuContent>
  );

  const main = MAIN_BUTTON[actionOf(stored.choice)];
  const MainIcon = busy ? UpdateIcon : main.Icon;

  return (
    <>
    {card && createPortal(
      <div ref={cardRef} data-list-card="" aria-hidden="true" style={{
        position: 'absolute', left: 0, top: 0, width: card.width, height: card.height, visibility: 'hidden', pointerEvents: 'none',
      }}>
        <ListCard card={card} logoSrc={CARD_LOGO} fontFamily={listCardFont.style.fontFamily}/>
      </div>,
      document.body,
    )}
    {variant === 'call' ? (
      <div role="group" aria-label="Share" className={cn('flex flex-wrap justify-center gap-2', className)}>
        <Button
          className="h-11 gap-2 rounded-lg bg-foreground px-4 text-[15px] text-background hover:bg-foreground/90"
          aria-busy={busy}
          onClick={() => run(stored.size, stored.size)}
        >
          {busy ? <UpdateIcon aria-hidden="true" className="h-4 w-4 animate-spin"/> : <ImageIcon aria-hidden="true" className="h-4 w-4"/>}
          Share
        </Button>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="h-11 rounded-lg px-3.5">More ways to share</Button>
          </DropdownMenuTrigger>
          {menuContent}
        </DropdownMenu>
      </div>
    ) : (
    <div role="group" aria-label="Share" className={cn('flex rounded-md shadow-sm', tipRing && 'ring-2 ring-ring ring-offset-2 ring-offset-background')}>
      <Button
        className="gap-2 rounded-r-none bg-foreground text-background shadow-none hover:bg-foreground/90"
        aria-busy={busy}
        onClick={() => run(stored.choice, stored.size)}
      >
        <MainIcon aria-hidden="true" className={cn('h-4 w-4', busy && 'animate-spin')}/>
        {main.label}
      </Button>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label="More ways to share"
            className="w-8 rounded-l-none border-l border-background/25 bg-foreground px-0 text-background shadow-none hover:bg-foreground/90"
          >
            <ChevronDownIcon aria-hidden="true" className="h-4 w-4"/>
          </Button>
        </DropdownMenuTrigger>
        {menuContent}
      </DropdownMenu>
    </div>
    )}
    <span role="status" className="sr-only">{busy ? 'Drawing the image' : ''}</span>
    </>
  );
};

function ShareMenuItem({value, onSelect, children}: {value: ShareChoice; onSelect: () => void; children: React.ReactNode}) {
  return (
    <DropdownMenuPrimitive.RadioItem
      value={value}
      onSelect={onSelect}
      className="relative flex cursor-default select-none items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm outline-hidden transition-colors focus:bg-accent focus:text-accent-foreground pointer-coarse:py-2.5"
    >
      {children}
      <span className="flex w-4 shrink-0 justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <CheckIcon aria-hidden="true" className="h-4 w-4"/>
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
    </DropdownMenuPrimitive.RadioItem>
  );
}

export default ShareButton;
