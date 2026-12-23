import React, {useCallback, useContext, useMemo, useRef, useState} from 'react';
import dynamic from 'next/dynamic';
import {Button, buttonVariants} from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {toast} from "sonner";
import {ImageIcon, PlusIcon} from "@radix-ui/react-icons";
import {COMPACT_TILE_CLASSES, TILE_SIZES} from "@/lib/tileSize";
import {cn} from "@/lib/utils";
import Item from "@/models/Item";
import {visibleImageSets} from "@/lib/imageSets";
import {ItemSet} from "@/models/ItemSet";
import {useTierContext} from "@/contexts/TierContext";
import {useAddItemsWithUndo} from "@/components/useAddItems";
import {useDesktop} from "@/components/useDesktop";
import type {NewListOutcome} from "@/components/useOpenList";

const ItemExtractor = dynamic(() => import("@/components/ItemExtractor"), {ssr: false});

const ItemCreator = dynamic(() => import("@/components/ItemCreator"), {ssr: false});

const LinkImageCreator = dynamic(() => import("@/components/LinkImageCreator"), {ssr: false});

const ItemSetSelector = dynamic(() => import("@/components/ItemSetSelector"), {ssr: false});

/** The dialogs that adding images opens. Each is rendered once, by AddImagesProvider. */
type AddImagesDialog = 'template' | 'device' | 'link' | 'extract' | 'removeAll';

interface AddImagesContextValue {
  /** Opens a dialog. Focus goes back to `from` when it closes (or to the Add images button). */
  open: (dialog: AddImagesDialog, from: HTMLElement | null) => void;
  /** "Open a Freeze Frame…": the file chooser. */
  chooseFile: () => void;
  reset: () => void;
}

const AddImagesContext = React.createContext<AddImagesContextValue | undefined>(undefined);

function useAddImages(): AddImagesContextValue {
  const context = useContext(AddImagesContext);
  if (context === undefined) throw new Error('useAddImages must be used within an AddImagesProvider');
  return context;
}

interface AddImagesProviderProps {
  /** Opens files chosen with "Open a Freeze Frame…" (components/useSnapshotFiles.tsx: openFiles). */
  onOpenFiles: (files: File[]) => void;
  /**
   * The toolbar's Add images button: focus goes there when a dialog closes and the control that
   * opened it is gone (the empty list's drop area, once images are added).
   */
  fallbackFocusRef: React.RefObject<HTMLButtonElement | null>;
  onOpenNewList: (items: Item[]) => NewListOutcome;
  children: React.ReactNode;
}

/** Pictures, as "From your device" offers them. The bytes are checked again after choosing. */
const ACCEPTED_FILES = 'image/*';

/**
 * The ways of adding images, shared by every control that offers them: the toolbar's Add images
 * menu, the tile that ends the Unranked tray, and an empty list's drop area. The dialogs ("From
 * template", "From your device", "From a link", Remove All) and the file chooser of "Open a
 * Freeze Frame…" exist once, so a dialog stays open when the control that opened it goes away.
 */
export const AddImagesProvider: React.FC<AddImagesProviderProps> = ({onOpenFiles, fallbackFocusRef, onOpenNewList, children}) => {
  const {tiers, tierCortex, resetRankings, removeAllItems, restoreTiers} = useTierContext();
  const addItemsWithUndo = useAddItemsWithUndo();

  const [isItemCreatorOpen, setIsItemCreatorOpen] = useState(false);
  const [isLinkCreatorOpen, setIsLinkCreatorOpen] = useState(false);
  const [isItemSetSelectorOpen, setIsItemSetSelectorOpen] = useState(false);
  const [isExtractorOpen, setIsExtractorOpen] = useState(false);
  const [isExtractorLoaded, setIsExtractorLoaded] = useState(false);
  const [isRemoveAllOpen, setIsRemoveAllOpen] = useState(false);
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const itemSets = useMemo(() => {
    const sets: ItemSet[] = [];
    visibleImageSets().forEach(([packageName, packageData]) => {
      const packageDisplayName = packageData.displayName;
      sets.push({
        packageName,
        packageDisplayName,
        tagName: 'all',
        tagTitle: 'All Items',
        images: packageData.images.map(img => img.filename)
      });
      Object.entries(packageData.tags).forEach(([tagName, tagData]) => {
        const taggedImages = packageData.images.filter(image => image.tags.includes(tagName));
        if (taggedImages.length > 0) {
          sets.push({
            packageName,
            packageDisplayName,
            tagName,
            tagTitle: tagData.title,
            images: taggedImages.map(img => img.filename)
          });
        }
      });
    });
    return sets;
  }, []);

  const handleCreateItems = (newItems: Item[]) => {
    addItemsWithUndo(newItems);
    setIsItemCreatorOpen(false);
    setIsLinkCreatorOpen(false);
    setIsItemSetSelectorOpen(false);
  };

  const reset = useCallback(() => {
    const tiersBefore = tiers;
    resetRankings();
    toast('Items Reset', {
      description: 'All item rankings have been reset.',
      action: {
        label: 'Undo',
        onClick: () => restoreTiers(tiersBefore),
      },
    });
  }, [tiers, resetRankings, restoreTiers]);

  const handleDelete = () => {
    const tiersBefore = tiers;
    removeAllItems();
    toast('All Items Deleted', {
      description: 'All items have been removed.',
      action: {
        label: 'Undo',
        onClick: () => restoreTiers(tiersBefore),
      },
    });
  };

  const returnFocus = (event: Event) => {
    event.preventDefault();
    const target = returnFocusTo.current;
    (target?.isConnected ? target : fallbackFocusRef.current)?.focus();
  };

  const handleItemSetSelect = (packageName: string, images: string[]) => {
    handleCreateItems(tierCortex.resolveItemsFromPackage(packageName, images));
  };

  const open = useCallback((dialog: AddImagesDialog, from: HTMLElement | null) => {
    returnFocusTo.current = from;
    if (dialog === 'template') setIsItemSetSelectorOpen(true);
    else if (dialog === 'device') setIsItemCreatorOpen(true);
    else if (dialog === 'link') setIsLinkCreatorOpen(true);
    else if (dialog === 'extract') {
      setIsExtractorLoaded(true);
      setIsExtractorOpen(true);
    }
    else setIsRemoveAllOpen(true);
  }, []);

  const chooseFile = useCallback(() => fileInput.current?.click(), []);

  const value = useMemo<AddImagesContextValue>(() => ({open, chooseFile, reset}), [open, chooseFile, reset]);

  return (
    <AddImagesContext.Provider value={value}>
      {children}
      <input
        ref={fileInput}
        type="file"
        accept={ACCEPTED_FILES}
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length > 0) onOpenFiles(files);
        }}
      />

      <AlertDialog open={isRemoveAllOpen} onOpenChange={setIsRemoveAllOpen}>
        <AlertDialogContent onCloseAutoFocus={returnFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove all items from all tiers.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className={cn(buttonVariants({variant: "destructive"}))}>
              Remove All Items
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isItemCreatorOpen} onOpenChange={setIsItemCreatorOpen}>
        <DialogContent className="max-h-[80vh] overflow-hidden flex flex-col" onCloseAutoFocus={returnFocus}>
          <DialogHeader>
            <DialogTitle>Add New Items</DialogTitle>
            <DialogDescription>
              Add your images to create new items. Edit names if needed.
            </DialogDescription>
          </DialogHeader>
          <ItemCreator onItemsCreate={handleCreateItems}/>
        </DialogContent>
      </Dialog>

      <Dialog open={isLinkCreatorOpen} onOpenChange={setIsLinkCreatorOpen}>
        <DialogContent className="max-h-[80vh] overflow-hidden flex flex-col" onCloseAutoFocus={returnFocus}>
          <DialogHeader>
            <DialogTitle>Add an Image from a Link</DialogTitle>
            <DialogDescription>
              Paste the address of an image on the web. People who open your list load the image from
              that site.
            </DialogDescription>
          </DialogHeader>
          <LinkImageCreator onItemsCreate={handleCreateItems}/>
        </DialogContent>
      </Dialog>

      {isExtractorLoaded && (
        <ItemExtractor
          open={isExtractorOpen}
          onOpenChange={setIsExtractorOpen}
          onCreate={onOpenNewList}
          onCloseAutoFocus={returnFocus}
        />
      )}

      <ItemSetSelector
        itemSets={itemSets}
        onSelectItemSet={handleItemSetSelect}
        open={isItemSetSelectorOpen}
        onOpenChange={setIsItemSetSelectorOpen}
      />
    </AddImagesContext.Provider>
  );
};

interface ItemManagerProps {
  /** Focus returns here after the "Open the list in this file?" dialog. */
  openFocusRef?: React.RefObject<HTMLButtonElement | null>;
  trigger?: 'button' | 'tile';
}

/**
 * A hint after a menu item: how else to add images that way (owner decision, 2026-10-31).
 * Dropping and pasting need a mouse and a keyboard, so the hints hide on touch screens, as
 * "Paste an image to add it as an item." does (the class tooltip-mouse).
 */
const MenuHint: React.FC<{children: React.ReactNode}> = ({children}) => (
  <DropdownMenuShortcut className="tooltip-mouse pl-4 tracking-normal opacity-100 text-muted-foreground">{children}</DropdownMenuShortcut>
);

/** The Add images menu, opened by the toolbar button or by the Unranked tray's tile. */
const ItemManager: React.FC<ItemManagerProps> = ({openFocusRef, trigger = 'button'}) => {
  const {tiers} = useTierContext();
  const {open, chooseFile, reset} = useAddImages();
  const desktop = useDesktop();
  const showGradientBorder = tiers.every(tier => tier.items.length === 0);
  const manageItemsButton = useRef<HTMLButtonElement>(null);
  const setTriggerRef = (element: HTMLButtonElement | null) => {
    manageItemsButton.current = element;
    if (openFocusRef) openFocusRef.current = element;
  };
  const openFromMenu = (dialog: AddImagesDialog) => open(dialog, manageItemsButton.current);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger === 'tile' ? (
          <Button variant="ghost" ref={setTriggerRef} aria-label="Add images, drop or paste, to Unranked"
                  className={`${TILE_SIZES.square.className} ${COMPACT_TILE_CLASSES.square} p-0 flex-col gap-0.5 whitespace-normal leading-tight text-center rounded-md border border-dashed border-muted-foreground/40 text-[11px] text-muted-foreground hover:text-foreground`}
          >
            <PlusIcon aria-hidden="true" className="h-4 w-4"/>
            <span className="compact:sr-only">Add images</span>
            {' '}
            <span className="tooltip-mouse compact:hidden text-[9px] font-normal leading-tight">drop or paste</span>
          </Button>
        ) : (
          <Button variant="outline" ref={setTriggerRef}
                  className={`gap-2 ${showGradientBorder ? 'glow-effect' : ''}`}
          >
            <ImageIcon className="h-4 w-4"/>
            Add images
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>Add Items</DropdownMenuLabel>
        <DropdownMenuGroup className="mx-2">
          <DropdownMenuItem onSelect={() => openFromMenu('template')}>
            From template
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openFromMenu('device')}>
            From your device{' '}
            <MenuHint>or drop</MenuHint>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openFromMenu('link')}>
            From a link{' '}
            <MenuHint>or paste</MenuHint>
          </DropdownMenuItem>
          {desktop && (
            <DropdownMenuItem onSelect={() => openFromMenu('extract')}>
              Extract items from a picture…
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator/>
        <DropdownMenuItem onSelect={chooseFile}>
          Open a Freeze Frame…{' '}
          <MenuHint>or drop</MenuHint>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={reset}>Reset</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openFromMenu('removeAll')}
                          className="dark:focus:bg-destructive dark:focus:text-primary focus:text-destructive"
        >
          Remove All
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const AddImagesMenuItems: React.FC<{returnFocusTo: () => HTMLElement | null}> = ({returnFocusTo}) => {
  const {open, chooseFile, reset} = useAddImages();
  const openFromMenu = (dialog: AddImagesDialog) => open(dialog, returnFocusTo());
  return (
    <>
      <DropdownMenuItem onSelect={() => openFromMenu('template')}>From template</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openFromMenu('device')}>From your device</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openFromMenu('link')}>From a link</DropdownMenuItem>
      <DropdownMenuSeparator/>
      <DropdownMenuItem onSelect={chooseFile}>Open a Freeze Frame…</DropdownMenuItem>
      <DropdownMenuItem onSelect={reset}>Reset</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => openFromMenu('removeAll')} className="dark:focus:bg-destructive dark:focus:text-primary focus:text-destructive">
        Remove All
      </DropdownMenuItem>
    </>
  );
};

/**
 * An empty list's drop area, in place of the Unranked tray's items (owner decision, 2026-10-31):
 * "Drop or paste images here", with Template, Upload and Link. They open "From template", "From
 * your device" and "From a link". Touch screens cannot drop or paste here, so they read "Add
 * images here" (the classes tooltip-mouse and tooltip-touch).
 */
export const EmptyListDropArea: React.FC = () => {
  const {open} = useAddImages();
  const action = (dialog: AddImagesDialog) => (event: React.MouseEvent<HTMLButtonElement>) => open(dialog, event.currentTarget);
  return (
    <div className="flex flex-col items-center gap-2.5 px-4 py-7 rounded-lg border border-dashed border-muted-foreground/40 text-center">
      <ImageIcon aria-hidden="true" className="h-7 w-7 text-muted-foreground"/>
      <p className="tooltip-mouse text-[15px] font-semibold">Drop or paste images here</p>
      <p className="tooltip-touch text-[15px] font-semibold">Add images here</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" variant="outline" onClick={action('template')}>Template</Button>
        <Button size="sm" variant="outline" onClick={action('device')}>Upload</Button>
        <Button size="sm" variant="outline" onClick={action('link')}>Link</Button>
      </div>
    </div>
  );
};

export default ItemManager;
