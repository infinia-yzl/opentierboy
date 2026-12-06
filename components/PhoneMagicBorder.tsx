'use client';

import React, {useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {usePathname} from 'next/navigation';
import imagesetConfig from '@/imageset.config.json';
import {ITEM_NUMBERS, stripListOf} from '@/components/magicBorderList';
import {measureStripTiles, sameStripTiles} from '@/components/stripTiles';
import {useMagicBorder} from '@/components/useAppearance';
import {useTierContext} from '@/contexts/TierContext';
import {type StripLook, type StripPart, type StripShape, type StripTiles, stripBandCellCount, stripBandDrawing, writeStrip} from '@/lib/strip';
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

export interface BandScale {
  readonly lines: number;
  readonly unit: number;
}

export function bandScale(pixelRatio: number): BandScale {
  if (pixelRatio >= 2.5) return {lines: 3, unit: 0.5};
  if (pixelRatio >= 1.5) return {lines: 3, unit: 0.75};
  return {lines: 2, unit: 1};
}

export const bandThickness = ({lines, unit}: BandScale): number => lines * 12 * unit;

const subscribeToRatio = (listener: () => void) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

export function useBandScale(): BandScale {
  const ratio = useSyncExternalStore(subscribeToRatio, () => window.devicePixelRatio || 1, () => 3);
  return bandScale(ratio);
}

export function PhoneMagicBorder({sideways, scale, className, children}: {sideways: boolean; scale: BandScale; className?: string; children: React.ReactNode}) {
  const [choice] = useMagicBorder();
  const {tiers, title} = useTierContext();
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
  }, [choice, tiers, size]);

  const drawing = useMemo(() => {
    if (choice === 'off' || size === null || size.width <= 0 || size.height <= 0) return null;
    const along = (sideways ? size.height : size.width) / scale.unit;
    const across = (sideways ? size.width : size.height) / scale.unit;
    const cells = writeStrip(stripListOf(title, tiers, tiles, template), stripBandCellCount(choice, along, scale.lines), ITEM_NUMBERS);
    return {look: choice, ...stripBandDrawing(choice, along, across, scale.lines, cells.ok ? cells.cells : [])};
  }, [choice, size, sideways, scale, tiers, title, tiles, template]);

  const band = choice === 'off' ? 0 : bandThickness(scale);
  return (
    <div
      className={cn('relative', className)}
      data-magic-border={drawing?.look}
      style={sideways ? {paddingLeft: band, paddingRight: band} : {paddingTop: band, paddingBottom: band}}
    >
      {drawing && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full"
          viewBox={sideways ? `0 0 ${drawing.height} ${drawing.width}` : `0 0 ${drawing.width} ${drawing.height}`}
          preserveAspectRatio="none"
        >
          <g transform={sideways ? `translate(${drawing.height} 0) rotate(90)` : undefined}>
            {[...drawing.marks, drawing.corners].map(shape => (
              <path key={shape.part} d={shape.d} className={inkOf(drawing.look, shape)} strokeWidth={shape.strokeWidth}/>
            ))}
          </g>
        </svg>
      )}
      <div ref={contentRef} className="flex min-h-0 grow flex-col">{children}</div>
    </div>
  );
}
