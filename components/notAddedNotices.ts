import {createDeviceImageId} from '@/lib/images/deviceStore';

export interface NotAddedNotice {
  readonly id: string;
  readonly names: readonly string[];
}

export interface NotAddedNotices<Reason extends string> {
  readonly add: (reason: Reason, names: readonly string[]) => NotAddedNotice;
  readonly closed: (reason: Reason, id: string) => void;
}

export function createNotAddedNotices<Reason extends string>(newId: () => string = createDeviceImageId): NotAddedNotices<Reason> {
  const open = new Map<Reason, NotAddedNotice>();
  return {
    add(reason, names) {
      const current = open.get(reason);
      const notice = {id: current?.id ?? `files-not-added-${reason}-${newId()}`, names: [...(current?.names ?? []), ...names]};
      open.set(reason, notice);
      return notice;
    },
    closed(reason, id) {
      if (open.get(reason)?.id === id) open.delete(reason);
    },
  };
}
