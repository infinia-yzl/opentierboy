import * as fc from 'fast-check';
import type {EventFrom, SnapshotFrom} from 'xstate';
import {shareButtonMachine} from '../machines/share-button';
import {defineModel, offered} from '../support/machines';

export type ShareButtonSnapshot = SnapshotFrom<typeof shareButtonMachine>;
export type ShareButtonEvent = EventFrom<typeof shareButtonMachine>;

type Value = 'fitToList' | 'landscape' | 'saveFitToList' | 'saveLandscape' | 'linkFitToList' | 'linkLandscape';

export interface ShareButtonView {
  readonly button: 'Share' | 'Save image' | 'Copy link';
  readonly ticked: 'Fit to list' | 'Landscape' | 'Save image' | 'Copy link';
  readonly size: 'Fit to list' | 'Landscape';
}

const VIEWS: Readonly<Record<Value, ShareButtonView>> = {
  fitToList: {button: 'Share', ticked: 'Fit to list', size: 'Fit to list'},
  landscape: {button: 'Share', ticked: 'Landscape', size: 'Landscape'},
  saveFitToList: {button: 'Save image', ticked: 'Save image', size: 'Fit to list'},
  saveLandscape: {button: 'Save image', ticked: 'Save image', size: 'Landscape'},
  linkFitToList: {button: 'Copy link', ticked: 'Copy link', size: 'Fit to list'},
  linkLandscape: {button: 'Copy link', ticked: 'Copy link', size: 'Landscape'},
};

export function shareButtonViewOf(snapshot: ShareButtonSnapshot): ShareButtonView {
  return VIEWS[snapshot.value as Value];
}

const constant = fc.constant({});

export const shareButtonModel = defineModel({
  id: 'share-button',
  machine: shareButtonMachine,
  events: {
    CLICK_SHARE: {generate: constant, when: offered('CLICK_SHARE')},
    RELOAD: {generate: constant, when: offered('RELOAD')},
    CHOOSE_FIT_TO_LIST: {generate: constant, when: offered('CHOOSE_FIT_TO_LIST')},
    CHOOSE_LANDSCAPE: {generate: constant, when: offered('CHOOSE_LANDSCAPE')},
    CHOOSE_SAVE: {generate: constant, when: offered('CHOOSE_SAVE')},
    CHOOSE_LINK: {generate: constant, when: offered('CHOOSE_LINK')},
  },
});
