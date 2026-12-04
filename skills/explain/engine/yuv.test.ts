import { describe, expect, test } from 'bun:test';
import { rgbaToI420 } from './yuv.js';

/** [Y, U, V] of a 2x2 block of one color. */
function convert(r: number, g: number, b: number): number[] {
  const out = rgbaToI420(new Uint8ClampedArray([0, 1, 2, 3].flatMap(() => [r, g, b, 255])), 2, 2);
  return [out[0], out[4], out[5]];
}

describe('rgbaToI420 (limited-range BT.709)', () => {
  test('black, white and the primaries land on the studio levels', () => {
    expect(convert(0, 0, 0)).toEqual([16, 128, 128]);
    expect(convert(255, 255, 255)).toEqual([235, 128, 128]);
    expect(convert(255, 0, 0)).toEqual([63, 102, 240]);
    expect(convert(0, 255, 0)).toEqual([173, 42, 26]);
    expect(convert(0, 0, 255)).toEqual([32, 240, 118]);
  });

  test('no color leaves the limited range', () => {
    for (let n = 0; n < 8; n++) {
      const [y, u, v] = convert(n & 1 ? 255 : 0, n & 2 ? 255 : 0, n & 4 ? 255 : 0);
      expect(y).toBeGreaterThanOrEqual(16);
      expect(y).toBeLessThanOrEqual(235);
      for (const c of [u, v]) {
        expect(c).toBeGreaterThanOrEqual(16);
        expect(c).toBeLessThanOrEqual(240);
      }
    }
  });
});
