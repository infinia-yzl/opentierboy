import * as fc from 'fast-check';
import type {EventFrom, SnapshotFrom} from 'xstate';
import {magicBorderMachine} from '../machines/magic-border';
import {defineModel, offered} from '../support/machines';

export type MagicBorderSnapshot = SnapshotFrom<typeof magicBorderMachine>;
export type MagicBorderEvent = EventFrom<typeof magicBorderMachine>;

export type MagicBorderLook = 'starry' | 'screentone' | 'speed';

export interface MagicBorderView {
  readonly look: MagicBorderLook | 'off';
  readonly warning: 'closed' | 'unticked' | 'ticked';
  readonly reminds: boolean;
}

export const STORED_LOOK: Readonly<Record<MagicBorderView['look'], string | null>> = {
  starry: null,
  screentone: 'screentone',
  speed: 'speed',
  off: 'off',
};

export const LOOK_NAMES: Readonly<Record<MagicBorderView['look'], 'Starry' | 'Screentone' | 'Speed lines' | 'Off'>> = {
  starry: 'Starry',
  screentone: 'Screentone',
  speed: 'Speed lines',
  off: 'Off',
};

type Region = {shown: MagicBorderLook} | {asking: 'unticked' | 'ticked'} | 'off';

export function magicBorderViewOf(snapshot: MagicBorderSnapshot): MagicBorderView {
  const value = snapshot.value as {reminding?: Region; silenced?: Region};
  const reminds = value.reminding !== undefined;
  const region = (value.reminding ?? value.silenced) as Region;
  if (region === 'off') return {look: 'off', warning: 'closed', reminds};
  if ('shown' in region) return {look: region.shown, warning: 'closed', reminds};
  const last = snapshot.historyValue as Record<string, {key?: string}[] | undefined>;
  const lastLook = Object.entries(last).find(([id]) => id.endsWith('reminding.shown.lastLook'))?.[1]?.[0]?.key as MagicBorderLook | undefined;
  return {look: lastLook ?? 'starry', warning: region.asking, reminds};
}

const constant = fc.constant({});

export const magicBorderModel = defineModel({
  id: 'magic-border',
  machine: magicBorderMachine,
  events: {
    CHOOSE_STARRY: {generate: constant, when: offered('CHOOSE_STARRY')},
    CHOOSE_SCREENTONE: {generate: constant, when: offered('CHOOSE_SCREENTONE')},
    CHOOSE_SPEED_LINES: {generate: constant, when: offered('CHOOSE_SPEED_LINES')},
    CHOOSE_OFF: {generate: constant, when: offered('CHOOSE_OFF')},
    TICK_DONT_REMIND: {generate: constant, when: offered('TICK_DONT_REMIND')},
    UNTICK_DONT_REMIND: {generate: constant, when: offered('UNTICK_DONT_REMIND')},
    KEEP: {generate: constant, when: offered('KEEP')},
    TURN_OFF: {generate: constant, when: offered('TURN_OFF')},
    RELOAD: {generate: constant, when: offered('RELOAD')},
  },
});
