'use client';

import React, {useMemo} from 'react';
import {usePathname} from 'next/navigation';
import imagesetConfig from '@/imageset.config.json';
import type ImageSetConfig from '@/models/ImageSet';
import {rankItemSet, rankItemSetTitle, rankSegments} from '@/lib/rankRoute';
import {gameColourKey} from '@/lib/appearance';
import {GameColours} from '@/components/GameColours';
import TierListManager from '@/components/TierListManager';

const typedImageSetConfig = imagesetConfig as ImageSetConfig;


export function RankEditor() {
  const pathname = usePathname();
  const segments = useMemo(() => rankSegments(pathname) ?? [], [pathname]);
  const editorKey = segments.join('/');
  const itemSet = useMemo(() => rankItemSet(typedImageSetConfig, segments), [segments]);

  return (
    <>
      <GameColours gameKey={gameColourKey(itemSet?.packageName)}/>
      <TierListManager key={editorKey} initialItemSet={itemSet ?? undefined} title={rankItemSetTitle(itemSet)}/>
    </>
  );
}
