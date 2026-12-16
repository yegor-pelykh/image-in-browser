/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodeTiff,
  encodeTiff,
  ExifData,
  IfdAsciiValue,
  InputBuffer,
  MemoryImage,
} from '../../src';
import { ImageTestUtils } from '../_utils/image-test-utils';

/**
 * TIFF encoder handling.
 */
describe('Format: TIFF encoder', () => {
  /**
   * Strip encoding keeps pixels and drops tile tags.
   */
  const sizes = [
    [1, 1],
    [1, 5],
    [16, 16],
    [17, 19],
    [2194, 1234],
  ];
  for (const [width, height] of sizes) {
    test(`${width}x${height} preserves pixels without tile tags`, () => {
      const image = _image(width, height);
      const bytes = encodeTiff({ image });
      const ifd = ExifData.fromInputBuffer(
        new InputBuffer<Uint8Array>({ buffer: bytes })
      ).imageIfd;

      for (const tag of _tileTags) {
        expect(ifd.get(tag), tag).toBeUndefined();
      }
      expect(ifd.get('RowsPerStrip')!.toInt()).toBe(image.height);
      expect(ifd.get('StripByteCounts')!.toInt()).toBe(image.byteLength);
      const offset = ifd.get('StripOffsets')!.toInt();
      expect(bytes.subarray(offset, offset + image.byteLength)).toEqual(
        image.toUint8Array()
      );

      const decoded = decodeTiff({ data: bytes })!;
      ImageTestUtils.testImageEquals(image, decoded);
    });
  }

  /**
   * Pixel data of 4 bytes or less must still be written out of line, since
   * StripOffsets holds an offset rather than the data itself.
   */
  const tinySizes = [
    [1, 1, 1],
    [4, 1, 1],
    [1, 4, 1],
    [5, 1, 1],
    [2, 1, 2],
    [1, 1, 4],
    [1, 1, 3],
  ];
  for (const [width, height, numChannels] of tinySizes) {
    test(`${width}x${height} with ${numChannels} channels round-trips`, () => {
      const image = _image(width, height, numChannels);
      const decoded = decodeTiff({ data: encodeTiff({ image }) })!;
      ImageTestUtils.testImageEquals(image, decoded);
    });
  }

  /**
   * Copied tile and layout tags are removed without changing the source EXIF.
   */
  test('removes copied tile tags without changing the source EXIF', () => {
    const image = _image(17, 19);
    const sourceIfd = image.exifData.imageIfd;
    sourceIfd.software = 'TIFF strip regression';
    sourceIfd.set('TileWidth', 32);
    sourceIfd.set('TileLength', 32);
    sourceIfd.set('TileOffsets', [12345, 23456]);
    sourceIfd.set('TileByteCounts', [4096, 4096]);
    sourceIfd.set('ExtraSamples', 2);
    sourceIfd.set('Predictor', 2);
    sourceIfd.set('FillOrder', 2);
    sourceIfd.set('ColorMap', [0, 0, 0]);
    sourceIfd.set('YCbCrSubSampling', 2);
    for (const tag of _staleTags) {
      expect(sourceIfd.get(tag), tag).toBeDefined();
    }
    const sourceExif = image.exifData.toString();

    const bytes = encodeTiff({ image });
    const ifd = ExifData.fromInputBuffer(
      new InputBuffer<Uint8Array>({ buffer: bytes })
    ).imageIfd;
    for (const tag of _staleTags) {
      expect(ifd.get(tag), tag).toBeUndefined();
    }
    expect(ifd.get('Software')!.toString()).toBe('TIFF strip regression');
    expect(image.exifData.toString()).toBe(sourceExif);
    ImageTestUtils.testImageEquals(image, decodeTiff({ data: bytes })!);
  });

  /**
   * Alpha channels are written as unassociated extra samples.
   */
  test('writes ExtraSamples for alpha channels', () => {
    const image = _image(5, 7, 4);
    const bytes = encodeTiff({ image });
    const ifd = ExifData.fromInputBuffer(
      new InputBuffer<Uint8Array>({ buffer: bytes })
    ).imageIfd;
    expect(ifd.get('SamplesPerPixel')!.toInt()).toBe(4);
    expect(ifd.get('ExtraSamples')!.toInt()).toBe(2);
    ImageTestUtils.testImageEquals(image, decodeTiff({ data: bytes })!);
  });

  /**
   * Every frame is written as a page in its own IFD.
   */
  test('writes every frame as a page', () => {
    const image = _image(17, 19);
    image.exifData.imageIfd.set('PageNumber', [0, 1]);
    image.exifData.exifIfd.set(
      'DateTimeOriginal',
      new IfdAsciiValue('2026:11:23 12:00:00')
    );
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
      expect(ifd.sub.get('exif').get('DateTimeOriginal')!.toString()).toBe(
        '2026:11:23 12:00:00'
      );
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

const _tileTags = ['TileWidth', 'TileLength', 'TileOffsets', 'TileByteCounts'];

const _staleTags = [
  ..._tileTags,
  'ExtraSamples',
  'Predictor',
  'FillOrder',
  'ColorMap',
  'YCbCrSubSampling',
];

/**
 * Builds a synthetic image with deterministic colors.
 * @param {number} width - The image width.
 * @param {number} height - The image height.
 * @param {number} [numChannels] - The number of channels.
 * @returns {MemoryImage} The synthetic image.
 */
function _image(width: number, height: number, numChannels = 3): MemoryImage {
  const image = new MemoryImage({
    width: width,
    height: height,
    numChannels: numChannels,
  });
  for (const p of image) {
    p.r = (p.x * 17 + p.y * 3 + 10) % 256;
    p.g = (p.x * 5 + p.y * 11 + 20) % 256;
    p.b = (p.x * 13 + p.y * 7 + 30) % 256;
    p.a = (p.x * 29 + p.y * 19 + 40) % 256;
  }
  return image;
}
