export interface BudgetLimit {
  readonly calls: number;
  readonly windowMs: number;
}

export const HISTORY_BUDGET: BudgetLimit = Object.freeze({calls: 80, windowMs: 30_000});

export const HISTORY_COSTS = Object.freeze({write: 2, step: 1});

export const HISTORY_BUDGET_KEY = 'otb-history-budget';

export interface HistoryBudget {
  readonly limit: BudgetLimit;
  hasRoom(calls: number, now: number): boolean;
  spend(calls: number, now: number): void;
  fill(now: number): void;
  roomAt(calls: number, now: number): number;
}

export function lowerBudget(stored: string | null | undefined): BudgetLimit {
  if (typeof stored !== 'string' || !/^\d+$/.test(stored)) return HISTORY_BUDGET;
  const calls = Number(stored);
  return calls >= HISTORY_COSTS.write && calls < HISTORY_BUDGET.calls ? {calls, windowMs: HISTORY_BUDGET.windowMs} : HISTORY_BUDGET;
}

export function createHistoryBudget(limit: BudgetLimit = HISTORY_BUDGET): HistoryBudget {
  if (!Number.isInteger(limit.calls) || limit.calls < HISTORY_COSTS.write) throw new RangeError('The budget must have room for one write.');
  if (!(limit.windowMs > 0) || !Number.isFinite(limit.windowMs)) throw new RangeError('The window must be longer than 0 ms.');
  let spent: {readonly at: number; readonly calls: number}[] = [];
  const used = (now: number): number => {
    spent = spent.filter(entry => entry.at > now - limit.windowMs);
    return spent.reduce((sum, entry) => sum + entry.calls, 0);
  };
  return {
    limit,
    hasRoom: (calls, now) => used(now) + calls <= limit.calls,
    spend(calls, now) {
      spent.push({at: now, calls});
    },
    fill(now) {
      spent = [{at: now, calls: limit.calls}];
    },
    roomAt(calls, now) {
      if (calls > limit.calls) return Infinity;
      let over = used(now) + calls - limit.calls;
      for (const entry of spent) {
        if (over <= 0) break;
        over -= entry.calls;
        if (over <= 0) return entry.at + limit.windowMs;
      }
      return now;
    },
  };
}
