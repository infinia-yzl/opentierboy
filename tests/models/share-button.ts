import * as fc from 'fast-check';
import type {EventFrom, SnapshotFrom} from 'xstate';
import {shareButtonMachine} from '../machines/share-button';
import {defineModel, offered} from '../support/machines';

export type ShareButtonSnapshot = SnapshotFrom<typeof shareButtonMachine>;
export type ShareButtonEvent = EventFrom<typeof shareButtonMachine>;

type Value = 'wholeList' | 'youtube' | 'saveWholeList' | 'saveYoutube' | 'linkWholeList' | 'linkYoutube';

export interface ShareButtonView {
  readonly button: 'Share' | 'Save image' | 'Copy link';
  readonly ticked: 'Whole list' | 'YouTube and X' | 'Save image' | 'Copy link';
  readonly size: 'Whole list' | 'YouTube and X';
}

const VIEWS: Readonly<Record<Value, ShareButtonView>> = {
  wholeList: {button: 'Share', ticked: 'Whole list', size: 'Whole list'},
  youtube: {button: 'Share', ticked: 'YouTube and X', size: 'YouTube and X'},
  saveWholeList: {button: 'Save image', ticked: 'Save image', size: 'Whole list'},
  saveYoutube: {button: 'Save image', ticked: 'Save image', size: 'YouTube and X'},
  linkWholeList: {button: 'Copy link', ticked: 'Copy link', size: 'Whole list'},
  linkYoutube: {button: 'Copy link', ticked: 'Copy link', size: 'YouTube and X'},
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
    CHOOSE_WHOLE_LIST: {generate: constant, when: offered('CHOOSE_WHOLE_LIST')},
    CHOOSE_YOUTUBE: {generate: constant, when: offered('CHOOSE_YOUTUBE')},
    CHOOSE_SAVE: {generate: constant, when: offered('CHOOSE_SAVE')},
    CHOOSE_LINK: {generate: constant, when: offered('CHOOSE_LINK')},
  },
});
