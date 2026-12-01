'use client';

import React, {useEffect, useRef, useState} from 'react';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {ExtractorIntake} from '@/components/ExtractorIntake';
import {ExtractorNames} from '@/components/ExtractorNames';
import {ExtractorPanel} from '@/components/ExtractorPanel';
import {ExtractorStage} from '@/components/ExtractorStage';
import {createText, EXTRACTOR_TEXT, statusText} from '@/components/extractorText';
import {useExtractorSession} from '@/components/useExtractorSession';
import type {NewListOutcome} from '@/components/useSnapshotFiles';
import type {Size} from '@/lib/extract/geometry';
import {isBusy} from '@/lib/extract/session';
import type Item from '@/models/Item';

interface ItemExtractorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (items: Item[]) => NewListOutcome;
  onCloseAutoFocus: (event: Event) => void;
}

function useStageScale(picture: Size | null) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({width: 0, height: 0});
  useEffect(() => {
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => setSize({width: entry.contentRect.width, height: entry.contentRect.height}));
    observer.observe(frame);
    return () => observer.disconnect();
  }, [frame]);
  const scale = picture && size.width > 0 && size.height > 0 ? Math.min(size.width / picture.width, size.height / picture.height) : 0;
  return {setFrame, scale};
}

function pictureFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []);
  const fromItems = files.length > 0 ? files : Array.from(data.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null);
  return fromItems;
}

const ItemExtractor: React.FC<ItemExtractorProps> = ({open, onOpenChange, onCreate, onCloseAutoFocus}) => {
  const {session, ordered, typedNames, dispatch, takeFiles, findOfSize, create, close} = useExtractorSession({
    onCreate,
    onCreated: () => onOpenChange(false),
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const {picture, creating, createError, step, nameIndex} = session;
  const {setFrame, scale} = useStageScale(picture);
  const busy = isBusy(session);
  const count = ordered.length;

  useEffect(() => {
    if (session.focus === null) return;
    const element = content.current?.querySelector<SVGElement>(`[data-border="${session.focus}"]`);
    if (!element) return;
    dispatch({type: 'focused'});
    element.focus();
  });

  const onDragOver = (event: React.DragEvent) => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = creating ? 'none' : 'copy';
  };

  const onDrop = (event: React.DragEvent) => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    takeFiles(pictureFiles(event.dataTransfer));
  };

  const onPaste = (event: React.ClipboardEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea')) return;
    const files = pictureFiles(event.clipboardData).filter((file) => file.type.startsWith('image/'));
    if (files.length === 0) return;
    event.preventDefault();
    takeFiles(files);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!next && creating) return;
      onOpenChange(next);
      if (!next) close();
    }}>
      <DialogContent
        ref={content}
        className="flex h-[92vh] w-[96vw] max-w-[min(96vw,1440px)] flex-col gap-3 p-4"
        onCloseAutoFocus={onCloseAutoFocus}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onPaste={onPaste}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>{EXTRACTOR_TEXT.title}</DialogTitle>
          <DialogDescription>{EXTRACTOR_TEXT.description}</DialogDescription>
        </DialogHeader>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            takeFiles(files);
          }}
        />
        {!picture ? (
          <ExtractorIntake
            busyText={busy ? statusText(session.status) : ''}
            error={session.intakeError}
            disabled={busy}
            onChoose={() => fileInput.current?.click()}
          />
        ) : (
          <Tabs value={step} onValueChange={(value) => dispatch({type: 'step', step: value === 'names' ? 'names' : 'items'})} className="flex min-h-0 flex-1 flex-col gap-3">
            <TabsList aria-label="Steps" className="self-start">
              <TabsTrigger value="items">{EXTRACTOR_TEXT.stepItems}</TabsTrigger>
              <TabsTrigger value="names" disabled={count === 0}>{EXTRACTOR_TEXT.stepNames}</TabsTrigger>
            </TabsList>
            <TabsContent value="items" className="mt-0 flex min-h-0 flex-1 gap-4 data-[state=inactive]:hidden">
              <div ref={setFrame} className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden">
                {scale > 0 && (
                  <ExtractorStage
                    src={picture.url}
                    picture={picture}
                    scale={scale}
                    borders={ordered}
                    selected={session.selected}
                    fit={session.fit}
                    sameSize={session.sameSize}
                    onSelect={(id) => dispatch({type: 'selected', id, focus: false})}
                    onChange={({borders, atSmallest}) => dispatch({type: 'changed', borders, atSmallest})}
                    onDraw={(box) => dispatch({type: 'drawn', box})}
                    onRemove={(id) => dispatch({type: 'removed', id})}
                  />
                )}
              </div>
              <ExtractorPanel
                session={session}
                picture={picture}
                ordered={ordered}
                busy={busy}
                onFindOfSize={() => void findOfSize()}
                onSameSize={(on) => dispatch({type: 'sameSize', on})}
                onFit={(fit) => dispatch({type: 'fit', fit})}
                onSelectTile={(id) => dispatch({type: 'selected', id, focus: true})}
                onRemove={(id) => dispatch({type: 'removed', id})}
              />
            </TabsContent>
            <TabsContent value="names" className="mt-0 flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden">
              {step === 'names' && count > 0 && (
                <ExtractorNames
                  src={picture.url}
                  picture={picture}
                  borders={ordered}
                  names={typedNames}
                  fileName={picture.name}
                  index={Math.min(nameIndex, count - 1)}
                  onIndex={(index) => dispatch({type: 'nameIndex', index})}
                  onNames={(names) => dispatch({type: 'named', names})}
                  onDone={() => createButton.current?.focus()}
                />
              )}
            </TabsContent>
          </Tabs>
        )}
        <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">{EXTRACTOR_TEXT.share}</p>
          <div className="flex flex-col items-end gap-1">
            {createError && <p role="alert" className="text-sm text-destructive">{createError}</p>}
            <Button ref={createButton} disabled={count === 0 || creating || busy} onClick={() => void create()}>
              {creating ? EXTRACTOR_TEXT.creating : createText(count)}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ItemExtractor;
