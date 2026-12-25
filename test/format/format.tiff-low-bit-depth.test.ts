/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodePng,
  decodeTiff,
  encodeTiff,
  Format,
  MemoryImage,
} from '../../src';
import { TestFolder } from '../_utils/test-folder';
import { TestSection } from '../_utils/test-section';
import { TestUtils } from '../_utils/test-utils';

describe('TIFF low bit depth', () => {
  for (const [name, png, format, hasPalette] of [
    ['wic_gray4_packbits', 'wic_gray4', Format.uint4, false],
    ['wic_palette1_deflate', 'wic_palette1', Format.uint1, true],
    ['wic_palette4_lzw', 'wic_palette4', Format.uint4, true],
    ['gray1_tiled', 'gray1_tiled', Format.uint1, false],
    ['gray2_tiled', 'gray2_tiled', Format.uint2, false],
    ['palette2_strips', 'palette2_strips', Format.uint2, true],
    ['rgb4_strips', 'rgb4_strips', Format.uint4, false],
  ] as const) {
    test(name, () => {
      const bytes = TestUtils.readFromFile(
        TestFolder.input,
        TestSection.tiff,
        `${name}.tif`
      );
      const image = decodeTiff({ data: bytes })!;
      const expected = decodePng({
        data: TestUtils.readFromFile(
          TestFolder.input,
          TestSection.tiff,
          `${png}.png`
        ),
      })!;
      expect(image.format).toBe(format);
      expect(image.hasPalette).toBe(hasPalette);
      expect([image.width, image.height]).toEqual([
        expected.width,
        expected.height,
      ]);
      for (const p of image) {
        const q = expected.getPixel(p.x, p.y);
        expect(
          Math.abs(p.rNormalized - q.rNormalized),
          `r at ${p.x},${p.y}`
        ).toBeLessThan(1e-6);
        if (image.numChannels === 3) {
          expect(
            Math.abs(p.gNormalized - q.gNormalized),
            `g at ${p.x},${p.y}`
          ).toBeLessThan(1e-6);
          expect(
            Math.abs(p.bNormalized - q.bNormalized),
            `b at ${p.x},${p.y}`
          ).toBeLessThan(1e-6);
        }
      }
    });
  }

  test('white is zero', () => {
    const image = new MemoryImage({
      width: 5,
      height: 1,
      format: Format.uint2,
      numChannels: 1,
    });
    for (const p of image) {
      p.r = p.x % 4;
    }
    const bytes = encodeTiff({ image });
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const endian = bytes[0] === 0x49 ? true : false;
    let changed = 0;
    for (let i = 8; i + 12 <= bytes.length; ++i) {
      if (
        data.getUint16(i, endian) === 262 &&
        data.getUint16(i + 2, endian) === 3 &&
        data.getUint32(i + 4, endian) === 1
      ) {
        data.setUint16(i + 8, 0, endian);
        ++changed;
      }
    }
    expect(changed).toBe(1);
    const decoded = decodeTiff({ data: bytes })!;
    const reds: number[] = [];
    for (const p of decoded) reds.push(p.r);
    expect(reds).toEqual([3, 2, 1, 0, 3]);
  });
});
