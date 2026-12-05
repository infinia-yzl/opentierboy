import {createDeviceImageId} from '@/lib/images/deviceStore';
import {createToastIds} from '@/components/toastIds';

export interface NotAddedNotice {
  readonly id: string;
  readonly names: readonly string[];
}

export interface NotAddedNotices<Reason extends string> {
  readonly add: (reason: Reason, names: readonly string[]) => NotAddedNotice;
  readonly closed: (reason: Reason, id: string) => void;
}

export function createNotAddedNotices<Reason extends string>(newId: () => string = createDeviceImageId): NotAddedNotices<Reason> {
  const ids = createToastIds(newId);
  const names = new Map<string, readonly string[]>();
  return {
    add(reason, added) {
      const id = ids.idFor(`files-not-added-${reason}`);
      const notice = {id, names: [...(names.get(id) ?? []), ...added]};
      names.set(id, notice.names);
      return notice;
    },
    closed(reason, id) {
      ids.closed(`files-not-added-${reason}`, id);
      names.delete(id);
    },
  };
}
