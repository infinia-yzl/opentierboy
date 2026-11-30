import {stateParam} from '../tierList';
import {type BudgetLimit, HISTORY_BUDGET_KEY, createHistoryBudget, lowerBudget} from './budget';
import {createTrail} from './trail';
import {type LineProgress, type LineWrite, createWriteLine} from './writeLine';

export interface BrowserLine {
  write(link: string | null, mode: LineWrite['mode']): void;
  newest(): string | null | undefined;
  progress(): LineProgress | undefined;
  subscribe(listener: () => void): () => void;
  subscribeToSteps(listener: () => void): () => void;
  listen(path: string, onSent: (mode: LineWrite['mode']) => void): () => void;
}

const stateOf = (search: string): string | null => stateParam(new URLSearchParams(search).get('state'));

const pathInWindow = (): string => decodeURI(window.location.pathname);

const entryIndex = (): number | undefined =>
  (window as unknown as {navigation?: {currentEntry?: {index?: number} | null}}).navigation?.currentEntry?.index;

const wakeAt = (at: number, run: () => void): (() => void) => {
  const timer = window.setTimeout(run, Math.max(0, at - Date.now()));
  return () => window.clearTimeout(timer);
};

function tellRouterTheAddress(): void {
  try {
    window.history.replaceState(null, '', window.location.href);
  } catch {
    return;
  }
}

export function storedBudget(): BudgetLimit {
  try {
    return lowerBudget(typeof window === 'undefined' ? null : window.localStorage.getItem(HISTORY_BUDGET_KEY));
  } catch {
    return lowerBudget(null);
  }
}

export function createBrowserLine(limit: BudgetLimit): BrowserLine {
  let path: string | undefined;
  let sent: (mode: LineWrite['mode']) => void = () => undefined;
  let lastIndex: number | undefined;
  const trail = createTrail(null);

  const send = (write: LineWrite): boolean => {
    if (path === undefined || pathInWindow() !== path) return false;
    if (write.mode === 'push' && stateOf(window.location.search) === write.link) return true;
    const href = write.link === null ? path : `${path}?state=${write.link}`;
    try {
      if (write.mode === 'replace') window.history.replaceState(null, '', href);
      else window.history.pushState(null, '', href);
    } catch {
      tellRouterTheAddress();
      return false;
    }
    if (stateOf(window.location.search) !== write.link) {
      tellRouterTheAddress();
      return false;
    }
    if (write.mode === 'push') trail.pushed(write.link);
    else trail.replaced(write.link);
    lastIndex = entryIndex();
    sent(write.mode);
    return true;
  };

  const line = createWriteLine({budget: createHistoryBudget(limit), send, now: Date.now, wake: wakeAt});

  const stepListeners = new Set<() => void>();

  const onStep = (): void => {
    if (path === undefined) return;
    const index = entryIndex();
    const hint = index === undefined || lastIndex === undefined || index === lastIndex ? undefined : index > lastIndex ? 1 : -1;
    lastIndex = index;
    const arrived = stateOf(window.location.search);
    if (pathInWindow() !== path) {
      line.clear();
      trail.reset(arrived);
      return;
    }
    const left = trail.current();
    line.stepped({left, direction: trail.stepped(arrived, hint)});
  };

  const onPopState = (): void => {
    onStep();
    stepListeners.forEach(listener => listener());
  };

  let leaving = false;

  const onLeave = (): void => {
    leaving = true;
  };

  const onShow = (): void => {
    leaving = false;
  };

  const onHidden = (): void => {
    if (document.visibilityState === 'hidden' && !leaving) line.flush();
  };

  return {
    write: (link, mode) => line.add({link, mode}),
    newest: line.newest,
    progress: line.progress,
    subscribe: line.subscribe,
    subscribeToSteps(listener) {
      stepListeners.add(listener);
      if (stepListeners.size === 1) window.addEventListener('popstate', onPopState);
      return () => {
        stepListeners.delete(listener);
        if (stepListeners.size === 0) window.removeEventListener('popstate', onPopState);
      };
    },
    listen(editorPath, onSent) {
      path = editorPath;
      sent = onSent;
      trail.reset(stateOf(window.location.search));
      lastIndex = entryIndex();
      window.addEventListener('pagehide', onLeave);
      window.addEventListener('pageshow', onShow);
      document.addEventListener('visibilitychange', onHidden);
      return () => {
        window.removeEventListener('pagehide', onLeave);
        window.removeEventListener('pageshow', onShow);
        document.removeEventListener('visibilitychange', onHidden);
        line.clear();
        path = undefined;
      };
    },
  };
}
