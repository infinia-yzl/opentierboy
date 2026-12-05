import type {ItemNumbers} from './itemNumbers';
import type {StripPicture} from './picture';
import {type PictureReading, readStripInPicture} from './readPicture';

export interface StripRequest {
  readonly job: number;
  readonly picture: StripPicture;
}

export interface StripAnswer {
  readonly job: number;
  readonly reading: PictureReading;
}

export function answerStripRequest(request: StripRequest, numbers: ItemNumbers): StripAnswer {
  try {
    return {job: request.job, reading: readStripInPicture(request.picture, numbers)};
  } catch {
    return {job: request.job, reading: {ok: false, code: 'damaged'}};
  }
}
