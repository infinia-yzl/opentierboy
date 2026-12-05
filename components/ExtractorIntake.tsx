import React from 'react';
import {ImageIcon} from '@radix-ui/react-icons';
import {Button} from '@/components/ui/button';
import {EXTRACTOR_TEXT} from '@/components/extractorText';

interface ExtractorIntakeProps {
  busyText: string;
  error: string | null;
  disabled: boolean;
  onChoose: () => void;
}

export const ExtractorIntake: React.FC<ExtractorIntakeProps> = ({busyText, error, disabled, onChoose}) => (
  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-muted-foreground/40 p-6 text-center">
    <ImageIcon aria-hidden="true" className="h-7 w-7 text-muted-foreground"/>
    <p className="text-[15px] font-semibold">{EXTRACTOR_TEXT.drop}</p>
    <Button variant="outline" onClick={onChoose} disabled={disabled}>{EXTRACTOR_TEXT.choose}</Button>
    <p aria-live="polite" className="text-sm text-muted-foreground">{busyText}</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>
);
