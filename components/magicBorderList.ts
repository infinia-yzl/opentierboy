import registry from '@/image-registry.lock.json';
import {type StripList, type StripTemplate, type StripTiles, registryItemNumbers} from '@/lib/strip';
import type Tier from '@/models/Tier';

export const ITEM_NUMBERS = registryItemNumbers(registry);

export function stripListOf(title: string, tiers: readonly Tier[], tiles?: StripTiles, template?: StripTemplate, withUnranked = false): StripList {
  const itemsOf = (tier: Tier) => tier.items.map(item => ({id: item.id, ink: false}));
  const rows = tiers.slice(0, -1).map(tier => ({name: tier.name, items: itemsOf(tier)}));
  const unranked = withUnranked && tiers.length > 0 ? itemsOf(tiers[tiers.length - 1]) : [];
  return {title, rows, unranked, ...(tiles ? {tiles} : {}), ...(template ? {template} : {})};
}

export interface CardInk {
  readonly one: string;
  readonly zero: string;
}

export const CARD_INK: Readonly<Record<'starry' | 'screentone' | 'speed', CardInk>> = Object.freeze({
  starry: {one: '#ffffff', zero: '#5f7396'},
  screentone: {one: '#fafaf9', zero: '#fafaf9'},
  speed: {one: '#fafaf9', zero: '#fafaf9'},
});
