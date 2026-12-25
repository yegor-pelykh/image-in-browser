/** @format */

import { describe, expect, test } from 'vitest';
import {
  Channel,
  ColorRgb8,
  ColorUtils,
  Draw,
  Format,
  MemoryImage,
  Point,
} from '../../src';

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

describe('1 channel luminance', () => {
  for (const format of formats) {
    test(Format[format], () => {
      const image = new MemoryImage({
        width: 1,
        height: 1,
        format: format,
        numChannels: 1,
      });
      const p = image.getPixel(0, 0);
      p.r = image.maxChannelValue;
      expect(p.luminance).toBe(p.r);
      expect(p.luminanceNormalized).toBe(1);
      expect(p.getChannelNormalized(Channel.luminance)).toBe(1);

      const c = ColorUtils.convertColor({
        from: new ColorRgb8(255, 255, 255),
        format: format,
        numChannels: 1,
      });
      expect(c.length).toBe(1);
      expect(c.luminance).toBe(c.r);
      expect(c.luminanceNormalized).toBe(1);
    });
  }

  test('palette pixels use the palette color', () => {
    const image = new MemoryImage({
      width: 1,
      height: 1,
      withPalette: true,
    });
    image.palette!.setRgb(0, 0, 200, 0);
    expect(image.getPixel(0, 0).luminance).toBeCloseTo(0.587 * 200, 9);
  });

  test('mask has the same strength as an RGB mask', () => {
    for (const v of [0, 64, 128, 255]) {
      const filled = (numChannels: number): number => {
        const mask = new MemoryImage({
          width: 1,
          height: 1,
          numChannels: numChannels,
        });
        const mp = mask.getPixel(0, 0);
        mp.r = v;
        mp.g = v;
        mp.b = v;
        const image = new MemoryImage({ width: 1, height: 1 });
        Draw.fill({
          image,
          color: new ColorRgb8(255, 0, 0),
          mask,
        });
        return image.getPixel(0, 0).r;
      };

      expect(Math.abs(filled(1) - v)).toBeLessThanOrEqual(1);
      expect(Math.abs(filled(3) - v)).toBeLessThanOrEqual(1);
    }
  });

  test('maskFlood as a mask', () => {
    const image = new MemoryImage({ width: 4, height: 1 });
    image.setPixelRgb(2, 0, 0, 0, 255);
    image.setPixelRgb(3, 0, 0, 0, 255);
    const maskBytes = Draw.maskFlood({
      image,
      start: new Point(0, 0),
    });
    const mask = new MemoryImage({ width: 4, height: 1, numChannels: 1 });
    for (let x = 0; x < 4; ++x) {
      mask.setPixelR(x, 0, maskBytes[x]);
    }
    Draw.fill({ image, color: new ColorRgb8(255, 0, 0), mask });
    const reds: number[] = [];
    const blues: number[] = [];
    for (const p of image) {
      reds.push(p.r);
      blues.push(p.b);
    }
    expect(reds).toEqual([255, 255, 0, 0]);
    expect(blues).toEqual([0, 0, 255, 255]);
  });
});
