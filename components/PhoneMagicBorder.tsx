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

  const length = size === null || size.width <= 0 || size.height <= 0 ? 0 : sideways ? size.height : size.width;
  const drawing = useMemo(() => {
    if (choice === 'off' || length <= 0) return null;
    const along = length / scale.unit;
    const cells = writeStrip(stripListOf(title, tiers, tiles, template), stripBandCellCount(choice, along, scale.lines), ITEM_NUMBERS);
    return {look: choice, ...stripBandDrawing(choice, along, 0, scale.lines, cells.ok ? cells.cells : [])};
  }, [choice, length, scale, tiers, title, tiles, template]);

  const band = choice === 'off' ? 0 : bandThickness(scale);
  const bandUnits = drawing ? drawing.height / 2 : 0;
  const halves = drawing === null ? [] : sideways
    ? [
      {part: 'bottom', className: 'left-0 top-0 h-full', style: {width: band}, viewBox: `0 0 ${bandUnits} ${drawing.width}`},
      {part: 'top', className: 'right-0 top-0 h-full', style: {width: band}, viewBox: `${bandUnits} 0 ${bandUnits} ${drawing.width}`},
    ]
    : [
      {part: 'top', className: 'left-0 top-0 w-full', style: {height: band}, viewBox: `0 0 ${drawing.width} ${bandUnits}`},
      {part: 'bottom', className: 'bottom-0 left-0 w-full', style: {height: band}, viewBox: `0 ${bandUnits} ${drawing.width} ${bandUnits}`},
    ];
  return (
    <div
      className={cn('relative', className)}
      data-magic-border={drawing?.look}
      style={sideways ? {paddingLeft: band, paddingRight: band} : {paddingTop: band, paddingBottom: band}}
    >
      {drawing && halves.map(half => (
        <svg
          key={half.part}
          aria-hidden="true"
          data-strip-band={half.part}
          className={cn('pointer-events-none absolute', half.className)}
          style={half.style}
          viewBox={half.viewBox}
          preserveAspectRatio="none"
        >
          <g transform={sideways ? `translate(${drawing.height} 0) rotate(90)` : undefined}>
            {[...drawing.marks, drawing.corners].map(shape => (
              <path key={shape.part} d={shape.d} className={inkOf(drawing.look, shape)} strokeWidth={shape.strokeWidth}/>
            ))}
          </g>
        </svg>
      ))}
      <div ref={contentRef} className="flex min-h-0 grow flex-col">{children}</div>
    </div>
  );
}
