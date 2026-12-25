/** @format */

import { describe, expect, test } from 'vitest';
import { ColorRgb8, ColorUtils, Filter, Format, MemoryImage } from '../../src';

const formats = [
  Format.uint1,
  Format.uint2,
  Format.uint4,
  Format.uint8,
  Format.uint16,
  Format.uint32,
  Format.int8,
  Format.int16,
  Format.int32,
  Format.float16,
  Format.float32,
  Format.float64,
];

describe('Gray+alpha setters', () => {
  test('writing r, g and b of a gray+alpha pixel writes the gray once', () => {
    for (const format of formats) {
      const image = new MemoryImage({
        width: 1,
        height: 1,
        format: format,
        numChannels: 2,
      });
      const max = image.maxChannelValue;
      const p = image.getPixel(0, 0);
      p.r = max;
      p.a = max;
      p.g = 0;
      p.b = 0;
      expect([p.r, p.g, p.b, p.a], Format[format]).toEqual([
        max,
        max,
        max,
        max,
      ]);
    }
  });

  test('writing g and b of a gray+alpha color does not change the gray', () => {
    for (const format of formats) {
      const c = ColorUtils.convertColor({
        from: new ColorRgb8(0, 0, 0),
        format: format,
        numChannels: 2,
      });
      const max = c.maxChannelValue;
      c.r = max;
      c.a = max;
      c.g = 0;
      c.b = 0;
      expect(c.length, Format[format]).toBe(2);
      expect([c.r, c.g, c.b, c.a], Format[format]).toEqual([
        max,
        max,
        max,
        max,
      ]);

      c.setRgba(max, 0, 0, 0);
      expect([c.r, c.g, c.b, c.a], Format[format]).toEqual([max, max, max, 0]);
    }
  });

  test('filters are applied once to a gray+alpha image', () => {
    const filters: [string, (image: MemoryImage) => MemoryImage][] = [
      ['gamma', (image) => Filter.gamma({ image, gamma: 1.5 })],
      ['sepia', (image) => Filter.sepia({ image })],
      ['monochrome', (image) => Filter.monochrome({ image })],
      ['contrast', (image) => Filter.contrast({ image, contrast: 150 })],
      ['normalize', (image) => Filter.normalize({ image, min: 10, max: 200 })],
      ['solarize', (image) => Filter.solarize({ image, threshold: 100 })],
    ];
    for (const [name, filter] of filters) {
      const grayAlpha = new MemoryImage({
        width: 4,
        height: 4,
        numChannels: 2,
      });
      const rgba = new MemoryImage({ width: 4, height: 4, numChannels: 4 });
      for (let i = 0; i < 16; ++i) {
        const v = 20 + i * 13;
        grayAlpha.getPixel(i % 4, Math.trunc(i / 4)).setRgba(v, v, v, 255);
        rgba.setPixelRgba(i % 4, Math.trunc(i / 4), v, v, v, 255);
      }

      const actual = filter(grayAlpha);
      const expected = filter(rgba);

      for (const p of actual) {
        expect(
          Math.abs(p.r - expected.getPixel(p.x, p.y).r),
          `${name} at ${p.x},${p.y}`
        ).toBeLessThanOrEqual(1);
      }
    }
  });
});
