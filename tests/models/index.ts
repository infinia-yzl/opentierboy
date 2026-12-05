import type {MachineModel} from '../support/machines';
import {historyModel} from './history';
import {writeLineModel} from './write-line';
import {tipsModel} from './tips';
import {tipsSharedListModel} from './tips-shared-list';
import {zenLayoutModel} from './zen-layout';
import {zenOrderModel} from './zen-order';
import {linkImagesModel} from './link-images';
import {appearanceModel} from './appearance';
import {magicBorderModel} from './magic-border';
import {recentlyViewedModel} from './recently-viewed';
import {keyboardDragModel} from './keyboard-drag';
import {sharePanelModel} from './share-panel';
import {snapshotFilesModel} from './snapshot-files';
import {deviceImagesModel} from './device-images';
import {freezeFrameLoadModel} from './freeze-frame-load';
import {mouseDragModel} from './mouse-drag';
import {sharedLinkModel} from './shared-link';
import {addFromTemplateModel} from './add-from-template';
import {removeAndUndoModel} from './remove-and-undo';
import {editorRowsModel} from './editor-rows';
import {zenStepsModel} from './zen-steps';
import {leavingModel} from './leaving';
import {linkDialogModel} from './link-dialog';
import {inkOverPicturesModel} from './ink-over-pictures';
import {scribbleModel} from './scribble';
import {shareScribblesModel} from './share-scribbles';
import {inkHistoryModel} from './ink-history';
import {itemExtractorModel} from './item-extractor';

export const MACHINE_MODELS: readonly MachineModel[] = Object.freeze([
  zenLayoutModel,
  zenOrderModel,
  historyModel,
  writeLineModel,
  tipsModel,
  tipsSharedListModel,
  linkImagesModel,
  appearanceModel,
  magicBorderModel,
  recentlyViewedModel,
  keyboardDragModel,
  sharePanelModel,
  snapshotFilesModel,
  deviceImagesModel,
  freezeFrameLoadModel,
  mouseDragModel,
  sharedLinkModel,
  addFromTemplateModel,
  removeAndUndoModel,
  editorRowsModel,
  zenStepsModel,
  leavingModel,
  linkDialogModel,
  scribbleModel,
  shareScribblesModel,
  inkHistoryModel,
  inkOverPicturesModel,
  itemExtractorModel,
] as MachineModel[]);
