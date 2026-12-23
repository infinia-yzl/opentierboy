'use client';

import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {ArrowDownIcon, ArrowUpIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ChevronUpIcon, DotsHorizontalIcon, Pencil2Icon, PlusIcon, ResetIcon, TrashIcon} from '@radix-ui/react-icons';
import {LuEraser, LuUndo2} from 'react-icons/lu';
import {useTierContext} from '@/contexts/TierContext';
import ItemTile from '@/components/ItemTile';
import ShareButton from '@/components/ShareButton';
import {AppearanceMenu} from '@/components/AppearanceMenu';
import {AddImagesMenuItems, EmptyListDropArea} from '@/components/ItemManager';
import {PhoneMagicBorder, bandThickness, useBandScale} from '@/components/PhoneMagicBorder';
import {setRankingOrder, useRankingOrder} from '@/components/useRankingOrder';
import {stepBack, useListSteps} from '@/components/useListSteps';
import {useMagicBorder} from '@/components/useAppearance';
import {useInlineEdit} from '@/components/EditableLabel';
import TierTemplateSelector from '@/components/TierTemplateSelector';
import {ScribbleLayer} from '@/components/ScribbleLayer';
import {INK_DOT_CLASSES} from '@/components/ScribbleControls';
import {removeLastNote, setInkColour, toggleScribble, useScribble} from '@/components/useScribble';
import {canAddTier, canRemoveTier} from '@/lib/dnd/moves';
import {INK_COLOUR_NAMES, INK_COLOURS, type InkColour} from '@/lib/scribble/colours';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {DraggableTierItem, TierDragDrop, useTierItems} from '@/lib/dnd/react';
import {LOOSE_DRAG_ATTRIBUTE} from '@/lib/dnd/activation';
import type {ItemMove, ItemPosition} from '@/lib/dnd/model';
import {rowLabel} from '@/lib/dnd/labels';
import {itemDisplayLabel} from '@/lib/images/listImages';
import {queueOrder} from '@/lib/zen/queue';
import {COLLAPSED_ROW, type PhoneFit, callScale, finishedFit, openRowFit, rankingFit, shownCount} from '@/lib/phone/fit';
import {type SelectionMoves, selectionMoves} from '@/lib/phone/select';
import {skippedLast, withFirst, withSkip} from '@/lib/phone/queue';
import {getTierGradient} from '@/lib/utils';
import {cn} from '@/lib/utils';
import type Item from '@/models/Item';
import type Tier from '@/models/Tier';

const HEADER = 56;
const SIDE_PANEL = 248;

const noDelete = () => undefined;

function useBoxSize<T extends HTMLElement>(): [React.RefObject<T | null>, {width: number; height: number}] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({width: 0, height: 0});
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({width: entry.contentRect.width, height: entry.contentRect.height}));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

function itemName(item: Item): string {
  return itemDisplayLabel(item) || 'Unnamed item';
}

function PhoneTitle({setName}: {setName?: string}) {
  const {title, setTitle} = useTierContext();
  const {isEditing, edit, inputProps} = useInlineEdit(title, setTitle);
  return (
    <div className="flex min-w-0 grow flex-col">
      {setName && <span className="text-[11px] font-bold tracking-[0.08em] text-primary">{setName.toUpperCase()}</span>}
      {isEditing ? (
        <Input {...inputProps} aria-label="Title" placeholder="Enter title" className="h-7 px-1 font-heading text-lg font-black"/>
      ) : (
        <h1 className="min-w-0 truncate font-heading text-xl font-black leading-tight">
          <button type="button" onClick={edit} className="max-w-full truncate text-left" aria-label={title ? `Edit title, ${title}` : 'Add a title'}>
            {title || <span className="text-muted-foreground">Add a title</span>}
          </button>
        </h1>
      )}
    </div>
  );
}

function PhoneMenu({onEditRows}: {onEditRows: () => void}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const {order} = useRankingOrder();
  const {tiers} = useTierContext();
  const trayIds = tiers.at(-1)?.items.map(item => item.id) ?? [];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} variant="ghost" size="icon" aria-label="More" className="size-11 shrink-0">
          <DotsHorizontalIcon aria-hidden="true" className="h-5 w-5"/>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Add images</DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent>
              <AddImagesMenuItems returnFocusTo={() => trigger.current}/>
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>
        <DropdownMenuItem onSelect={onEditRows}>Edit rows</DropdownMenuItem>
        <AppearanceMenu variant="submenu"/>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Ranking order</DropdownMenuSubTrigger>
          <DropdownMenuPortal>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup value={order === 'shuffle' ? 'shuffle' : 'order'} onValueChange={value => setRankingOrder(value === 'shuffle' ? 'shuffle' : 'order', trayIds)}>
                <DropdownMenuRadioItem value="order">In order</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="shuffle">Shuffle</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuPortal>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const PEN_ON_CLASSES: Readonly<Record<InkColour, string>> = Object.freeze({
  red: 'border-scribble-red text-scribble-red bg-scribble-red/10',
  blue: 'border-scribble-blue text-scribble-blue bg-scribble-blue/10',
  contrast: 'border-scribble-contrast text-scribble-contrast bg-scribble-contrast/10',
});

function PenButton() {
  const {on, colour} = useScribble();
  return (
    <Button variant="outline" size="icon" aria-label="Pen" aria-pressed={on} onClick={toggleScribble} className={cn('size-10 shrink-0', on && PEN_ON_CLASSES[colour])}>
      <Pencil2Icon aria-hidden="true" className="h-4 w-4"/>
    </Button>
  );
}

function PenControls() {
  const {colour, notes} = useScribble();
  return (
    <div role="group" aria-label="Pen" className="flex h-[52px] shrink-0 items-center gap-2.5 bg-muted/60 px-3">
      <div role="radiogroup" aria-label="Ink colour" className="flex items-center gap-2.5">
        {INK_COLOURS.map(ink => (
          <button
            key={ink}
            type="button"
            role="radio"
            aria-checked={colour === ink}
            aria-label={INK_COLOUR_NAMES[ink]}
            onClick={() => setInkColour(ink)}
            className={cn('size-7 rounded-full border border-foreground/30', INK_DOT_CLASSES[ink], colour === ink && 'ring-2 ring-ring ring-offset-2 ring-offset-background')}
          />
        ))}
      </div>
      <span className="grow"/>
      <Button variant="outline" size="icon" aria-label="Remove last note" title="Remove last note" disabled={notes.length === 0} onClick={removeLastNote} className="relative size-11 shrink-0">
        <LuEraser aria-hidden="true" className="absolute bottom-2 left-2 h-5 w-5"/>
        <span aria-hidden="true" className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-background">
          <LuUndo2 className="h-3.5 w-3.5" strokeWidth={3}/>
        </span>
      </Button>
    </div>
  );
}

function OrderMenu() {
  const {order} = useRankingOrder();
  const {tiers} = useTierContext();
  const trayIds = tiers.at(-1)?.items.map(item => item.id) ?? [];
  const shuffle = order === 'shuffle';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-1 bg-background px-2.5" aria-label={`Ranking order, ${shuffle ? 'Shuffle' : 'In order'}`}>
          {shuffle ? 'Shuffle' : 'In order'}
          <ChevronDownIcon aria-hidden="true" className="h-3 w-3"/>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={shuffle ? 'shuffle' : 'order'} onValueChange={value => setRankingOrder(value === 'shuffle' ? 'shuffle' : 'order', trayIds)}>
          <DropdownMenuRadioItem value="order">In order</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="shuffle">Shuffle</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DragTile({item, tierId, index, label, selected, outlineInside, onSelect}: {
  item: Item;
  tierId: string;
  index: number;
  label: string;
  selected?: boolean;
  outlineInside?: boolean;
  onSelect?: () => void;
}) {
  return (
    <DraggableTierItem itemId={item.id} tierId={tierId} index={index}>
      {({ref, isDragging, roleDescription}) => (
        <div
          ref={ref}
          data-scribble-item={item.id}
          aria-label={label}
          aria-roledescription={roleDescription}
          onClick={onSelect ? (event) => { event.stopPropagation(); onSelect(); } : undefined}
          className={cn('select-none touch-none [-webkit-touch-callout:none]', isDragging && 'shadow-md ring-2 ring-ring', selected && 'relative z-[1]', selected && (outlineInside ? "after:pointer-events-none after:absolute after:inset-0 after:z-10 after:ring-[3px] after:ring-inset after:ring-ring after:content-['']" : 'ring-[3px] ring-ring ring-offset-2 ring-offset-background'))}
        >
          <ItemTile {...item} onDelete={noDelete} showLabel={false}/>
        </div>
      )}
    </DraggableTierItem>
  );
}

type RowMode = 'normal' | 'open' | 'collapsed';

function PhoneRow({tier, index, count, fit, hero, ranking, mode, selected, onPlace, onSelect, onOpen, onClose, onClearSelection}: {
  tier: Tier;
  index: number;
  count: number;
  fit: PhoneFit & {scroll?: boolean};
  hero: Item | undefined;
  ranking: boolean;
  mode: RowMode;
  selected: string | null;
  onPlace: (row: number) => void;
  onSelect: (itemId: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onClearSelection: () => void;
}) {
  const {ref, isDropTarget} = useTierItems({tierId: tier.id});
  const name = rowLabel(tier.name, index);
  const open = mode === 'open';
  const collapsed = mode === 'collapsed';
  const shown = open ? tier.items.length : shownCount(tier.items.length, fit);
  const hidden = collapsed ? 0 : tier.items.length - shown;
  const first = ranking && !open ? tier.items.length - shown : 0;
  const tiles = collapsed ? [] : tier.items.slice(first, first + shown);
  const style = {backgroundImage: getTierGradient(index, count) || undefined, '--phone-tile': `${fit.size}px`} as React.CSSProperties;
  const itemCount = `${tier.items.length} ${tier.items.length === 1 ? 'item' : 'items'}`;
  const controlTile = 'flex size-(--phone-tile) shrink-0 items-center justify-center bg-black/30 font-bold text-white';
  const body = (
    <>
      <span aria-hidden="true" className={cn('pointer-events-none relative flex w-[52px] shrink-0 items-center justify-center font-heading font-black', collapsed ? 'text-lg' : name.length <= 2 ? 'text-[28px]' : 'text-sm break-words text-center')}>
        {tier.name.trim() ? tier.name : <span className="opacity-50">{name}</span>}
      </span>
      {collapsed ? (
        <span className="pointer-events-none relative flex min-w-0 grow items-center text-[13px] font-semibold opacity-80">{itemCount}</span>
      ) : (
        <span
          data-strip-tiles=""
          data-scribble-area=""
          style={{minHeight: fit.size, maxHeight: open && fit.scroll ? fit.height - 1 : undefined}}
          className={cn('pointer-events-none relative flex min-w-0 grow content-center items-center gap-0.5 py-1.5 *:pointer-events-auto', ranking && !open ? 'flex-nowrap' : 'flex-wrap', open && fit.scroll ? 'content-start overflow-y-auto overscroll-contain pointer-events-auto' : '[clip-path:inset(0_-5px)]')}
        >
          {tiles.map((item, place) => (
            <DragTile key={item.id} item={item} tierId={tier.id} index={first + place} label={itemName(item)} selected={selected === item.id} outlineInside={open && fit.scroll} onSelect={() => onSelect(item.id)}/>
          ))}
          {hidden > 0 && (
            <button type="button" onClick={(event) => { event.stopPropagation(); onOpen(); }} aria-expanded={false} aria-label={`+${hidden} more, show every item in ${name}`} className={controlTile} style={{fontSize: fit.size < 44 ? 12 : 15}}>
              +{hidden}
            </button>
          )}
          {open && (
            <button type="button" onClick={(event) => { event.stopPropagation(); onClose(); }} aria-expanded={true} aria-label={`Show less of ${name}`} className={controlTile}>
              <ChevronUpIcon aria-hidden="true" className="h-5 w-5"/>
            </button>
          )}
        </span>
      )}
    </>
  );
  const className = cn('relative flex w-full shrink-0 items-stretch border-b border-black/10 text-left text-[#0c1143] dark:border-white/10 dark:text-white', isDropTarget && 'ring-[3px] ring-inset ring-ring');
  const rowStyle = {...style, minHeight: collapsed ? COLLAPSED_ROW - 1 : fit.size <= 40 ? 45 : 65};
  const placing = ranking && hero !== undefined && selected === null;
  const onClick = placing ? () => onPlace(index) : selected === null ? undefined : onClearSelection;
  return (
    <div ref={ref} role="group" data-tier-row="" aria-label={`${name}, ${itemCount}`} onClick={onClick} className={className} style={rowStyle}>
      {placing ? (
        <button type="button" aria-label={`Place ${itemName(hero)} in ${name}`} className="absolute inset-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring"/>
      ) : null}
      {body}
    </div>
  );
}

function UpNext({hero, unranked, heroIndex}: {hero: Item; unranked: Tier; heroIndex: number}) {
  return (
    <section aria-label="Up next" className="phone-up-next flex min-h-0 grow flex-col bg-muted/60">
      <div className="flex h-full min-h-0 flex-col gap-3 px-4 py-2">
        <div className="phone-up-next-head flex items-center gap-2 pt-2">
          <span className="grow text-[13px] font-semibold text-muted-foreground">Up next</span>
          <OrderMenu/>
        </div>
        <div className="phone-up-next-body flex min-h-0 grow flex-col items-center justify-center gap-2.5">
          <div className="shrink-0 -rotate-2 shadow-[0_0_0_4px_var(--color-ring),0_14px_28px_-8px_rgba(0,0,0,0.5)]">
            <DragTile item={hero} tierId={unranked.id} index={heroIndex} label={`${itemName(hero)}, drag to a row`}/>
          </div>
          <div className="phone-up-next-text flex flex-col items-center gap-1">
            <span className="phone-up-next-tight text-xs font-semibold text-muted-foreground">Up next · drag or tap a row</span>
            <span className="phone-up-next-name max-w-full truncate font-heading text-[28px] font-black leading-tight">{itemName(hero)}</span>
            <span className="phone-up-next-roomy text-[13px] text-muted-foreground">Drag it to a row, or tap a row</span>
          </div>
          <span className="phone-up-next-order-tight shrink-0"><OrderMenu/></span>
        </div>
      </div>
    </section>
  );
}

function UndoButton() {
  const steps = useListSteps();
  const off = steps.step <= 1;
  return (
    <Button variant="outline" size="icon" aria-label="Undo" aria-disabled={off || undefined} onClick={() => { if (!off) stepBack(); }} className={cn('size-11 shrink-0', off && 'text-muted-foreground/60')}>
      <ResetIcon aria-hidden="true" className="h-4 w-4"/>
    </Button>
  );
}

function EditRowName({tier, index}: {tier: Tier; index: number}) {
  const {renameTier} = useTierContext();
  const [draft, setDraft] = useState<string | null>(null);
  const label = rowLabel(tier.name, index);
  const save = () => {
    if (draft !== null && draft !== tier.name) renameTier(index, draft);
    setDraft(null);
  };
  return (
    <Input
      aria-label={`Name of ${label}`}
      placeholder={label}
      value={draft ?? tier.name}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
      className="h-10 w-0 grow border-black/25 bg-white/75 font-heading text-lg font-black text-[#0c1143]"
    />
  );
}

function EditRows({tiers}: {tiers: readonly Tier[]}) {
  const {moveRow, removeTier, addTier} = useTierContext();
  const ranked = tiers.slice(0, -1);
  const rowButton = 'size-10 shrink-0 bg-white/55 text-[#0c1143] hover:bg-white/75';
  return (
    <div className="min-h-0 grow overflow-y-auto overscroll-contain px-3 pb-6">
      <p className="mx-1 mb-2 text-[13px] text-muted-foreground">Rename, move or remove a row. A removed row&apos;s items go to Unranked.</p>
      <ul className="flex flex-col gap-2">
        {ranked.map((tier, index) => {
          const label = rowLabel(tier.name, index);
          return (
            <li key={tier.id} aria-label={label} className="flex h-14 items-center gap-1.5 rounded-[10px] pl-2 pr-1.5" style={{backgroundImage: getTierGradient(index, tiers.length) || undefined}}>
              <EditRowName tier={tier} index={index}/>
              <Button variant="ghost" size="icon" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => moveRow(index, index - 1)} className={rowButton}>
                <ArrowUpIcon aria-hidden="true" className="h-4 w-4"/>
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Move ${label} down`} disabled={index === ranked.length - 1} onClick={() => moveRow(index, index + 1)} className={rowButton}>
                <ArrowDownIcon aria-hidden="true" className="h-4 w-4"/>
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Remove ${label}`} disabled={!canRemoveTier(tiers, index)} onClick={() => removeTier(tier.id)} className={cn(rowButton, 'text-red-700')}>
                <TrashIcon aria-hidden="true" className="h-4 w-4"/>
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button variant="outline" className="h-11 flex-1 gap-1.5 border-dashed" onClick={() => addTier()} disabled={!canAddTier(tiers)}>
          <PlusIcon aria-hidden="true" className="h-4 w-4"/>
          Add row
        </Button>
        <TierTemplateSelector label="Row template"/>
      </div>
    </div>
  );
}

function EditRowsSheet({open, onOpenChange, tiers}: {open: boolean; onOpenChange: (open: boolean) => void; tiers: readonly Tier[]}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40"/>
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-2xl bg-background text-foreground shadow-xl" data-phone-editor="">
          <div className="flex items-center gap-2 px-4 pb-2 pt-3">
            <DialogPrimitive.Title className="min-w-0 grow truncate font-heading text-lg font-black">Edit rows</DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button className="h-9 shrink-0">Done</Button>
            </DialogPrimitive.Close>
          </div>
          <DialogPrimitive.Description className="sr-only">Rename, move, remove or add rows.</DialogPrimitive.Description>
          <EditRows tiers={tiers}/>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function useElementRect(element: Element | null, key: unknown): DOMRect | null {
  const [measured, setMeasured] = useState<{element: Element; rect: DOMRect} | null>(null);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => setMeasured({element, rect: element.getBoundingClientRect()});
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [element, key]);
  return measured !== null && measured.element === element ? measured.rect : null;
}

const POPOVER_EDGE = 8;

function MoreActions({name, onDelete, className}: {name: string; onDelete: () => void; className: string}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`More actions for ${name}`} className={className}>
          <DotsHorizontalIcon aria-hidden="true" className="h-5 w-5"/>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="z-[60]">
        <DropdownMenuItem onSelect={onDelete} className="gap-2 text-destructive focus:text-destructive">
          <TrashIcon aria-hidden="true" className="h-4 w-4"/>
          Delete {name}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SelectionPopover({item, place, moves, onMove, onDelete, onDone, tiers}: {
  item: Item;
  place: string;
  moves: SelectionMoves;
  onMove: (to: ItemPosition) => void;
  onDelete: () => void;
  onDone: () => void;
  tiers: readonly Tier[];
}) {
  const tile = typeof document === 'undefined' ? null : document.querySelector(`[data-phone-editor] [data-scribble-item="${CSS.escape(item.id)}"]`);
  const tileRect = useElementRect(tile, tiers);
  const own = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const shown = tileRect !== null;
  useLayoutEffect(() => { setWidth(own.current?.offsetWidth ?? 0); }, [item.id, shown]);
  if (!tileRect) return null;
  const centre = tileRect.left + tileRect.width / 2;
  const left = Math.min(Math.max(POPOVER_EDGE, centre - width / 2), window.innerWidth - POPOVER_EDGE - width);
  const name = itemName(item);
  const button = 'size-11 shrink-0 rounded-lg';
  const move = (to: ItemPosition | null, label: string, icon: React.ReactNode) => (
    <Button variant="ghost" size="icon" aria-label={label} disabled={to === null} onClick={() => { if (to) onMove(to); }} className={button}>{icon}</Button>
  );
  return (
    <div ref={own} role="toolbar" aria-label={`${name}, ${place}`} className="fixed z-[46] flex items-center gap-0.5 rounded-xl bg-background p-1 shadow-[0_0_0_1px_var(--color-border),0_12px_28px_-8px_rgba(0,0,0,0.45)]" style={{left, top: tileRect.bottom + 10}}>
      <span aria-hidden="true" className="absolute -top-[7px] size-3.5 rotate-45 bg-background shadow-[-1px_-1px_0_0_var(--color-border)]" style={{left: centre - left - 7}}/>
      <MoreActions name={name} onDelete={onDelete} className={button}/>
      <span aria-hidden="true" className="mx-0.5 h-7 w-px bg-border"/>
      {move(moves.left, `Move ${name} left`, <ChevronLeftIcon aria-hidden="true" className="h-5 w-5"/>)}
      {move(moves.right, `Move ${name} right`, <ChevronRightIcon aria-hidden="true" className="h-5 w-5"/>)}
      {move(moves.up, `Move ${name} to the row above`, <ChevronUpIcon aria-hidden="true" className="h-5 w-5"/>)}
      {move(moves.down, `Move ${name} to the row below`, <ChevronDownIcon aria-hidden="true" className="h-5 w-5"/>)}
      <span aria-hidden="true" className="mx-0.5 h-7 w-px bg-border"/>
      <Button size="icon" aria-label="Done" onClick={onDone} className={button}>
        <CheckIcon aria-hidden="true" className="h-5 w-5"/>
      </Button>
    </div>
  );
}

function SelectionScrim({rect, name, onDone}: {rect: DOMRect; name: string; onDone: () => void}) {
  return (
    <div role="group" aria-label={`${name} is selected`} className="fixed z-[45] flex flex-col items-center justify-center gap-3 bg-background/80 px-8 text-center text-[15px] leading-snug" style={{left: rect.left, top: rect.top, width: rect.width, height: rect.height}}>
      <span><strong>{name}</strong> is selected.</span>
      <Button variant="outline" className="h-11 gap-2 px-4" onClick={onDone}>
        <CheckIcon aria-hidden="true" className="h-4 w-4"/>
        Done
      </Button>
    </div>
  );
}

export function PhoneEditor({layout, setName, notices}: {layout: 'upright' | 'sideways'; setName?: string; notices?: React.ReactNode}) {
  const {tiers, title, moveItem} = useTierContext();
  const sideways = layout === 'sideways';
  const scale = useBandScale();
  const [magicBorder] = useMagicBorder();
  const band = magicBorder === 'off' ? 0 : bandThickness(scale);
  const {order, shuffled} = useRankingOrder();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [first, setFirst] = useState<string | null>(null);
  const [editRowsOpen, setEditRowsOpen] = useState(false);
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [stageRef, stage] = useBoxSize<HTMLDivElement>();
  const {on: penOn} = useScribble();

  const handleItemMove = (move: ItemMove) => moveItem(move.from, move.to);
  const ids = new Set(tiers.flatMap(tier => tier.items.map(item => item.id)));
  const selected = selectedId !== null && ids.has(selectedId) ? selectedId : null;
  const openRow = openRowId !== null && tiers.slice(0, -1).some(tier => tier.id === openRowId) ? openRowId : null;

  useEffect(() => {
    if (selected === null) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setSelectedId(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [selected]);

  return (
    <div data-phone-editor="" data-phone-layout={layout} {...{[LOOSE_DRAG_ATTRIBUTE]: ''}} className="fixed inset-0 z-40 flex flex-col bg-background text-foreground">
      <header className={cn('flex shrink-0 items-center gap-1.5 border-b pl-4 pr-1', sideways ? 'h-11' : 'h-14')} style={{height: sideways ? 44 : HEADER}}>
        <PhoneTitle setName={setName}/>
        <PenButton/>
        <PhoneHeaderShare title={title} tiers={tiers} stage={stage} sideways={sideways} band={band} openRow={openRow}/>
        <PhoneMenu onEditRows={() => setEditRowsOpen(true)}/>
      </header>
      {penOn && <PenControls/>}
      <div className="max-h-[45dvh] shrink-0 overflow-y-auto overscroll-contain px-3 empty:hidden">{notices}</div>
      <TierDragDrop tiers={tiers} onItemMove={handleItemMove} onRowMove={noDelete} onRowItemsMove={noDelete} itemLabel={itemDisplayLabel}>
        {(shownTiers) => (
          <PhoneBody
            tiers={shownTiers}
            stageRef={stageRef}
            stage={stage}
            sideways={sideways}
            band={band}
            scale={scale}
            order={order}
            shuffled={shuffled}
            skipped={skipped}
            first={first}
            onSkip={(id) => {
              setSkipped(current => withSkip(current, id));
              if (first === id) setFirst(null);
            }}
            onRankNext={(id) => {
              setSkipped(current => current.filter(other => other !== id));
              setFirst(id);
            }}
            title={title}
            openRow={openRow}
            onOpenRow={(id) => { setOpenRowId(id); }}
            selected={selected}
            onSelect={(id) => setSelectedId(current => current === id ? null : id)}
            queueOpen={queueOpen}
            onQueueOpen={setQueueOpen}
          />
        )}
      </TierDragDrop>
      <EditRowsSheet open={editRowsOpen} onOpenChange={setEditRowsOpen} tiers={tiers}/>
    </div>
  );
}

const OPEN_ROW_LEAVES_UP_NEXT = 120;

function fitOf(tiers: readonly Tier[], stage: {width: number; height: number}, sideways: boolean, band: number, openRow: string | null = null): PhoneFit & {spare: number; scroll?: boolean} {
  const ranked = tiers.slice(0, -1);
  const counts = ranked.map(tier => tier.items.length);
  const done = (tiers.at(-1)?.items.length ?? 0) === 0 && counts.some(count => count > 0);
  const width = sideways ? Math.max(0, stage.width - SIDE_PANEL - 2 * band) : stage.width;
  const room = sideways ? stage.height : Math.max(0, stage.height - 2 * band);
  const open = ranked.find(tier => tier.id === openRow);
  if (open) {
    const leaves = done || sideways ? 0 : OPEN_ROW_LEAVES_UP_NEXT;
    const openRoom = Math.max(0, room - (ranked.length - 1) * COLLAPSED_ROW - leaves);
    const fit = openRowFit(open.items.length, width, openRoom);
    return {...fit, spare: 0};
  }
  const fit = done ? finishedFit(counts, width, room) : rankingFit(counts, width);
  return {...fit, spare: room - fit.height};
}

function PhoneHeaderShare({title, tiers, stage, sideways, band, openRow}: {title: string; tiers: readonly Tier[]; stage: {width: number; height: number}; sideways: boolean; band: number; openRow: string | null}) {
  const fit = fitOf(tiers, stage, sideways, band, openRow);
  const done = (tiers.at(-1)?.items.length ?? 0) === 0 && tiers.some(tier => tier.items.length > 0);
  if (done && openRow === null && (fit.call || sideways)) return null;
  return <div className="shrink-0"><ShareButton title={title}/></div>;
}

function QueueSelectionBar({item, onRankNext, onDelete, onDone}: {item: Item; onRankNext: () => void; onDelete: () => void; onDone: () => void}) {
  const name = itemName(item);
  return (
    <div role="toolbar" aria-label={`${name}, in Up next`} className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <span className="grow"><strong className="text-foreground">{name}</strong> · in Up next</span>
      </div>
      <div className="flex items-center gap-1.5">
        <MoreActions name={name} onDelete={onDelete} className="size-11 rounded-md border"/>
        <Button variant="outline" className="h-11 px-3.5" onClick={onRankNext}>Rank it next</Button>
        <span className="grow"/>
        <Button size="icon" aria-label="Done" onClick={onDone} className="size-11">
          <CheckIcon aria-hidden="true" className="h-4 w-4"/>
        </Button>
      </div>
    </div>
  );
}

function PhoneBody({tiers, stageRef, stage, sideways, band, scale, order, shuffled, skipped, first, onSkip, onRankNext, title, openRow, onOpenRow, selected, onSelect, queueOpen, onQueueOpen}: {
  tiers: Tier[];
  stageRef: React.RefObject<HTMLDivElement | null>;
  stage: {width: number; height: number};
  sideways: boolean;
  band: number;
  scale: ReturnType<typeof useBandScale>;
  order: string;
  shuffled: readonly string[];
  skipped: readonly string[];
  first: string | null;
  onSkip: (id: string) => void;
  onRankNext: (id: string) => void;
  title: string;
  openRow: string | null;
  onOpenRow: (id: string | null) => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  queueOpen: boolean;
  onQueueOpen: (open: boolean) => void;
}) {
  const {moveItem, deleteItem} = useTierContext();
  const ranked = tiers.slice(0, -1);
  const unranked = tiers[tiers.length - 1];
  const total = tiers.reduce((sum, tier) => sum + tier.items.length, 0);
  const queue = useMemo(() => skippedLast(withFirst(queueOrder(unranked.items.map(item => item.id), order === 'shuffle' ? 'shuffle' : 'order', shuffled), first), skipped), [unranked, order, shuffled, skipped, first]);
  const byId = new Map(unranked.items.map((item, index) => [item.id, {item, index}]));
  const heroEntry = queue.length > 0 ? byId.get(queue[0]) : undefined;
  const hero = heroEntry?.item;
  const rest = queue.slice(1).flatMap(id => byId.get(id) ?? []);
  const empty = total === 0;
  const done = !empty && unranked.items.length === 0;
  const fit = fitOf(tiers, stage, sideways, band, openRow);
  const call = done && openRow === null && (fit.call || sideways);
  const roomy = callScale(fit.spare);
  const queueShown = sideways ? 2 : 3;
  const showQueue = queueOpen && hero !== undefined;
  const moves = selected === null ? null : selectionMoves(ranked, selected);
  const selectedInQueue = selected !== null && moves === null ? byId.get(selected)?.item : undefined;
  const selectedItem = moves ? ranked[moves.row].items[moves.from.index] : undefined;
  const rowsBox = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [rowsElement, setRowsElement] = useState<HTMLDivElement | null>(null);
  const [panelElement, setPanelElement] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    setRowsElement(rowsBox.current);
    setPanelElement(panel.current);
  }, [sideways]);
  const rowsRect = useElementRect(moves && !sideways ? rowsElement : null, tiers);
  const panelRect = useElementRect(moves && sideways ? panelElement : null, tiers);

  useLayoutEffect(() => {
    if (!moves || openRow === ranked[moves.row].id) return;
    const tile = document.querySelector(`[data-phone-editor] [data-scribble-item="${CSS.escape(selected ?? '')}"]`);
    if (!tile) onOpenRow(ranked[moves.row].id);
  });

  const place = (row: number) => {
    if (!heroEntry) return;
    moveItem({tierId: unranked.id, index: heroEntry.index}, {tierId: ranked[row].id, index: ranked[row].items.length});
  };
  const clearSelection = () => onSelect(null);
  const deleteSelected = () => {
    if (selected === null) return;
    deleteItem(selected);
    onSelect(null);
  };

  const rows = (
    <div ref={rowsBox} className={cn('flex shrink-0 flex-col', sideways && 'min-w-0 grow')}>
      <PhoneMagicBorder sideways={sideways} scale={scale} className={cn('flex shrink-0 flex-col', sideways && 'min-w-0 grow')}>
        <div role="group" aria-label="Rows" className="flex flex-col overflow-hidden">
          {ranked.map((tier, index) => (
            <PhoneRow
              key={tier.id}
              tier={tier}
              index={index}
              count={tiers.length}
              fit={fit}
              hero={hero}
              ranking={!done}
              mode={openRow === null ? 'normal' : openRow === tier.id ? 'open' : 'collapsed'}
              selected={moves ? selected : null}
              onPlace={place}
              onSelect={(id) => { onQueueOpen(false); onSelect(id); }}
              onOpen={() => { onSelect(null); onOpenRow(tier.id); }}
              onClose={() => onOpenRow(null)}
              onClearSelection={clearSelection}
            />
          ))}
        </div>
      </PhoneMagicBorder>
    </div>
  );

  const middle = empty ? (
    <section aria-label="Add images" className="flex min-h-0 grow items-center justify-center bg-muted/60 p-4">
      <EmptyListDropArea/>
    </section>
  ) : showQueue ? null : hero && heroEntry ? (
    <UpNext hero={hero} unranked={unranked} heroIndex={heroEntry.index}/>
  ) : call ? (
    <section aria-label="Ranked" className="flex min-h-0 grow flex-col items-center justify-center bg-muted/60 px-4 text-center" style={{gap: 8 + roomy * 12, paddingBlock: 12 + roomy * 16}}>
      <span className="font-semibold text-muted-foreground" style={{fontSize: 14 + roomy * 2}}>All {total} ranked</span>
      <ShareButton title={title} variant="call"/>
    </section>
  ) : <div className="grow"/>;

  const queueRow = hero ? (
    <div className="flex items-center gap-2">
      <div role="group" aria-label={`Next in line, ${queue.length} left`} className="flex h-12 min-w-0 grow items-center gap-0.5 overflow-hidden [--phone-tile:44px]">
        {rest.slice(0, rest.length > queueShown + 1 ? queueShown - 1 : queueShown + 1).map(({item, index}) => (
          <span key={item.id} className="shrink-0">
            <DragTile item={item} tierId={unranked.id} index={index} label={`${itemName(item)}, drag to a row`}/>
          </span>
        ))}
        {rest.length > queueShown + 1 && (
          <button type="button" onClick={() => onQueueOpen(true)} aria-expanded={false} aria-label={`+${rest.length - (queueShown - 1)} more, show all of Up next`} className="flex size-11 shrink-0 items-center justify-center border text-sm font-bold">+{rest.length - (queueShown - 1)}</button>
        )}
      </div>
      <Button variant="outline" className="h-11 shrink-0 px-3.5" onClick={() => onSkip(hero.id)} disabled={queue.length < 2}>Skip</Button>
      <UndoButton/>
    </div>
  ) : (
    <div className="flex h-12 items-center gap-2 pl-1">
      <span className="grow text-sm font-semibold">{done ? `All ${total} ranked` : `${total} ${total === 1 ? 'item' : 'items'}`}</span>
      <UndoButton/>
    </div>
  );

  const queuePanel = showQueue ? (
    <div className="flex min-h-0 grow flex-col gap-2">
      {selectedInQueue ? (
        <QueueSelectionBar
          item={selectedInQueue}
          onRankNext={() => { onRankNext(selectedInQueue.id); onSelect(null); onQueueOpen(false); }}
          onDelete={deleteSelected}
          onDone={clearSelection}
        />
      ) : (
        <>
          <div className="flex items-center gap-2">
            <span className="grow text-sm font-semibold">Up next <span className="font-normal text-muted-foreground">· {queue.length}</span></span>
            <OrderMenu/>
          </div>
          <p className="text-[13px] text-muted-foreground">Drag an item to a row, or tap it to pick what to do.</p>
        </>
      )}
      <div role="group" aria-label={`Up next, ${queue.length} items`} className="-m-[5px] flex min-h-0 flex-wrap content-start gap-0.5 overflow-y-auto overscroll-contain p-[5px] [--phone-tile:52px]">
        {queue.flatMap(id => byId.get(id) ?? []).map(({item, index}) => (
          <DragTile key={item.id} item={item} tierId={unranked.id} index={index} label={`${itemName(item)}, drag to a row`} selected={selected === item.id} onSelect={() => onSelect(item.id)}/>
        ))}
      </div>
    </div>
  ) : null;

  const drawerBody = queuePanel ?? queueRow;

  const drawer = (
    <section aria-label={hero ? 'Next in line' : 'Every item'} className={cn('flex flex-col gap-1 bg-background px-3 pb-2.5 pt-1.5', sideways ? '' : 'rounded-t-[14px] border-t shadow-[0_-6px_16px_-10px_rgba(0,0,0,0.35)]', showQueue ? 'min-h-0 grow' : 'shrink-0')}>
      {!sideways && hero && (
        <button type="button" onClick={() => { onSelect(null); onQueueOpen(!queueOpen); }} aria-expanded={queueOpen} aria-label={queueOpen ? 'Show less of Up next' : 'Show all of Up next'} className="flex h-4 w-16 self-center items-center justify-center">
          <span aria-hidden="true" className="h-1 w-9 rounded-full bg-border"/>
        </button>
      )}
      {sideways && hero && showQueue && (
        <Button variant="ghost" className="h-9 self-start px-2 text-[13px]" onClick={() => onQueueOpen(false)} aria-expanded={true}>Show less of Up next</Button>
      )}
      {drawerBody}
    </section>
  );

  const popover = moves && selectedItem ? (
    <>
      {(sideways ? panelRect : rowsRect) && (
        <SelectionScrim
          rect={sideways ? panelRect as DOMRect : new DOMRect(0, (rowsRect as DOMRect).bottom, window.innerWidth, window.innerHeight - (rowsRect as DOMRect).bottom)}
          name={itemName(selectedItem)}
          onDone={clearSelection}
        />
      )}
      <SelectionPopover
        item={selectedItem}
        place={`in ${rowLabel(ranked[moves.row].name, moves.row)}, ${moves.from.index + 1} of ${ranked[moves.row].items.length}`}
        moves={moves}
        tiers={tiers}
        onMove={(to) => moveItem(moves.from, to)}
        onDelete={deleteSelected}
        onDone={clearSelection}
      />
    </>
  ) : null;

  if (sideways) {
    return (
      <div ref={stageRef} className="relative flex min-h-0 grow">
        <ScribbleLayer/>
        {rows}
        <div ref={panel} className="flex shrink-0 flex-col rounded-tl-[14px] bg-muted/60 shadow-[-6px_0_16px_-10px_rgba(0,0,0,0.35)]" style={{width: SIDE_PANEL}}>
          {middle}
          {drawer}
        </div>
        {popover}
      </div>
    );
  }
  return (
    <>
      <div ref={stageRef} className={cn('relative flex min-h-0 flex-col', showQueue ? 'shrink-0' : 'grow')}>
        {rows}
        {middle}
        <ScribbleLayer/>
      </div>
      {drawer}
      {popover}
    </>
  );
}
