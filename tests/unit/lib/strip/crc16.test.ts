import {describe, expect, it} from 'vitest';
import {crc16} from '@/lib/strip/crc16';
import {seededRandom} from '../../support/random-states';

describe('crc16', () => {
  it('returns 0x29b1 when given the ASCII text 123456789', () => {
    expect(crc16(new TextEncoder().encode('123456789'))).toBe(0x29b1);
  });

  it('returns 0xffff when given no bytes', () => {
    expect(crc16(new Uint8Array())).toBe(0xffff);
  });

  it('returns another value when any single bit of a 53-byte message flips', () => {
    const random = seededRandom(11);
    const message = Uint8Array.from({length: 53}, () => Math.floor(random() * 256));
    const original = crc16(message);
    for (let bit = 0; bit < message.length * 8; bit++) {
      const changed = Uint8Array.from(message);
      changed[bit >> 3] ^= 0x80 >> (bit & 7);
      expect(crc16(changed), `bit ${bit}`).not.toBe(original);
    }
  });
});
