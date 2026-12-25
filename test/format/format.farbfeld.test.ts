/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodeFarbfeld,
  decodeImage,
  encodeFarbfeld,
  FarbfeldDecoder,
  FarbfeldEncoder,
  findDecoderForFormat,
  findDecoderForNamedImage,
  findEncoderForData,
  findEncoderForNamedImage,
  findFormatForData,
  Format,
  ImageFormat,
  MemoryImage,
} from '../../src';

describe('Format: farbfeld', () => {
  const file = new Uint8Array([
    0x66, 0x61, 0x72, 0x62, 0x66, 0x65, 0x6c, 0x64, 0, 0, 0, 2, 0, 0, 0, 1,
    0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xff, 0xff, 0, 1, 1, 0, 0xff, 0, 0x80,
    0,
  ]);

  test('decode', () => {
    const image = decodeFarbfeld({ data: file })!;
    expect(image.width).toBe(2);
    expect(image.height).toBe(1);
    expect(image.format).toBe(Format.uint16);
    expect(image.numChannels).toBe(4);
    expect(image.getPixel(0, 0).toArray()).toEqual([
      0x1234, 0x5678, 0x9abc, 0xffff,
    ]);
    expect(image.getPixel(1, 0).toArray()).toEqual([1, 0x100, 0xff00, 0x8000]);
  });

  test('encode is lossless', () => {
    expect(
      Array.from(encodeFarbfeld({ image: decodeFarbfeld({ data: file })! }))
    ).toEqual(Array.from(file));
  });

  test('is found by name and data', () => {
    expect(findFormatForData(file)).toBe(ImageFormat.farbfeld);
    expect(findEncoderForData(file)).toBeInstanceOf(FarbfeldEncoder);
    expect(findDecoderForNamedImage('a.ff')).toBeInstanceOf(FarbfeldDecoder);
    expect(findEncoderForNamedImage('a.ff')).toBeInstanceOf(FarbfeldEncoder);
    expect(findDecoderForFormat(ImageFormat.farbfeld)).toBeInstanceOf(
      FarbfeldDecoder
    );
    expect(decodeImage({ data: file })?.width).toBe(2);
  });

  test('converts other formats', () => {
    const firstPixel = (image: MemoryImage): number[] =>
      decodeFarbfeld({ data: encodeFarbfeld({ image }) })!
        .getPixel(0, 0)
        .toArray();
    const rgb = new MemoryImage({ width: 1, height: 1 });
    rgb.setPixelRgb(0, 0, 255, 0, 128);
    expect(firstPixel(rgb)).toEqual([65535, 0, 128 * 257, 65535]);

    const gray = new MemoryImage({ width: 1, height: 1, numChannels: 1 });
    gray.setPixelRgb(0, 0, 255, 0, 0);
    expect(firstPixel(gray)).toEqual([65535, 65535, 65535, 65535]);

    const palette = new MemoryImage({
      width: 1,
      height: 1,
      withPalette: true,
    });
    palette.palette!.setRgb(0, 0, 255, 0);
    expect(firstPixel(palette)).toEqual([0, 65535, 0, 65535]);
  });

  test('truncated and empty images throw', () => {
    expect(() => decodeFarbfeld({ data: file.subarray(0, 31) })).toThrow();
    const bad = file.slice();
    bad[11] = 0;
    expect(() => decodeFarbfeld({ data: bad })).toThrow();
    expect(decodeFarbfeld({ data: file.subarray(0, 15) })).toBeUndefined();
  });
});
