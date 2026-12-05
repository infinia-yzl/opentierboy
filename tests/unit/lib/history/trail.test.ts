import {describe, expect, it} from 'vitest';
import {createTrail} from '@/lib/history/trail';

function trailOf(...links: (string | null)[]) {
  const trail = createTrail(links[0]);
  links.slice(1).forEach(link => trail.pushed(link));
  return trail;
}

describe('createTrail', () => {
  it('returns the start as the current entry when created', () => {
    expect(createTrail('a').current()).toBe('a');
    expect(createTrail(null).current()).toBeNull();
  });

  it('returns the pushed link as the current entry when a link is pushed', () => {
    const trail = trailOf('a', 'b');
    expect(trail.current()).toBe('b');
  });

  it('returns the replaced link as the current entry, and the entry before it unchanged, when the current entry is replaced', () => {
    const trail = trailOf('a', 'b');
    trail.replaced('b2');
    expect(trail.current()).toBe('b2');
    expect(trail.stepped('a')).toBe(-1);
    expect(trail.current()).toBe('a');
    expect(trail.stepped('b2')).toBe(1);
  });

  it('returns -1 for a step to the entry before and 1 for a step to the entry after when the links differ', () => {
    const trail = trailOf('a', 'b', 'c');
    expect(trail.stepped('b')).toBe(-1);
    expect(trail.stepped('a')).toBe(-1);
    expect(trail.stepped('b')).toBe(1);
    expect(trail.stepped('c')).toBe(1);
    expect(trail.current()).toBe('c');
  });

  it('returns the entries after the current one as dropped when a link is pushed after a step back', () => {
    const trail = trailOf('a', 'b', 'c');
    trail.stepped('b');
    trail.pushed('d');
    expect(trail.stepped('b')).toBe(-1);
    expect(trail.stepped('d')).toBe(1);
    expect(trail.stepped('c')).toBe(-1);
    expect(trail.current()).toBe('c');
  });

  it('returns the hint, or -1 without a hint, when the entry before and the entry after have the same link', () => {
    const middle = () => {
      const trail = trailOf('x', 'y', 'x');
      trail.stepped('y');
      return trail;
    };
    const back = middle();
    expect(back.stepped('x')).toBe(-1);
    expect(back.stepped('y')).toBe(1);
    const hinted = middle();
    expect(hinted.stepped('x', 1)).toBe(1);
    expect(hinted.stepped('y')).toBe(-1);
    const hintedBack = middle();
    expect(hintedBack.stepped('x', -1)).toBe(-1);
    expect(hintedBack.stepped('y', 1)).toBe(1);
  });

  it('returns -1 and the nearest earlier entry when a step jumps back over two entries', () => {
    const trail = trailOf('a', 'b', 'c', 'd');
    expect(trail.stepped('a')).toBe(-1);
    expect(trail.current()).toBe('a');
    expect(trail.stepped('b')).toBe(1);
  });

  it('returns 1 when a step jumps forward over two entries', () => {
    const trail = trailOf('a', 'b', 'c', 'd');
    trail.stepped('c');
    trail.stepped('b');
    trail.stepped('a');
    expect(trail.stepped('d')).toBe(1);
    expect(trail.stepped('c')).toBe(-1);
  });

  it('returns the earlier entry when a link lies before and after the current entry and no hint says forward', () => {
    const trail = trailOf('x', 'a', 'b', 'c', 'x');
    trail.stepped('c');
    trail.stepped('b');
    expect(trail.stepped('x')).toBe(-1);
    expect(trail.stepped('a')).toBe(1);
    const hinted = trailOf('x', 'a', 'b', 'c', 'x');
    hinted.stepped('c');
    hinted.stepped('b');
    expect(hinted.stepped('x', 1)).toBe(1);
    expect(hinted.stepped('c')).toBe(-1);
  });

  it('returns -1 and a new first entry when a step arrives on a link that the trail has not seen', () => {
    const trail = trailOf('a', 'b');
    expect(trail.stepped('older')).toBe(-1);
    expect(trail.current()).toBe('older');
    expect(trail.stepped('b')).toBe(1);
    expect(trail.stepped('older')).toBe(-1);
  });

  it('returns 1 and a new last entry when a step with the hint forward arrives on a link that the trail has not seen', () => {
    const trail = trailOf('a', 'b');
    trail.stepped('a');
    expect(trail.stepped('newer', 1)).toBe(1);
    expect(trail.current()).toBe('newer');
    expect(trail.stepped('a')).toBe(-1);
  });

  it('returns 1 and a new last entry when the hint says forward and only an earlier entry has that link', () => {
    const trail = trailOf('a', 'b', 'c');
    expect(trail.stepped('a', 1)).toBe(1);
    expect(trail.current()).toBe('a');
    expect(trail.stepped('c')).toBe(-1);
    expect(trail.stepped('b')).toBe(-1);
    expect(trail.stepped('a')).toBe(-1);
  });

  it('returns -1 and a new first entry when the hint says back and only a later entry has that link', () => {
    const trail = trailOf('a', 'b', 'c');
    trail.stepped('b');
    trail.stepped('a');
    expect(trail.stepped('c', -1)).toBe(-1);
    expect(trail.current()).toBe('c');
    expect(trail.stepped('a')).toBe(1);
    expect(trail.stepped('b')).toBe(1);
  });

  it('returns the hint when the hint and the neighbouring entries disagree', () => {
    const trail = trailOf('a', 'b', 'c');
    trail.stepped('b');
    expect(trail.stepped('a', 1)).toBe(1);
    expect(trail.stepped('b')).toBe(-1);
    expect(trail.stepped('a')).toBe(-1);
  });

  it('returns 1 when the next entry has the link and an entry further back has that link too', () => {
    const trail = trailOf('x', 'a', 'b', 'x');
    trail.stepped('b');
    expect(trail.stepped('x')).toBe(1);
    expect(trail.stepped('b')).toBe(-1);
    expect(trail.stepped('a')).toBe(-1);
    expect(trail.stepped('x')).toBe(-1);
  });

  it('returns the entries ahead as dropped when a step with the hint forward arrives on a link that the trail has not seen', () => {
    const trail = trailOf('a', 'b', 'c');
    trail.stepped('b');
    expect(trail.stepped('z', 1)).toBe(1);
    expect(trail.stepped('c')).toBe(-1);
  });

  it('returns one entry, the given link, when the trail is reset', () => {
    const trail = trailOf('a', 'b', 'c');
    trail.reset('z');
    expect(trail.current()).toBe('z');
    expect(trail.stepped('b')).toBe(-1);
    expect(trail.current()).toBe('b');
    expect(trail.stepped('z')).toBe(1);
  });

  it('returns steps between entries without a list when a link is null', () => {
    const trail = trailOf(null, 'a');
    expect(trail.stepped(null)).toBe(-1);
    expect(trail.current()).toBeNull();
    expect(trail.stepped('a')).toBe(1);
  });
});

describe('createTrail with entries', () => {
  interface Entry {
    readonly link: string;
    readonly ink: string | null;
  }
  const same = (a: Entry, b: Entry) => a.link === b.link && a.ink === b.ink;

  it('returns Back when the arrived entry equals the entry before by its fields', () => {
    const trail = createTrail<Entry>({link: 'a', ink: null}, same);
    trail.pushed({link: 'a', ink: '1.x'});
    expect(trail.stepped({link: 'a', ink: null})).toBe(-1);
    expect(trail.current()).toEqual({link: 'a', ink: null});
  });

  it('returns Forward when the arrived entry differs only by its ink from the current entry', () => {
    const trail = createTrail<Entry>({link: 'a', ink: null}, same);
    trail.pushed({link: 'a', ink: '1.x'});
    trail.stepped({link: 'a', ink: null});
    expect(trail.stepped({link: 'a', ink: '1.x'})).toBe(1);
  });
});
