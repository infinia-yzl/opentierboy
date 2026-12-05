import {createMachine} from 'xstate';

export const sharePanelMachine = createMachine({
  id: 'sharePanel',
  description: 'The Share panel of the editor: the Freeze Frame picture it draws by itself, Save, Share as link, and the device image the model adds. A drawing runs in three steps, and the panel lists them in the place of the picture while it runs: the browser holds its answer for the encoded picture until the test lets it answer (ENCODER_ANSWERS). A picture stays until the list changes, so the panel shows it again, with no new drawing, after it closes and opens.',
  type: 'parallel',
  states: {
    panel: {
      description: 'The panel is a popover under the Share button. It has no close button: the Share button, Escape and a click outside it close it.',
      initial: 'closed',
      states: {
        closed: {
          description: 'Only the Share button shows, enabled.',
          initial: 'needsPicture',
          states: {
            needsPicture: {
              description: 'No picture of the list on screen exists: the panel draws one when it opens.',
              on: {
                OPEN_SHARE_PANEL: {target: '#sharePanel.panel.open.drawing'},
                ADD_DEVICE_IMAGE: {target: 'needsPicture'},
              },
            },
            pictureReady: {
              description: 'The picture of the list on screen is ready: the panel shows it when it opens. Adding a device image changes the list, so the next opening draws a new picture.',
              on: {
                OPEN_SHARE_PANEL: {target: '#sharePanel.panel.open.ready'},
                ADD_DEVICE_IMAGE: {target: 'needsPicture'},
              },
            },
            drawing: {
              description: 'The panel closed while a drawing ran. The drawing goes on, and the panel lists its steps again when it opens.',
              on: {OPEN_SHARE_PANEL: {target: '#sharePanel.panel.open.drawing'}},
            },
          },
        },
        open: {
          description: 'The panel “Share”: Share as link, the picture with its size, Copy picture and Save.',
          initial: 'ready',
          states: {
            drawing: {
              description: 'The panel lists the three capture steps in the place of the picture: “Loading images” and “Drawing the image” read Done, and “Saving the image” is the current step, “Step 3 of 3”. Copy picture and Save are disabled.',
              on: {
                ENCODER_ANSWERS: {target: 'ready'},
                CLOSE_WITH_SHARE_BUTTON: {target: '#sharePanel.panel.closed.drawing'},
                PRESS_ESCAPE: {target: '#sharePanel.panel.closed.drawing'},
                CLICK_OUTSIDE: {target: '#sharePanel.panel.closed.drawing'},
                SHARE_AS_LINK: {target: 'drawing'},
              },
            },
            ready: {
              description: 'The picture of the list on screen, at the chosen size, with Copy picture and Save enabled. Save saves that list. Choosing the other size (the model switches between “Whole list” and “YouTube and X”, a picture of 1200 by 675 pixels) draws a new picture.',
              on: {
                CHOOSE_SIZE: {target: 'drawing'},
                DOWNLOAD: {target: 'ready'},
                SHARE_AS_LINK: {target: 'ready'},
                CLOSE_WITH_SHARE_BUTTON: {target: '#sharePanel.panel.closed.pictureReady'},
                PRESS_ESCAPE: {target: '#sharePanel.panel.closed.pictureReady'},
                CLICK_OUTSIDE: {target: '#sharePanel.panel.closed.pictureReady'},
              },
            },
          },
        },
      },
    },
    deviceImages: {
      description: 'Images added from the device, with the panel closed. The model adds one.',
      initial: 'none',
      states: {
        none: {
          description: 'The list holds only image-set items.',
          on: {ADD_DEVICE_IMAGE: {target: 'one'}},
        },
        one: {description: 'The list holds one device image.'},
      },
    },
  },
});
