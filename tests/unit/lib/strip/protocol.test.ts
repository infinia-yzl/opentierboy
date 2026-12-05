import {describe, expect, it} from 'vitest';
import {NO_ITEM_NUMBERS} from '@/lib/strip';
import {answerStripRequest} from '@/lib/strip/protocol';

describe('answerStripRequest', () => {
  it('returns the reading of the job when the picture is outside the size limits', () => {
    expect(answerStripRequest({job: 7, picture: {width: 10, height: 10, data: new Uint8ClampedArray(400)}}, NO_ITEM_NUMBERS))
      .toEqual({job: 7, reading: {ok: false, code: 'picture-size'}});
  });

  it('returns a damaged reading when the reader throws', () => {
    const picture = {width: 64, height: 64, get data(): ArrayLike<number> { throw new Error('The pixels are gone.'); }};
    expect(answerStripRequest({job: 2, picture}, NO_ITEM_NUMBERS)).toEqual({job: 2, reading: {ok: false, code: 'damaged'}});
  });
});
