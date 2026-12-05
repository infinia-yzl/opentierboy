import {createMachine} from 'xstate';

export const magicBorderMachine = createMachine({
  id: 'magicBorder',
  description: 'Appearance › Magic Border on an OVERWATCH list: three looks and Off. The strip around the rows holds the list in every look. Off asks first, until the person ticks "Don’t remind me again" and turns it off. The choice and the tick stay after a reload.',
  initial: 'reminding',
  states: {
    reminding: {
      description: 'Choosing Off opens the warning.',
      initial: 'shown',
      states: {
        shown: {
          description: 'The strip is around the rows.',
          initial: 'starry',
          on: {
            CHOOSE_STARRY: {target: '.starry'},
            CHOOSE_SCREENTONE: {target: '.screentone'},
            CHOOSE_SPEED_LINES: {target: '.speed'},
            CHOOSE_OFF: {target: 'asking'},
            RELOAD: {target: '.lastLook', reenter: true},
          },
          states: {
            starry: {description: 'Starry: sparkles on a navy strip around the rows.'},
            screentone: {description: 'Screentone: ink dots on a paper strip around the rows.'},
            speed: {description: 'Speed lines: ink strokes on a paper strip around the rows.'},
            lastLook: {type: 'history', target: 'starry'},
          },
        },
        asking: {
          description: 'The warning "Turn Magic Border off?" is open over the page. The stored choice is still the look from before.',
          initial: 'unticked',
          on: {KEEP: {target: 'shown.lastLook'}},
          states: {
            unticked: {
              description: '"Don’t remind me again" is not ticked.',
              on: {TICK_DONT_REMIND: {target: 'ticked'}, TURN_OFF: {target: '#magicBorder.reminding.off'}},
            },
            ticked: {
              description: '"Don’t remind me again" is ticked.',
              on: {UNTICK_DONT_REMIND: {target: 'unticked'}, TURN_OFF: {target: '#magicBorder.silenced.off'}},
            },
          },
        },
        off: {
          description: 'The rows have no strip, and they start at the left edge of the column.',
          on: {
            CHOOSE_STARRY: {target: 'shown.starry'},
            CHOOSE_SCREENTONE: {target: 'shown.screentone'},
            CHOOSE_SPEED_LINES: {target: 'shown.speed'},
            RELOAD: {target: 'off', reenter: true},
          },
        },
      },
    },
    silenced: {
      description: 'The person ticked "Don’t remind me again": choosing Off turns the strip off at once.',
      initial: 'off',
      states: {
        shown: {
          description: 'The strip is around the rows.',
          initial: 'starry',
          on: {
            CHOOSE_STARRY: {target: '.starry'},
            CHOOSE_SCREENTONE: {target: '.screentone'},
            CHOOSE_SPEED_LINES: {target: '.speed'},
            CHOOSE_OFF: {target: 'off'},
            RELOAD: {target: '.lastLook', reenter: true},
          },
          states: {
            starry: {description: 'Starry: sparkles on a navy strip around the rows.'},
            screentone: {description: 'Screentone: ink dots on a paper strip around the rows.'},
            speed: {description: 'Speed lines: ink strokes on a paper strip around the rows.'},
            lastLook: {type: 'history', target: 'starry'},
          },
        },
        off: {
          description: 'The rows have no strip.',
          on: {
            CHOOSE_STARRY: {target: 'shown.starry'},
            CHOOSE_SCREENTONE: {target: 'shown.screentone'},
            CHOOSE_SPEED_LINES: {target: 'shown.speed'},
            RELOAD: {target: 'off', reenter: true},
          },
        },
      },
    },
  },
});
