import registry from '@/image-registry.lock.json';
import {type StripList, registryItemNumbers} from '@/lib/strip';
import type Tier from '@/models/Tier';

export const ITEM_NUMBERS = registryItemNumbers(registry);

export function stripListOf(title: string, tiers: readonly Tier[]): StripList {
  const rows = tiers.map(tier => ({name: tier.name, items: tier.items.map(item => ({id: item.id, name: item.content, ink: false}))}));
  return {title, rows: rows.slice(0, -1), unranked: rows[rows.length - 1]?.items ?? []};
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
