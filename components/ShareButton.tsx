import React, {useState, useRef, useCallback, useEffect, useId, useSyncExternalStore} from 'react';
import {createPortal, flushSync} from 'react-dom';
import * as SheetPrimitive from '@radix-ui/react-dialog';
import Image from 'next/image';
import {Button} from "@/components/ui/button"
import {Popover, PopoverContent, PopoverTrigger} from "@/components/ui/popover"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {CheckIcon, ChevronDownIcon, CopyIcon, DownloadIcon, Link2Icon, Share2Icon} from '@radix-ui/react-icons';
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
import {type ListCardData, PICTURE_FRAMES, type PictureFrameName} from "@/lib/listCard/model";
import {onOpenSharePanel, useTips} from "@/components/useTips";
import {cn} from "@/lib/utils";
import {fontFacesSettled, imageSettled, styleSheetSettled} from "@/lib/listCard/resources";
import {framePainted} from "@/lib/framePainted";
import {type CapturePhase, CaptureSteps} from "@/components/CaptureSteps";
import {useScribble} from "@/components/useScribble";
import {loadOriginalCapture, loadProCapture} from "@/components/secondaryModules";
import {drawStripOnCanvas, rowsBoxOf} from "@/components/magicBorderCanvas";
import {useMagicBorder} from "@/components/useAppearance";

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

async function phasePainted(setPhase: (phase: CapturePhase) => void, phase: CapturePhase): Promise<void> {
  flushSync(() => setPhase(phase));
  await framePainted(document, window);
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

type FrameChoice = 'whole' | PictureFrameName;

interface SizeChoice {
  value: FrameChoice;
  label: string;
  ratio: string;
  detail: string;
  glyph: {width: number; height: number};
}

const frameDetail = (name: PictureFrameName, ratio: string) =>
  `${ratio} · ${PICTURE_FRAMES[name].width} × ${PICTURE_FRAMES[name].height}`;

const SIZE_CHOICES: readonly SizeChoice[] = [
  {value: 'whole', label: 'Whole list', ratio: 'all rows', detail: 'Fits every row', glyph: {width: 14, height: 11}},
  {value: 'landscape', label: 'YouTube and X', ratio: '16:9', detail: frameDetail('landscape', '16:9'), glyph: {width: 16, height: 9}},
  {value: 'square', label: 'Square post', ratio: '1:1', detail: frameDetail('square', '1:1'), glyph: {width: 12, height: 12}},
  {value: 'portrait', label: 'Instagram', ratio: '4:5', detail: frameDetail('portrait', '4:5'), glyph: {width: 10, height: 13}},
];

function SizeGlyph({glyph}: {glyph: SizeChoice['glyph']}) {
  return (
    <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
      <span className="rounded-[2px] border-[1.5px] border-current" style={{width: glyph.width, height: glyph.height}}/>
    </span>
  );
}

const NARROW_QUERY = '(max-width: 639px)';
const COARSE_QUERY = '(pointer: coarse)';

function useMediaQuery(query: string): boolean {
  const subscribe = useCallback((listener: () => void) => {
    if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
    const list = window.matchMedia(query);
    list.addEventListener('change', listener);
    return () => list.removeEventListener('change', listener);
  }, [query]);
  const matches = useCallback(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches), [query]);
  return useSyncExternalStore(subscribe, matches, () => false);
}

let filesShareable: boolean | null = null;

function browserSharesFiles(): boolean {
  if (filesShareable === null) {
    const probe = new File([new Uint8Array(0)], 'tier-list.png', {type: 'image/png'});
    filesShareable = typeof navigator.canShare === 'function' && navigator.canShare({files: [probe]});
  }
  return filesShareable;
}

function useCanSharePicture(): boolean {
  return useMediaQuery(COARSE_QUERY) && browserSharesFiles();
}

const COPIED_FOR_MS = 2_000;

function ownPicturesNote(count: number): string | undefined {
  if (count === 0) return undefined;
  if (count === 1) return 'One of your pictures shows only as a label. Save the picture to keep it.';
  return `${count} of your pictures show only as labels. Save the picture to keep them.`;
}

interface ShareButtonProps {
  title: string;
}

type DrawnPicture = Capture & {previewUrl: string; key: string};

const ShareButton: React.FC<ShareButtonProps> = ({title}) => {
  const {shareLink, tiers} = useTierContext();
  const {ink} = useScribble();
  const {isPackageItem, readDeviceImages} = useCustomImages();
  const ownPictures = linkImageCounts(tiers, isPackageItem).device;
  const pathname = usePathname();
  const headingId = useId();
  const [frame, setFrame] = useState<FrameChoice>('whole');
  const [magicBorder] = useMagicBorder();
  const pictureKey = [shareLink, pathname, title, frame, magicBorder].join('\n');
  const [picture, setPicture] = useState<DrawnPicture | null>(null);
  const previewUrl = picture?.previewUrl ?? null;
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);
  const fresh = picture !== null && picture.key === pictureKey;
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [phase, setPhase] = useState<CapturePhase>('idle');
  const isDrawing = phase !== 'idle';
  const [isSaving, setIsSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copied = copiedKey === pictureKey;
  const downloadSnapshot = useSnapshotDownload();
  const [panelOpen, setPanelOpen] = useState(false);
  const showPanel = useCallback((open: boolean) => setPanelOpen(open), []);
  useEffect(() => onOpenSharePanel(() => showPanel(true)), [showPanel]);
  const tipRing = useTips().current === 'link-save';
  const listCard = useListCardData();
  const [card, setCard] = useState<ListCardData | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const narrow = useMediaQuery(NARROW_QUERY);
  const canSharePicture = useCanSharePicture();
  const [shareFile, setShareFile] = useState<{key: string; file: File} | null>(null);
  const size = SIZE_CHOICES.find((choice) => choice.value === frame) ?? SIZE_CHOICES[0];

  const drawPicture = useCallback(async () => {
    const key = pictureKey;
    const shown = {state: shareLink, path: pathname, title};
    const data = listCard(frame === 'whole' ? undefined : frame);

    try {
      await phasePainted(setPhase, 'preparing');
      flushSync(() => setCard(data));
      const element = cardRef.current;
      if (!element) throw new Error('The list card did not render');
      const [prepareLinkImages] = await Promise.all([prepareLinkImagesForCapture(), cardSettled(element)]);
      const rowsBox = rowsBoxOf(element, Math.max(0, tiers.length - 1));

      await phasePainted(setPhase, 'drawing');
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
          console.error(`Error drawing the picture with the ${method} method:`, error);
        }
      }
      if (!canvas) throw new Error('No drawing method could draw the picture');

      if (magicBorder !== 'off' && rowsBox) drawStripOnCanvas(canvas, scale, magicBorder, rowsBox, title, tiers);

      await phasePainted(setPhase, 'encoding');
      const blob = await pngOf(canvas);
      if (!blob) throw new Error('The browser could not encode the picture');
      setPicture({picture: blob, previewUrl: URL.createObjectURL(blob), key, ...shown});
      setFailedKey(null);
    } catch (error) {
      console.error('Error drawing the picture:', error);
      setFailedKey(key);
    } finally {
      setCard(null);
      setPhase('idle');
    }
  }, [frame, shareLink, pathname, title, listCard, magicBorder, tiers, pictureKey]);

  useEffect(() => {
    if (!panelOpen || fresh || isDrawing || failedKey === pictureKey) return;
    void drawPicture();
  }, [panelOpen, fresh, isDrawing, failedKey, pictureKey, drawPicture]);

  useEffect(() => {
    if (!panelOpen) return;
    void loadProCapture();
  }, [panelOpen]);

  useEffect(() => {
    if (copiedKey === null) return;
    const timer = setTimeout(() => setCopiedKey(null), COPIED_FOR_MS);
    return () => clearTimeout(timer);
  }, [copiedKey]);

  useEffect(() => {
    if (!canSharePicture || !fresh || !picture || shareFile?.key === picture.key) return;
    let current = true;
    void snapshotDownloadFile(picture, {readDeviceImages}).then((result) => {
      if (!current) return;
      const blob = result.ok ? result.file : picture.picture;
      setShareFile({key: picture.key, file: new File([blob], result.fileName, {type: 'image/png'})});
    });
    return () => {
      current = false;
    };
  }, [canSharePicture, fresh, picture, shareFile, readDeviceImages]);

  const copyPicture = async () => {
    if (!fresh || !picture) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png': picture.picture})]);
      setCopiedKey(picture.key);
    } catch (error) {
      console.error('Error copying the picture:', error);
      toast.error('The picture could not be copied', {description: 'Save it, then add the file where you post.'});
    }
  };

  const sharePicture = async () => {
    if (!fresh || !picture || shareFile?.key !== picture.key) return;
    try {
      await navigator.share({files: [shareFile.file], title});
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      console.error('Error sharing the picture:', error);
      toast.error('The picture could not be shared', {description: 'Save it, then add the file where you post.'});
    }
  };

  const savePicture = async () => {
    if (!fresh || !picture) return;
    setIsSaving(true);
    try {
      if (await downloadSnapshot(picture)) {
        toast.success('Picture saved', {description: 'Open it here to edit the list again.'});
      }
    } finally {
      setIsSaving(false);
    }
  };

  const shareAsLink = () => {
    const link = `${window.location.origin}${window.location.pathname}?state=${shareLink}`;
    const url = ink !== null ? `${link}&ink=${ink}` : link;
    navigator.clipboard.writeText(url).then(() => {
      toast.success('Link copied', {description: ownPicturesNote(ownPictures)});
    }).catch((error) => {
      console.error('Error copying the link:', error);
      toast.error('The link could not be copied', {description: 'Copy it from the address bar.'});
    });
  };

  const mainAction = canSharePicture
    ? {label: 'Share picture', icon: Share2Icon, run: sharePicture, ready: fresh && shareFile?.key === picture?.key}
    : {label: copied ? 'Copied' : 'Copy picture', icon: copied ? CheckIcon : CopyIcon, run: copyPicture, ready: fresh};
  const MainIcon = mainAction.icon;
  const failed = !fresh && !isDrawing && failedKey === pictureKey;

  const heading = <h2 id={headingId} className="text-base font-semibold">Share</h2>;

  const panel = (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 pl-1">
        {narrow ? <SheetPrimitive.Title asChild>{heading}</SheetPrimitive.Title> : heading}
        <Button variant="ghost" size="sm" className="-mr-0.5 gap-1.5" onClick={shareAsLink}>
          <Link2Icon aria-hidden="true" className="h-4 w-4"/>
          Share as link
        </Button>
      </div>

      <div className="rounded-lg bg-muted">
        <div className="flex h-[236px] items-center justify-center overflow-hidden p-2.5">
          {fresh && picture ? (
            <div className="relative h-full w-full">
              <Image src={picture.previewUrl} alt="Freeze Frame picture" fill unoptimized style={{objectFit: 'contain'}}/>
            </div>
          ) : failed ? (
            <div role="alert" className="flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
              The picture could not be drawn.
              <Button variant="outline" size="sm" onClick={() => setFailedKey(null)}>Try again</Button>
            </div>
          ) : (
            <div className="w-3/5">
              <CaptureSteps phase={phase}/>
            </div>
          )}
        </div>
        <div className="flex h-11 items-center justify-between gap-2 px-2 pb-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-[30px] gap-2 px-2 text-[13px]">
                <SizeGlyph glyph={size.glyph}/>
                <span className="sr-only">Picture size: </span>
                {size.label}
                <ChevronDownIcon aria-hidden="true" className="h-3.5 w-3.5"/>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-52">
              <DropdownMenuRadioGroup value={frame} onValueChange={(value) => setFrame(value as FrameChoice)}>
                {SIZE_CHOICES.map((choice) => (
                  <DropdownMenuRadioItem key={choice.value} value={choice.value} className="gap-2.5">
                    <SizeGlyph glyph={choice.glyph}/>
                    <span className="grow">{choice.label}</span>
                    <span className="text-xs text-muted-foreground">{choice.ratio}</span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="text-xs tabular-nums text-muted-foreground">{size.detail}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          className="h-10 gap-2 whitespace-nowrap bg-foreground text-background hover:bg-foreground/90"
          onClick={mainAction.run}
          disabled={!mainAction.ready}
        >
          <MainIcon aria-hidden="true" className="h-4 w-4"/>
          {mainAction.label}
        </Button>
        <Button variant="outline" className="h-10 gap-2" onClick={savePicture} disabled={!fresh || isSaving}>
          <DownloadIcon aria-hidden="true" className="h-4 w-4"/>
          Save
        </Button>
      </div>
      <span role="status" className="sr-only">{copied ? 'Picture copied' : ''}</span>
    </div>
  );

  const trigger = (
    <Button className={cn(
      'gap-2 bg-foreground text-background hover:bg-foreground/90',
      tipRing && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
    )}>
      <Share2Icon aria-hidden="true" className="h-4 w-4"/>
      Share
    </Button>
  );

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
    {narrow ? (
      <SheetPrimitive.Root open={panelOpen} onOpenChange={showPanel}>
        <SheetPrimitive.Trigger asChild>{trigger}</SheetPrimitive.Trigger>
        <SheetPrimitive.Portal>
          <SheetPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40"/>
          <SheetPrimitive.Content
            aria-labelledby={headingId}
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col gap-3 overflow-y-auto rounded-t-2xl border bg-popover p-4 pb-6 text-popover-foreground shadow-lg"
          >
            <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-muted-foreground/40"/>
            {panel}
          </SheetPrimitive.Content>
        </SheetPrimitive.Portal>
      </SheetPrimitive.Root>
    ) : (
      <Popover open={panelOpen} onOpenChange={showPanel}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent
          align="end"
          aria-labelledby={headingId}
          className="w-[min(440px,calc(100vw-1rem))] max-h-(--radix-popover-content-available-height) overflow-y-auto p-2.5"
        >
          {panel}
        </PopoverContent>
      </Popover>
    )}
    </>
  );
};

export default ShareButton;
