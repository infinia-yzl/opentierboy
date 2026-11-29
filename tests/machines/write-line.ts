import {createMachine} from 'xstate';

export const writeLineMachine = createMachine({
  id: 'write-line',
  description: 'The line of waiting history writes, with a budget of 2 writes per window. A change shows on screen at once. The first 2 changes of a window are saved at once, and a later change waits until the window has passed. Each change becomes its own version in the tab’s history. Back undoes the newest waiting change. While a change waits, the toast "Saving changes" shows a bar with the share of the waiting changes that are saved; the toast closes when no change waits. Versions are numbered from 1, the list as opened.',
  initial: 'opened',
  states: {
    opened: {
      description: 'Version 1 on screen and in the address. Nothing waits.',
      on: {CHANGE_LIST: {target: 'oneSaved'}},
    },
    oneSaved: {
      description: 'Version 2 on screen and in the address. The budget has room for 1 more write.',
      on: {CHANGE_LIST: {target: 'twoSaved'}},
    },
    twoSaved: {
      description: 'Version 3 on screen and in the address. The budget of this window is used up.',
      on: {CHANGE_LIST: {target: 'oneWaits'}, BROWSER_BACK: {target: 'plainBack'}},
    },
    oneWaits: {
      description: 'Version 4 on screen, version 3 in the address. Version 4 waits in the line.',
      on: {CHANGE_LIST: {target: 'twoWait'}, WINDOW_PASSES: {target: 'fourSaved'}, BROWSER_BACK: {target: 'backWithOne'}},
    },
    twoWait: {
      description: 'Version 5 on screen, version 3 in the address. Versions 4 and 5 wait in the line.',
      on: {WINDOW_PASSES: {target: 'fiveSaved'}, BROWSER_BACK: {target: 'backWithTwo'}, RELOAD_PAGE: {target: 'reloaded'}, HIDE_PAGE: {target: 'savedWhenHidden'}},
    },
    fourSaved: {
      description: 'Version 4 on screen and in the address. The history holds versions 1 to 4, each as its own entry.',
    },
    fiveSaved: {
      description: 'Version 5 on screen and in the address. The history holds versions 1 to 5, each as its own entry.',
    },
    threeSaved: {
      description: 'Version 3 on screen and in the address, as the latest of 3 entries. Nothing waits.',
    },
    backWithOne: {
      description: 'After Back while version 4 waited: version 3 on screen, version 2 in the address. Version 3 waits to be saved again.',
      on: {WINDOW_PASSES: {target: 'threeSaved'}, BROWSER_FORWARD: {target: 'forwardOntoWaiting'}},
    },
    forwardOntoWaiting: {
      description: 'After Forward onto the old entry of version 3: version 3 on screen and in the address. The waiting version 3 equals the address.',
      on: {WINDOW_PASSES: {target: 'threeSaved'}},
    },
    backWithTwo: {
      description: 'After Back while versions 4 and 5 waited: version 4 on screen, version 2 in the address. Versions 3 and 4 wait.',
      on: {
        WINDOW_PASSES: {target: 'fourSaved'},
        BROWSER_BACK: {target: 'backTwice'},
        BROWSER_FORWARD: {target: 'forwardWithTwo'},
        CHANGE_LIST: {target: 'changeAfterBack'},
        HIDE_PAGE: {target: 'savedWhenHiddenAfterBack'},
      },
    },
    backTwice: {
      description: 'After a second Back: version 3 on screen, version 1 in the address. Versions 2 and 3 wait.',
      on: {WINDOW_PASSES: {target: 'threeSaved'}},
    },
    forwardWithTwo: {
      description: 'After Forward onto the old entry of version 3: version 4 on screen, version 3 in the address. Versions 3 and 4 wait.',
      on: {WINDOW_PASSES: {target: 'fourSaved'}},
    },
    changeAfterBack: {
      description: 'After a change on top of the waiting versions: version 5 on screen, version 2 in the address. Versions 3, 4 and 5 wait.',
      on: {WINDOW_PASSES: {target: 'halfSaved'}},
    },
    halfSaved: {
      description: 'After one window: version 5 on screen, version 4 in the address, 4 entries. Version 5 waits for the next window, and the bar of the toast stands at 2 of 3.',
      on: {WINDOW_PASSES: {target: 'fiveSaved'}},
    },
    plainBack: {
      description: 'After Back while nothing waited: version 2 on screen and in the address, with version 3 ahead for Forward.',
      on: {CHANGE_LIST: {target: 'waitsAfterPlainBack'}},
    },
    waitsAfterPlainBack: {
      description: 'After a change on version 2: version 3 on screen, version 2 in the address. The new version 3 waits, and the old entry of version 3 is still ahead.',
      on: {WINDOW_PASSES: {target: 'threeSaved'}, BROWSER_FORWARD: {target: 'forwardOntoWaiting'}},
    },
    reloaded: {
      description: 'After a reload while versions 4 and 5 waited: the page loads the address again, so version 3 is on screen and in the address. The reload writes no entry, and versions 4 and 5 are gone.',
      on: {CHANGE_LIST: {target: 'fourSaved'}},
    },
    savedWhenHidden: {
      description: 'After the page became hidden while versions 4 and 5 waited: version 5 on screen and in the address, saved in one entry after version 3. The history holds 4 entries.',
      on: {SHOW_PAGE: {target: 'shownAgain'}},
    },
    shownAgain: {
      description: 'The page shows again: version 5 on screen and in the address, as the latest of 4 entries. Nothing waits.',
      on: {BROWSER_BACK: {target: 'backAfterHidden'}},
    },
    backAfterHidden: {
      description: 'After Back from the entry that the hidden page saved: version 3 on screen and in the address, with version 5 ahead for Forward.',
    },
    savedWhenHiddenAfterBack: {
      description: 'After the page became hidden while versions 3 and 4 waited behind a Back: version 4 on screen and in the address, saved in one entry after version 2. The history holds 3 entries.',
    },
  },
});
