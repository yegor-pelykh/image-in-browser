/** @format */

import { describe, expect, test } from 'vitest';
import { decodePng, decodeTiff } from '../../src';
import { TestFolder } from '../_utils/test-folder';
import { TestSection } from '../_utils/test-section';
import { TestUtils } from '../_utils/test-utils';

function decodeTiffFile(name: string) {
  return decodeTiff({
    data: TestUtils.readFromFile(TestFolder.input, TestSection.tiff, name),
  })!;
}

function assertClose(
  actual: ReturnType<typeof decodeTiffFile>,
  expected: ReturnType<typeof decodeTiffFile>,
  tolerance: number,
  reason: string
): void {
  expect(actual.width, reason).toBe(expected.width);
  expect(actual.height, reason).toBe(expected.height);
  for (const p of actual) {
    const q = expected.getPixel(p.x, p.y);
    const pv = p.toArray();
    const qv = q.toArray();
    for (let c = 0; c < p.length; ++c) {
      expect(
        Math.abs(pv[c] - qv[c]),
        `${reason} channel ${c} at ${p.x},${p.y}`
      ).toBeLessThanOrEqual(tolerance);
    }
  }
}

describe('TIFF predictor additions', () => {
  const sameAs: [string, string, number][] = [
    ['predictor_float32_lzw.tif', 'predictor_float32_none.tif', 0],
    [
      'predictor_float32_deflate_big_endian.tif',
      'predictor_float32_none.tif',
      0,
    ],
    ['lzw_strips.tif', 'small.tif', 0],
    ['lzw_tiled.tif', 'small.tif', 0],
    ['bitonal_lzw.tif', 'bitonal_none.tif', 0],
    ['bitonal_zip.tif', 'bitonal_none.tif', 0],
    ['ccittt_t4_1d_nofill.tif', 'ccitt_t6.tif', 0],
    ['ccitt_t4_1d_fill.tif', 'ccitt_t6.tif', 0],
    ['ccitt_t4_2d_fill.tif', 'ccitt_t6.tif', 0],
    ['ccitt_t4_2d_nofill.tif', 'ccitt_t6.tif', 0],
    ['dtm64float.tif', 'dtm32float.tif', 0],
    ['dtm_test.tif', 'dtm32float.tif', 0],
    ['float16.tif', 'float32.tif', 0.001],
  ];
  for (const [name, other, tolerance] of sameAs) {
    test(`same as ${other}: ${name}`, () => {
      assertClose(decodeTiffFile(name), decodeTiffFile(other), tolerance, name);
    });
  }

  const pngRef: [string, string, number][] = [
    ['packbits_partial_strip.tif', 'packbits_partial_strip.png', 0],
    ['ycbcr_420_raw.tif', 'ycbcr_420.png', 3],
    ['ycbcr_420_packbits.tif', 'ycbcr_420.png', 3],
    ['ycbcr_422_packbits.tif', 'ycbcr_422.png', 3],
    ['ycbcr_444_packbits.tif', 'ycbcr_444.png', 3],
    ['ojpeg_multi_strip.tif', 'ojpeg_multi_strip.png', 4],
    ['lzw_compat.tif', 'lzw_compat.png', 0],
    ['ccitt_t4_1d_alternating.tif', 'ccitt_t4_1d_alternating.png', 0],
    ['predictor_rgb8_deflate.tif', 'predictor_rgb8.png', 0],
    ['predictor_gray16_lzw.tif', 'predictor_gray16.png', 0],
    ['predictor_gray16_deflate_big_endian.tif', 'predictor_gray16.png', 0],
    ['gray16_deflate_big_endian.tif', 'predictor_gray16.png', 0],
    ['gray16_tiled_big_endian.tif', 'gray16_tiled.png', 0],
  ];
  for (const [name, png, tolerance] of pngRef) {
    test(`matches ${png}: ${name}`, () => {
      const actual = decodeTiffFile(name);
      const expected = decodePng({
        data: TestUtils.readFromFile(TestFolder.input, TestSection.tiff, png),
      })!;
      const scaleActual = actual.maxChannelValue;
      const scaleExpected = expected.maxChannelValue;
      expect(actual.width).toBe(expected.width);
      expect(actual.height).toBe(expected.height);
      for (const p of actual) {
        const q = expected.getPixel(p.x, p.y);
        const pa = p.toArray();
        const qa = q.toArray();
        for (let c = 0; c < Math.min(pa.length, qa.length); ++c) {
          const av = (pa[c] / scaleActual) * scaleExpected;
          expect(
            Math.abs(av - qa[c]),
            `${name} channel ${c} at ${p.x},${p.y}`
          ).toBeLessThanOrEqual(tolerance + 1e-6);
        }
      }
    });
  }
});
