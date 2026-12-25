/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodeBmp,
  decodeTiff,
  encodeBmp,
  encodeTiff,
  Format,
  MemoryImage,
} from '../../src';

const formats = [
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

describe('Grayscale-alpha encoding', () => {
  for (const format of formats) {
    const image = new MemoryImage({
      width: 5,
      height: 3,
      format,
      numChannels: 2,
    });
    for (const p of image) {
      p.r = (image.maxChannelValue * p.x) / 4;
      p.a = (image.maxChannelValue * p.y) / 2;
    }

    const expectSame = (decoded: MemoryImage): void => {
      for (const p of decoded) {
        const s = image.getPixel(p.x, p.y);
        expect(Math.abs(p.rNormalized - s.rNormalized)).toBeLessThanOrEqual(
          0.01
        );
        expect(Math.abs(p.gNormalized - s.rNormalized)).toBeLessThanOrEqual(
          0.01
        );
        expect(Math.abs(p.bNormalized - s.rNormalized)).toBeLessThanOrEqual(
          0.01
        );
        expect(Math.abs(p.aNormalized - s.aNormalized)).toBeLessThanOrEqual(
          0.01
        );
      }
    };

    test(`TIFF ${Format[format]}`, () => {
      const decoded = decodeTiff({
        data: encodeTiff({ image }),
      })!;
      expect(decoded.numChannels).toBe(2);
      const ifd = decoded.exifData.imageIfd;
      expect(ifd.get('PhotometricInterpretation')?.toInt()).toBe(1);
      expect(ifd.get('SamplesPerPixel')?.toInt()).toBe(2);
      expect(ifd.get('ExtraSamples')?.toInt()).toBe(2);
      expectSame(decoded);
    });

    test(`BMP ${Format[format]}`, () => {
      const bmp = encodeBmp({ image });
      expect(bmp[28]).toBe(32);
      expectSame(decodeBmp({ data: bmp })!);
    });
  }
});
