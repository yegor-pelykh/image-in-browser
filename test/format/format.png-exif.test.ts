/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodePng,
  encodePng,
  ExifData,
  IfdAsciiValue,
  IfdShortValue,
  MemoryImage,
  PngDecoder,
} from '../../src';

function countChunk(bytes: Uint8Array, chunk: string): number {
  const text = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return text.split(chunk).length - 1;
}

function withExif(image: MemoryImage): MemoryImage {
  image.exifData.imageIfd.set('Make', new IfdAsciiValue('Camera'));
  image.exifData.imageIfd.orientation = 6;
  image.exifData.exifIfd.set('ISOSpeed', new IfdShortValue(200));
  image.exifData.gpsIfd.set(1, new IfdAsciiValue('N'));
  return image;
}

function expectExif(image: MemoryImage): void {
  expect(image.exifData.imageIfd.get('Make')?.toString()).toBe('Camera');
  expect(image.exifData.imageIfd.orientation).toBe(6);
  expect(image.exifData.exifIfd.get('ISOSpeed')?.toInt()).toBe(200);
  expect(image.exifData.gpsIfd.get(1)?.toString()).toBe('N');
}

describe('PNG EXIF', () => {
  test('round trip', () => {
    const png = encodePng({
      image: withExif(new MemoryImage({ width: 3, height: 2 })),
    });
    const image = decodePng({ data: png })!;
    expectExif(image);
    expect([image.width, image.height]).toEqual([3, 2]);
    const decoder = new PngDecoder();
    decoder.startDecode(png);
    expect(decoder.info.exif).toBeDefined();
    expect(decoder.info.exif).toBeInstanceOf(ExifData);
    expectExif(decoder.decodeFrame(0)!);
  });

  test('no chunk without EXIF', () => {
    const image = new MemoryImage({ width: 1, height: 1 });
    expect(countChunk(encodePng({ image }), 'eXIf')).toBe(0);
    expect(image.exifData.imageIfd).toBeDefined();
    const png = encodePng({ image });
    expect(countChunk(png, 'eXIf')).toBe(0);
    expect(decodePng({ data: png })!.hasExif).toBe(false);
  });

  test('animation writes it once', () => {
    for (const palette of [false, true]) {
      const frame = (): MemoryImage =>
        new MemoryImage({ width: 4, height: 4, withPalette: palette });
      const image = withExif(frame());
      image.addFrame(withExif(frame()));
      const png = encodePng({ image });
      expect(countChunk(png, 'eXIf')).toBe(1);
      const decoded = decodePng({ data: png })!;
      expect(decoded.numFrames).toBe(2);
      expectExif(decoded);
    }
  });

  test('invalid EXIF is ignored', () => {
    const png = encodePng({
      image: withExif(new MemoryImage({ width: 1, height: 1 })),
    });
    const text = Array.from(png, (b) => String.fromCharCode(b)).join('');
    const start = text.indexOf('eXIf') + 4;
    const end = text.indexOf('IDAT') - 8;
    for (let i = start; i < end; ++i) {
      for (const v of [0, 0x49, 0xff]) {
        const bad = png.slice();
        bad[i] = v;
        expect(decodePng({ data: bad })?.width).toBe(1);
      }
    }
    const short = new Uint8Array([
      ...png.subarray(0, start - 8),
      0,
      0,
      0,
      1,
      0x65,
      0x58,
      0x49,
      0x66,
      0,
      0,
      0,
      0,
      0,
      ...png.subarray(end + 4),
    ]);
    expect(decodePng({ data: short })?.width).toBe(1);
  });
});
