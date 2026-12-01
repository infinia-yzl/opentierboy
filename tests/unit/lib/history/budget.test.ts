import {describe, expect, it} from 'vitest';
import {HISTORY_BUDGET, HISTORY_BUDGET_KEY, HISTORY_COSTS, createHistoryBudget, lowerBudget} from '@/lib/history/budget';

describe('HISTORY_BUDGET', () => {
  it('returns 80 calls per 30 seconds, 2 calls for a write and 1 call for a step when read', () => {
    expect(HISTORY_BUDGET).toEqual({calls: 80, windowMs: 30_000});
    expect(HISTORY_COSTS).toEqual({write: 2, step: 1});
    expect(HISTORY_BUDGET_KEY).toBe('otb-history-budget');
  });
});

describe('createHistoryBudget', () => {
  it('returns room until the calls of the window reach the limit when calls are spent', () => {
    const budget = createHistoryBudget({calls: 5, windowMs: 1000});
    expect(budget.hasRoom(5, 0)).toBe(true);
    expect(budget.hasRoom(6, 0)).toBe(false);
    budget.spend(2, 0);
    budget.spend(2, 10);
    expect(budget.hasRoom(1, 20)).toBe(true);
    expect(budget.hasRoom(2, 20)).toBe(false);
    budget.spend(1, 20);
    expect(budget.hasRoom(1, 20)).toBe(false);
  });

  it('returns room again when a spent call is as old as the window', () => {
    const budget = createHistoryBudget({calls: 4, windowMs: 1000});
    budget.spend(2, 100);
    budget.spend(2, 400);
    expect(budget.hasRoom(2, 1099)).toBe(false);
    expect(budget.hasRoom(2, 1100)).toBe(true);
    expect(budget.hasRoom(4, 1399)).toBe(false);
    expect(budget.hasRoom(4, 1400)).toBe(true);
  });

  it('returns the time at which enough of the oldest calls leave the window when asked for room', () => {
    const budget = createHistoryBudget({calls: 5, windowMs: 1000});
    expect(budget.roomAt(2, 50)).toBe(50);
    budget.spend(2, 100);
    budget.spend(1, 300);
    budget.spend(2, 600);
    expect(budget.roomAt(1, 700)).toBe(1100);
    expect(budget.roomAt(2, 700)).toBe(1100);
    expect(budget.roomAt(3, 700)).toBe(1300);
    expect(budget.roomAt(5, 700)).toBe(1600);
    expect(budget.roomAt(6, 700)).toBe(Infinity);
    expect(budget.roomAt(2, 1200)).toBe(1200);
  });

  it('returns no room for a whole window when the budget is filled', () => {
    const budget = createHistoryBudget({calls: 4, windowMs: 1000});
    budget.spend(2, 100);
    budget.fill(500);
    expect(budget.hasRoom(1, 1499)).toBe(false);
    expect(budget.roomAt(2, 600)).toBe(1500);
    expect(budget.hasRoom(4, 1500)).toBe(true);
  });

  it('returns the default limit when created without a limit', () => {
    expect(createHistoryBudget().limit).toBe(HISTORY_BUDGET);
  });

  it.each([
    ['1 call', {calls: 1, windowMs: 1000}],
    ['2.5 calls', {calls: 2.5, windowMs: 1000}],
    ['a window of 0 ms', {calls: 4, windowMs: 0}],
    ['a window without an end', {calls: 4, windowMs: Infinity}],
    ['a window that is not a number', {calls: 4, windowMs: Number.NaN}],
  ])('throws a RangeError when the limit has %s', (_, limit) => {
    expect(() => createHistoryBudget(limit)).toThrow(RangeError);
  });
});

describe('lowerBudget', () => {
  it.each([['2', 2], ['4', 4], ['79', 79]])('returns %s calls per 30 seconds when the stored value is that number', (stored, calls) => {
    expect(lowerBudget(stored)).toEqual({calls, windowMs: 30_000});
  });

  it.each([['1'], ['0'], ['80'], ['81'], ['1000'], ['4.5'], ['-4'], ['4 '], ['four'], [''], [null], [undefined]])('returns the default limit when the stored value is %j', stored => {
    expect(lowerBudget(stored)).toBe(HISTORY_BUDGET);
  });
});
