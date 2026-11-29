import {PNG} from 'pngjs';
import {type ItemNumbers, type StripLook, type StripReading, readStrip, stripLayout} from '@/lib/strip';

const BRIGHT_IS_ONE: Readonly<Record<StripLook, boolean>> = {starry: true, screentone: false, speed: false};

function threshold(scores: readonly number[]): number {
  let low = Math.min(...scores);
  let high = Math.max(...scores);
  for (let round = 0; round < 20; round++) {
    const middle = (low + high) / 2;
    const below = scores.filter(score => score <= middle);
    const above = scores.filter(score => score > middle);
    if (below.length === 0 || above.length === 0) break;
    low = below.reduce((sum, score) => sum + score, 0) / below.length;
    high = above.reduce((sum, score) => sum + score, 0) / above.length;
  }
  return (low + high) / 2;
}

export interface StripCardSize {
  readonly width: number;
  readonly height: number;
}

export function readStripInPicture(picture: Buffer, look: StripLook, numbers: ItemNumbers, card: StripCardSize): StripReading {
  const png = PNG.sync.read(picture);
  const scale = png.width / card.width;
  const layout = stripLayout(look, card.width - 24, card.height - 24);
  const scores = layout.cells.map(cell => {
    let sum = 0;
    let count = 0;
    for (let y = Math.round(cell.y * scale); y < Math.round((cell.y + cell.height) * scale); y++) {
      for (let x = Math.round(cell.x * scale); x < Math.round((cell.x + cell.width) * scale); x++) {
        const at = (y * png.width + x) * 4;
        sum += 0.299 * png.data[at] + 0.587 * png.data[at + 1] + 0.114 * png.data[at + 2];
        count++;
      }
    }
    return count === 0 ? 0 : sum / count;
  });
  if (scores.length === 0) return {ok: false, code: 'no-room'};
  const middle = threshold(scores);
  return readStrip(scores.map(score => ((score > middle) === BRIGHT_IS_ONE[look] ? 1 : 0)), numbers);
}
