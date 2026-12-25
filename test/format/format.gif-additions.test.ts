/** @format */

import { describe, expect, test } from 'vitest';
import {
  ColorRgb8,
  decodeGif,
  encodeGif,
  Format,
  GifDecoder,
  GifEncoder,
  MemoryImage,
  QuantizerType,
} from '../../src';

describe('Format: GIF additions', () => {
  test('no color table', () => {
    const bytes = new Uint8Array([
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00,
      0x00, 0x21, 0xf9, 0x04, 0x04, 0x0a, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00,
      0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44, 0x54, 0x00,
      0x3b,
    ]);
    const image = decodeGif({ data: bytes })!;
    expect(image.width).toBe(3);
    expect(image.height).toBe(1);
    expect(image.getPixel(0, 0).r).toBe(0);
    expect(image.getPixel(1, 0).r).toBe(85);
    expect(image.getPixel(2, 0).r).toBe(170);
  });

  test('no color table uses transparency of each frame', () => {
    const frame = [
      0x2c, 0x00, 0x00, 0x00, 0x00, 0x03, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02,
      0x44, 0x54, 0x00,
    ];
    const comment = [0x21, 0xfe, 0x01, 0x41, 0x00];
    const control = (flags: number): number[] => [
      0x21,
      0xf9,
      0x04,
      flags,
      0x0a,
      0x00,
      0x01,
      0x00,
    ];
    for (const separator of [[], comment]) {
      for (const transparentFrame of [0, 1]) {
        const bytes: number[] = [
          0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x03, 0x00, 0x01, 0x00, 0x00,
          0x00, 0x00,
        ];
        for (let i = 0; i < 2; ++i) {
          bytes.push(
            ...control(i === transparentFrame ? 1 : 0),
            ...separator,
            ...frame
          );
        }
        bytes.push(0x3b);
        for (let i = 0; i < 2; ++i) {
          const image = new GifDecoder().decode({
            bytes: new Uint8Array(bytes),
            frameIndex: i,
          })!;
          const alphas: number[] = [];
          for (const p of image) alphas.push(p.a);
          expect(alphas).toEqual([255, i === transparentFrame ? 0 : 255, 255]);
        }
      }
    }
  });

  test('encode grayscale images', () => {
    for (const format of [Format.uint8, Format.uint16]) {
      for (const numChannels of [1, 2]) {
        const src = new MemoryImage({
          width: 64,
          height: 64,
          format,
          numChannels,
        });
        for (const p of src) {
          p.r = (p.x / 63) * src.maxChannelValue;
          p.a = src.maxChannelValue;
        }
        for (const type of [QuantizerType.neural, QuantizerType.octree]) {
          const gif = new GifEncoder({ quantizerType: type }).encode({
            image: src,
          });
          const decoded = decodeGif({ data: gif })!;
          for (const p of decoded) {
            const gray = (p.x / 63) * 255;
            expect(
              Math.abs(p.r - gray),
              `${format} ${type}`
            ).toBeLessThanOrEqual(8);
            expect(
              Math.abs(p.g - gray),
              `${format} ${type}`
            ).toBeLessThanOrEqual(8);
            expect(
              Math.abs(p.b - gray),
              `${format} ${type}`
            ).toBeLessThanOrEqual(8);
          }
        }
      }
    }
  });

  test('small images keep colors', () => {
    for (const size of [1, 3]) {
      const image = new MemoryImage({ width: size, height: size });
      image.clear(new ColorRgb8(200, 30, 40));
      const pixel = decodeGif({ data: encodeGif({ image }) })!.getPixel(0, 0);
      expect([pixel.r, pixel.g, pixel.b]).toEqual([200, 30, 40]);
    }
  });
});
