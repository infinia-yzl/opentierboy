import {describe, expect, it} from 'vitest';
import {inkAddressLength, inkInSearch, inkParam} from '@/lib/scribble/address';

describe('inkParam', () => {
  it.each([null, undefined, ''])('returns null when the value is %j', (value) => {
    expect(inkParam(value)).toBeNull();
  });

  it('returns the value with + for each space when the address read + as a space', () => {
    expect(inkParam('1.ab cd e')).toBe('1.ab+cd+e');
  });
});

describe('inkInSearch', () => {
  it('returns null when the search has no ink value', () => {
    expect(inkInSearch('?state=3.abc')).toBeNull();
    expect(inkInSearch('')).toBeNull();
  });

  it('returns the value with its + characters when the search has state and ink', () => {
    expect(inkInSearch('?state=3.a+b&ink=1.c+d$e-')).toBe('1.c+d$e-');
  });

  it('returns the first value when the search has two ink values', () => {
    expect(inkInSearch('?ink=1.first&ink=1.second')).toBe('1.first');
  });
});

describe('inkAddressLength', () => {
  it('returns 0 when there is no ink', () => {
    expect(inkAddressLength(null)).toBe(0);
  });

  it('returns the length of the value and of "&ink=" when there is ink', () => {
    expect(inkAddressLength('1.abc')).toBe('&ink=1.abc'.length);
  });
});
