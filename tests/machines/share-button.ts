import {createMachine} from 'xstate';

export const shareButtonMachine = createMachine({
  id: 'shareButton',
  description: 'The Share button of the editor and its menu, “More ways to share”. One click on the button repeats the last choice of the menu: it copies the image at the last size, saves the image at that size, or copies the link. Each item of the menu does its job at once and becomes the new default. The browser keeps the choice, so a reload keeps it. The model switches between two sizes, “Whole list” and “YouTube and X”. After each action a toast says what happened: “Image copied” with the size, “Image saved” with the size, or “Link copied”.',
  initial: 'wholeList',
  states: {
    wholeList: {
      description: 'The button reads “Share” and copies the image of the whole list. The menu ticks “Whole list”.',
      on: {
        CLICK_SHARE: {target: 'wholeList'},
        RELOAD: {target: 'wholeList'},
        CHOOSE_WHOLE_LIST: {target: 'wholeList'},
        CHOOSE_YOUTUBE: {target: 'youtube'},
        CHOOSE_SAVE: {target: 'saveWholeList'},
        CHOOSE_LINK: {target: 'linkWholeList'},
      },
    },
    youtube: {
      description: 'The button reads “Share” and copies the image at 1200 by 675 pixels. The menu ticks “YouTube and X”.',
      on: {
        CLICK_SHARE: {target: 'youtube'},
        RELOAD: {target: 'youtube'},
        CHOOSE_WHOLE_LIST: {target: 'wholeList'},
        CHOOSE_YOUTUBE: {target: 'youtube'},
        CHOOSE_SAVE: {target: 'saveYoutube'},
        CHOOSE_LINK: {target: 'linkYoutube'},
      },
    },
    saveWholeList: {
      description: 'The button reads “Save image” and saves the image of the whole list with the list inside. The menu ticks “Save image”.',
      on: {
        CLICK_SHARE: {target: 'saveWholeList'},
        RELOAD: {target: 'saveWholeList'},
        CHOOSE_WHOLE_LIST: {target: 'wholeList'},
        CHOOSE_YOUTUBE: {target: 'youtube'},
        CHOOSE_SAVE: {target: 'saveWholeList'},
        CHOOSE_LINK: {target: 'linkWholeList'},
      },
    },
    saveYoutube: {
      description: 'The button reads “Save image” and saves the image at 1200 by 675 pixels, the last size chosen. The menu ticks “Save image”.',
      on: {
        CLICK_SHARE: {target: 'saveYoutube'},
        RELOAD: {target: 'saveYoutube'},
        CHOOSE_WHOLE_LIST: {target: 'wholeList'},
        CHOOSE_YOUTUBE: {target: 'youtube'},
        CHOOSE_SAVE: {target: 'saveYoutube'},
        CHOOSE_LINK: {target: 'linkYoutube'},
      },
    },
    linkWholeList: {
      description: 'The button reads “Copy link” and copies the link of the list. The menu ticks “Copy link”; the last size is still “Whole list”, so Save image saves the whole list.',
      on: {
        CLICK_SHARE: {target: 'linkWholeList'},
        RELOAD: {target: 'linkWholeList'},
        CHOOSE_WHOLE_LIST: {target: 'wholeList'},
        CHOOSE_YOUTUBE: {target: 'youtube'},
        CHOOSE_SAVE: {target: 'saveWholeList'},
        CHOOSE_LINK: {target: 'linkWholeList'},
      },
    },
    linkYoutube: {
      description: 'The button reads “Copy link” and copies the link of the list. The menu ticks “Copy link”; the last size is still “YouTube and X”, so Save image saves at 1200 by 675 pixels.',
      on: {
        CLICK_SHARE: {target: 'linkYoutube'},
        RELOAD: {target: 'linkYoutube'},
        CHOOSE_WHOLE_LIST: {target: 'wholeList'},
        CHOOSE_YOUTUBE: {target: 'youtube'},
        CHOOSE_SAVE: {target: 'saveYoutube'},
        CHOOSE_LINK: {target: 'linkYoutube'},
      },
    },
  },
});
