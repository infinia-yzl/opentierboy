import * as fc from 'fast-check';
import type {EventFrom, SnapshotFrom} from 'xstate';
import {sharePanelMachine} from '../machines/share-panel';
import {defineModel, offered, type When} from '../support/machines';

export type SharePanelSnapshot = SnapshotFrom<typeof sharePanelMachine>;
export type SharePanelEvent = EventFrom<typeof sharePanelMachine>;

type PanelValue = {closed: 'needsPicture' | 'pictureReady' | 'drawing'} | {open: 'drawing' | 'ready'};
type Value = {panel: PanelValue; deviceImages: 'none' | 'one'};

export interface SharePanelView {
  readonly panel: 'closed' | 'drawing' | 'ready';
  readonly deviceImages: 0 | 1;
}

export function sharePanelViewOf(snapshot: SharePanelSnapshot): SharePanelView {
  const {panel, deviceImages} = snapshot.value as Value;
  const now = deviceImages === 'one' ? 1 : 0;
  return {
    panel: 'closed' in panel ? 'closed' : panel.open,
    deviceImages: now,
  };
}

const constant = fc.constant({});
const panelClosedWithoutDeviceImage = ({snapshot}: When) =>
  !snapshot.matches({panel: {closed: 'drawing'}}) && snapshot.matches({panel: 'closed'}) && snapshot.matches({deviceImages: 'none'});

export const sharePanelModel = defineModel({
  id: 'share-panel',
  machine: sharePanelMachine,
  events: {
    OPEN_SHARE_PANEL: {generate: constant, when: offered('OPEN_SHARE_PANEL')},
    CLOSE_WITH_SHARE_BUTTON: {generate: constant, when: offered('CLOSE_WITH_SHARE_BUTTON')},
    PRESS_ESCAPE: {generate: constant, when: offered('PRESS_ESCAPE')},
    CLICK_OUTSIDE: {generate: constant, when: offered('CLICK_OUTSIDE')},
    CHOOSE_SIZE: {generate: constant, when: offered('CHOOSE_SIZE')},
    ENCODER_ANSWERS: {generate: constant, when: offered('ENCODER_ANSWERS')},
    DOWNLOAD: {generate: constant, when: offered('DOWNLOAD')},
    SHARE_AS_LINK: {generate: constant, when: offered('SHARE_AS_LINK')},
    ADD_DEVICE_IMAGE: {generate: constant, when: panelClosedWithoutDeviceImage},
  },
});
