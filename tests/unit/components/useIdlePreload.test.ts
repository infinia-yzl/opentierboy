import {describe, expect, it} from 'vitest';
import {preloadInOrder} from '@/components/useIdlePreload';

const recorder = () => {
  const started: string[] = [];
  const loader = (name: string, fails = false) => async () => {
    started.push(name);
    if (fails) throw new Error(`${name} did not load`);
    return name;
  };
  return {started, loader};
};

describe('preloadInOrder', () => {
  it('returns after each loader has run one at a time in order when every loader succeeds', async () => {
    const {started, loader} = recorder();
    let running = 0;
    let most = 0;
    const counted = (name: string) => async () => {
      running += 1;
      most = Math.max(most, running);
      await loader(name)();
      await Promise.resolve();
      running -= 1;
    };

    await preloadInOrder([counted('a'), counted('b'), counted('c')], () => false);

    expect(started).toEqual(['a', 'b', 'c']);
    expect(most).toBe(1);
  });

  it('returns after the remaining loaders have run when one loader fails', async () => {
    const {started, loader} = recorder();

    await expect(preloadInOrder([loader('a'), loader('b', true), loader('c')], () => false)).resolves.toBeUndefined();

    expect(started).toEqual(['a', 'b', 'c']);
  });

  it('returns without starting further loaders when it is stopped', async () => {
    const {started, loader} = recorder();
    let stopped = false;
    const stopAfterFirst = async () => {
      await loader('a')();
      stopped = true;
    };

    await preloadInOrder([stopAfterFirst, loader('b'), loader('c')], () => stopped);

    expect(started).toEqual(['a']);
  });
});
