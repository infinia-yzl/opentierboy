import {describe, expect, it} from 'vitest';
import {createNotAddedNotices} from '@/components/notAddedNotices';

const counter = () => {
  let next = 0;
  return () => `id${++next}`;
};

describe('createNotAddedNotices', () => {
  it('returns one notice with every name when files are refused while the notice is open', () => {
    const notices = createNotAddedNotices<'list'>(counter());
    notices.add('list', ['a.png']);
    expect(notices.add('list', ['b.png', 'c.png'])).toEqual({id: 'files-not-added-list-id1', names: ['a.png', 'b.png', 'c.png']});
  });

  it('returns a notice with a new id and only the new names when files are refused after the notice closed', () => {
    const notices = createNotAddedNotices<'list'>(counter());
    const first = notices.add('list', ['a.png']);
    notices.closed('list', first.id);
    expect(notices.add('list', ['b.png'])).toEqual({id: 'files-not-added-list-id2', names: ['b.png']});
  });

  it('returns the open notice when an older notice of the same reason reports that it closed', () => {
    const notices = createNotAddedNotices<'list'>(counter());
    const first = notices.add('list', ['a.png']);
    notices.closed('list', first.id);
    notices.add('list', ['b.png']);
    notices.closed('list', first.id);
    expect(notices.add('list', ['c.png'])).toEqual({id: 'files-not-added-list-id2', names: ['b.png', 'c.png']});
  });

  it('returns separate notices when files are refused for two reasons', () => {
    const notices = createNotAddedNotices<'list' | 'history'>(counter());
    notices.add('list', ['a.png']);
    expect(notices.add('history', ['b.png'])).toEqual({id: 'files-not-added-history-id2', names: ['b.png']});
  });

  it('returns ids of 16 random characters when no id maker is given', () => {
    const notices = createNotAddedNotices<'list'>();
    const first = notices.add('list', ['a.png']);
    notices.closed('list', first.id);
    const second = notices.add('list', ['b.png']);
    expect(first.id).toMatch(/^files-not-added-list-[A-Za-z0-9_-]{16}$/);
    expect(second.id).not.toBe(first.id);
  });
});
