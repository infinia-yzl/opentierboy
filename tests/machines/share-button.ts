import {createMachine} from 'xstate';

export const shareButtonMachine = createMachine({
  id: 'shareButton',
  description: 'The Share button of the editor and its menu, “More ways to share”. One click on the button repeats the last choice of the menu: it copies the image at the last size, saves the image at that size, or copies the link. Each item of the menu does its job at once and becomes the new default. The browser keeps the choice, so a reload keeps it. The model switches between two sizes, “Fit to list” and “Landscape”. After each action a toast says what happened: “Image copied” with the size, “Image saved” with the size, or “Link copied”.',
  initial: 'fitToList',
  states: {
    fitToList: {
      description: 'The button reads “Share” and copies the image of the whole list. The menu ticks “Fit to list”.',
      on: {
        CLICK_SHARE: {target: 'fitToList'},
        RELOAD: {target: 'fitToList'},
        CHOOSE_FIT_TO_LIST: {target: 'fitToList'},
        CHOOSE_LANDSCAPE: {target: 'landscape'},
        CHOOSE_SAVE: {target: 'saveFitToList'},
        CHOOSE_LINK: {target: 'linkFitToList'},
      },
    },
    landscape: {
      description: 'The button reads “Share” and copies the image at 1200 by 675 pixels. The menu ticks “Landscape”.',
      on: {
        CLICK_SHARE: {target: 'landscape'},
        RELOAD: {target: 'landscape'},
        CHOOSE_FIT_TO_LIST: {target: 'fitToList'},
        CHOOSE_LANDSCAPE: {target: 'landscape'},
        CHOOSE_SAVE: {target: 'saveLandscape'},
        CHOOSE_LINK: {target: 'linkLandscape'},
      },
    },
    saveFitToList: {
      description: 'The button reads “Save image” and saves the image of the whole list with the list inside. The menu ticks “Save image”.',
      on: {
        CLICK_SHARE: {target: 'saveFitToList'},
        RELOAD: {target: 'saveFitToList'},
        CHOOSE_FIT_TO_LIST: {target: 'fitToList'},
        CHOOSE_LANDSCAPE: {target: 'landscape'},
        CHOOSE_SAVE: {target: 'saveFitToList'},
        CHOOSE_LINK: {target: 'linkFitToList'},
      },
    },
    saveLandscape: {
      description: 'The button reads “Save image” and saves the image at 1200 by 675 pixels, the last size chosen. The menu ticks “Save image”.',
      on: {
        CLICK_SHARE: {target: 'saveLandscape'},
        RELOAD: {target: 'saveLandscape'},
        CHOOSE_FIT_TO_LIST: {target: 'fitToList'},
        CHOOSE_LANDSCAPE: {target: 'landscape'},
        CHOOSE_SAVE: {target: 'saveLandscape'},
        CHOOSE_LINK: {target: 'linkLandscape'},
      },
    },
    linkFitToList: {
      description: 'The button reads “Copy link” and copies the link of the list. The menu ticks “Copy link”; the last size is still “Fit to list”, so Save image saves the whole list.',
      on: {
        CLICK_SHARE: {target: 'linkFitToList'},
        RELOAD: {target: 'linkFitToList'},
        CHOOSE_FIT_TO_LIST: {target: 'fitToList'},
        CHOOSE_LANDSCAPE: {target: 'landscape'},
        CHOOSE_SAVE: {target: 'saveFitToList'},
        CHOOSE_LINK: {target: 'linkFitToList'},
      },
    },
    linkLandscape: {
      description: 'The button reads “Copy link” and copies the link of the list. The menu ticks “Copy link”; the last size is still “Landscape”, so Save image saves at 1200 by 675 pixels.',
      on: {
        CLICK_SHARE: {target: 'linkLandscape'},
        RELOAD: {target: 'linkLandscape'},
        CHOOSE_FIT_TO_LIST: {target: 'fitToList'},
        CHOOSE_LANDSCAPE: {target: 'landscape'},
        CHOOSE_SAVE: {target: 'saveLandscape'},
        CHOOSE_LINK: {target: 'linkLandscape'},
      },
    },
  },
});
