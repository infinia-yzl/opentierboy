import {createDeviceImageId} from '@/lib/images/deviceStore';

export interface ToastIds {
  readonly current: (key: string) => string | undefined;
  readonly idFor: (key: string) => string;
  readonly closed: (key: string, id: string) => void;
}

export function createToastIds(newId: () => string = createDeviceImageId): ToastIds {
  const open = new Map<string, string>();
  return {
    current: (key) => open.get(key),
    idFor(key) {
      const id = open.get(key) ?? `${key}-${newId()}`;
      open.set(key, id);
      return id;
    },
    closed(key, id) {
      if (open.get(key) === id) open.delete(key);
    },
  };
}
