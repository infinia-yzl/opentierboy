'use client';

import React, {useCallback, useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {usePathname, useSearchParams} from "next/navigation";
import Tier, {LabelPosition} from "@/models/Tier";
import Item from "@/models/Item";
import {ItemSet} from "@/models/ItemSet";
import {createTierCortex, type TierCortex} from "@/lib/TierCortex";
import type {ListLayout} from "@/lib/listLink";
import {recordRecentLink} from "@/components/useRecentLinks";
import {listAddressWritten} from "@/components/useListSteps";
import {attachInkLine, inkOfNextListWrite} from "@/components/useScribble";
import {rankPageTitle} from "@/lib/rankRoute";
import type {ItemPosition} from "@/lib/dnd/model";
import {createBrowserLine, storedBudget} from "@/lib/history/browserLine";
import type {LineProgress} from "@/lib/history/writeLine";
import {
  createListStore,
  DEFAULT_LAYOUT,
  listChanges,
  loadList,
  stateParam,
  type ListChange,
  type ListWrite,
} from "@/lib/tierList";

export interface TierContext {
  tierCortex: TierCortex;
  tiers: Tier[];
  title: string;
  labelPosition: LabelPosition;
  showLabels: boolean;
  urlLength: number;
  shareLink: string;
  linkWrites: number;
  writeLink: (link: string) => void;
  shownLink: string | null;
  saving: LineProgress | undefined;

  setTitle: (title: string) => void;
  moveItem: (from: ItemPosition, to: ItemPosition) => void;
  moveTier: (from: number, to: number) => void;
  moveRow: (from: number, to: number) => void;
  addTier: () => void;
  removeTier: (tierId: string) => void;
  renameTier: (index: number, name: string) => void;
  deleteItem: (itemId: string) => void;
  restoreItem: (item: Item, tierId: string, index: number) => void;
  addItems: (items: Item[]) => void;
  removeItems: (itemIds: string[]) => void;
  resetRankings: () => void;
  removeAllItems: () => void;
  restoreTiers: (tiers: Tier[]) => void;
  onTemplateChange: (template: readonly Tier[]) => void;
  setLabelPosition: (position: LabelPosition) => void;
  toggleLabels: () => void;
}

export const TierContext = React.createContext<TierContext | undefined>(undefined);

export const useTierContext = () => {
  const context = React.useContext(TierContext);
  if (context === undefined) {
    throw new Error('useTierContext must be used within a TierListProvider');
  }
  return context;
};

interface TierListProviderProps {
  initialItemSet?: ItemSet;
  pageTitle: string;
  children: React.ReactNode;
}

const addressInWindow = () => stateParam(new URLSearchParams(window.location.search).get('state'));

const pathInWindow = () => decodeURI(window.location.pathname);

export function TierListProvider({initialItemSet, pageTitle, children}: TierListProviderProps) {
  const pathname = usePathname();
  const routerAddress = stateParam(useSearchParams().get('state'));
  const addressNow = useCallback(
    () => (pathInWindow() === pathname ? addressInWindow() : routerAddress),
    [pathname, routerAddress],
  );

  const [{tierCortex, lists}] = useState(() => {
    const cortex = createTierCortex();
    return {
      tierCortex: cortex,
      lists: createListStore(
        (at) => loadList(cortex, at, initialItemSet, pageTitle),
        (title, tiers, at) => cortex.encodeListForURL(title, tiers, at),
      ),
    };
  });
  const [line] = useState(() => createBrowserLine(storedBudget()));
  const address = useSyncExternalStore(line.subscribeToSteps, addressNow, () => routerAddress);
  const waitingLink = useSyncExternalStore(line.subscribe, line.newest, () => undefined);
  const shown = waitingLink === undefined ? address : waitingLink;
  const saving = useSyncExternalStore(line.subscribe, line.progress, () => undefined);
  const list = lists.read(shown);

  const [layout, setLayout] = useState<ListLayout>(() => list.layout ?? DEFAULT_LAYOUT);
  const [linkWrites, setLinkWrites] = useState(0);

  const [openedLink] = useState(() => (address && list.decoded ? {path: pathname, state: address, title: list.title} : null));
  useEffect(() => {
    if (openedLink) recordRecentLink(openedLink);
  }, [openedLink]);

  useEffect(() => line.listen(pathname, (mode) => {
    listAddressWritten(mode);
    setLinkWrites((count) => count + 1);
  }), [line, pathname]);

  const shownNow = useCallback(() => {
    const waiting = line.newest();
    return waiting === undefined ? addressNow() : waiting;
  }, [line, addressNow]);

  const write = useCallback((written: ListWrite | null) => {
    if (written) line.write(written.link, written.mode, inkOfNextListWrite());
  }, [line]);

  const writeLink = useCallback((link: string) => line.write(link, 'push', null), [line]);

  useEffect(() => attachInkLine(line), [line]);

  const change = useCallback((apply: ListChange) => {
    write(lists.edit(shownNow(), apply, layout));
  }, [lists, write, layout, shownNow]);

  const changeLayout = useCallback((changes: Partial<ListLayout>) => {
    const next = {...layout, ...changes};
    if (next.labelPosition === layout.labelPosition && next.showLabels === layout.showLabels) return;
    setLayout(next);
    write(lists.relayout(shownNow(), next));
  }, [layout, lists, write, shownNow]);

  const actions = useMemo(() => ({
    setTitle: (title: string) => change(listChanges.setTitle(title)),
    moveItem: (from: ItemPosition, to: ItemPosition) => change(listChanges.moveItem(from, to)),
    moveTier: (from: number, to: number) => change(listChanges.moveTier(from, to)),
    moveRow: (from: number, to: number) => change(listChanges.moveRow(from, to)),
    addTier: () => change(listChanges.addTier()),
    removeTier: (tierId: string) => change(listChanges.removeTier(tierId)),
    renameTier: (index: number, name: string) => change(listChanges.renameTier(index, name)),
    deleteItem: (itemId: string) => change(listChanges.deleteItem(itemId)),
    restoreItem: (item: Item, tierId: string, index: number) => change(listChanges.restoreItem(item, tierId, index)),
    addItems: (items: Item[]) => change(listChanges.addItems(items)),
    removeItems: (itemIds: string[]) => change(listChanges.removeItems(itemIds)),
    resetRankings: () => change(listChanges.resetRankings()),
    removeAllItems: () => change(listChanges.removeAllItems()),
    restoreTiers: (tiers: Tier[]) => change(listChanges.restoreTiers(tiers)),
    onTemplateChange: (template: readonly Tier[]) => change(listChanges.changeRowTemplate(template)),
    setLabelPosition: (labelPosition: LabelPosition) => changeLayout({labelPosition}),
    toggleLabels: () => changeLayout({showLabels: !layout.showLabels}),
  }), [change, changeLayout, layout.showLabels]);

  const urlLength = shown && list.decoded ? pathname.length + shown.length + 7 : 0;

  const shareLink = useMemo(() => lists.link(list, layout), [lists, list, layout]);

  const value = useMemo<TierContext>(() => ({
    tierCortex,
    tiers: list.tiers,
    title: list.title,
    labelPosition: layout.labelPosition,
    showLabels: layout.showLabels,
    urlLength,
    shareLink,
    linkWrites,
    writeLink,
    shownLink: shown,
    saving,
    ...actions,
  }), [tierCortex, list.tiers, list.title, layout, urlLength, shareLink, linkWrites, writeLink, shown, saving, actions]);

  return (
    <TierContext.Provider value={value}>
      <ListTabTitle title={rankPageTitle(pageTitle, list.title)}/>
      {children}
    </TierContext.Provider>
  );
}

const subscribeToNothing = () => () => {};

function ListTabTitle({title}: {title: string}) {
  const inBrowser = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  return inBrowser ? <title key={title}>{title}</title> : null;
}
