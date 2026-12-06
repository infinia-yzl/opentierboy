import {describe, expect, it} from 'vitest';
import {skippedLast, withSkip} from '@/lib/phone/queue';

describe('skippedLast', () => {
  it('returns the queue with the skipped items at the end, in the order they were skipped, when two items were skipped', () => {
    expect(skippedLast(['a', 'b', 'c', 'd'], ['c', 'a'])).toEqual(['b', 'd', 'c', 'a']);
  });

  it('returns the queue as it is when a skipped item has left the queue', () => {
    expect(skippedLast(['a', 'b'], ['z'])).toEqual(['a', 'b']);
  });
});

describe('withSkip', () => {
  it('returns the item at the end when it was skipped before', () => {
    expect(withSkip(['a', 'b'], 'a')).toEqual(['b', 'a']);
  });
});
