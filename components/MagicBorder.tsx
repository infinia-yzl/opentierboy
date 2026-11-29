'use client';

import React, {useLayoutEffect, useMemo, useRef, useState} from 'react';
import registry from '@/image-registry.lock.json';
import {useMagicBorder} from '@/components/useAppearance';
import {useTierContext} from '@/contexts/TierContext';
import {type StripList, type StripShape, registryItemNumbers, stripCellCount, stripDrawing, writeStrip} from '@/lib/strip';
import {cn} from '@/lib/utils';
import type Tier from '@/models/Tier';

const ITEM_NUMBERS = registryItemNumbers(registry);

function stripListOf(title: string, tiers: readonly Tier[]): StripList {
  const rows = tiers.map(tier => ({name: tier.name, items: tier.items.map(item => ({id: item.id, name: item.content, ink: false}))}));
  return {title, rows: rows.slice(0, -1), unranked: rows[rows.length - 1]?.items ?? []};
}

function Shape({shape, evenOdd}: {shape: StripShape; evenOdd?: boolean}) {
  return <path d={shape.d} fill={shape.fill ?? 'none'} fillRule={evenOdd ? 'evenodd' : undefined} stroke={shape.stroke} strokeWidth={shape.strokeWidth}/>;
}

export function MagicBorder({children, className}: {children: React.ReactNode; className?: string}) {
  const [choice] = useMagicBorder();
  const {tiers, title} = useTierContext();
  const contentRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{readonly width: number; readonly height: number} | null>(null);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const observer = new ResizeObserver(([entry]) => setSize({width: entry.contentRect.width, height: entry.contentRect.height}));
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const drawing = useMemo(() => {
    if (choice === 'off' || size === null || size.width <= 0 || size.height <= 0) return null;
    const cells = writeStrip(stripListOf(title, tiers), stripCellCount(choice, size.width, size.height), ITEM_NUMBERS);
    return stripDrawing(choice, size.width, size.height, cells.ok ? cells.cells : []);
  }, [choice, size, tiers, title]);

  return (
    <div className={cn('relative magic-border:p-3', className)} data-magic-border={drawing ? choice : undefined}>
      {drawing && (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${drawing.width} ${drawing.height}`}>
          <Shape shape={drawing.band} evenOdd/>
          {drawing.marks.map((mark, index) => <Shape key={index} shape={mark}/>)}
          <Shape shape={drawing.corners}/>
        </svg>
      )}
      <div ref={contentRef}>{children}</div>
    </div>
  );
}
