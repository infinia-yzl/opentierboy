'use client';

import {useCallback} from 'react';
import {toast} from 'sonner';
import {useCustomImages} from '@/contexts/CustomImagesContext';
import {type Capture, SNAPSHOT_DOWNLOAD_MESSAGES, snapshotDownloadFile} from '@/lib/images/snapshotDownload';

export type {Capture};

function saveFile(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function useSnapshotDownload(): (capture: Capture) => Promise<boolean> {
  const {readDeviceImages} = useCustomImages();

  return useCallback(async (capture: Capture) => {
    const result = await snapshotDownloadFile(capture, {readDeviceImages});
    const offerPictureOnly = (message: string) => {
      toast(message, {
        description: 'Download the picture without the list?',
        action: {label: 'Download picture', onClick: () => saveFile(capture.picture, result.fileName)},
      });
    };
    if (!result.ok) {
      offerPictureOnly(SNAPSHOT_DOWNLOAD_MESSAGES[result.reason]);
      return false;
    }
    try {
      saveFile(result.file, result.fileName);
      return true;
    } catch {
      offerPictureOnly(SNAPSHOT_DOWNLOAD_MESSAGES.failed);
      return false;
    }
  }, [readDeviceImages]);
}
