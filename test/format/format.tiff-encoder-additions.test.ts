/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodeTiff,
  encodeTiff,
  ExifData,
  Format,
  IfdAsciiValue,
  InputBuffer,
  MemoryImage,
  PaletteUint8,
} from '../../src';
import { ImageTestUtils } from '../_utils/image-test-utils';

function _image(width: number, height: number, numChannels = 3): MemoryImage {
  const image = new MemoryImage({ width, height, numChannels });
  for (const p of image) {
    p.r = (p.x * 17 + p.y * 3 + 10) % 256;
    p.g = (p.x * 5 + p.y * 11 + 20) % 256;
    p.b = (p.x * 13 + p.y * 7 + 30) % 256;
    p.a = (p.x * 29 + p.y * 19 + 40) % 256;
  }
  return image;
}

describe('TIFF encoder additions', () => {
  test('images under 8 bits per channel can be decoded again', () => {
    for (const format of [Format.uint1, Format.uint2, Format.uint4]) {
      for (let numChannels = 1; numChannels <= 4; ++numChannels) {
        for (const withPalette of [false, true]) {
          if (withPalette && numChannels < 3) continue;
          const image = new MemoryImage({
            width: 9,
            height: 3,
            format,
            numChannels,
            withPalette,
          });
          const max = image.maxChannelValue;
          if (withPalette) {
            const palette = image.palette!;
            for (let i = 0; i < palette.numColors; ++i) {
              palette.setRgba(i, (i * 17) % 256, 255 - i, (i * 5) % 256, 255);
            }
          }
          let i = 0;
          for (const p of image) {
            if (withPalette) {
              p.index = i++ % (max + 1);
            } else {
              for (let c = 0; c < numChannels; ++c) {
                p.setChannel(c, i++ % (max + 1));
              }
            }
          }
          const decoded = decodeTiff({ data: encodeTiff({ image }) })!;
          const reason = `${Format[format]}, ${numChannels} channels, ${withPalette}`;
          const keepsFormat = withPalette || numChannels === 1;
          expect(decoded.format, reason).toBe(
            keepsFormat ? format : Format.uint8
          );
          expect(decoded.hasPalette, reason).toBe(withPalette);
          for (const p of image) {
            const q = decoded.getPixel(p.x, p.y);
            for (let c = 0; c < numChannels; ++c) {
              const expected = withPalette
                ? [p.r, p.g, p.b, p.a][c] / 255
                : p.toArray()[c] / max;
              const actual = withPalette
                ? [q.r, q.g, q.b, q.a][c]
                : q.toArray()[c];
              expect(
                Math.abs(actual / q.maxChannelValue - expected),
                reason
              ).toBeLessThanOrEqual(0.01);
            }
          }
        }
      }
    }
  });

  test('low bit depth palettes with transparency are expanded', () => {
    const image = new MemoryImage({
      width: 4,
      height: 1,
      format: Format.uint2,
      numChannels: 4,
      withPalette: true,
    });
    image.palette!.setRgba(0, 10, 20, 30, 0);
    image.palette!.setRgba(1, 40, 50, 60, 255);
    image.setPixelIndex(1, 0, 1);
    const decoded = decodeTiff({ data: encodeTiff({ image }) })!;
    expect(decoded.hasPalette).toBe(false);
    expect(decoded.getPixel(0, 0).toArray()).toEqual([10, 20, 30, 0]);
    expect(decoded.getPixel(1, 0).toArray()).toEqual([40, 50, 60, 255]);
  });

  test('the color map has a color for every pixel value', () => {
    for (const [format, count] of [
      [Format.uint1, 2],
      [Format.uint2, 4],
      [Format.uint4, 16],
      [Format.uint8, 256],
    ] as const) {
      const palette = new PaletteUint8(2, 3);
      palette.setRgb(1, 10, 20, 30);
      const image = new MemoryImage({
        width: 3,
        height: 1,
        format,
        palette,
      });
      image.setPixelIndex(1, 0, 1);
      const bytes = encodeTiff({ image });
      const ifd = ExifData.fromInputBuffer(
        new InputBuffer<Uint8Array>({ buffer: bytes })
      ).imageIfd;
      expect(ifd.get('ColorMap')!.length).toBe(count * 3);
      expect(decodeTiff({ data: bytes })!.getPixel(1, 0).toArray()).toEqual([
        10, 20, 30,
      ]);
    }
  });

  test('encodes a one channel palette as its colors', () => {
    const image = new MemoryImage({
      width: 2,
      height: 1,
      numChannels: 1,
      withPalette: true,
    });
    image.palette!.setRed(0, 10);
    image.palette!.setRed(1, 250);
    image.setPixelIndex(1, 0, 1);
    const decoded = decodeTiff({ data: encodeTiff({ image }) })!;
    expect([decoded.getPixel(0, 0).r, decoded.getPixel(1, 0).r]).toEqual([
      10, 250,
    ]);
  });

  test('encodes a gray and alpha palette as its colors', () => {
    for (const format of [Format.uint1, Format.uint4, Format.uint8]) {
      const image = new MemoryImage({
        width: 2,
        height: 1,
        format,
        numChannels: 2,
        withPalette: true,
      });
      image.palette!.set(0, 0, 10);
      image.palette!.set(0, 1, 20);
      image.palette!.set(1, 0, 250);
      image.palette!.set(1, 1, 100);
      image.setPixelIndex(1, 0, 1);
      const decoded = decodeTiff({ data: encodeTiff({ image }) })!;
      expect(decoded.getPixel(0, 0).toArray()).toEqual([10, 20]);
      expect(decoded.getPixel(1, 0).toArray()).toEqual([250, 100]);
    }
  });

  test('writes every frame as a page and removes copied layout tags', () => {
    const image = _image(17, 19);
    const sourceIfd = image.exifData.imageIfd;
    sourceIfd.set('Software', new IfdAsciiValue('TIFF strip regression'));
    sourceIfd.set('PageNumber', [0, 1]);
    image.exifData.exifIfd.set(
      'DateTimeOriginal',
      new IfdAsciiValue('2026:11:23 12:00:00')
    );
    sourceIfd.set('TileWidth', 32);
    sourceIfd.set('TileLength', 32);
    sourceIfd.set('TileOffsets', [12345, 23456]);
    sourceIfd.set('TileByteCounts', [4096, 4096]);
    sourceIfd.set('ExtraSamples', 2);
    sourceIfd.set('Predictor', 2);
    sourceIfd.set('FillOrder', 2);
    sourceIfd.set('ColorMap', [0, 0, 0]);
    sourceIfd.set('YCbCrSubSampling', 2);
    const frame2 = _image(5, 7, 4);
    frame2.exifData = image.exifData;
    image.addFrame(frame2);
    const frame3 = _image(9, 3);
    frame3.exifData = image.exifData;
    image.addFrame(frame3);
    const bytes = encodeTiff({ image });
    const exif = ExifData.fromInputBuffer(
      new InputBuffer<Uint8Array>({ buffer: bytes })
    );
    for (let i = 0; i < 3; ++i) {
      const ifd = exif.get(`ifd${i}`);
      expect(ifd.get('SubfileType')!.toInt()).toBe(2);
      expect(ifd.get('PageNumber')!.toInt()).toBe(i);
      expect(ifd.get('PageNumber')!.toInt(1)).toBe(3);
      expect(ifd.sub.get('exif')?.get('DateTimeOriginal')).toBeDefined();
    }
    const decoded = decodeTiff({ data: bytes })!;
    expect(decoded.numFrames).toBe(3);
    for (let i = 0; i < 3; ++i) {
      ImageTestUtils.testImageEquals(image.frames[i], decoded.frames[i]);
    }
    const single = decodeTiff({
      data: encodeTiff({ image, singleFrame: true }),
    })!;
    expect(single.numFrames).toBe(1);
    expect(single.exifData.imageIfd.get('PageNumber')).toBeUndefined();
    ImageTestUtils.testImageEquals(image, single);
  });
});
