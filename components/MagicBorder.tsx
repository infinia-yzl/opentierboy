'use client';

import React, {useLayoutEffect, useMemo, useRef, useState} from 'react';
import {usePathname} from 'next/navigation';
import imagesetConfig from '@/imageset.config.json';
import {ITEM_NUMBERS, stripListOf} from '@/components/magicBorderList';
import {measureStripTiles, sameStripTiles} from '@/components/stripTiles';
import {useMagicBorder} from '@/components/useAppearance';
import {useTierContext} from '@/contexts/TierContext';
import {type StripLook, type StripPart, type StripShape, type StripTiles, stripCellCount, stripDrawing, writeStrip} from '@/lib/strip';
import {pageTemplate} from '@/lib/listTemplate';
import {cn} from '@/lib/utils';
import type ImageSetConfig from '@/models/ImageSet';

const STARRY_INK: Record<StripPart, string> = {
  one: 'fill-[#152f63] dark:fill-white',
  corner: 'fill-[#152f63] dark:fill-white',
  zero: 'fill-[#9db4d8] dark:fill-[#5f7396]',
};

const FILLED_INK = 'fill-[#111114] dark:fill-[#fafaf9]';
const STROKED_INK = 'fill-none stroke-[#111114] dark:stroke-[#fafaf9]';

function inkOf(look: StripLook, shape: StripShape): string {
  if (look === 'starry') return STARRY_INK[shape.part];
  return shape.paint === 'stroke' ? STROKED_INK : FILLED_INK;
}

export function MagicBorder({children, className}: {children: React.ReactNode; className?: string}) {
  const [choice] = useMagicBorder();
  const {tiers, title, labelPosition, showLabels} = useTierContext();
  const pathname = usePathname();
  const template = useMemo(() => pageTemplate(imagesetConfig as ImageSetConfig, pathname), [pathname]);
  const contentRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{readonly width: number; readonly height: number} | null>(null);
  const [tiles, setTiles] = useState<StripTiles | undefined>(undefined);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const observer = new ResizeObserver(([entry]) => setSize({width: entry.contentRect.width, height: entry.contentRect.height}));
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (choice === 'off' || !content) return;
    const rankedRows = Math.max(0, tiers.length - 1);
    const measure = () => {
      const measured = measureStripTiles(content, rankedRows);
      setTiles(current => (sameStripTiles(current, measured) ? current : measured));
    };
    measure();
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(content, {childList: true, subtree: true});
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [choice, tiers, size, labelPosition, showLabels]);

  const drawing = useMemo(() => {
    if (choice === 'off' || size === null || size.width <= 0 || size.height <= 0) return null;
    const cells = writeStrip(stripListOf(title, tiers, tiles, template), stripCellCount(choice, size.width, size.height), ITEM_NUMBERS);
    return {look: choice, ...stripDrawing(choice, size.width, size.height, cells.ok ? cells.cells : [])};
  }, [choice, size, tiers, title, tiles, template]);

  return (
    <div className={cn('relative magic-border:p-3', className)} data-magic-border={drawing?.look}>
      {drawing && (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${drawing.width} ${drawing.height}`}>
          {[...drawing.marks, drawing.corners].map(shape => (
            <path key={shape.part} d={shape.d} className={inkOf(drawing.look, shape)} strokeWidth={shape.strokeWidth}/>
          ))}
        </svg>
      )}
      <div ref={contentRef}>{children}</div>
    </div>
  );
}
