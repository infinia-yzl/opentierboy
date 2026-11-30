export interface Trail {
  current(): string | null;
  pushed(link: string | null): void;
  replaced(link: string | null): void;
  stepped(arrived: string | null, hint?: -1 | 1): -1 | 1;
  reset(link: string | null): void;
}

export function createTrail(start: string | null): Trail {
  let entries: (string | null)[] = [start];
  let at = 0;

  const inferred = (before: number, after: number): -1 | 1 => {
    const backNext = before !== -1 && before === at - 1;
    const forwardNext = after === at + 1;
    if (backNext !== forwardNext) return backNext ? -1 : 1;
    return before === -1 && after !== -1 ? 1 : -1;
  };

  return {
    current: () => entries[at],
    pushed(link) {
      entries = [...entries.slice(0, at + 1), link];
      at++;
    },
    replaced(link) {
      entries = entries.map((entry, index) => (index === at ? link : entry));
    },
    stepped(arrived, hint) {
      const before = at > 0 ? entries.lastIndexOf(arrived, at - 1) : -1;
      const after = entries.indexOf(arrived, at + 1);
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
    reset(link) {
      entries = [link];
      at = 0;
    },
  };
}
