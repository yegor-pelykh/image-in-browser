/** @format */

import { describe, expect, test } from 'vitest';
import {
  ColorRgb8,
  ColorRgba8,
  Draw,
  Format,
  MemoryImage,
  Transform,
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

describe('Image clear', () => {
  test('clear sets every pixel in every format', () => {
    const color = new ColorRgba8(255, 0, 255, 255);
    for (const format of formats) {
      for (let nc = 1; nc <= 4; nc++) {
        const image = new MemoryImage({
          width: 3,
          height: 2,
          format: format,
          numChannels: nc,
        });
        const max = image.maxChannelValue;
        const expected = [[max], [max, max], [max, 0, max], [max, 0, max, max]][
          nc - 1
        ];

        image.clear(color);
        for (const p of image) {
          expect(p.toArray(), `${Format[format]} ${nc}`).toEqual(expected);
        }

        image.clear();
        for (const p of image) {
          expect(
            p.toArray().every((v) => v === 0),
            `${Format[format]} ${nc}`
          ).toBe(true);
        }
      }
    }
  });

  test('clear with a color without alpha is opaque in every format', () => {
    for (const format of formats) {
      for (const nc of [2, 4]) {
        const image = new MemoryImage({
          width: 3,
          height: 2,
          format: format,
          numChannels: nc,
        });
        const max = image.maxChannelValue;
        const expected = nc === 2 ? [max, max] : [max, 0, 0, max];

        const color = new ColorRgb8(255, 0, 0);
        for (const c of [color, color.convert({ format })]) {
          image.clear(c);
          for (const p of image) {
            expect(p.toArray(), `${Format[format]} ${nc}`).toEqual(expected);
          }
        }
      }
    }
  });

  test('fill writes the index of a low bit depth palette image', () => {
    for (const format of [Format.uint1, Format.uint2, Format.uint4]) {
      const image = new MemoryImage({
        width: 3,
        height: 2,
        format: format,
        withPalette: true,
      });

      Draw.fill({ image, color: new ColorRgb8(1, 0, 0) });

      for (const p of image) {
        expect(p.index, Format[format]).toBe(1);
      }
    }
  });

  test('copyExpandCanvas uses the background color of a 16 bit image', () => {
    const image = new MemoryImage({
      width: 1,
      height: 1,
      format: Format.uint16,
    });

    const expanded = Transform.copyExpandCanvas({
      image,
      newWidth: 3,
      newHeight: 3,
      backgroundColor: new ColorRgb8(255, 0, 0),
    });

    expect(expanded.getPixel(0, 0).toArray()).toEqual([65535, 0, 0]);
  });
});
