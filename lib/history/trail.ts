export interface Trail<T> {
  current(): T;
  pushed(entry: T): void;
  replaced(entry: T): void;
  stepped(arrived: T, hint?: -1 | 1): -1 | 1;
  reset(entry: T): void;
}

export function createTrail<T>(start: T, same: (a: T, b: T) => boolean = Object.is): Trail<T> {
  let entries: T[] = [start];
  let at = 0;

  const lastBefore = (entry: T, end: number): number => {
    for (let index = end; index >= 0; index--) if (same(entries[index], entry)) return index;
    return -1;
  };

  const firstAfter = (entry: T, start: number): number => {
    for (let index = start; index < entries.length; index++) if (same(entries[index], entry)) return index;
    return -1;
  };

  const inferred = (before: number, after: number): -1 | 1 => {
    const backNext = before !== -1 && before === at - 1;
    const forwardNext = after === at + 1;
    if (backNext !== forwardNext) return backNext ? -1 : 1;
    return before === -1 && after !== -1 ? 1 : -1;
  };

  return {
    current: () => entries[at],
    pushed(entry) {
      entries = [...entries.slice(0, at + 1), entry];
      at++;
    },
    replaced(entry) {
      entries = entries.map((existing, index) => (index === at ? entry : existing));
    },
    stepped(arrived, hint) {
      const before = at > 0 ? lastBefore(arrived, at - 1) : -1;
      const after = firstAfter(arrived, at + 1);
      const direction = hint ?? inferred(before, after);
      if (direction === -1) {
        if (before === -1) entries = [arrived, ...entries.slice(at)];
        at = Math.max(before, 0);
      } else {
        if (after === -1) entries = [...entries.slice(0, at + 1), arrived];
        at = after === -1 ? at + 1 : after;
      }
      return direction;
    },
    reset(entry) {
      entries = [entry];
      at = 0;
    },
  };
}
