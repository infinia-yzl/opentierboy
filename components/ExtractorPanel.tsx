import React from 'react';
import {Cross2Icon} from '@radix-ui/react-icons';
import {Button} from '@/components/ui/button';
import {Toggle} from '@/components/ui/toggle';
import {ExtractorCrop} from '@/components/ExtractorCrop';
import {EXTRACTOR_TEXT, noticeText, statusText} from '@/components/extractorText';
import {type Border, type Fit, keptSquare} from '@/lib/extract/borders';
import type {ExtractorSession, SessionPicture} from '@/lib/extract/session';
import {cn} from '@/lib/utils';

interface ExtractorPanelProps {
  session: ExtractorSession;
  picture: SessionPicture;
  ordered: readonly Border[];
  busy: boolean;
  onFindOfSize: () => void;
  onSameSize: (on: boolean) => void;
  onFit: (fit: Fit) => void;
  onSelectTile: (id: number) => void;
  onRemove: (id: number) => void;
}

const FITS: readonly Fit[] = ['whole', 'square'];

export const ExtractorPanel: React.FC<ExtractorPanelProps> = ({
  session, picture, ordered, busy, onFindOfSize, onSameSize, onFit, onSelectTile, onRemove,
}) => {
  const {status, notice, intakeError, selected, sameSize, fit} = session;
  const first = ordered[0] ?? null;
  return (
    <div className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto">
      <p aria-live="polite" className="text-sm font-medium">{statusText(status)}</p>
      {notice && <p role="status" className="text-sm text-muted-foreground">{noticeText(notice)}</p>}
      {intakeError && <p role="alert" className="text-sm text-destructive">{intakeError}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={selected === null || busy} onClick={onFindOfSize}>
          {EXTRACTOR_TEXT.findOfSize}
        </Button>
        <Toggle variant="outline" size="sm" pressed={sameSize} onPressedChange={onSameSize}>
          {EXTRACTOR_TEXT.sameSize}
        </Toggle>
      </div>
      <div role="group" aria-labelledby="extractor-fit" className="flex flex-col gap-2">
        <p id="extractor-fit" className="text-sm font-medium">{EXTRACTOR_TEXT.fit}</p>
        <div className="flex items-end gap-2">
          {first && (
            <div className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
              <ExtractorCrop src={picture.url} picture={picture} box={first} size={48} shape="as-is"/>
              {EXTRACTOR_TEXT.inPicture}
            </div>
          )}
          {FITS.map((option) => (
            <Toggle
              key={option}
              variant="outline"
              pressed={fit === option}
              onPressedChange={(pressed) => {
                if (pressed) onFit(option);
              }}
              className="h-auto flex-col gap-1 px-2 py-1.5 text-xs"
            >
              {first && (
                <ExtractorCrop
                  src={picture.url}
                  picture={picture}
                  box={option === 'square' ? keptSquare(first) : first}
                  size={48}
                  shape={option === 'square' ? 'fill' : 'contain'}
                />
              )}
              {option === 'whole' ? EXTRACTOR_TEXT.whole : EXTRACTOR_TEXT.square}
            </Toggle>
          ))}
        </div>
      </div>
      <div className="flex min-h-0 flex-col gap-2">
        <p id="extractor-items" className="text-sm font-medium">{EXTRACTOR_TEXT.items}</p>
        <ol aria-labelledby="extractor-items" className="grid grid-cols-4 gap-1.5">
          {ordered.map((border, index) => (
            <li key={border.id} className="relative">
              <button
                type="button"
                aria-label={`Select item ${index + 1}`}
                onClick={() => onSelectTile(border.id)}
                className={cn('block rounded-sm outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring',
                  border.id === selected && 'ring-2 ring-primary')}
              >
                <ExtractorCrop
                  src={picture.url}
                  picture={picture}
                  box={fit === 'square' ? keptSquare(border) : border}
                  size={60}
                  shape={fit === 'square' ? 'fill' : 'contain'}
                />
              </button>
              <button
                type="button"
                aria-label={`Remove item ${index + 1}`}
                onClick={() => onRemove(border.id)}
                className="absolute -right-1 -top-1 rounded-full border bg-background p-0.5 text-muted-foreground hover:text-foreground"
              >
                <Cross2Icon aria-hidden="true" className="h-3 w-3"/>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};
