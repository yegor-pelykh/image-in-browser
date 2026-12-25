/** @format */

import { describe, expect, test } from 'vitest';
import { ColorRgb8, Format, MemoryImage, NeuralQuantizer } from '../../src';

describe('NeuralQuantizer', () => {
  test('low bit depth images only learn their own colors', () => {
    // Rows are padded to whole bytes; the padding reads as palette index 0.
    for (const format of [Format.uint1, Format.uint2, Format.uint4]) {
      const img = new MemoryImage({
        width: 3,
        height: 3,
        format,
        withPalette: true,
      });
      img.palette!.setRgb(0, 0, 255, 0);
      img.palette!.setRgb(1, 200, 30, 40);
      for (const p of img) {
        p.index = 1;
      }
      const c = new NeuralQuantizer(img).getQuantizedColor(
        new ColorRgb8(0, 255, 0)
      );
      expect(c.g, Format[format]).toBeLessThan(200);
    }
  });
});
