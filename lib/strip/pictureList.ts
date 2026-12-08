import {type CanonicalItem, type CanonicalState, type CanonicalTier, ROW_TEMPLATE_TIER_IDS, type RowTemplate, type RowTemplateId} from '@/lib/state';
import {type ReadItem, type ReadList, shownTitle} from './format';
import type {TileBox} from './tiles';

export interface PictureCut {
  readonly id: string;
  readonly box: TileBox;
}

export interface PictureList {
  readonly list: CanonicalState;
  readonly cuts: readonly PictureCut[];
  readonly leftOut: number;
}

export const PICTURE_IMAGE_ID_PREFIX = 'border-';

const UNRANKED_TIER_ID = 'uncategorized';

const TEMPLATES: Readonly<Record<number, RowTemplateId>> = {3: '3rows', 5: '5rows', 7: '7rows'};

function rankedTierIds(template: RowTemplate, count: number): string[] {
  if (template !== 'custom') return ROW_TEMPLATE_TIER_IDS[template].slice(0, count);
  return Array.from({length: count}, (_, index) => `tier-${index + 1}`);
}

export function pictureListOf(read: ReadList, boxes: readonly (readonly (TileBox | null)[])[] | null): PictureList {
  const cuts: PictureCut[] = [];
  let leftOut = 0;
  const itemsOf = (items: readonly ReadItem[], rowBoxes: readonly (TileBox | null)[] | undefined): CanonicalItem[] =>
    items.flatMap((item, index) => {
      if (item.id !== undefined) return [{id: item.id}];
      const box = rowBoxes?.[index] ?? null;
      if (box === null || box.width <= 0 || box.height <= 0) {
        leftOut++;
        return [];
      }
      const id = `${PICTURE_IMAGE_ID_PREFIX}${String(cuts.length + 1).padStart(4, '0')}`;
      cuts.push({id, box});
      return [{kind: 'device', id, content: ''}];
    });
  const template: RowTemplate = TEMPLATES[read.rows.length] ?? 'custom';
  const ids = rankedTierIds(template, read.rows.length);
  const tiers: CanonicalTier[] = [
    ...read.rows.map((row, index) => ({id: ids[index], name: row.name ?? '', items: itemsOf(row.items, boxes?.[index])})),
    {id: UNRANKED_TIER_ID, name: '', items: itemsOf(read.unranked, boxes?.[read.rows.length])},
  ];
  return {
    list: {
      version: 3,
      ...(read.title === '' ? {} : {title: shownTitle(read)}),
      tiers,
      rowTemplate: template,
    },
    cuts,
    leftOut,
  };
}

export function withTemplateItems(list: CanonicalState, templateIds: readonly string[]): CanonicalState {
  const listed = new Set(list.tiers.flatMap(tier => tier.items.map(item => item.id)));
  const missing: CanonicalItem[] = templateIds.filter(id => !listed.has(id)).map(id => ({id}));
  if (missing.length === 0) return list;
  const last = list.tiers.length - 1;
  return {...list, tiers: list.tiers.map((tier, index) => (index === last ? {...tier, items: [...tier.items, ...missing]} : tier))};
}
