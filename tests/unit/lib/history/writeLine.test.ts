import {describe, expect, it} from 'vitest';
import {createHistoryBudget} from '@/lib/history/budget';
import {type LineWrite, type WriteLine, createWriteLine} from '@/lib/history/writeLine';
import {seededRandom} from '../../support/random-states';

const WINDOW = 1000;
const push = (link: string | null): LineWrite => ({link, mode: 'push'});
const replace = (link: string | null): LineWrite => ({link, mode: 'replace'});

interface Bench {
  readonly line: WriteLine;
  readonly sent: {write: LineWrite; at: number}[];
  readonly told: {count: number};
  readonly wakes: () => number[];
  refuseNext(count: number): void;
  advanceTo(time: number): void;
  runWakesEarly(): void;
}

function bench(calls = 4): Bench {
  let time = 0;
  let refusals = 0;
  const sent: {write: LineWrite; at: number}[] = [];
  const told = {count: 0};
  let wakes: {at: number; run: () => void; open: boolean}[] = [];
  const line = createWriteLine({
    budget: createHistoryBudget({calls, windowMs: WINDOW}),
    send(write) {
      if (refusals > 0) {
        refusals--;
        return false;
      }
      sent.push({write, at: time});
      return true;
    },
    now: () => time,
    wake(at, run) {
      const entry = {at, run, open: true};
      wakes.push(entry);
      return () => {
        entry.open = false;
      };
    },
  });
  line.subscribe(() => {
    told.count++;
  });
  const due = (until: number): typeof wakes => wakes.filter(entry => entry.open && entry.at <= until).sort((a, b) => a.at - b.at);
  return {
    line,
    sent,
    told,
    wakes: () => wakes.filter(entry => entry.open).map(entry => entry.at),
    refuseNext(count) {
      refusals = count;
    },
    advanceTo(to) {
      let runs = 0;
      for (let next = due(to)[0]; next !== undefined; next = due(to)[0]) {
        if (++runs > 10_000) throw new Error(`The line woke 10,000 times before ${to} ms: a wake leads to the same wake again.`);
        time = Math.max(time, next.at);
        next.open = false;
        next.run();
      }
      time = to;
    },
    runWakesEarly() {
      const open = wakes.filter(entry => entry.open);
      wakes = [];
      open.forEach(entry => entry.run());
    },
  };
}

const links = (writes: readonly LineWrite[]): (string | null)[] => writes.map(write => write.link);
const sentLinks = (test: Bench): (string | null)[] => test.sent.map(entry => entry.write.link);

describe('createWriteLine: add', () => {
  it('returns each write sent at once, in order, when the budget has room', () => {
    const test = bench();
    test.line.add(push('a'));
    expect(test.sent).toEqual([{write: push('a'), at: 0}]);
    test.line.add(replace('b'));
    expect(test.sent).toEqual([{write: push('a'), at: 0}, {write: replace('b'), at: 0}]);
    expect(test.line.waiting()).toEqual([]);
    expect(test.line.newest()).toBeUndefined();
    expect(test.wakes()).toEqual([]);
  });

  it('returns the third write as waiting, and its link as the newest, when the budget has room for 2 writes', () => {
    const test = bench();
    ['a', 'b', 'c'].forEach(link => test.line.add(push(link)));
    expect(sentLinks(test)).toEqual(['a', 'b']);
    expect(test.line.waiting()).toEqual([push('c')]);
    expect(test.line.newest()).toBe('c');
    expect(test.wakes()).toEqual([WINDOW]);
  });

  it('returns each waiting write sent as its own write, oldest first, when the window has room again', () => {
    const test = bench();
    test.line.add(push('a'));
    test.advanceTo(300);
    ['b', 'c', 'd', 'e'].forEach(link => test.line.add(push(link)));
    expect(sentLinks(test)).toEqual(['a', 'b']);
    test.advanceTo(999);
    expect(sentLinks(test)).toEqual(['a', 'b']);
    test.advanceTo(1000);
    expect(test.sent.slice(2)).toEqual([{write: push('c'), at: 1000}]);
    expect(links(test.line.waiting())).toEqual(['d', 'e']);
    expect(test.line.newest()).toBe('e');
    test.advanceTo(1300);
    expect(test.sent.slice(3)).toEqual([{write: push('d'), at: 1300}]);
    test.advanceTo(2000);
    expect(test.sent.slice(4)).toEqual([{write: push('e'), at: 2000}]);
    expect(test.line.waiting()).toEqual([]);
    expect(test.line.newest()).toBeUndefined();
    expect(test.wakes()).toEqual([]);
  });

  it('returns null as the newest link when the newest waiting write has no list', () => {
    const test = bench();
    ['a', 'b'].forEach(link => test.line.add(push(link)));
    test.line.add(push(null));
    expect(test.line.newest()).toBeNull();
  });

  it('returns a waiting replace write in its place in the order when it was added between two push writes', () => {
    const test = bench();
    ['a', 'b'].forEach(link => test.line.add(push(link)));
    test.line.add(push('c'));
    test.line.add(replace('c2'));
    test.line.add(push('d'));
    test.advanceTo(3000);
    expect(test.sent.slice(2).map(entry => entry.write)).toEqual([push('c'), replace('c2'), push('d')]);
  });

  it('returns nothing sent, and a new wake, when a wake runs before the window has room', () => {
    const test = bench();
    ['a', 'b', 'c'].forEach(link => test.line.add(push(link)));
    test.runWakesEarly();
    expect(sentLinks(test)).toEqual(['a', 'b']);
    expect(test.wakes()).toEqual([WINDOW]);
  });

  it('returns every write sent once, in order, within the limit of every window, when 300 writes arrive at random times', () => {
    const random = seededRandom(5);
    const test = bench(6);
    let time = 0;
    const added: string[] = [];
    for (let index = 0; index < 300; index++) {
      time += Math.floor(random() * 250);
      test.advanceTo(time);
      added.push(`w${index}`);
      test.line.add(push(`w${index}`));
    }
    test.advanceTo(time + 300 * WINDOW);
    expect(sentLinks(test)).toEqual(added);
    expect(test.line.waiting()).toEqual([]);
    test.sent.forEach((entry, index) => {
      const inWindow = test.sent.filter(other => other.at <= entry.at && other.at > entry.at - WINDOW).length;
      expect(inWindow * 2, `write ${index}`).toBeLessThanOrEqual(6);
    });
  });
});

describe('createWriteLine: stepped', () => {
  function waitingAfter(...waiting: LineWrite[]): Bench {
    const test = bench();
    ['s1', 's2'].forEach(link => test.line.add(push(link)));
    waiting.forEach(write => test.line.add(write));
    return test;
  }
  const back = (left: string | null) => ({left, direction: -1} as const);
  const forward = (left: string | null) => ({left, direction: 1} as const);

  it('returns the left step at the front, and the line without its newest write, when Back arrives while 3 writes wait', () => {
    const test = waitingAfter(push('w1'), push('w2'), push('w3'));
    test.line.stepped(back('s2'));
    expect(test.line.waiting()).toEqual([push('s2'), push('w1'), push('w2')]);
    expect(test.line.newest()).toBe('w2');
    expect(sentLinks(test)).toEqual(['s1', 's2']);
  });

  it('returns one write fewer on screen for each Back when Back arrives twice', () => {
    const test = waitingAfter(push('w1'), push('w2'), push('w3'));
    test.line.stepped(back('s2'));
    test.line.stepped(back('s1'));
    expect(links(test.line.waiting())).toEqual(['s1', 's2', 'w1']);
    expect(test.line.newest()).toBe('w1');
  });

  it('returns the left step as the only waiting write when Back arrives while 1 write waits', () => {
    const test = waitingAfter(push('w1'));
    test.line.stepped(back('s2'));
    expect(test.line.waiting()).toEqual([push('s2')]);
    expect(test.line.newest()).toBe('s2');
  });

  it('returns each step of the line sent in order after Back when the window has room again', () => {
    const test = waitingAfter(push('w1'), push('w2'), push('w3'));
    test.line.stepped(back('s2'));
    test.advanceTo(10 * WINDOW);
    expect(sentLinks(test)).toEqual(['s1', 's2', 's2', 'w1', 'w2']);
    expect(test.line.waiting()).toEqual([]);
  });

  it('returns the line without the newest push and the replace writes after it when Back arrives', () => {
    const test = waitingAfter(push('w1'), replace('w1b'), push('w2'), replace('w2b'), replace('w2c'));
    test.line.stepped(back('s2'));
    expect(test.line.waiting()).toEqual([push('s2'), push('w1'), replace('w1b')]);
  });

  it('returns an empty line when Back arrives while only replace writes wait', () => {
    const test = waitingAfter(replace('s2b'), replace('s2c'));
    test.line.stepped(back('s2'));
    expect(test.line.waiting()).toEqual([]);
    expect(test.line.newest()).toBeUndefined();
    expect(test.wakes()).toEqual([]);
  });

  it('returns a null link at the front when Back leaves a step without a list', () => {
    const test = waitingAfter(push('w1'), push('w2'));
    test.line.stepped(back(null));
    expect(test.line.waiting()).toEqual([push(null), push('w1')]);
  });

  it('returns the line unchanged when Forward arrives while writes wait', () => {
    const test = waitingAfter(push('w1'), push('w2'), push('w3'));
    test.line.stepped(back('s2'));
    test.line.stepped(forward('s1'));
    expect(links(test.line.waiting())).toEqual(['s2', 'w1', 'w2']);
    expect(test.line.newest()).toBe('w2');
    expect(test.wakes()).toEqual([WINDOW]);
  });

  it('returns the line from its first push when Forward arrives while a replace write of the left step waits', () => {
    const test = waitingAfter(replace('s2b'), push('w1'), replace('w1b'));
    test.line.stepped(forward('s1'));
    expect(test.line.waiting()).toEqual([push('w1'), replace('w1b')]);
    expect(test.line.newest()).toBe('w1b');
  });

  it('returns an empty line when Forward arrives while only replace writes wait', () => {
    const test = waitingAfter(replace('s2b'), replace('s2c'));
    test.line.stepped(forward('s1'));
    expect(test.line.waiting()).toEqual([]);
    expect(test.wakes()).toEqual([]);
    test.advanceTo(10 * WINDOW);
    expect(sentLinks(test)).toEqual(['s1', 's2']);
  });

  it('returns an empty line when Back or Forward arrives while no write waits', () => {
    const test = bench();
    test.line.stepped(back('a'));
    test.line.stepped(forward('b'));
    expect(test.line.waiting()).toEqual([]);
    expect(test.sent).toEqual([]);
  });

  it('returns 1 call spent for a step when two steps and a write leave room for no second write', () => {
    const test = bench(5);
    test.line.stepped(back('b'));
    test.line.stepped(forward('a'));
    test.line.add(push('c'));
    expect(sentLinks(test)).toEqual(['c']);
    test.line.add(push('d'));
    expect(links(test.line.waiting())).toEqual(['d']);
    expect(test.wakes()).toEqual([WINDOW]);
  });
});

describe('createWriteLine: a refused write', () => {
  it('returns the refused write at the front and a wake one whole window later when the browser refuses it', () => {
    const test = bench();
    test.refuseNext(1);
    test.advanceTo(200);
    test.line.add(push('a'));
    test.line.add(push('b'));
    expect(test.sent).toEqual([]);
    expect(links(test.line.waiting())).toEqual(['a', 'b']);
    expect(test.line.newest()).toBe('b');
    expect(test.wakes()).toEqual([200 + WINDOW]);
    test.advanceTo(200 + WINDOW - 1);
    expect(test.sent).toEqual([]);
    test.advanceTo(200 + WINDOW);
    expect(sentLinks(test)).toEqual(['a', 'b']);
    expect(test.line.waiting()).toEqual([]);
  });

  it('returns the writes in their order when the browser refuses twice in a row', () => {
    const test = bench();
    test.refuseNext(2);
    ['a', 'b', 'c'].forEach(link => test.line.add(push(link)));
    test.advanceTo(WINDOW);
    expect(test.sent).toEqual([]);
    test.advanceTo(2 * WINDOW);
    expect(sentLinks(test)).toEqual(['a', 'b']);
    test.advanceTo(3 * WINDOW);
    expect(sentLinks(test)).toEqual(['a', 'b', 'c']);
  });
});

describe('createWriteLine: flush and clear', () => {
  it('returns one push of the newest list, and an empty line, when the line is flushed while writes wait', () => {
    const test = bench();
    ['a', 'b', 'c', 'd'].forEach(link => test.line.add(push(link)));
    test.line.add(replace('d2'));
    test.line.flush();
    expect(test.sent.slice(2).map(entry => entry.write)).toEqual([push('d2')]);
    expect(test.line.waiting()).toEqual([]);
    expect(test.wakes()).toEqual([]);
    test.advanceTo(10 * WINDOW);
    expect(test.sent).toHaveLength(3);
  });

  it('returns one replace of the newest list when the line is flushed while only replace writes wait', () => {
    const test = bench();
    ['a', 'b'].forEach(link => test.line.add(push(link)));
    test.line.add(replace('b2'));
    test.line.add(replace('b3'));
    test.line.flush();
    expect(test.sent.slice(2).map(entry => entry.write)).toEqual([replace('b3')]);
  });

  it('returns the merged write as the only waiting write, sent one window later, when the browser refuses the flush', () => {
    const test = bench();
    ['a', 'b', 'c', 'd'].forEach(link => test.line.add(push(link)));
    test.refuseNext(1);
    test.line.flush();
    expect(test.line.waiting()).toEqual([push('d')]);
    expect(test.line.newest()).toBe('d');
    expect(test.wakes()).toEqual([WINDOW]);
    test.advanceTo(WINDOW);
    expect(sentLinks(test)).toEqual(['a', 'b', 'd']);
    expect(test.line.waiting()).toEqual([]);
  });

  it('returns a later write as waiting when a flush has spent the calls of a write', () => {
    const test = bench(6);
    ['a', 'b', 'c', 'd'].forEach(link => test.line.add(push(link)));
    test.advanceTo(WINDOW / 2);
    test.line.flush();
    expect(sentLinks(test)).toEqual(['a', 'b', 'c', 'd']);
    test.advanceTo(WINDOW);
    test.line.add(push('e'));
    test.line.add(push('f'));
    test.line.add(push('g'));
    expect(sentLinks(test)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(links(test.line.waiting())).toEqual(['g']);
    expect(test.wakes()).toEqual([WINDOW + WINDOW / 2]);
  });

  it('returns nothing sent when an empty line is flushed', () => {
    const test = bench();
    test.line.flush();
    expect(test.sent).toEqual([]);
  });

  it('returns an empty line and nothing sent later when the line is cleared while writes wait', () => {
    const test = bench();
    ['a', 'b', 'c', 'd'].forEach(link => test.line.add(push(link)));
    test.line.clear();
    expect(test.line.waiting()).toEqual([]);
    expect(test.line.newest()).toBeUndefined();
    expect(test.wakes()).toEqual([]);
    test.advanceTo(10 * WINDOW);
    expect(sentLinks(test)).toEqual(['a', 'b']);
  });
});

describe('createWriteLine: progress', () => {
  it('returns no progress when every write is sent at once', () => {
    const test = bench();
    test.line.add(push('a'));
    test.line.add(push('b'));
    expect(test.line.progress()).toBeUndefined();
  });

  it('returns 0 of 1 when the first write joins the waiting ones', () => {
    const test = bench();
    ['a', 'b', 'c'].forEach(link => test.line.add(push(link)));
    expect(test.line.progress()).toEqual({sent: 0, total: 1});
  });

  it('returns 2 of 3, and then no progress, when the windows pass while 3 writes wait', () => {
    const test = bench();
    ['a', 'b', 'c', 'd', 'e'].forEach(link => test.line.add(push(link)));
    expect(test.line.progress()).toEqual({sent: 0, total: 3});
    test.advanceTo(WINDOW);
    expect(test.line.progress()).toEqual({sent: 2, total: 3});
    test.advanceTo(2 * WINDOW);
    expect(test.line.progress()).toBeUndefined();
  });

  it('returns a larger total when a write is added while others wait', () => {
    const test = bench();
    ['a', 'b', 'c', 'd', 'e'].forEach(link => test.line.add(push(link)));
    test.advanceTo(WINDOW);
    test.line.add(push('f'));
    expect(test.line.progress()).toEqual({sent: 2, total: 4});
  });

  it('returns the count from 0 again when writes wait a second time', () => {
    const test = bench();
    ['a', 'b', 'c'].forEach(link => test.line.add(push(link)));
    test.advanceTo(WINDOW);
    expect(test.line.progress()).toBeUndefined();
    ['d', 'e', 'f'].forEach(link => test.line.add(push(link)));
    expect(test.line.progress()).toEqual({sent: 0, total: 2});
  });

  it('returns the same total when Back swaps the newest waiting write for the left step', () => {
    const test = bench();
    ['a', 'b', 'c', 'd'].forEach(link => test.line.add(push(link)));
    test.line.stepped({left: 'b', direction: -1});
    expect(test.line.progress()).toEqual({sent: 0, total: 2});
  });

  it('returns no progress when the line is flushed or cleared while writes wait', () => {
    const flushed = bench();
    ['a', 'b', 'c'].forEach(link => flushed.line.add(push(link)));
    flushed.line.flush();
    expect(flushed.line.progress()).toBeUndefined();
    const cleared = bench();
    ['a', 'b', 'c'].forEach(link => cleared.line.add(push(link)));
    cleared.line.clear();
    expect(cleared.line.progress()).toBeUndefined();
  });

  it('returns the same object when the line changes and the counts stay the same', () => {
    const test = bench();
    ['a', 'b', 'c'].forEach(link => test.line.add(push(link)));
    const first = test.line.progress();
    test.line.stepped({left: 'b', direction: -1});
    expect(test.told.count).toBeGreaterThan(3);
    expect(test.line.progress()).toBe(first);
  });
});

describe('createWriteLine: subscribe', () => {
  it('returns one call of the listener per change of the line, and none for a Forward, when a listener subscribes and leaves', () => {
    const calls: number[] = [];
    const test = bench();
    const leave = test.line.subscribe(() => calls.push(test.line.waiting().length));
    test.line.add(push('a'));
    test.line.add(push('b'));
    test.line.add(push('c'));
    test.line.add(push('d'));
    test.line.stepped({left: 'b', direction: -1});
    test.line.stepped({left: 'a', direction: 1});
    test.line.flush();
    test.line.clear();
    expect(calls).toEqual([0, 0, 1, 2, 2, 0, 0]);
    leave();
    test.line.add(push('e'));
    expect(calls).toHaveLength(7);
    expect(test.told.count).toBe(8);
  });
});

describe('createWriteLine: ink', () => {
  const inked = (link: string, ink: string | null, mode: LineWrite['mode'] = 'push'): LineWrite => ({link, ink, mode});

  it('returns the ink of the newest waiting write, and undefined when nothing waits', () => {
    const {line} = bench(2);
    expect(line.newestInk()).toBeUndefined();
    line.add(inked('a', '1.x'));
    line.add(inked('a', '1.y', 'replace'));
    expect(line.newestInk()).toBe('1.y');
  });

  it('returns null as the newest ink when the newest waiting write has no ink', () => {
    const {line} = bench(2);
    line.add(inked('a', '1.x'));
    line.add(push('b'));
    expect(line.newestInk()).toBeNull();
  });

  it('returns the left step with its ink at the front when Back arrives while writes wait', () => {
    const {line} = bench(2);
    line.add(inked('a', '1.x'));
    line.add(inked('b', '1.x'));
    line.add(inked('c', '1.y'));
    line.stepped({left: 'a', leftInk: '1.x', direction: -1});
    expect(line.waiting()).toEqual([inked('a', '1.x'), inked('b', '1.x')]);
  });

  it('returns one replace with the newest ink when the line is flushed while only replace ink writes wait', () => {
    const {line, sent} = bench(2);
    line.add(inked('a', '1.x'));
    line.add(inked('a', '1.y', 'replace'));
    line.add(inked('a', '1.z', 'replace'));
    line.flush();
    expect(sent.map(({write}) => write)).toEqual([inked('a', '1.x'), inked('a', '1.z', 'replace')]);
  });
});
