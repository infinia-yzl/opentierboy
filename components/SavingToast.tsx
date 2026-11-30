'use client';

import {useEffect} from 'react';
import {toast} from 'sonner';
import {useTierContext} from '@/contexts/TierContext';

export const SAVING_TOAST_ID = 'saving-changes';

export function SavingToast() {
  const {saving} = useTierContext();

  useEffect(() => {
    if (!saving) {
      toast.dismiss(SAVING_TOAST_ID);
      return;
    }
    toast('Saving changes', {
      id: SAVING_TOAST_ID,
      duration: Infinity,
      dismissible: false,
      description: (
        <span
          role="progressbar"
          aria-label="Changes saved"
          aria-valuemin={0}
          aria-valuemax={saving.total}
          aria-valuenow={saving.sent}
          className="mt-2 block h-1.5 w-56 max-w-full overflow-hidden rounded-full bg-muted"
        >
          <span
            className="block h-full rounded-full bg-green-500 transition-[width] duration-300 motion-reduce:transition-none"
            style={{width: `${Math.round((saving.sent / saving.total) * 100)}%`}}
          />
        </span>
      ),
    });
  }, [saving]);

  useEffect(() => () => {
    toast.dismiss(SAVING_TOAST_ID);
  }, []);

  return null;
}
