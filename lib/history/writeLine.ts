import {type HistoryBudget, HISTORY_COSTS} from './budget';

export interface LineWrite {
  readonly link: string | null;
  readonly mode: 'push' | 'replace';
}

export interface HistoryStep {
  readonly left: string | null;
  readonly direction: -1 | 1;
}

export interface WriteLineOptions {
  readonly budget: HistoryBudget;
  readonly send: (write: LineWrite) => boolean;
  readonly now: () => number;
  readonly wake: (at: number, run: () => void) => () => void;
}

export interface WriteLine {
  add(write: LineWrite): void;
  waiting(): readonly LineWrite[];
  newest(): string | null | undefined;
  stepped(step: HistoryStep): void;
  flush(): void;
  clear(): void;
  subscribe(listener: () => void): () => void;
}

export function createWriteLine({budget, send, now, wake}: WriteLineOptions): WriteLine {
  let waiting: readonly LineWrite[] = [];
  let cancelWake: (() => void) | undefined;
  const listeners = new Set<() => void>();

  const tell = (): void => listeners.forEach(listener => listener());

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
    stepped({left, direction}) {
      budget.spend(HISTORY_COSTS.step, now());
      if (waiting.length === 0 || direction === 1) return;
      const lastPush = waiting.reduce((found, write, index) => (write.mode === 'push' ? index : found), -1);
      waiting = lastPush === -1 ? [] : [{link: left, mode: 'push'}, ...waiting.slice(0, lastPush)];
      drain();
    },
    flush() {
      if (waiting.length === 0) return;
      const last = waiting[waiting.length - 1];
      const merged: LineWrite = {link: last.link, mode: waiting.some(write => write.mode === 'push') ? 'push' : 'replace'};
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
