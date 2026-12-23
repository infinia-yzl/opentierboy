import {describe, expect, it} from 'vitest';
import {stripListOf} from '@/components/magicBorderList';
import type Tier from '@/models/Tier';

const tier = (id: string, name: string, itemIds: readonly string[]): Tier => ({
  id,
  name,
  items: itemIds.map(itemId => ({id: itemId, content: itemId})),
});

describe('stripListOf', () => {
  it('returns the ranked rows and an empty Unranked when the list has items in Unranked', () => {
    const tiers = [
      tier('tier-s', 'S', ['image-overwatch-winston.webp']),
      tier('tier-a', 'A', []),
      tier('uncategorized', '', ['image-overwatch-mauga.webp', 'image-overwatch-zarya.webp']),
    ];
    expect(stripListOf('Tanks', tiers)).toEqual({
      title: 'Tanks',
      rows: [
        {name: 'S', items: [{id: 'image-overwatch-winston.webp', ink: false}]},
        {name: 'A', items: []},
      ],
      unranked: [],
    });
  });
});
