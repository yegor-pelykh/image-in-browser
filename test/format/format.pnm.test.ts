/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodeImage,
  encodePng,
  findFormatForData,
  Format,
  ImageFormat,
  LibError,
  PnmDecoder,
} from '../../src';
import { TestFolder } from '../_utils/test-folder';
import { TestSection } from '../_utils/test-section';
import { TestUtils } from '../_utils/test-utils';

/**
 * PNM format decoding, determinism check, and PNG export.
 */
describe('Format: PNM', () => {
  const resFiles = TestUtils.listFiles(TestFolder.input, TestSection.pnm);

  for (const file of resFiles) {
    /**
     * Validates PNM file header, decodes, verifies deterministic re-decode yields same dimensions, encodes to PNG.
     */
    test(`pnm ${file.nameExt}`, () => {
      const input = TestUtils.readFromFilePath(file.path);
      const decoder = new PnmDecoder();

      const isValidFile = decoder.isValidFile(input);
      expect(isValidFile).toBeTruthy();

      const image = decoder.decode({
        bytes: input,
      });
      expect(image).toBeDefined();
      if (image === undefined) {
        return;
      }

      const pnmDecoder2 = new PnmDecoder();
      const image2 = pnmDecoder2.decode({ bytes: input });
      expect(image2).toBeDefined();
      if (image2 !== undefined) {
        expect(image2.width).toBe(image.width);
        expect(image2.height).toBe(image.height);
      }

      expect(image.width).toBeGreaterThan(0);
      expect(image.height).toBeGreaterThan(0);

      const output = encodePng({
        image: image,
      });

      TestUtils.writeToFile(
        TestFolder.output,
        TestSection.pnm,
        `${file.nameExt}.png`,
        output
      );
    });
  }

  test('binary PNM is not misdetected as TGA', () => {
    const header = new TextEncoder().encode('P5\n4 4\n255\n');
    const pixels = new Uint8Array(16);
    for (let i = 0; i < 16; i++) {
      pixels[i] = i === 5 ? 24 : (i * 15) % 256;
    }
    const bytes = new Uint8Array(header.length + pixels.length);
    bytes.set(header);
    bytes.set(pixels, header.length);

    expect(bytes[16]).toBe(24);

    const a = findFormatForData(bytes);
    expect(a).toBe(ImageFormat.pnm);

    const image = decodeImage({ data: bytes });
    expect(image).toBeDefined();
    if (image !== undefined) {
      expect(image.width).toBe(4);
      expect(image.height).toBe(4);
    }
  });

  /**
   * Binary PGM/PPM samples are 2 bytes, most significant first, when the
   * maxval is greater than 255.
   */
  test('pnm 16-bit P5', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('P5\n2 1\n65535\n'),
      0x12,
      0x34,
      0xff,
      0x01,
    ]);
    const image = new PnmDecoder().decode({ bytes })!;
    expect(image.format).toBe(Format.uint16);
    expect(image.getPixel(0, 0).r).toBe(0x1234);
    expect(image.getPixel(1, 0).r).toBe(0xff01);
  });

  /**
   * Verifies 16-bit binary PPM samples use two big-endian bytes per channel.
   */
  test('pnm 16-bit P6', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('P6\n2 1\n65535\n'),
      0x12,
      0x34,
      0xab,
      0xcd,
      0xff,
      0xff,
      0x00,
      0x00,
      0x01,
      0x00,
      0x80,
      0x00,
    ]);
    const image = new PnmDecoder().decode({ bytes })!;
    expect(image.format).toBe(Format.uint16);
    const p0 = image.getPixel(0, 0);
    expect([p0.r, p0.g, p0.b]).toEqual([0x1234, 0xabcd, 0xffff]);
    const p1 = image.getPixel(1, 0);
    expect([p1.r, p1.g, p1.b]).toEqual([0x0000, 0x0100, 0x8000]);
  });

  /**
   * Truncated 16-bit binary data reports a truncated PNM error.
   */
  test('pnm 16-bit truncated', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('P5\n2 1\n65535\n'),
      0x12,
      0x34,
      0xff,
    ]);
    expect(() => new PnmDecoder().decode({ bytes })).toThrow(LibError);
  });

  /**
   * Samples range from 0 to maxval and are scaled to the image format.
   */
  test('pnm maxval scaling', () => {
    const p5 = new Uint8Array([
      ...new TextEncoder().encode('P5\n3 1\n1023\n'),
      0x03,
      0xff,
      0x00,
      0x00,
      0x02,
      0x00,
    ]);
    const image = new PnmDecoder().decode({ bytes: p5 })!;
    expect(image.format).toBe(Format.uint16);
    expect(image.getPixel(0, 0).r).toBe(65535);
    expect(image.getPixel(1, 0).r).toBe(0);
    expect(image.getPixel(2, 0).r).toBe(32800);

    const p2 = new TextEncoder().encode('P2\n2 1\n100\n100 50\n');
    const image2 = new PnmDecoder().decode({ bytes: p2 })!;
    expect(image2.format).toBe(Format.uint8);
    expect(image2.getPixel(0, 0).r).toBe(255);
    expect(image2.getPixel(1, 0).r).toBe(128);
  });

  /**
   * Binary data starts after a single whitespace, which needn't be a newline,
   * and may begin with whitespace or newline bytes.
   */
  test('pnm binary header', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('P5 # comment\n3 1 255 '),
      0x0a,
      0x20,
      0x23,
    ]);
    const image = new PnmDecoder().decode({ bytes })!;
    expect(image.width).toBe(3);
    expect(image.getPixel(0, 0).r).toBe(0x0a);
    expect(image.getPixel(1, 0).r).toBe(0x20);
    expect(image.getPixel(2, 0).r).toBe(0x23);
  });

  /**
   * In PBM, 1 is black and 0 is white.
   */
  test('pnm P1', () => {
    const bytes = new TextEncoder().encode('P1\n3 2\n1 0 1\n010\n');
    const image = new PnmDecoder().decode({ bytes })!;
    const values: number[] = [];
    for (let y = 0; y < 2; ++y) {
      for (let x = 0; x < 3; ++x) {
        values.push(image.getPixel(x, y).r);
      }
    }
    expect(values).toEqual([0, 1, 0, 1, 0, 1]);
  });

  /**
   * Verifies binary PBM (P4) rows are read most significant bit first.
   */
  test('pnm P4', () => {
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('P4\n10 2\n'),
      0xa0,
      0x40,
      0x00,
      0xc0,
    ]);
    expect(new PnmDecoder().isValidFile(bytes)).toBe(true);
    const image = new PnmDecoder().decode({ bytes })!;
    const values: number[] = [];
    for (let y = 0; y < 2; ++y) {
      for (let x = 0; x < 10; ++x) {
        values.push(image.getPixel(x, y).r);
      }
    }
    expect(values).toEqual([
      0, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0,
    ]);
  });
});
