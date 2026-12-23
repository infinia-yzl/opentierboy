import {describe, expect, it} from 'vitest';
import {type StripList, type StripLook, STRIP_LOOKS, STRIP_MASK, codeShape, readStripInPicture, stripBandCellCount, stripCellCount, writeStrip} from '@/lib/strip';
import {crc16} from '@/lib/strip/crc16';
import {lightMapOf} from '@/lib/strip/picture';
import {FINDER_LIMITS, splitOf, stripCandidates} from '@/lib/strip/readPicture';
import {addCheckBytes} from '@/lib/strip/reedSolomon';
import {bandsOf, lineRhythms} from '@/lib/strip/rhythm';
import {type DrawnPicture, blankPicture, blurred, drawBands, drawStrip, fillBox} from '../../../support/strip-drawn';
import {seededRandom} from '../../support/random-states';

const LIST: StripList = {
  title: 'Drawn list',
  rows: [{name: 'S', items: [{ink: false}, {ink: true}]}, {name: 'A', items: [{ink: false}]}, {name: 'B', items: []}],
  unranked: [{ink: false}],
};
const READ_LIST = {
  title: 'Drawn list',
  titleCut: false,
  rows: [{name: 'S', items: [{ink: false}, {ink: true}]}, {name: 'A', items: [{ink: false}]}, {name: 'B', items: []}],
  unranked: [{ink: false}],
};
const WIDTH = 480;
const HEIGHT = 240;
const COLUMNS: Readonly<Record<StripLook, {across: number; down: number}>> = {
  starry: {across: 120, down: 60},
  screentone: {across: 80, down: 40},
  speed: {across: 120, down: 60},
};

interface Scene {
  readonly look: StripLook;
  readonly scale?: number;
  readonly page?: number;
  readonly ink?: number;
  readonly left?: number;
  readonly top?: number;
  readonly margin?: number;
  readonly cells?: ArrayLike<number | undefined>;
}

function cellsOf(look: StripLook, list: StripList = LIST): Uint8Array {
  const written = writeStrip(list, stripCellCount(look, WIDTH, HEIGHT));
  if (!written.ok) throw new Error(`The list was refused: ${written.code}`);
  return written.cells;
}

function drawn(scene: Scene, into?: DrawnPicture): DrawnPicture {
  const scale = scene.scale ?? 1;
  const left = scene.left ?? 70;
  const top = scene.top ?? 50;
  const margin = scene.margin ?? 80;
  const picture = into ?? blankPicture(Math.ceil(left + (WIDTH + 24) * scale) + margin, Math.ceil(top + (HEIGHT + 24) * scale) + margin, scene.page ?? 250);
  drawStrip(picture, {look: scene.look, left, top, width: WIDTH, height: HEIGHT, scale, cells: scene.cells ?? cellsOf(scene.look)}, scene.ink ?? 20);
  return picture;
}

function cellsOfData(body: readonly number[], count: number): Uint8Array {
  const shape = codeShape(count);
  if (shape === undefined) throw new Error('The strip is too short.');
  const data = new Uint8Array(shape.data);
  data.set(body);
  const checksum = crc16(data.subarray(0, shape.data - 2));
  data[shape.data - 2] = checksum >> 8;
  data[shape.data - 1] = checksum & 0xff;
  const code = addCheckBytes(data, shape.check);
  return Uint8Array.from({length: count}, (_, index) => {
    const bit = index % (shape.total * 8);
    return ((code[bit >> 3] ^ STRIP_MASK[bit >> 3]) >> (7 - (bit & 7))) & 1;
  });
}

function expectBox(found: {left: number; top: number; right: number; bottom: number}, scene: Scene): void {
  const scale = scene.scale ?? 1;
  const left = scene.left ?? 70;
  const top = scene.top ?? 50;
  const reach = Math.max(1.5, scale);
  expect(Math.abs(found.left - left)).toBeLessThanOrEqual(reach);
  expect(Math.abs(found.top - top)).toBeLessThanOrEqual(reach);
  expect(Math.abs(found.right - (left + (WIDTH + 24) * scale))).toBeLessThanOrEqual(reach);
  expect(Math.abs(found.bottom - (top + (HEIGHT + 24) * scale))).toBeLessThanOrEqual(reach);
}

describe('readStripInPicture', () => {
  for (const look of STRIP_LOOKS) {
    it(`returns the list, the look, the columns and the box when a ${look} strip of dark ink lies on a bright page`, () => {
      const reading = readStripInPicture(drawn({look}));
      expect(reading).toMatchObject({ok: true, list: READ_LIST, look, columns: COLUMNS[look]});
      if (reading.ok) expectBox(reading.box, {look});
    });

    it(`returns the list when a ${look} strip of bright ink lies on a dark page`, () => {
      expect(readStripInPicture(drawn({look, page: 15, ink: 245}))).toMatchObject({ok: true, list: READ_LIST, look});
    });

    it.each([0.75, 1.5, 2, 3])(`returns the list, and the box within 1 unit, when a ${look} strip is drawn at %s pixels per unit`, scale => {
      const scene = {look, scale};
      const reading = readStripInPicture(drawn(scene));
      expect(reading).toMatchObject({ok: true, list: READ_LIST, look, columns: COLUMNS[look]});
      if (reading.ok) expectBox(reading.box, scene);
    });

    it(`returns the list when a ${look} strip is blurred`, () => {
      expect(readStripInPicture(blurred(drawn({look})))).toMatchObject({ok: true, list: READ_LIST, look});
      expect(readStripInPicture(blurred(drawn({look, scale: 1.25, page: 40, ink: 230})))).toMatchObject({ok: true, list: READ_LIST, look});
    });

    it(`returns the list when a ${look} strip has tiles inside it and other shapes around it`, () => {
      const random = seededRandom(7);
      const picture = blankPicture(900, 520, 245);
      for (let block = 0; block < 60; block++) fillBox(picture, 640 + random() * 220, random() * 480, 660 + random() * 230, 20 + random() * 490, random() * 255);
      for (let x = 20; x < 600; x += 8) fillBox(picture, x, 400, x + 4, 412, 30);
      for (let row = 0; row < 3; row++) {
        for (let tile = 0; tile < 6; tile++) fillBox(picture, 70 + tile * 80, 50 + row * 80, 140 + tile * 80, 120 + row * 80, 40 + random() * 200);
      }
      const scene = {look, left: 50, top: 30};
      const reading = readStripInPicture(drawn(scene, picture));
      expect(reading).toMatchObject({ok: true, list: READ_LIST, look});
      if (reading.ok) expectBox(reading.box, scene);
    });
  }

  it('returns the list of the strip with the stronger rhythm when a picture has two strips', () => {
    const picture = blankPicture(1100, 400, 250);
    drawStrip(picture, {look: 'starry', left: 20, top: 20, width: 240, height: 120, scale: 1, cells: writeStripCells('starry', 240, 120, 'Small')}, 20);
    drawStrip(picture, {look: 'screentone', left: 400, top: 40, width: 480, height: 240, scale: 1, cells: writeStripCells('screentone', 480, 240, 'Large')}, 20);
    expect(readStripInPicture(picture)).toMatchObject({ok: true, look: 'screentone', list: {title: 'Large'}});
  });

  it('returns no-strip when the picture has one colour or random pixels', () => {
    expect(readStripInPicture(blankPicture(300, 200, 250))).toEqual({ok: false, code: 'no-strip'});
    const random = seededRandom(3);
    const noise = blankPicture(300, 200, 0);
    for (let at = 0; at < noise.data.length; at++) noise.data[at] = at % 4 === 3 ? 255 : random() * 255;
    expect(readStripInPicture(noise)).toEqual({ok: false, code: 'no-strip'});
  });

  it('returns damaged when a ring strip has lost its left and right sides', () => {
    const sides = drawn({look: 'starry'});
    fillBox(sides, 60, 62, 82, 302, 250);
    fillBox(sides, 574, 62, 600, 302, 250);
    expect(readStripInPicture(sides)).toEqual({ok: false, code: 'damaged'});
  });

  it('returns picture-size when a side of the picture is 47 pixels', () => {
    expect(readStripInPicture(blankPicture(47, 300, 250))).toEqual({ok: false, code: 'picture-size'});
  });

  it('returns damaged when the cells of the strip are random', () => {
    const random = seededRandom(11);
    const cells = Uint8Array.from({length: stripCellCount('starry', WIDTH, HEIGHT)}, () => (random() < 0.5 ? 0 : 1));
    expect(readStripInPicture(drawn({look: 'starry', cells}))).toEqual({ok: false, code: 'damaged'});
  });

  it('returns the version code with version 3 when the strip has a right checksum and the version bits 011', () => {
    const cells = cellsOfData([0x60, 0, 0, 0], stripCellCount('screentone', WIDTH, HEIGHT));
    expect(readStripInPicture(drawn({look: 'screentone', cells}))).toEqual({ok: false, code: 'version', version: 3});
  });

  it('returns malformed when the strip has a right checksum and a byte after its last field', () => {
    const cells = cellsOfData([0x20, 0, 0, 0, 7], stripCellCount('speed', WIDTH, HEIGHT));
    expect(readStripInPicture(drawn({look: 'speed', cells}))).toEqual({ok: false, code: 'malformed'});
  });

  it('returns the list when 40 cells of one side are painted over', () => {
    const picture = drawn({look: 'starry'});
    fillBox(picture, 200, 50, 360, 62, 250);
    expect(readStripInPicture(picture)).toMatchObject({ok: true, list: READ_LIST});
  });
});

function writeStripCells(look: StripLook, width: number, height: number, title: string): Uint8Array {
  const written = writeStrip({title, rows: [], unranked: [{ink: false}]}, stripCellCount(look, width, height));
  if (!written.ok) throw new Error(`The list was refused: ${written.code}`);
  return written.cells;
}

describe('stripCandidates', () => {
  it('returns the strip first when stronger patterns with other rhythms across and down lie inside it', () => {
    const width = 968;
    const height = 404;
    const left = 70;
    const top = 50;
    const written = writeStrip({title: 'Tanks', rows: [{name: 'S', items: []}, {name: 'A', items: []}], unranked: []}, stripCellCount('speed', width, height));
    const picture = blankPicture(width + 200, height + 200, 250);
    drawStrip(picture, {look: 'speed', left, top, width, height, scale: 1, cells: written.ok ? written.cells : new Uint8Array()}, 20);
    for (let band = 0; band < 6; band++) {
      const y = top + 30 + band * 60;
      for (let x = left + 120; x < left + width - 40; x += 23) fillBox(picture, x, y, x + 11, y + 30, 0);
    }
    for (let band = 0; band < 6; band++) {
      const x = left + 140 + band * 140;
      for (let y = top + 40; y < top + height - 30; y += 24) fillBox(picture, x, y, x + 30, y + 12, 0);
    }
    expect(stripCandidates(lightMapOf(picture))[0]).toMatchObject({left: expect.closeTo(left, -1), top: expect.closeTo(top, -1)});
    expect(readStripInPicture(picture)).toMatchObject({ok: true, list: {title: 'Tanks'}});
  });

  it('returns the box of the strip and the period of its marks when a picture has one screentone strip', () => {
    const map = lightMapOf(drawn({look: 'screentone'}));
    const candidates = stripCandidates(map);
    expect(candidates).toHaveLength(1);
    const sides = [...bandsOf(lineRhythms(map, 'rows')), ...bandsOf(lineRhythms(map, 'columns'))];
    expect(sides).toHaveLength(4);
    expect(candidates[0].strength).toBeCloseTo(sides.reduce((sum, side) => sum + side.strength, 0), 3);
    expectBox(candidates[0], {look: 'screentone', left: 70.5, top: 50.5});
    expect(candidates[0].periodAcross).toBeCloseTo(6, 1);
    expect(candidates[0].periodDown).toBeCloseTo(6, 1);
  });

  it('returns no candidate when the left side and the right side have another rhythm than the top side', () => {
    const picture = blankPicture(700, 400, 250);
    for (let x = 80; x < 600; x += 8) {
      fillBox(picture, x, 40, x + 4, 52, 20);
      fillBox(picture, x, 300, x + 4, 312, 20);
    }
    for (let y = 60; y < 290; y += 9) {
      fillBox(picture, 70, y, 82, y + 4, 20);
      fillBox(picture, 600, y, 612, y + 4, 20);
    }
    expect(stripCandidates(lightMapOf(picture))).toEqual([]);
  });

  it('returns no candidate when the box of the bands is narrower or lower than 40 pixels', () => {
    const bands = (near: number, far: number): ReturnType<typeof blankPicture> => {
      const picture = blankPicture(700, 700, 250);
      for (let along = 30; along < 660; along += 8) {
        fillBox(picture, along, near, along + 4, near + 10, 20);
        fillBox(picture, along, far, along + 4, far + 10, 20);
        fillBox(picture, 100, along, 110, along + 4, 20);
        fillBox(picture, 500, along, 510, along + 4, 20);
      }
      return picture;
    };
    const turned = (picture: ReturnType<typeof blankPicture>): ReturnType<typeof blankPicture> => {
      const data = new Uint8ClampedArray(picture.data.length);
      for (let y = 0; y < 700; y++) {
        for (let x = 0; x < 700; x++) data.set(picture.data.subarray((y * 700 + x) * 4, (y * 700 + x) * 4 + 4), (x * 700 + y) * 4);
      }
      return {width: 700, height: 700, data};
    };
    expect(stripCandidates(lightMapOf(bands(200, 229)))).toEqual([]);
    expect(stripCandidates(lightMapOf(bands(200, 230)))).toHaveLength(1);
    expect(stripCandidates(lightMapOf(turned(bands(200, 229))))).toEqual([]);
    expect(stripCandidates(lightMapOf(turned(bands(200, 230))))).toHaveLength(1);
  });

  it('returns 12 candidates at most, the strongest rhythm first, when a picture has 5 bands of one rhythm in each direction', () => {
    const picture = blankPicture(700, 700, 250);
    for (const [index, at] of [40, 160, 280, 400, 520].entries()) {
      for (let along = 30; along < 660; along += 8) {
        fillBox(picture, along, at, along + 4, at + 12, 20 + index * 40);
        fillBox(picture, at + 60, along, at + 72, along + 4, 20 + index * 40);
      }
    }
    const candidates = stripCandidates(lightMapOf(picture));
    expect(FINDER_LIMITS.candidates).toBe(12);
    expect(candidates).toHaveLength(12);
    const strengths = candidates.map(candidate => candidate.strength);
    expect(strengths).toEqual([...strengths].sort((a, b) => b - a));
    expect(strengths[0]).toBeGreaterThan(strengths[11]);
  });
});

describe('splitOf', () => {
  it('returns the middle between the two groups and the clearness 1 when the lights have two values', () => {
    expect(splitOf([10, 10, 90, 90, 90])).toEqual({middle: 50, clearness: 1});
  });

  it('returns a clearness below 0.8 when the lights are spread evenly', () => {
    const split = splitOf(Array.from({length: 101}, (_, index) => index));
    expect(split.middle).toBeCloseTo(50, 0);
    expect(split.clearness).toBeCloseTo(0.75, 2);
  });

  it('returns the clearness 0 when the lights have one value or the list is empty', () => {
    expect(splitOf([7, 7, 7]).clearness).toBe(0);
    expect(splitOf([])).toEqual({middle: 0, clearness: 0});
  });
});

interface BandScene {
  readonly look: StripLook;
  readonly lines: number;
  readonly turned?: boolean;
  readonly scale?: number;
  readonly page?: number;
  readonly ink?: number;
}

const BAND_LEFT = 30;
const BAND_TOP = 60;

function bandSize(): {width: number; height: number} {
  return {width: 780, height: 660};
}

function drawnBands(scene: BandScene): DrawnPicture {
  const scale = scene.scale ?? 1.5;
  const {width, height} = bandSize();
  const outer = height + 2 * scene.lines * 12;
  const [pictureWidth, pictureHeight] = scene.turned ? [outer * scale + 2 * BAND_LEFT, width * scale + 2 * BAND_TOP] : [width * scale + 2 * BAND_LEFT, outer * scale + 2 * BAND_TOP];
  const picture = blankPicture(Math.ceil(pictureWidth), Math.ceil(pictureHeight), scene.page ?? 250);
  const written = writeStrip(LIST, stripBandCellCount(scene.look, width, scene.lines));
  if (!written.ok) throw new Error(`The list was refused: ${written.code}`);
  drawBands(picture, {look: scene.look, left: BAND_LEFT, top: BAND_TOP, width, height, lines: scene.lines, scale, turned: scene.turned, cells: written.cells}, scene.ink ?? 20);
  return picture;
}

function expectInner(found: {left: number; top: number; right: number; bottom: number}, scene: BandScene): void {
  const scale = scene.scale ?? 1.5;
  const {width, height} = bandSize();
  const band = scene.lines * 12 * scale;
  const expected = scene.turned
    ? {left: BAND_LEFT + band, top: BAND_TOP, right: BAND_LEFT + band + height * scale, bottom: BAND_TOP + width * scale}
    : {left: BAND_LEFT, top: BAND_TOP + band, right: BAND_LEFT + width * scale, bottom: BAND_TOP + band + height * scale};
  const reach = 3 * scale;
  for (const edge of ['left', 'top', 'right', 'bottom'] as const) expect(Math.abs(found[edge] - expected[edge]), edge).toBeLessThanOrEqual(reach);
}

describe('readStripInPicture with bands', () => {
  for (const look of STRIP_LOOKS) {
    it.each([1, 2, 3])(`returns the list, and the list box within 3 units, when a ${look} strip lies in bands of %i lines above and below it`, lines => {
      const scene = {look, lines};
      const reading = readStripInPicture(drawnBands(scene));
      expect(reading).toMatchObject({ok: true, list: READ_LIST, look, shape: 'bands'});
      if (reading.ok) expectInner(reading.inner, scene);
    });

    it(`returns the list, and the list box within 3 units, when a ${look} strip lies in two bands left and right of the list`, () => {
      const scene = {look, lines: 3, turned: true};
      const reading = readStripInPicture(drawnBands(scene));
      expect(reading).toMatchObject({ok: true, list: READ_LIST, look, shape: 'sideways bands'});
      if (reading.ok) expectInner(reading.inner, scene);
    });

    it(`returns the list when ${look} bands of bright ink lie on a dark page and are blurred`, () => {
      expect(readStripInPicture(blurred(drawnBands({look, lines: 3, page: 15, ink: 245})))).toMatchObject({ok: true, list: READ_LIST, look, shape: 'bands'});
    });
  }
});
