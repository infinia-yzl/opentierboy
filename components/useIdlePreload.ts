import {useEffect} from 'react';

export async function preloadInOrder(loaders: readonly (() => Promise<unknown>)[], stopped: () => boolean): Promise<void> {
  for (const load of loaders) {
    if (stopped()) return;
    await load().catch(() => undefined);
  }
}

function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, {timeout: 3_000});
    return () => window.cancelIdleCallback(id);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const afterLoad = () => {
    timer = setTimeout(run, 0);
  };
  if (document.readyState === 'complete') afterLoad();
  else window.addEventListener('load', afterLoad, {once: true});
  return () => {
    window.removeEventListener('load', afterLoad);
    if (timer !== undefined) clearTimeout(timer);
  };
}

export function useIdlePreload(loaders: readonly (() => Promise<unknown>)[]) {
  useEffect(() => {
    let stopped = false;
    const cancel = whenIdle(() => void preloadInOrder(loaders, () => stopped));
    return () => {
      stopped = true;
      cancel();
    };
  }, [loaders]);
}
