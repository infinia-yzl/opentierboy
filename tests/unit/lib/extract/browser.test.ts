import {describe, expect, it} from 'vitest';
import {checkPictureFile} from '@/lib/extract/browser';
import {DEVICE_IMAGE_REFUSAL_MESSAGES} from '@/lib/images/messages';

const pngHeader = (width: number, height: number) => {
  const bytes = new Uint8Array(100);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
};

describe('checkPictureFile', () => {
  it('returns a Blob of the sniffed type when the picture is a PNG within the limits', async () => {
    const check = await checkPictureFile(new Blob([pngHeader(640, 480)], {type: 'text/html'}));
    expect(check.ok && check.blob.type).toBe('image/png');
  });

  it('returns the message of "From your device" when the file is larger than 50 MB', async () => {
    const check = await checkPictureFile(new Blob([pngHeader(640, 480), new Uint8Array(50 * 1024 * 1024)], {type: 'image/png'}));
    expect(check).toEqual({ok: false, message: DEVICE_IMAGE_REFUSAL_MESSAGES['too-large']});
  });

  it('returns the unsupported-type message when the file is SVG', async () => {
    const check = await checkPictureFile(new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], {type: 'image/svg+xml'}));
    expect(check).toEqual({ok: false, message: DEVICE_IMAGE_REFUSAL_MESSAGES['unsupported-type']});
  });

  it('returns the unreadable message when the PNG declares no size', async () => {
    const check = await checkPictureFile(new Blob([pngHeader(640, 480).slice(0, 12)], {type: 'image/png'}));
    expect(check).toEqual({ok: false, message: DEVICE_IMAGE_REFUSAL_MESSAGES.unreadable});
  });

  it('returns the pixel message when the header declares too many pixels', async () => {
    const check = await checkPictureFile(new Blob([pngHeader(9000, 9000)], {type: 'image/png'}));
    expect(check).toEqual({ok: false, message: DEVICE_IMAGE_REFUSAL_MESSAGES['too-many-pixels']});
  });
});
