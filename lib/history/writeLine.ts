import {type HistoryBudget, HISTORY_COSTS} from './budget';

export interface LineWrite {
  readonly link: string | null;
  readonly ink?: string | null;
  readonly mode: 'push' | 'replace';
}

export interface HistoryStep {
  readonly left: string | null;
  readonly leftInk?: string | null;
  readonly direction: -1 | 1;
}

export interface WriteLineOptions {
  readonly budget: HistoryBudget;
  readonly send: (write: LineWrite) => boolean;
  readonly now: () => number;
  readonly wake: (at: number, run: () => void) => () => void;
}

export interface LineProgress {
  readonly sent: number;
  readonly total: number;
}

export interface WriteLine {
  add(write: LineWrite): void;
  waiting(): readonly LineWrite[];
  newest(): string | null | undefined;
  newestInk(): string | null | undefined;
  progress(): LineProgress | undefined;
  stepped(step: HistoryStep): void;
  flush(): void;
  clear(): void;
  subscribe(listener: () => void): () => void;
}

export function createWriteLine({budget, send, now, wake}: WriteLineOptions): WriteLine {
  let waiting: readonly LineWrite[] = [];
  let cancelWake: (() => void) | undefined;
  const listeners = new Set<() => void>();

  let sentWhileWaiting = 0;
  let progress: LineProgress | undefined;

  const tell = (): void => {
    if (waiting.length === 0) sentWhileWaiting = 0;
    const total = sentWhileWaiting + waiting.length;
    if (waiting.length === 0) progress = undefined;
    else if (progress?.sent !== sentWhileWaiting || progress.total !== total) progress = {sent: sentWhileWaiting, total};
    listeners.forEach(listener => listener());
  };

  const rest = (): void => {
    cancelWake?.();
    cancelWake = undefined;
  };

  const drain = (): void => {
    rest();
    while (waiting.length > 0 && budget.hasRoom(HISTORY_COSTS.write, now())) {
      const next = waiting[0];
      if (!send(next)) {
        budget.fill(now());
        break;
      }
      budget.spend(HISTORY_COSTS.write, now());
      waiting = waiting.slice(1);
      sentWhileWaiting++;
    }
    if (waiting.length > 0) cancelWake = wake(budget.roomAt(HISTORY_COSTS.write, now()), drain);
    tell();
  };

  return {
    add(write) {
      waiting = [...waiting, write];
      drain();
    },
    waiting: () => waiting,
    newest: () => (waiting.length > 0 ? waiting[waiting.length - 1].link : undefined),
    newestInk: () => (waiting.length > 0 ? waiting[waiting.length - 1].ink ?? null : undefined),
    progress: () => progress,
    stepped({left, leftInk, direction}) {
      budget.spend(HISTORY_COSTS.step, now());
      if (waiting.length === 0) return;
      if (direction === 1) {
        const firstPush = waiting.findIndex(write => write.mode === 'push');
        if (firstPush === 0) return;
        waiting = firstPush === -1 ? [] : waiting.slice(firstPush);
        drain();
        return;
      }
      const lastPush = waiting.reduce((found, write, index) => (write.mode === 'push' ? index : found), -1);
      waiting = lastPush === -1 ? [] : [{link: left, ...(leftInk === undefined ? {} : {ink: leftInk}), mode: 'push'}, ...waiting.slice(0, lastPush)];
      drain();
    },
    flush() {
      if (waiting.length === 0) return;
      const last = waiting[waiting.length - 1];
      const merged: LineWrite = {link: last.link, ...(last.ink === undefined ? {} : {ink: last.ink}), mode: waiting.some(write => write.mode === 'push') ? 'push' : 'replace'};
      rest();
      if (send(merged)) {
        budget.spend(HISTORY_COSTS.write, now());
        waiting = [];
      } else {
        budget.fill(now());
        waiting = [merged];
        cancelWake = wake(budget.roomAt(HISTORY_COSTS.write, now()), drain);
      }
      tell();
    },
    clear() {
      rest();
      waiting = [];
      tell();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
