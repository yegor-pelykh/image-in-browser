/** @format */

import { describe, expect, test } from 'vitest';
import {
  BmpDecoder,
  decodeBmp,
  DitherKernel,
  encodeBmp,
  Filter,
  Format,
  MemoryImage,
} from '../../src';
import { ImageTestUtils } from '../_utils/image-test-utils';
import { TestFolder } from '../_utils/test-folder';
import { TestSection } from '../_utils/test-section';
import { TestUtils } from '../_utils/test-utils';

/**
 * BMP format encoding, decoding, and sub-format tests.
 */
describe('Format: BMP', () => {
  /**
   * List of input BMP files for testing.
   */
  const inputFiles = TestUtils.listFiles(
    TestFolder.input,
    TestSection.bmp,
    '.bmp'
  );

  for (const f of inputFiles) {
    /**
     * Decodes, re-encodes, and re-decodes BMP file; compares original with round-tripped image for pixel equality.
     */
    test(f.nameExt, () => {
      const input1 = TestUtils.readFromFilePath(f.path);
      const image1 = decodeBmp({
        data: input1,
      });

      expect(image1).toBeDefined();
      if (image1 === undefined) {
        return;
      }

      const output1 = encodeBmp({
        image: image1,
      });
      TestUtils.writeToFile(
        TestFolder.output,
        TestSection.bmp,
        f.nameExt,
        output1
      );

      const input2 = TestUtils.readFromFile(
        TestFolder.output,
        TestSection.bmp,
        f.nameExt
      );
      const image2 = decodeBmp({
        data: input2,
      });
      expect(image2).toBeDefined();
      if (image2 === undefined) {
        return;
      }

      ImageTestUtils.testImageEquals(image1, image2);
    });
  }

  /**
   * Creates a 256×256 Floyd-Steinberg dithered grayscale uint1 image with palette.
   */
  test('uint1', () => {
    let image = new MemoryImage({
      width: 256,
      height: 256,
    });

    for (const p of image) {
      p.r = p.x % 255;
      p.g = p.y % 255;
    }

    image = Filter.grayscale({
      image: image,
    });

    image = Filter.quantize({
      image: image,
      numberOfColors: 2,
      dither: DitherKernel.floydSteinberg,
    });

    image = image.convert({
      format: Format.uint1,
      withPalette: true,
    });

    const output = encodeBmp({
      image: image,
    });

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.bmp,
      'bmp_1.bmp',
      output
    );
  });

  /**
   * Creates a 256×256 uint4 image with per-pixel RGBA channels.
   */
  test('uint4', () => {
    const image = new MemoryImage({
      width: 256,
      height: 256,
      format: Format.uint4,
    });

    for (const p of image) {
      p.r = Math.trunc(p.x / p.maxChannelValue);
      p.g = Math.trunc(p.y / p.maxChannelValue);
      p.a = p.maxChannelValue - Math.trunc(p.y / p.maxChannelValue);
    }

    const output = encodeBmp({
      image: image,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.bmp,
      'bmp_16.bmp',
      output
    );
  });

  /**
   * BmpDecoder rejects an invalid BMP file with a BM header.
   */
  test('rejects a non-BMP file with a BM signature', () => {
    const notBmp = new Uint8Array([
      0x42, 0x4d, 0x4c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1a, 0x00,
      0x00, 0x00, 0x0c, 0x00, 0x18, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);
    const dec = new BmpDecoder();
    expect(dec.isValidFile(notBmp)).toBe(false);
  });

  /**
   * Encodes a 2x2 RGB image and verifies BI_RGB layout with padded BGR rows.
   */
  test('encodes 24-bit RGB as BI_RGB with padded BGR rows', () => {
    const image = new MemoryImage({ width: 2, height: 2 });
    image.setPixelRgb(0, 0, 1, 2, 3);
    image.setPixelRgb(1, 0, 4, 5, 6);
    image.setPixelRgb(0, 1, 7, 8, 9);
    image.setPixelRgb(1, 1, 10, 11, 12);
    const bmp = encodeBmp({ image: image });
    const header = new DataView(bmp.buffer, bmp.byteOffset, bmp.byteLength);
    expect(header.getUint16(28, true)).toBe(24);
    expect(header.getUint32(30, true)).toBe(0);
    expect(Array.from(bmp.subarray(54, 70))).toEqual(
      new Array<number>(16).fill(0)
    );

    const offset = header.getUint32(10, true);
    expect(header.getInt32(22, true)).toBe(2);
    expect(header.getUint32(34, true)).toBe(16);
    expect(bmp.length).toBe(offset + 16);
    expect(Array.from(bmp.subarray(offset, offset + 8))).toEqual([
      9, 8, 7, 12, 11, 10, 0, 0,
    ]);
    expect(Array.from(bmp.subarray(offset + 8, offset + 16))).toEqual([
      3, 2, 1, 6, 5, 4, 0, 0,
    ]);
  });

  /**
   * Encodes a 32-bit RGBA image and verifies bitfield masks and alpha.
   */
  test('encodes 32-bit RGBA with bitfields and alpha', () => {
    const image = new MemoryImage({ width: 1, height: 1, numChannels: 4 });
    image.setPixelRgba(0, 0, 12, 34, 56, 78);
    const bmp = encodeBmp({ image: image });
    const header = new DataView(bmp.buffer, bmp.byteOffset, bmp.byteLength);
    expect(header.getUint16(28, true)).toBe(32);
    expect(header.getUint32(30, true)).toBe(3);
    expect(header.getUint32(66, true)).toBe(0xff000000);
    ImageTestUtils.testImageEquals(image, decodeBmp({ data: bmp })!);
  });

  /**
   * Round-trips an 8-bit grayscale image and verifies BI_RGB output.
   */
  test('8-bit grayscale round trip', () => {
    const img = new MemoryImage({ width: 4, height: 2, numChannels: 1 });
    for (const p of img) {
      p.r = p.x * 60 + p.y;
    }
    const original = img.clone();
    const bmp = encodeBmp({ image: img });
    const header = new DataView(bmp.buffer, bmp.byteOffset, bmp.byteLength);
    expect(header.getUint16(28, true)).toBe(8);
    expect(header.getUint32(30, true)).toBe(0);
    const back = decodeBmp({ data: bmp })!;
    ImageTestUtils.testImageEquals(img, original);
    for (const p of back) {
      const v = p.x * 60 + p.y;
      expect([p.r, p.g, p.b]).toEqual([v, v, v]);
    }
  });
});
