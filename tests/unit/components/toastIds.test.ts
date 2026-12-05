import {describe, expect, it} from 'vitest';
import {createToastIds} from '@/components/toastIds';

const counter = () => {
  let next = 0;
  return () => `id${++next}`;
};

describe('createToastIds', () => {
  it('returns the same id for a key when its toast is still open', () => {
    const ids = createToastIds(counter());
    expect([ids.idFor('saving-changes'), ids.idFor('saving-changes'), ids.current('saving-changes')]).toEqual(['saving-changes-id1', 'saving-changes-id1', 'saving-changes-id1']);
  });

  it('returns a new id for a key when its toast closed', () => {
    const ids = createToastIds(counter());
    const first = ids.idFor('tip-zen');
    ids.closed('tip-zen', first);
    expect([ids.current('tip-zen'), ids.idFor('tip-zen')]).toEqual([undefined, 'tip-zen-id2']);
  });

  it('returns the open id when an older toast of the key reports that it closed', () => {
    const ids = createToastIds(counter());
    const first = ids.idFor('tip-zen');
    ids.closed('tip-zen', first);
    const second = ids.idFor('tip-zen');
    ids.closed('tip-zen', first);
    expect(ids.idFor('tip-zen')).toBe(second);
  });

  it('returns separate ids when two keys ask for one', () => {
    const ids = createToastIds(counter());
    expect([ids.idFor('a'), ids.idFor('b')]).toEqual(['a-id1', 'b-id2']);
  });

  it('returns ids that end in 16 random characters when no id maker is given', () => {
    const ids = createToastIds();
    const first = ids.idFor('saving-changes');
    ids.closed('saving-changes', first);
    expect(first).toMatch(/^saving-changes-[A-Za-z0-9_-]{16}$/);
    expect(ids.idFor('saving-changes')).not.toBe(first);
  });
});
