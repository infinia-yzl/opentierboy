'use client';

import React, {useLayoutEffect, useMemo, useRef, useState} from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {ArrowDownIcon, ArrowUpIcon, ChevronDownIcon, Cross2Icon, DotsHorizontalIcon, Pencil2Icon, PlusIcon, ResetIcon, TrashIcon} from '@radix-ui/react-icons';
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
import {findItemToDelete} from '@/lib/tierList';
import {canAddTier, canRemoveTier} from '@/lib/dnd/moves';
import {INK_COLOUR_NAMES, INK_COLOURS, type InkColour} from '@/lib/scribble/colours';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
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
import type {ItemMove} from '@/lib/dnd/model';
import {rowLabel} from '@/lib/dnd/labels';
import {itemDisplayLabel} from '@/lib/images/listImages';
import {queueOrder} from '@/lib/zen/queue';
import {type PhoneFit, callScale, finishedFit, rankingFit, shownCount} from '@/lib/phone/fit';
import {skippedLast, withSkip} from '@/lib/phone/queue';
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

function PhoneMenu() {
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

function DragTile({item, tierId, index, label}: {item: Item; tierId: string; index: number; label: string}) {
  return (
    <DraggableTierItem itemId={item.id} tierId={tierId} index={index}>
      {({ref, isDragging, roleDescription}) => (
        <div
          ref={ref}
          data-scribble-item={item.id}
          aria-label={label}
          aria-roledescription={roleDescription}
          className={cn('select-none touch-none [-webkit-touch-callout:none]', isDragging && 'shadow-md ring-2 ring-ring')}
        >
          <ItemTile {...item} onDelete={noDelete} showLabel={false}/>
        </div>
      )}
    </DraggableTierItem>
  );
}

function PhoneRow({tier, index, count, fit, hero, ranking, onPlace}: {
  tier: Tier;
  index: number;
  count: number;
  fit: PhoneFit;
  hero: Item | undefined;
  ranking: boolean;
  onPlace: (row: number) => void;
}) {
  const {ref, isDropTarget} = useTierItems({tierId: tier.id});
  const name = rowLabel(tier.name, index);
  const shown = shownCount(tier.items.length, fit);
  const hidden = tier.items.length - shown;
  const first = ranking ? tier.items.length - shown : 0;
  const tiles = tier.items.slice(first, first + shown);
  const style = {backgroundImage: getTierGradient(index, count) || undefined, '--phone-tile': `${fit.size}px`} as React.CSSProperties;
  const body = (
    <>
      <span aria-hidden="true" className={cn('pointer-events-none relative flex w-[52px] shrink-0 items-center justify-center font-heading font-black', name.length <= 2 ? 'text-[28px]' : 'text-sm break-words text-center')}>
        {tier.name.trim() ? tier.name : <span className="opacity-50">{name}</span>}
      </span>
      <span data-strip-tiles="" data-scribble-area="" style={{minHeight: fit.size}} className={cn('pointer-events-none relative flex min-w-0 grow content-center items-center gap-0.5 overflow-hidden py-1.5 *:pointer-events-auto', ranking ? 'flex-nowrap' : 'flex-wrap')}>
        {tiles.map((item, place) => <DragTile key={item.id} item={item} tierId={tier.id} index={first + place} label={itemName(item)}/>)}
        {hidden > 0 && (
          <span aria-hidden="true" className="flex size-(--phone-tile) shrink-0 items-center justify-center bg-black/30 font-bold text-white" style={{fontSize: fit.size < 44 ? 12 : 15}}>
            +{hidden}
          </span>
        )}
      </span>
    </>
  );
  const className = cn('relative flex w-full shrink-0 items-stretch border-b border-black/10 text-left text-[#0c1143] dark:border-white/10 dark:text-white', isDropTarget && 'ring-[3px] ring-inset ring-ring');
  const rowStyle = {...style, minHeight: fit.size <= 40 ? 45 : 65};
  if (ranking && hero) {
    return (
      <div ref={ref} data-tier-row="" className={className} style={rowStyle}>
        <button type="button" onClick={() => onPlace(index)} aria-label={`Place ${itemName(hero)} in ${name}`} className="absolute inset-0 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring"/>
        {body}
      </div>
    );
  }
  return (
    <div ref={ref} role="group" data-tier-row="" aria-label={`${name}, ${tier.items.length} ${tier.items.length === 1 ? 'item' : 'items'}`} className={className} style={rowStyle}>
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

function PhoneSheet({open, onOpenChange, tiers}: {open: boolean; onOpenChange: (open: boolean) => void; tiers: readonly Tier[]}) {
  const {title, moveItem, deleteItem, restoreItem} = useTierContext();
  const [moving, setMoving] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleted, setDeleted] = useState<ReturnType<typeof findItemToDelete>>(null);
  const pick = (id: string | null) => {
    setDeleted(null);
    setMoving(id);
  };
  const deletePicked = () => {
    if (!moving) return;
    const found = findItemToDelete(tiers as Tier[], moving);
    setMoving(null);
    if (!found) return;
    deleteItem(moving);
    setDeleted(found);
  };
  const undoDelete = () => {
    if (!deleted) return;
    restoreItem(deleted.item, deleted.tierId, deleted.index);
    setDeleted(null);
  };
  const total = tiers.reduce((sum, tier) => sum + tier.items.length, 0);
  const movingItem = moving ? tiers.flatMap(tier => tier.items).find(item => item.id === moving) : undefined;
  const moveTo = (tierIndex: number) => {
    if (!moving) return;
    const fromTier = tiers.findIndex(tier => tier.items.some(item => item.id === moving));
    if (fromTier < 0 || fromTier === tierIndex) {
      setMoving(null);
      return;
    }
    moveItem({tierId: tiers[fromTier].id, index: tiers[fromTier].items.findIndex(item => item.id === moving)}, {tierId: tiers[tierIndex].id, index: tiers[tierIndex].items.length});
    setMoving(null);
  };
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { pick(null); setEditing(false); onOpenChange(next); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40"/>
        <DialogPrimitive.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-2xl bg-background text-foreground shadow-xl [--phone-tile:44px]" data-phone-editor="">
          <div className="flex items-center gap-2 px-4 pb-2 pt-3">
            <DialogPrimitive.Title className="min-w-0 grow truncate font-heading text-lg font-black">
              {editing ? 'Edit rows' : `${title || 'Tier list'} · ${total} ${total === 1 ? 'item' : 'items'}`}
            </DialogPrimitive.Title>
            {editing ? (
              <Button className="h-9 shrink-0" onClick={() => setEditing(false)}>Done</Button>
            ) : (
              <>
                <Button variant="outline" className="h-9 shrink-0" onClick={() => { pick(null); setEditing(true); }}>Edit rows</Button>
                <DialogPrimitive.Close asChild>
                  <Button variant="ghost" size="icon" aria-label="Close" className="size-11"><Cross2Icon aria-hidden="true" className="h-4 w-4"/></Button>
                </DialogPrimitive.Close>
              </>
            )}
          </div>
          <DialogPrimitive.Description className="sr-only">Every item of the list. Tap an item, then tap a row to move it.</DialogPrimitive.Description>
          {editing && <EditRows tiers={tiers}/>}
          {!editing && movingItem && (
            <div role="status" className="mx-4 mb-2 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
              <span className="grow leading-snug">Tap a row to move <strong>{itemName(movingItem)}</strong>.</span>
              <Button variant="outline" size="icon" aria-label={`Delete ${itemName(movingItem)}`} title="Delete" onClick={deletePicked} className="size-10 shrink-0 text-destructive">
                <TrashIcon aria-hidden="true" className="h-4 w-4"/>
              </Button>
            </div>
          )}
          {!editing && deleted && (
            <div role="status" className="mx-4 mb-2 flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
              <span className="grow leading-snug"><strong>{itemName(deleted.item)}</strong> was deleted.</span>
              <Button variant="outline" className="h-10 shrink-0" onClick={undoDelete}>Undo</Button>
            </div>
          )}
          {!editing && (
          <div className="min-h-0 grow overflow-y-auto overscroll-contain pb-6">
            {tiers.map((tier, tierIndex) => {
              const unranked = tierIndex === tiers.length - 1;
              const name = unranked ? (tier.name.trim() || 'Unranked') : rowLabel(tier.name, tierIndex);
              const target = movingItem !== undefined;
              return (
                <section key={tier.id} aria-label={name} className="border-b border-black/10 dark:border-white/10" style={unranked ? undefined : {backgroundImage: getTierGradient(tierIndex, tiers.length) || undefined}}>
                  <div className={cn('flex items-stretch', !unranked && 'text-[#0c1143] dark:text-white')}>
                    {target ? (
                      <button type="button" onClick={() => moveTo(tierIndex)} className="flex w-[84px] shrink-0 items-center justify-center px-1 text-center font-heading text-base font-black underline decoration-dotted underline-offset-4" aria-label={`Move to ${name}`}>
                        {name}
                      </button>
                    ) : (
                      <span className="flex w-[84px] shrink-0 items-center justify-center px-1 text-center font-heading text-base font-black">{name}</span>
                    )}
                    <ul className="flex min-h-14 min-w-0 grow flex-wrap content-center gap-0.5 py-1.5" aria-label={`Items in ${name}`}>
                      {tier.items.map(item => (
                        <li key={item.id}>
                          <button type="button" aria-pressed={moving === item.id} aria-label={itemName(item)} onClick={() => pick(moving === item.id ? null : item.id)} className={cn('block', moving === item.id && 'ring-[3px] ring-ring')}>
                            <ItemTile {...item} onDelete={noDelete} showLabel={false}/>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              );
            })}
          </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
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
  const [sheetOpen, setSheetOpen] = useState(false);
  const [stageRef, stage] = useBoxSize<HTMLDivElement>();
  const {on: penOn} = useScribble();

  const handleItemMove = (move: ItemMove) => moveItem(move.from, move.to);

  return (
    <div data-phone-editor="" data-phone-layout={layout} {...{[LOOSE_DRAG_ATTRIBUTE]: ''}} className="fixed inset-0 z-40 flex flex-col bg-background text-foreground">
      <header className={cn('flex shrink-0 items-center gap-1.5 border-b pl-4 pr-1', sideways ? 'h-11' : 'h-14')} style={{height: sideways ? 44 : HEADER}}>
        <PhoneTitle setName={setName}/>
        <PenButton/>
        <PhoneHeaderShare title={title} tiers={tiers} stage={stage} sideways={sideways} band={band}/>
        <PhoneMenu/>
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
            onSkip={(id) => setSkipped(current => withSkip(current, id))}
            onOpenSheet={() => setSheetOpen(true)}
            title={title}
          />
        )}
      </TierDragDrop>
      <PhoneSheet open={sheetOpen} onOpenChange={setSheetOpen} tiers={tiers}/>
    </div>
  );
}

function fitOf(tiers: readonly Tier[], stage: {width: number; height: number}, sideways: boolean, band: number): PhoneFit & {spare: number} {
  const ranked = tiers.slice(0, -1);
  const counts = ranked.map(tier => tier.items.length);
  const done = (tiers.at(-1)?.items.length ?? 0) === 0 && counts.some(count => count > 0);
  const width = sideways ? Math.max(0, stage.width - SIDE_PANEL - 2 * band) : stage.width;
  const room = sideways ? stage.height : Math.max(0, stage.height - 2 * band);
  const fit = done ? finishedFit(counts, width, room) : rankingFit(counts, width);
  return {...fit, spare: room - fit.height};
}

function PhoneHeaderShare({title, tiers, stage, sideways, band}: {title: string; tiers: readonly Tier[]; stage: {width: number; height: number}; sideways: boolean; band: number}) {
  const fit = fitOf(tiers, stage, sideways, band);
  const done = (tiers.at(-1)?.items.length ?? 0) === 0 && tiers.some(tier => tier.items.length > 0);
  if (done && (fit.call || sideways)) return null;
  return <div className="shrink-0"><ShareButton title={title}/></div>;
}

function PhoneBody({tiers, stageRef, stage, sideways, band, scale, order, shuffled, skipped, onSkip, onOpenSheet, title}: {
  tiers: Tier[];
  stageRef: React.RefObject<HTMLDivElement | null>;
  stage: {width: number; height: number};
  sideways: boolean;
  band: number;
  scale: ReturnType<typeof useBandScale>;
  order: string;
  shuffled: readonly string[];
  skipped: readonly string[];
  onSkip: (id: string) => void;
  onOpenSheet: () => void;
  title: string;
}) {
  const {moveItem} = useTierContext();
  const ranked = tiers.slice(0, -1);
  const unranked = tiers[tiers.length - 1];
  const total = tiers.reduce((sum, tier) => sum + tier.items.length, 0);
  const queue = useMemo(() => skippedLast(queueOrder(unranked.items.map(item => item.id), order === 'shuffle' ? 'shuffle' : 'order', shuffled), skipped), [unranked, order, shuffled, skipped]);
  const byId = new Map(unranked.items.map((item, index) => [item.id, {item, index}]));
  const heroEntry = queue.length > 0 ? byId.get(queue[0]) : undefined;
  const hero = heroEntry?.item;
  const rest = queue.slice(1).flatMap(id => byId.get(id) ?? []);
  const empty = total === 0;
  const done = !empty && unranked.items.length === 0;
  const fit = fitOf(tiers, stage, sideways, band);
  const call = done && (fit.call || sideways);
  const roomy = callScale(fit.spare);
  const queueShown = sideways ? 2 : 3;

  const place = (row: number) => {
    if (!heroEntry) return;
    moveItem({tierId: unranked.id, index: heroEntry.index}, {tierId: ranked[row].id, index: ranked[row].items.length});
  };

  const rows = (
    <PhoneMagicBorder sideways={sideways} scale={scale} className={cn('flex shrink-0 flex-col', sideways && 'min-w-0 grow')}>
      <div role="group" aria-label="Rows" className="flex flex-col overflow-hidden">
        {ranked.map((tier, index) => (
          <PhoneRow key={tier.id} tier={tier} index={index} count={tiers.length} fit={fit} hero={hero} ranking={!done} onPlace={place}/>
        ))}
      </div>
    </PhoneMagicBorder>
  );

  const middle = empty ? (
    <section aria-label="Add images" className="flex min-h-0 grow items-center justify-center bg-muted/60 p-4">
      <EmptyListDropArea/>
    </section>
  ) : hero && heroEntry ? (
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
          <button type="button" onClick={onOpenSheet} aria-label={`+${rest.length - (queueShown - 1)} more, see all ${total} items`} className="flex size-11 shrink-0 items-center justify-center border text-sm font-bold">+{rest.length - (queueShown - 1)}</button>
        )}
      </div>
      <Button variant="outline" className="h-11 shrink-0 px-3.5" onClick={() => onSkip(hero.id)} disabled={queue.length < 2}>Skip</Button>
      <UndoButton/>
    </div>
  ) : (
    <div className="flex h-12 items-center gap-2 pl-1">
      <button type="button" onClick={onOpenSheet} className="h-11 grow text-left text-sm font-semibold">
        {done && !call ? `All ${total} ranked · See all` : `See all ${total} items`}
      </button>
      <UndoButton/>
    </div>
  );

  const drawer = (
    <section aria-label={hero ? 'Next in line' : 'Every item'} className={cn('flex shrink-0 flex-col gap-1 bg-background px-3 pb-2.5 pt-1.5', sideways ? '' : 'rounded-t-[14px] border-t shadow-[0_-6px_16px_-10px_rgba(0,0,0,0.35)]')}>
      {!sideways && (
        <button type="button" onClick={onOpenSheet} aria-label={`See all ${total} items`} className="flex h-4 w-16 self-center items-center justify-center">
          <span aria-hidden="true" className="h-1 w-9 rounded-full bg-border"/>
        </button>
      )}
      {queueRow}
    </section>
  );

  if (sideways) {
    return (
      <div ref={stageRef} className="relative flex min-h-0 grow">
        <ScribbleLayer/>
        {rows}
        <div className="flex shrink-0 flex-col rounded-tl-[14px] bg-muted/60 shadow-[-6px_0_16px_-10px_rgba(0,0,0,0.35)]" style={{width: SIDE_PANEL}}>
          {middle}
          {drawer}
        </div>
      </div>
    );
  }
  return (
    <>
      <div ref={stageRef} className="relative flex min-h-0 grow flex-col">
        {rows}
        {middle}
        <ScribbleLayer/>
      </div>
      {drawer}
    </>
  );
}
