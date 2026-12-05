'use client';

import {useEffect, useState} from 'react';
import {toast} from 'sonner';
import {createToastIds, type ToastIds} from '@/components/toastIds';
import {useTierContext} from '@/contexts/TierContext';

const SAVING_TOAST = 'saving-changes';

function closeSavingToast(ids: ToastIds) {
  const id = ids.current(SAVING_TOAST);
  if (id === undefined) return;
  toast.dismiss(id);
  ids.closed(SAVING_TOAST, id);
}

export function SavingToast() {
  const {saving} = useTierContext();
  const [ids] = useState(createToastIds);

  useEffect(() => {
    if (!saving) {
      closeSavingToast(ids);
      return;
    }
    toast('Saving changes', {
      id: ids.idFor(SAVING_TOAST),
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
  }, [saving, ids]);

  useEffect(() => () => closeSavingToast(ids), [ids]);

  return null;
}
