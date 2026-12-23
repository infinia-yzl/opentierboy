export interface StripPicture {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

export const PICTURE_LIMITS = Object.freeze({
  minSide: 48,
  maxSide: 4096,
  maxPixels: 12_000_000,
});

export interface LightMap {
  readonly width: number;
  readonly height: number;
  readonly light: Float32Array;
  readonly sums: Float64Array;
}

export function pictureFits(picture: StripPicture): boolean {
  const {width, height} = picture;
  return Number.isInteger(width)
    && Number.isInteger(height)
    && width >= PICTURE_LIMITS.minSide
    && height >= PICTURE_LIMITS.minSide
    && width <= PICTURE_LIMITS.maxSide
    && height <= PICTURE_LIMITS.maxSide
    && width * height <= PICTURE_LIMITS.maxPixels
    && picture.data.length === width * height * 4;
}

export function lightMapOf(picture: StripPicture): LightMap {
  if (!pictureFits(picture)) throw new RangeError('The picture is outside the size limits.');
  const {width, height, data} = picture;
  const light = new Float32Array(width * height);
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let line = 0;
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const value = 0.299 * data[at] + 0.587 * data[at + 1] + 0.114 * data[at + 2];
      light[y * width + x] = value;
      line += value;
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + line;
    }
  }
  return {width, height, light, sums};
}

export function meanLight(map: LightMap, left: number, top: number, right: number, bottom: number): number {
  const stride = map.width + 1;
  const total = map.sums[bottom * stride + right] - map.sums[top * stride + right] - map.sums[bottom * stride + left] + map.sums[top * stride + left];
  return total / ((right - left) * (bottom - top));
}

export function turnedLightMap(map: LightMap): LightMap {
  const width = map.height;
  const height = map.width;
  const light = new Float32Array(width * height);
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let line = 0;
    for (let x = 0; x < width; x++) {
      const value = map.light[x * map.width + (map.width - 1 - y)];
      light[y * width + x] = value;
      line += value;
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + line;
    }
  }
  return {width, height, light, sums};
}
