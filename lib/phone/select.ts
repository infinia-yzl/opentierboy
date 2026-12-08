import type {ItemPosition} from '@/lib/dnd/model';

interface RowLike {
  readonly id: string;
  readonly items: readonly {readonly id: string}[];
}

export interface SelectionMoves {
  readonly row: number;
  readonly from: ItemPosition;
  readonly left: ItemPosition | null;
  readonly right: ItemPosition | null;
  readonly up: ItemPosition | null;
  readonly down: ItemPosition | null;
}

export function selectionMoves(ranked: readonly RowLike[], itemId: string): SelectionMoves | null {
  const row = ranked.findIndex(tier => tier.items.some(item => item.id === itemId));
  if (row < 0) return null;
  const tier = ranked[row];
  const index = tier.items.findIndex(item => item.id === itemId);
  const above = ranked[row - 1];
  const below = ranked[row + 1];
  return {
    row,
    from: {tierId: tier.id, index},
    left: index > 0 ? {tierId: tier.id, index: index - 1} : null,
    right: index < tier.items.length - 1 ? {tierId: tier.id, index: index + 1} : null,
    up: above ? {tierId: above.id, index: above.items.length} : null,
    down: below ? {tierId: below.id, index: 0} : null,
  };
}
