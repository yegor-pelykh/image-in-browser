/** @format */

import { describe, expect, test } from 'vitest';
import {
  ColorRgb8,
  ColorRgba8,
  ColorUint8,
  defaultMaxPixels,
  ExifData,
  Format,
  IccProfile,
  IccProfileCompression,
  JpegChroma,
  JpegData,
  JpegDecoder,
  LibError,
  MemoryImage,
  PaletteFloat32,
  PaletteUint16,
  PaletteUint8,
  decodeImage,
  decodeJpg,
  decodeJpgExif,
  decodePng,
  encodeJpg,
  encodePng,
  injectJpgExif,
  setDefaultMaxPixels,
} from '../../src';
import { TestFolder } from '../_utils/test-folder';
import { TestSection } from '../_utils/test-section';
import { TestUtils } from '../_utils/test-utils';
import { ImageTestUtils } from '../_utils/image-test-utils';

/**
 * JPEG format handling.
 */
describe('Format: JPEG', () => {
  /**
   * Re-declares the dimensions in the SOF header of a small valid JPEG,
   * producing a tiny file that claims to be a huge image.
   */
  function jpgWithSize(
    width: number,
    height: number,
    opts: { components?: number } = {}
  ): Uint8Array {
    const components = opts.components ?? 3;
    const jpg = encodeJpg({
      image: new MemoryImage({ width: 8, height: 8, numChannels: 3 }),
    });
    for (let i = 0; i < jpg.length - 9; ++i) {
      if (jpg[i] === 0xff && jpg[i + 1] === 0xc0) {
        jpg[i + 5] = height >> 8;
        jpg[i + 6] = height & 0xff;
        jpg[i + 7] = width >> 8;
        jpg[i + 8] = width & 0xff;
        if (components !== 3) {
          jpg[i + 9] = components;
        }
        return jpg;
      }
    }
    throw new Error('SOF0 not found');
  }

  /**
   * Returns the data after the 'ICC_PROFILE\0' signature of each APP2 segment.
   */
  function iccSegments(jpg: Uint8Array): Uint8Array[] {
    const segments: Uint8Array[] = [];
    let offset = 2;
    while (jpg[offset] === 0xff && jpg[offset + 1] !== 0xda) {
      const length = (jpg[offset + 2] << 8) | jpg[offset + 3];
      const data = jpg.subarray(offset + 4, offset + 2 + length);
      if (
        jpg[offset + 1] === 0xe2 &&
        String.fromCharCode(...data.subarray(0, 12)) === 'ICC_PROFILE\x00'
      ) {
        segments.push(data.subarray(12));
      }
      offset += 2 + length;
    }
    return segments;
  }

  /**
   * Builds a JPEG with an APP2 ICC profile segment for each of the **segments**,
   * the data after the 'ICC_PROFILE\0' signature.
   */
  function jpgWithIccSegments(segments: Array<ArrayLike<number>>): Uint8Array {
    const jpg = encodeJpg({
      image: new MemoryImage({ width: 8, height: 8 }),
    });
    const out = Array.from(jpg.subarray(0, 2));
    for (const data of segments) {
      const length = 14 + data.length;
      out.push(0xff, 0xe2, length >> 8, length & 0xff);
      out.push(...'ICC_PROFILE\x00'.split('').map((c) => c.charCodeAt(0)));
      out.push(...Array.from(data));
    }
    out.push(...Array.from(jpg.subarray(2)));
    return Uint8Array.from(out);
  }

  /**
   * Encodes **image** with a chroma mode and checks the decoded color, without
   * modifying the source pixels or palette.
   * @param {MemoryImage} image - The source image.
   * @param {JpegChroma} chroma - The chroma subsampling mode.
   * @param {number[]} rgb - The expected RGB color.
   */
  function expectJpegColor(
    image: MemoryImage,
    chroma: JpegChroma,
    rgb: number[]
  ): void {
    const pixels = Uint8Array.from(image.toUint8Array());
    const palette =
      image.palette === undefined
        ? undefined
        : Uint8Array.from(image.palette.toUint8Array());
    const decoded = decodeJpg({ data: encodeJpg({ image, chroma }) })!;
    expect(decoded.width).toBe(image.width);
    expect(decoded.height).toBe(image.height);
    expect(decoded.numChannels).toBe(3);
    for (const p of decoded) {
      expect(Math.abs(p.r - rgb[0])).toBeLessThanOrEqual(3);
      expect(Math.abs(p.g - rgb[1])).toBeLessThanOrEqual(3);
      expect(Math.abs(p.b - rgb[2])).toBeLessThanOrEqual(3);
    }
    expect(image.toUint8Array()).toEqual(pixels);
    expect(image.palette?.toUint8Array()).toEqual(palette);
  }

  /**
   * Rejects frames that declare dimensions over the maxPixels limit.
   */
  test('rejects dimensions over maxPixels', () => {
    const jpg = jpgWithSize(65535, 65535);
    const start = Date.now();
    expect(() => decodeJpg({ data: jpg })).toThrow(LibError);
    expect(() => decodeImage({ data: jpg })).toThrow(LibError);
    expect(Date.now() - start).toBeLessThan(1000);

    expect(() =>
      decodeJpg({ data: jpgWithSize(101, 100), maxPixels: 10000 })
    ).toThrow(LibError);
    const image = decodeJpg({ data: jpgWithSize(100, 100), maxPixels: 10000 });
    expect(image?.width).toBe(100);
    expect(image?.height).toBe(100);
  });

  /**
   * The defaultMaxPixels limit applies to decoders created without one.
   */
  test('defaultMaxPixels', () => {
    const saved = defaultMaxPixels;
    setDefaultMaxPixels(64 * 64);
    try {
      expect(() => decodeImage({ data: jpgWithSize(65, 64) })).toThrow(
        LibError
      );
      expect(decodeImage({ data: jpgWithSize(64, 64) })?.width).toBe(64);
    } finally {
      setDefaultMaxPixels(saved);
    }
  });

  /**
   * startDecode should not allocate for huge dimensions, but decodeFrame
   * should still reject them.
   */
  test('startDecode does not allocate for huge dimensions', () => {
    const decoder = new JpegDecoder();
    const info = decoder.startDecode(jpgWithSize(65535, 65535));
    expect(info?.width).toBe(65535);
    expect(info?.height).toBe(65535);
    expect(() => decoder.decodeFrame(0)).toThrow(LibError);
  });

  /**
   * Rejects frames with zero dimensions or no components.
   */
  test('rejects invalid frame headers', () => {
    expect(() => decodeJpg({ data: jpgWithSize(0, 8) })).toThrow(LibError);
    expect(() =>
      decodeJpg({ data: jpgWithSize(8, 8, { components: 0 }) })
    ).toThrow(LibError);
  });

  /**
   * Test to inject new EXIF data into a JPEG image that does not have EXIF,
   * And verify that the injected EXIF data is present and correct.
   */
  test('inject new EXIF', () => {
    const exifData = new ExifData();
    exifData.imageIfd.set('XResolution', [300, 1]);
    exifData.imageIfd.set('YResolution', [300, 1]);

    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'jpeg444.jpg'
    );

    const jpg = injectJpgExif({ data: input, exifData: exifData });
    expect(jpg).toBeDefined();
    if (jpg === undefined) {
      return;
    }

    const image2 = new JpegDecoder().decode({ bytes: jpg });
    expect(image2).toBeDefined();
    if (image2 === undefined) {
      return;
    }

    let ed1 = exifData.imageIfd.get('XResolution');
    let ed2 = image2.exifData.imageIfd.get('XResolution');
    expect(ed1).toBeDefined();
    expect(ed2).toBeDefined();
    if (ed1 === undefined || ed2 === undefined) {
      return;
    }
    expect(ed1.equals(ed2)).toBeTruthy();

    ed1 = exifData.imageIfd.get('YResolution');
    ed2 = image2.exifData.imageIfd.get('YResolution');
    expect(ed1).toBeDefined();
    expect(ed2).toBeDefined();
    if (ed1 === undefined || ed2 === undefined) {
      return;
    }
    expect(ed1.equals(ed2)).toBeTruthy();
  });

  /**
   * Test to replace existing EXIF data in a JPEG image with new EXIF data,
   * And verify that the replacement EXIF data is present and correct.
   */
  test('inject replacement EXIF', () => {
    const exifData = new ExifData();
    exifData.imageIfd.set('XResolution', [300, 1]);
    exifData.imageIfd.set('YResolution', [300, 1]);

    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'big_buck_bunny.jpg'
    );

    const jpg = injectJpgExif({ data: input, exifData: exifData });
    expect(jpg).toBeDefined();
    if (jpg === undefined) {
      return;
    }

    const image2 = new JpegDecoder().decode({ bytes: jpg });
    expect(image2).toBeDefined();
    if (image2 === undefined) {
      return;
    }

    let ed1 = exifData.imageIfd.get('XResolution');
    let ed2 = image2.exifData.imageIfd.get('XResolution');
    expect(ed1).toBeDefined();
    expect(ed2).toBeDefined();
    if (ed1 === undefined || ed2 === undefined) {
      return;
    }
    expect(ed1.equals(ed2)).toBeTruthy();

    ed1 = exifData.imageIfd.get('YResolution');
    ed2 = image2.exifData.imageIfd.get('YResolution');
    expect(ed1).toBeDefined();
    expect(ed2).toBeDefined();
    if (ed1 === undefined || ed2 === undefined) {
      return;
    }
    expect(ed1.equals(ed2)).toBeTruthy();
  });

  /**
   * Decodes a PNG with an ICC profile and re-encodes as JPEG.
   */
  test('png icc_profile', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'iCCP.png'
    );
    const image = decodePng({
      data: input,
    });

    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    const output = encodeJpg({
      image: image,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.jpeg,
      'png_icc_profile_data.jpg',
      output
    );
  });

  /**
   * Decodes and re-encodes a JPEG with an ICC profile.
   */
  test('icc_profile', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'icc_profile_data.jpg'
    );
    const image = decodeJpg({
      data: input,
    });

    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    const output = encodeJpg({
      image: image,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.jpeg,
      'icc_profile_data.jpg',
      output
    );
  });

  /**
   * Writes the APP2 sequence number and count of an ICC profile.
   */
  test('encode icc_profile with sequence number and count', () => {
    const bytes = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'iCCP.png'
    );
    const profile = decodePng({ data: bytes })!.iccProfile!.decompressed();
    const image = new MemoryImage({ width: 8, height: 8 });
    image.iccProfile = new IccProfile(
      'ICC_PROFILE',
      IccProfileCompression.none,
      profile
    );
    const jpg = encodeJpg({ image: image });

    const segments = iccSegments(jpg);
    expect(segments).toHaveLength(1);
    expect(Array.from(segments[0].subarray(0, 2))).toEqual([1, 1]);
    expect(segments[0].subarray(2)).toEqual(profile);
    expect(decodeJpg({ data: jpg })!.iccProfile!.data).toEqual(profile);
  });

  /**
   * Removes the APP2 sequence number and count from an ICC profile.
   */
  test('remove the APP2 sequence number and count from icc_profile', () => {
    const jpg = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'icc_profile_data.jpg'
    );
    const segment = iccSegments(jpg)[0];

    const profile = decodeJpg({ data: jpg })!.iccProfile!.data;

    expect(Array.from(profile)).toEqual(Array.from(segment.subarray(2)));
    expect(
      new DataView(
        profile.buffer,
        profile.byteOffset,
        profile.byteLength
      ).getUint32(0)
    ).toBe(profile.length);
  });

  /**
   * Decodes an ICC profile written without a sequence number and count.
   */
  test('decode icc_profile written without sequence number and count', () => {
    const bytes = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'iCCP.png'
    );
    const profile = decodePng({ data: bytes })!.iccProfile!.decompressed();

    const jpg = jpgWithIccSegments([profile]);

    expect(decodeJpg({ data: jpg })!.iccProfile!.data).toEqual(profile);
  });

  /**
   * Decodes an ICC profile split into APP2 segments.
   */
  test('decode an icc_profile split into APP2 segments', () => {
    const jpg = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'cmyk.jpg'
    );

    const profile = decodeJpg({ data: jpg })!.iccProfile!.data;

    expect(profile).toHaveLength(557168);
    expect(
      new DataView(
        profile.buffer,
        profile.byteOffset,
        profile.byteLength
      ).getUint32(0)
    ).toBe(profile.length);
  });

  /**
   * Joins ICC profile segments in sequence order.
   */
  test('join icc_profile segments in sequence order', () => {
    const jpg = jpgWithIccSegments([
      [3, 3, 7, 8],
      [1, 3, 3, 4],
      [2, 3, 5, 6],
    ]);

    expect(Array.from(decodeJpg({ data: jpg })!.iccProfile!.data)).toEqual([
      3, 4, 5, 6, 7, 8,
    ]);
  });

  /**
   * Ignores an ICC profile with invalid APP2 segments.
   */
  test('ignore an icc_profile with invalid APP2 segments', () => {
    const invalid: Record<string, number[][]> = {
      'missing part': [[1, 2, 1]],
      'different counts': [
        [1, 2, 1],
        [2, 3, 2],
        [3, 3, 3],
      ],
      'repeated part': [
        [1, 1, 1],
        [1, 1, 2],
      ],
      'stray part after a complete profile': [
        [1, 3, 1],
        [2, 3, 2],
        [3, 3, 3],
        [1, 2, 4],
      ],
      'sequence number 0': [[0, 1, 1]],
      'sequence number over the count': [[2, 1, 1]],
    };
    for (const [name, segments] of Object.entries(invalid)) {
      const image = decodeJpg({ data: jpgWithIccSegments(segments) });
      expect(image!.iccProfile, name).toBeUndefined();
    }
  });

  /**
   * Splits a large ICC profile into APP2 segments.
   */
  test('split a large icc_profile into APP2 segments', () => {
    const profile = new Uint8Array(150000);
    for (let i = 0; i < profile.length; ++i) {
      profile[i] = i % 251;
    }
    const image = new MemoryImage({ width: 8, height: 8 });
    image.iccProfile = new IccProfile(
      'ICC_PROFILE',
      IccProfileCompression.none,
      profile
    );
    const jpg = encodeJpg({ image: image });

    const segments = iccSegments(jpg);
    expect(segments.map((s) => Array.from(s.subarray(0, 2)))).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    expect(segments.map((s) => s.length - 2)).toEqual([65519, 65519, 18962]);
    expect(decodeJpg({ data: jpg })!.iccProfile!.data).toEqual(profile);
  });

  /**
   * Splits an ICC profile only when it exceeds a segment.
   */
  test('split an icc_profile only when it exceeds a segment', () => {
    for (const [size, numParts] of [
      [65519, 1],
      [65520, 2],
    ] as const) {
      const profile = new Uint8Array(size).fill(7);
      const image = new MemoryImage({ width: 8, height: 8 });
      image.iccProfile = new IccProfile(
        'ICC_PROFILE',
        IccProfileCompression.none,
        profile
      );
      const jpg = encodeJpg({ image: image });

      expect(iccSegments(jpg)).toHaveLength(numParts);
      expect(decodeJpg({ data: jpg })!.iccProfile!.data).toEqual(profile);
    }
  });

  /**
   * Throws for an ICC profile too large for 255 segments.
   */
  test('throw for an icc_profile too large for 255 segments', () => {
    const image = new MemoryImage({ width: 8, height: 8 });
    image.iccProfile = new IccProfile(
      'ICC_PROFILE',
      IccProfileCompression.none,
      new Uint8Array(255 * 65519)
    );
    expect(iccSegments(encodeJpg({ image: image }))).toHaveLength(255);

    image.iccProfile = new IccProfile(
      'ICC_PROFILE',
      IccProfileCompression.none,
      new Uint8Array(255 * 65519 + 1)
    );
    expect(() => encodeJpg({ image: image })).toThrow(LibError);
  });

  /**
   * Test to verify that EXIF data is present in the JPEG image.
   */
  test('exif', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'kodak-dc210.jpg'
    );
    const image = decodeJpg({
      data: input,
    });

    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    expect(image.exifData.size).toBeGreaterThan(0);
  });

  /**
   * Test to decode a JPEG image, modify its EXIF data, and then re-encode it.
   */
  test('decode / inject Exif', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'buck_24.jpg'
    );
    const exif = decodeJpgExif({
      data: input,
    });

    expect(exif).toBeDefined();
    if (exif === undefined) {
      return;
    }

    let orientation = exif.imageIfd.get('Orientation')?.toInt();
    expect(orientation).toBe(1);

    exif.imageIfd.set('Orientation', 4);
    orientation = exif.imageIfd.get('Orientation')?.toInt();
    expect(orientation).toBe(4);

    const output = injectJpgExif({
      data: input,
      exifData: exif,
    });

    expect(output).toBeDefined();
    if (output === undefined) {
      return;
    }

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.jpeg,
      'inject_exif.jpg',
      output
    );

    const image2 = decodeJpg({
      data: output,
    });

    expect(image2).toBeDefined();
    if (image2 === undefined) {
      return;
    }

    const output2 = encodePng({
      image: image2,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.jpeg,
      'inject_exif2.jpg',
      output2
    );
  });

  /**
   * Grayscale, gray-alpha, RGB, RGBA and palette sources encode to JPEG.
   */
  for (const chroma of [JpegChroma.yuv444, JpegChroma.yuv420]) {
    for (const format of [Format.uint8, Format.uint16]) {
      const scale = format === Format.uint16 ? 257 : 1;
      test(`encodes grayscale PNG ${Format[format]} ${JpegChroma[chroma]}`, () => {
        const image = new MemoryImage({
          width: 13,
          height: 11,
          numChannels: 1,
          format: format,
        });
        for (const p of image) {
          p.setChannel(0, 255 * scale);
        }
        const png = decodePng({ data: encodePng({ image }) })!;
        expect(png.numChannels).toBe(1);
        expect(png.format).toBe(format);
        expectJpegColor(png, chroma, [255, 255, 255]);
      });

      for (const customBackground of [false, true]) {
        for (const alpha of [0, 128, 255]) {
          test(`blends gray-alpha PNG ${Format[format]} ${JpegChroma[chroma]} alpha=${alpha} customBackground=${customBackground}`, () => {
            const image = new MemoryImage({
              width: 13,
              height: 11,
              numChannels: 2,
              format: format,
            });
            for (const p of image) {
              p.setChannel(0, 128 * scale);
              p.setChannel(1, alpha * scale);
            }
            const png = decodePng({ data: encodePng({ image }) })!;
            expect(png.numChannels).toBe(2);
            expect(png.format).toBe(format);
            if (customBackground) {
              png.backgroundColor = new ColorRgb8(16, 64, 240);
            }
            const expected =
              alpha === 255
                ? [128, 128, 128]
                : alpha === 0
                  ? customBackground
                    ? [16, 64, 240]
                    : [255, 255, 255]
                  : customBackground
                    ? [72, 96, 184]
                    : [191, 191, 191];
            expectJpegColor(png, chroma, expected);
          });
        }
      }

      for (const channels of [3, 4]) {
        test(`preserves RGB and RGBA encoding ${Format[format]} ${JpegChroma[chroma]} channels=${channels}`, () => {
          const image = new MemoryImage({
            width: 13,
            height: 11,
            numChannels: channels,
            format: format,
          });
          image.backgroundColor = new ColorRgb8(16, 64, 240);
          for (const p of image) {
            p.setChannel(0, 40 * scale);
            p.setChannel(1, 120 * scale);
            p.setChannel(2, 200 * scale);
            if (channels === 4) {
              p.setChannel(3, 128 * scale);
            }
          }
          expectJpegColor(
            image,
            chroma,
            channels === 3 ? [40, 120, 200] : [28, 92, 220]
          );
        });
      }
    }

    for (const channels of [1, 2, 3, 4]) {
      test(`encodes palette channels=${channels} ${JpegChroma[chroma]}`, () => {
        const palette = new PaletteUint8(4, channels);
        const color =
          channels === 1
            ? [255]
            : channels === 2
              ? [128, 128]
              : channels === 3
                ? [40, 120, 200]
                : [40, 120, 200, 128];
        for (let c = 0; c < channels; ++c) {
          palette.set(3, c, color[c]);
        }
        const image = new MemoryImage({
          width: 13,
          height: 11,
          palette: palette,
        });
        image.backgroundColor = new ColorRgb8(16, 64, 240);
        for (const p of image) {
          p.index = 3;
        }
        expectJpegColor(
          image,
          chroma,
          channels === 1
            ? [255, 255, 255]
            : channels === 2
              ? [72, 96, 184]
              : channels === 3
                ? [40, 120, 200]
                : [28, 92, 220]
        );
      });
    }

    for (const format of [Format.uint16, Format.float32]) {
      test(`encodes palette format=${Format[format]} ${JpegChroma[chroma]}`, () => {
        const palette =
          format === Format.uint16
            ? new PaletteUint16(4, 3)
            : new PaletteFloat32(4, 3);
        const max = palette.maxChannelValue;
        palette.setRgb(
          3,
          (40 / 255) * max,
          (120 / 255) * max,
          (200 / 255) * max
        );
        const image = new MemoryImage({
          width: 13,
          height: 11,
          palette: palette,
        });
        for (const p of image) {
          p.index = 3;
        }
        expectJpegColor(image, chroma, [40, 120, 200]);
      });
    }
  }

  /**
   * Test to encode a JPEG image with default 4:4:4 chroma subsampling.
   */
  test('encode (default 4:4:4 chroma)', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'buck_24.jpg'
    );
    const image = decodeJpg({
      data: input,
    });

    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    const output = encodeJpg({
      image: image,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.jpeg,
      'encode.jpg',
      output
    );
  });

  /**
   * Test to encode a JPEG image with 4:2:0 chroma subsampling.
   */
  test('encode (4:2:0 chroma)', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'buck_24.jpg'
    );
    const image = decodeJpg({
      data: input,
    });

    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    const output = encodeJpg({
      image: image,
      chroma: JpegChroma.yuv420,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.jpeg,
      'encode.jpg',
      output
    );
  });

  /**
   * Test to verify that a progressive JPEG image is correctly decoded and re-encoded as PNG.
   */
  test('progressive', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'progress.jpg'
    );
    const image = decodeJpg({
      data: input,
    });

    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    expect(image.width).toBe(341);
    expect(image.height).toBe(486);

    const output = encodePng({
      image: image,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.jpeg,
      'progressive.png',
      output
    );
  });

  /**
   * Progressive AC refinement matches the baseline JPEG coefficients.
   */
  test('progressive refinement matches baseline', () => {
    const baseline = decodeJpg({
      data: TestUtils.readFromFile(
        TestFolder.input,
        TestSection.jpeg,
        'buck_24.jpg'
      ),
    })!;
    const progressive = decodeJpg({
      data: TestUtils.readFromFile(
        TestFolder.input,
        TestSection.jpeg,
        'buck_24_progressive.jpg'
      ),
    })!;
    expect(progressive.width).toBe(baseline.width);
    expect(progressive.height).toBe(baseline.height);
    for (const p of baseline) {
      const q = progressive.getPixel(p.x, p.y);
      expect([q.r, q.g, q.b], `pixel ${p.x},${p.y}`).toEqual([p.r, p.g, p.b]);
    }
  });

  /**
   * Test that RSTn and TEM markers before EOI are skipped.
   * https://github.com/brendan-duncan/image/issues/805
   */
  test('restart marker before EOI', () => {
    const src = new MemoryImage({ width: 32, height: 32, numChannels: 3 });
    src.clear(ColorUint8.rgb(200, 100, 50));
    const jpg = encodeJpg({ image: src });
    expect(jpg[jpg.length - 2]).toBe(0xff);
    expect(jpg[jpg.length - 1]).toBe(0xd9);

    for (let rst = 0xd0; rst <= 0xd7; ++rst) {
      const bytes = new Uint8Array([
        ...jpg.subarray(0, jpg.length - 2),
        0xff,
        rst,
        0xff,
        0xd9,
      ]);
      const image = new JpegDecoder().decode({ bytes: bytes });
      expect(image).toBeDefined();
      if (image === undefined) {
        return;
      }
      expect(image.width).toBe(32);
      expect(image.height).toBe(32);
      const p = image.getPixel(16, 16);
      expect(p.r).toBeCloseTo(200, -1);
      expect(p.g).toBeCloseTo(100, -1);
      expect(p.b).toBeCloseTo(50, -1);
    }
  });

  /**
   * encodeJpg must not modify the pixels of an RGBA source image.
   */
  test('encodeJpg does not modify an RGBA source image', () => {
    const image = new MemoryImage({ width: 16, height: 16, numChannels: 4 });
    image.clear(new ColorRgba8(200, 100, 50, 128));
    const original = image.clone();
    encodeJpg({ image: image });
    ImageTestUtils.testImageEquals(image, original);
  });

  /**
   * JpegData.read releases the DCT coefficients as they are used.
   */
  test('JpegData.read releases DCT coefficients', () => {
    const bytes = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.jpeg,
      'buck_24.jpg'
    );
    const jpeg = new JpegData();
    jpeg.read(bytes);
    for (const component of jpeg.frame!.components.values()) {
      expect(component.coefficients.length).toBe(0);
    }
    expect(jpeg.getImage().width).toBe(jpeg.width);
  });
});
