/** @format */

import { describe, expect, test } from 'vitest';
import {
  ColorUtils,
  decodeBmp,
  decodePng,
  decodeTga,
  decodeTiff,
  decodeWebP,
  encodeBmp,
  encodePng,
  encodeTga,
  encodeTiff,
  encodeWebP,
  Format,
  MemoryImage,
  PaletteFloat16,
  PaletteFloat32,
  PaletteFloat64,
  PaletteInt8,
  PaletteInt16,
  PaletteInt32,
  PaletteUint8,
  PaletteUint16,
  PaletteUint32,
  Palette,
} from '../../src';

function makeImage(format: Format): MemoryImage {
  const image = new MemoryImage({
    width: 2,
    height: 1,
    format: format,
    numChannels: 2,
    withPalette: true,
  });
  image.palette!.setRgba(0, 10, 0, 0, 20);
  image.palette!.setRgba(1, 250, 0, 0, 100);
  image.setPixelIndex(1, 0, 1);
  return image;
}

function rgba(image: MemoryImage): number[][] {
  const out: number[][] = [];
  for (const p of image) {
    out.push([p.r, p.g, p.b, p.a]);
  }
  return out;
}

const expected = [
  [10, 10, 10, 20],
  [250, 250, 250, 100],
];

describe('Grayscale+alpha palette', () => {
  for (const format of [
    Format.uint1,
    Format.uint2,
    Format.uint4,
    Format.uint8,
    Format.uint16,
  ]) {
    test(`pixels of ${Format[format]} read gray and alpha`, () => {
      const image = makeImage(format);
      expect(rgba(image)).toEqual(expected);
      const p = image.getPixel(0, 0);
      expect([0, 1, 2, 3].map((c) => p.getChannel(c))).toEqual([
        10, 10, 10, 20,
      ]);
    });
  }

  test('every palette type', () => {
    const palettes: Palette[] = [
      new PaletteUint8(2, 2),
      new PaletteUint16(2, 2),
      new PaletteUint32(2, 2),
      new PaletteInt8(2, 2),
      new PaletteInt16(2, 2),
      new PaletteInt32(2, 2),
      new PaletteFloat16(2, 2),
      new PaletteFloat32(2, 2),
      new PaletteFloat64(2, 2),
    ];
    for (const palette of palettes) {
      const entry = () => [
        palette.getRed(1),
        palette.getGreen(1),
        palette.getBlue(1),
        palette.getAlpha(1),
      ];
      const reason = palette.constructor.name;
      palette.setRgba(1, 5, 6, 7, 8);
      expect(entry(), reason).toEqual([5, 5, 5, 8]);
      palette.setRgb(1, 9, 6, 7);
      expect(entry(), reason).toEqual([9, 9, 9, 8]);
      palette.setGreen(1, 1);
      palette.setBlue(1, 2);
      palette.setAlpha(1, 3);
      expect(entry(), reason).toEqual([9, 9, 9, 3]);
    }
  });

  test('convert keeps alpha', () => {
    const image = makeImage(Format.uint8);
    expect(rgba(image.convert({ numChannels: 4 }))).toEqual(expected);
    const direct = image.convert({ numChannels: 2 });
    expect(rgba(direct)).toEqual(expected);
    expect(rgba(direct.convert({ withPalette: true }))).toEqual(expected);
  });

  test('encoders keep gray and alpha', () => {
    for (const format of [Format.uint4, Format.uint8]) {
      const image = makeImage(format);
      expect(rgba(decodePng({ data: encodePng({ image }) })!)).toEqual(
        expected
      );
      expect(rgba(decodeWebP({ data: encodeWebP({ image }) })!)).toEqual(
        expected
      );
      expect(rgba(decodeTga({ data: encodeTga({ image }) })!)).toEqual(
        expected
      );
      expect(rgba(decodeBmp({ data: encodeBmp({ image }) })!)).toEqual(
        expected
      );
      expect(rgba(decodeTiff({ data: encodeTiff({ image }) })!)).toEqual(
        expected
      );
    }
  });
});
