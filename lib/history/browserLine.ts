import {INK_PARAM, inkInSearch} from '../scribble/address';
import {stateParam} from '../tierList';
import {type BudgetLimit, HISTORY_BUDGET_KEY, createHistoryBudget, lowerBudget} from './budget';
import {createTrail} from './trail';
import {type LineProgress, type LineWrite, createWriteLine} from './writeLine';

export interface BrowserLine {
  write(link: string | null, mode: LineWrite['mode'], ink?: string | null): void;
  writeInk(ink: string | null): void;
  newest(): string | null | undefined;
  newestInk(): string | null | undefined;
  progress(): LineProgress | undefined;
  subscribe(listener: () => void): () => void;
  subscribeToSteps(listener: () => void): () => void;
  listen(path: string, onSent: (mode: LineWrite['mode']) => void): () => void;
}

interface Entry {
  readonly link: string | null;
  readonly ink: string | null;
}

const stateOf = (search: string): string | null => stateParam(new URLSearchParams(search).get('state'));

const entryOf = (search: string): Entry => ({link: stateOf(search), ink: inkInSearch(search)});

const sameEntry = (a: Entry, b: Entry): boolean => a.link === b.link && a.ink === b.ink;

function hrefOf(path: string, {link, ink}: Entry): string {
  const pairs = [...(link === null ? [] : [`state=${link}`]), ...(ink === null ? [] : [`${INK_PARAM}=${ink}`])];
  return pairs.length === 0 ? path : `${path}?${pairs.join('&')}`;
}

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
  let inkRun = false;
  const listPushes = new WeakSet<LineWrite>();
  const trail = createTrail<Entry>({link: null, ink: null}, sameEntry);

  const send = (write: LineWrite): boolean => {
    if (path === undefined || pathInWindow() !== path) return false;
    const entry: Entry = {link: write.link, ink: write.ink ?? null};
    if (write.mode === 'push' && sameEntry(entryOf(window.location.search), entry)) return true;
    const href = hrefOf(path, entry);
    try {
      if (write.mode === 'replace') window.history.replaceState(null, '', href);
      else window.history.pushState(null, '', href);
    } catch {
      tellRouterTheAddress();
      return false;
    }
    if (!sameEntry(entryOf(window.location.search), entry)) {
      tellRouterTheAddress();
      return false;
    }
    if (write.mode === 'push') trail.pushed(entry);
    else trail.replaced(entry);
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
    inkRun = false;
    const arrived = entryOf(window.location.search);
    if (pathInWindow() !== path) {
      line.clear();
      trail.reset(arrived);
      return;
    }
    const left = trail.current();
    line.stepped({left: left.link, leftInk: left.ink, direction: trail.stepped(arrived, hint)});
  };

  const onPopState = (): void => {
    onStep();
    stepListeners.forEach(listener => listener());
  };

  let leaving = false;

  const onLeave = (): void => {
    leaving = true;
  };

  const onShow = (event: PageTransitionEvent): void => {
    leaving = false;
    if (event.persisted) inkRun = false;
  };

  const onHidden = (): void => {
    if (document.visibilityState !== 'hidden' || leaving) return;
    if (line.waiting().some(write => listPushes.has(write))) inkRun = false;
    line.flush();
  };

  const newestLink = (): string | null => {
    const waiting = line.newest();
    return waiting === undefined ? stateOf(window.location.search) : waiting;
  };

  const newestInk = (): string | null => {
    const waiting = line.newestInk();
    return waiting === undefined ? inkInSearch(window.location.search) : waiting;
  };

  return {
    write(link, mode, ink) {
      const write: LineWrite = {link, ink: ink === undefined ? newestInk() : ink, mode};
      if (mode === 'push') {
        inkRun = false;
        listPushes.add(write);
      }
      line.add(write);
    },
    writeInk(ink) {
      const mode = inkRun ? 'replace' : 'push';
      inkRun = true;
      line.add({link: newestLink(), ink, mode});
    },
    newest: line.newest,
    newestInk: line.newestInk,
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
      inkRun = false;
      trail.reset(entryOf(window.location.search));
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
