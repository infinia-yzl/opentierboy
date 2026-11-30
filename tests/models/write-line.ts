import * as fc from 'fast-check';
import type {EventFrom, SnapshotFrom} from 'xstate';
import {writeLineMachine} from '../machines/write-line';
import {defineModel, offered} from '../support/machines';

export type WriteLineSnapshot = SnapshotFrom<typeof writeLineMachine>;
export type WriteLineEvent = EventFrom<typeof writeLineMachine>;

export interface WriteLineView {
  readonly screen: number;
  readonly address: number;
  readonly entries: number;
  readonly saving: readonly [sent: number, total: number] | null;
}

export const WRITES_PER_WINDOW = 2;

const VIEWS: Readonly<Record<string, WriteLineView>> = {
  opened: {screen: 1, address: 1, entries: 1, saving: null},
  oneSaved: {screen: 2, address: 2, entries: 2, saving: null},
  twoSaved: {screen: 3, address: 3, entries: 3, saving: null},
  oneWaits: {screen: 4, address: 3, entries: 3, saving: [0, 1]},
  twoWait: {screen: 5, address: 3, entries: 3, saving: [0, 2]},
  fourSaved: {screen: 4, address: 4, entries: 4, saving: null},
  fiveSaved: {screen: 5, address: 5, entries: 5, saving: null},
  threeSaved: {screen: 3, address: 3, entries: 3, saving: null},
  backWithOne: {screen: 3, address: 2, entries: 3, saving: [0, 1]},
  forwardOntoWaiting: {screen: 3, address: 3, entries: 3, saving: [0, 1]},
  backWithTwo: {screen: 4, address: 2, entries: 3, saving: [0, 2]},
  backTwice: {screen: 3, address: 1, entries: 3, saving: [0, 2]},
  forwardWithTwo: {screen: 4, address: 3, entries: 3, saving: [0, 2]},
  changeAfterBack: {screen: 5, address: 2, entries: 3, saving: [0, 3]},
  halfSaved: {screen: 5, address: 4, entries: 4, saving: [2, 3]},
  plainBack: {screen: 2, address: 2, entries: 3, saving: null},
  waitsAfterPlainBack: {screen: 3, address: 2, entries: 3, saving: [0, 1]},
  reloaded: {screen: 3, address: 3, entries: 3, saving: null},
  savedWhenHidden: {screen: 5, address: 5, entries: 4, saving: null},
  shownAgain: {screen: 5, address: 5, entries: 4, saving: null},
  backAfterHidden: {screen: 3, address: 3, entries: 4, saving: null},
  savedWhenHiddenAfterBack: {screen: 4, address: 4, entries: 3, saving: null},
};

export function writeLineViewOf(snapshot: WriteLineSnapshot): WriteLineView {
  const view = VIEWS[String(snapshot.value)];
  if (!view) throw new RangeError(`Not a state of the write line: ${String(snapshot.value)}`);
  return view;
}

const constant = fc.constant({});

export const writeLineModel = defineModel({
  id: 'write-line',
  machine: writeLineMachine,
  events: {
    CHANGE_LIST: {generate: constant, weight: 3, when: offered('CHANGE_LIST')},
    WINDOW_PASSES: {generate: constant, weight: 2, when: offered('WINDOW_PASSES')},
    BROWSER_BACK: {generate: constant, weight: 2, when: offered('BROWSER_BACK')},
    BROWSER_FORWARD: {generate: constant, when: offered('BROWSER_FORWARD')},
    RELOAD_PAGE: {generate: constant, when: offered('RELOAD_PAGE')},
    HIDE_PAGE: {generate: constant, when: offered('HIDE_PAGE')},
    SHOW_PAGE: {generate: constant, when: offered('SHOW_PAGE')},
  },
});
