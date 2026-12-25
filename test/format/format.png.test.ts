/** @format */

import { describe, expect, test } from 'vitest';
import {
  ArrayUtils,
  ColorRgb8,
  ColorRgba8,
  Crc32,
  decodePng,
  deflateZlib,
  Draw,
  encodePng,
  FlipDirection,
  Format,
  IccProfile,
  IccProfileCompression,
  inflateZlib,
  LibError,
  MemoryImage,
  PaletteUint8,
  PngDecoder,
  PngEncoder,
  PngFilterType,
  PngPhysicalPixelDimensions,
  Point,
  Transform,
} from '../../src';
import { TestFolder } from '../_utils/test-folder';
import { TestSection } from '../_utils/test-section';
import { TestUtils } from '../_utils/test-utils';
import { ImageTestUtils } from '../_utils/image-test-utils';

/**
 * PNG encoding and decoding across bit depths, filter types, animations, metadata, and color profiles.
 */
describe('Format: PNG', () => {
  const buck24Hash = 817446904;
  let buck24Image: MemoryImage | undefined = undefined;

  test('decoding an animation keeps the loop count', () => {
    const image = new MemoryImage({ width: 4, height: 4 });
    image.addFrame(new MemoryImage({ width: 4, height: 4 }));
    image.loopCount = 2;
    expect(decodePng({ data: encodePng({ image }) })!.loopCount).toBe(2);
  });

  /**
   * PNG with luminance and alpha channels.
   */
  test('luminanceAlpha', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'png_LA.png'
    );
    const png = decodePng({
      data: input,
    });
    expect(png).toBeDefined();
    if (png === undefined) {
      return;
    }

    expect(png.numChannels).toBe(2);

    const rgba = png.convert({
      numChannels: 4,
    });

    const output = encodePng({
      image: rgba,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'png_LA_rgba.png',
      output
    );
  });

  /**
   * Flipping a PNG image horizontally.
   */
  test('hungry_180', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'hungry_180.png'
    );
    const png = decodePng({
      data: input,
    });
    expect(png).toBeDefined();
    if (png === undefined) {
      return;
    }

    Transform.flip({
      image: png,
      direction: FlipDirection.horizontal,
    });

    const output = encodePng({
      image: png,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'hungry_180_flip.png',
      output
    );
  });

  /**
   * Creating a PNG animation with transparency.
   */
  test('transparencyAnim', () => {
    const input1 = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'g1.png'
    );
    const g1 = decodePng({
      data: input1,
    });
    expect(g1).toBeDefined();
    if (g1 === undefined) {
      return;
    }

    const input2 = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'g2.png'
    );
    const g2 = decodePng({
      data: input2,
    });

    expect(g2).toBeDefined();
    if (g2 === undefined) {
      return;
    }

    const input3 = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'g3.png'
    );
    const g3 = decodePng({
      data: input3,
    });

    expect(g3).toBeDefined();
    if (g3 === undefined) {
      return;
    }

    g1.addFrame(g2);
    g1.addFrame(g3);

    const output = encodePng({
      image: g1,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'transparencyAnim.png',
      output
    );
  });

  /**
   * PNG with 1-bit depth grayscale.
   */
  describe('b1_1', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      format: Format.uint1,
      numChannels: 1,
    });
    for (const p of image) {
      const c = p.x < 32 - p.y ? 1 : 0;
      p.r = c;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b1_1_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });

        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b1_1_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }

        ImageTestUtils.testImageEquals(image, image2);
      });
    }
  });

  /**
   * PNG with 1-bit depth grayscale and palette.
   */
  describe('b1_1p', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      format: Format.uint1,
      withPalette: true,
    });
    image.palette!.setRgb(0, 255, 0, 0);
    image.palette!.setRgb(1, 0, 255, 0);

    for (const p of image) {
      const c = p.x < 32 - p.y ? 1 : 0;
      p.index = c;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b1_1p_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b1_1p_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }
      });
    }
  });

  /**
   * PNG with 2-bit depth grayscale.
   */
  describe('b2_1', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      format: Format.uint2,
      numChannels: 1,
    });

    for (const p of image) {
      const c = p.x < 32 - p.y ? 3 : 0;
      p.r = c;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b2_1_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b2_1_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }
      });
    }
  });

  /**
   * PNG with 2-bit depth grayscale and palette.
   */
  describe('b2_1p', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      format: Format.uint2,
      withPalette: true,
    });

    for (let i = 0; i < 4; ++i) {
      image.palette!.setRgb(i, i * 85, i * 85, i * 85);
    }
    for (const p of image) {
      p.r = p.x >>> 3;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b2_1p_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b2_1p_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }
      });
    }
  });

  /**
   * PNG with 4-bit depth grayscale.
   */
  describe('b4_1', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      format: Format.uint4,
      numChannels: 1,
    });

    for (const p of image) {
      const c = p.x < 32 - p.y ? 31 : 0;
      p.r = c;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b4_1_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b4_1_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }
      });
    }
  });

  /**
   * PNG with 4-bit depth grayscale and palette.
   */
  describe('b4_1p', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      format: Format.uint4,
      withPalette: true,
    });

    for (let i = 0; i < 16; ++i) {
      image.palette!.setRgb(i, i * 17, i * 17, i * 17);
    }
    for (const p of image) {
      p.r = p.x >>> 1;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b4_1p_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b4_1p_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }
      });
    }
  });

  /**
   * PNG with 8-bit depth RGB.
   */
  describe('b8_3', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
    });

    for (const p of image) {
      const c = p.x < 32 - p.y ? 255 : 0;
      p.r = c;
      p.g = c;
      p.b = c;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b8_3_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b8_3_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }
      });
    }
  });

  /**
   * PNG with 8-bit depth RGB and palette.
   */
  describe('b8_3p', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      withPalette: true,
    });

    for (let i = 0; i < 256; ++i) {
      image.palette!.setRgb(i, i, i, i);
    }
    for (const p of image) {
      p.r = p.x * 8;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b8_3p_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b8_3p_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }
      });
    }
  });

  /**
   * PNG with 16-bit depth RGB.
   */
  describe('b16_3', () => {
    const image = new MemoryImage({
      width: 32,
      height: 32,
      format: Format.uint16,
    });

    for (const p of image) {
      const c = p.x * 2114;
      p.r = c;
      p.g = c;
      p.b = c;
    }

    for (const filter of ArrayUtils.getNumEnumValues(PngFilterType)) {
      test(`b16_3_${PngFilterType[filter]}`, () => {
        const png = encodePng({
          image,
          filter: filter,
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `b16_3_${PngFilterType[filter]}.png`,
          png
        );

        const image2 = decodePng({
          data: png,
        });
        expect(image2).toBeDefined();
        if (image2 === undefined) {
          return;
        }

        ImageTestUtils.testImageEquals(image, image2);
      });
    }
  });

  /**
   * Decodes buck_24.png, verifies width/height/channels/format, and hashes against known value.
   */
  test('decode', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'buck_24.png'
    );
    const image = decodePng({
      data: input,
    });

    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    expect(image.width).toBe(300);
    expect(image.height).toBe(186);
    expect(image.numChannels).toBe(3);
    expect(image.format).toBe(Format.uint8);

    const hash = ImageTestUtils.hashImage(image);
    expect(hash).toBe(buck24Hash);

    buck24Image = image;
  });

  /**
   * Encoding a PNG image with a palette.
   */
  test('encode palette', () => {
    const palette = new PaletteUint8(256, 3);
    for (let i = 0; i < 256; ++i) {
      palette.setRgb(i, (i * 2) % 256, (i * 8) % 256, i);
    }
    const image = new MemoryImage({
      width: 256,
      height: 256,
      numChannels: 1,
      palette: palette,
    });
    for (const p of image) {
      p.index = p.x % 256;
    }

    const png = encodePng({
      image: image,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encode_palette.png',
      png
    );

    const image2 = decodePng({
      data: png,
    });
    expect(image2).toBeDefined();
    if (image2 === undefined) {
      return;
    }

    expect(image2.width).toBe(image.width);
    expect(image2.height).toBe(image.height);

    ImageTestUtils.testImageDataEquals(image, image2);
  });

  /**
   * Decoding a PNG image with a palette.
   */
  test('decode palette', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'buck_8.png'
    );
    const image = decodePng({
      data: input,
    });
    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }

    expect(image.width).toBe(300);
    expect(image.height).toBe(186);
    expect(image.numChannels).toBe(3);
    expect(image.format).toBe(Format.uint8);
    expect(image.hasPalette).toBeTruthy();

    const png = encodePng({
      image: image,
    });

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'decode_palette.png',
      png
    );
  });

  /**
   * Encoding a PNG image with no filter.
   */
  test('encode filter:none', () => {
    const data = encodePng({
      image: buck24Image!,
      filter: PngFilterType.none,
    });

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encode_filter_none.png',
      data
    );

    const png2 = decodePng({
      data: data,
    });

    expect(png2).toBeDefined();
    if (png2 === undefined) {
      return;
    }

    const hash = ImageTestUtils.hashImage(png2);
    expect(hash).toBe(buck24Hash);
  });

  /**
   * Encoding a PNG image with sub filter.
   */
  test('encode filter:sub', () => {
    const data = encodePng({
      image: buck24Image!,
      filter: PngFilterType.sub,
    });

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encode_filter_sub.png',
      data
    );

    const png2 = decodePng({
      data: data,
    });

    expect(png2).toBeDefined();
    if (png2 === undefined) {
      return;
    }

    const hash = ImageTestUtils.hashImage(png2);
    expect(hash).toBe(buck24Hash);
  });

  /**
   * Encoding a PNG image with up filter.
   */
  test('encode filter:up', () => {
    const data = encodePng({
      image: buck24Image!,
      filter: PngFilterType.up,
    });

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encode_filter_up.png',
      data
    );

    const png2 = decodePng({
      data: data,
    });

    expect(png2).toBeDefined();
    if (png2 === undefined) {
      return;
    }

    const hash = ImageTestUtils.hashImage(png2);
    expect(hash).toBe(buck24Hash);
  });

  /**
   * Test encoding a PNG image with the average filter.
   */
  test('encode filter:average', () => {
    const data = encodePng({
      image: buck24Image!,
      filter: PngFilterType.average,
    });

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encode_filter_average.png',
      data
    );

    const png2 = decodePng({
      data: data,
    });

    expect(png2).toBeDefined();
    if (png2 === undefined) {
      return;
    }

    const hash = ImageTestUtils.hashImage(png2);
    expect(hash).toBe(buck24Hash);
  });

  /**
   * Test encoding a PNG image with the paeth filter.
   */
  test('encode filter:paeth', () => {
    const data = encodePng({
      image: buck24Image!,
      filter: PngFilterType.paeth,
    });

    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encode_filter_paeth.png',
      data
    );

    const png2 = decodePng({
      data: data,
    });

    expect(png2).toBeDefined();
    if (png2 === undefined) {
      return;
    }

    const hash = ImageTestUtils.hashImage(png2);
    expect(hash).toBe(buck24Hash);
  });

  /**
   * Decodes known APNG test files and verifies frame count matches expected values.
   */
  test('decodeAnimation', () => {
    type TestExampleInfo = {
      fileName: string;
      correctLength: number;
    };
    const testInfo: TestExampleInfo[] = [
      {
        fileName: 'test_apng.png',
        correctLength: 2,
      },
      {
        fileName: 'test_apng1.png',
        correctLength: 20,
      },
      {
        fileName: 'test_apng2.png',
        correctLength: 60,
      },
      {
        fileName: 'test_apng3.png',
        correctLength: 19,
      },
      {
        fileName: 'test_apng4.png',
        correctLength: 42,
      },
    ];
    const resFiles = TestUtils.listFiles(
      TestFolder.input,
      TestSection.apng,
      '.png'
    );
    for (const file of resFiles.filter((f) =>
      testInfo.some((ti) => ti.fileName === f.nameExt)
    )) {
      const input = TestUtils.readFromFilePath(file.path);
      const anim = decodePng({
        data: input,
      });
      expect(anim).toBeDefined();
      if (anim === undefined) {
        return;
      }
      const info = testInfo.find((ti) => ti.fileName === file.nameExt);
      if (info === undefined) {
        return;
      }
      expect(anim.numFrames).toBe(info.correctLength);

      for (let i = 0; i < anim.numFrames; ++i) {
        const frame = encodePng({
          image: anim.getFrame(i),
        });
        TestUtils.writeToFile(
          TestFolder.output,
          TestSection.png,
          `${file.name}-${i}${file.ext}`,
          frame
        );
      }
    }
  });

  /**
   * Test encoding an animated PNG image.
   */
  test('encodeAnimation', () => {
    const anim = new MemoryImage({
      width: 480,
      height: 120,
    });
    anim.loopCount = 10;
    for (let i = 0; i < 10; i++) {
      const frame = i === 0 ? anim : anim.addFrame();
      Draw.drawCircle({
        image: frame,
        center: new Point(240, 60),
        radius: i * 10,
        color: new ColorRgb8(255, 0, 0),
      });
    }

    const png = encodePng({
      image: anim,
    });
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encodeAnimation.png',
      png
    );
  });

  /**
   * Test encoding an animation with multiple single-frame images.
   */
  test('encodeAnimation with mulitple single frame Images', () => {
    const encoder = new PngEncoder();
    encoder.start(10);

    for (let i = 0; i < 10; i++) {
      const frame = new MemoryImage({
        width: 480,
        height: 120,
      });
      frame.loopCount = 10;
      Draw.drawCircle({
        image: frame,
        center: new Point(120, 60),
        radius: (i + 1) * 10,
        color: new ColorRgb8(0, 255, 0),
      });
      encoder.addFrame(frame);
    }

    const png = encoder.finish()!;
    TestUtils.writeToFile(
      TestFolder.output,
      TestSection.png,
      'encodeAnimation.png',
      png
    );
  });

  /**
   * Test encoding and decoding a PNG image with text data.
   */
  test('textData', () => {
    const img = new MemoryImage({
      width: 16,
      height: 16,
      textData: new Map<string, string>([['foo', 'bar']]),
    });
    const png = encodePng({
      image: img,
    });
    const img2 = decodePng({
      data: png,
    });
    expect(img2).toBeDefined();
    if (img2 === undefined) {
      return;
    }
    expect(img2.width).toBe(img.width);
    expect(img2.textData?.get('foo')).toBe('bar');
  });

  /**
   * Verifying the pHYs (physical pixel dimensions) chunk
   * In PNG encoding and decoding.
   */
  test('pHYs', () => {
    const img = new MemoryImage({
      width: 16,
      height: 16,
    });
    const phys1 = new PngPhysicalPixelDimensions(
      1000,
      1000,
      PngPhysicalPixelDimensions.unitMeter
    );
    const png1 = new PngEncoder({
      pixelDimensions: phys1,
    }).encode({
      image: img,
    });
    const dec1 = new PngDecoder();
    dec1.decode({
      bytes: png1,
    });
    expect(dec1).toBeDefined();

    const equals = dec1.info.pixelDimensions?.equals(phys1) ?? false;
    expect(equals).toBeTruthy();

    const phys2 = PngPhysicalPixelDimensions.fromDPI(144, 288);
    const png2 = new PngEncoder({
      pixelDimensions: phys2,
    }).encode({
      image: img,
    });
    const dec2 = new PngDecoder();
    dec2.decode({
      bytes: png2,
    });

    const equals2 = dec2.info.pixelDimensions?.equals(phys1) ?? false;
    expect(equals2).toBeFalsy();

    const equals3 = dec2.info.pixelDimensions?.equals(phys2) ?? false;
    expect(equals3).toBeTruthy();
  });

  /**
   * Test encoding and decoding a PNG image with an ICC profile.
   */
  test('iccProfile', () => {
    const input = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.png,
      'iCCP.png'
    );
    const img = decodePng({
      data: input,
    });

    expect(img).toBeDefined();
    if (img === undefined) {
      return;
    }

    expect(img.iccProfile).toBeDefined();
    expect(img.iccProfile!.data).toBeDefined();

    const png = encodePng({
      image: img,
    });
    const img2 = decodePng({
      data: png,
    });

    expect(img2).toBeDefined();
    if (img2 === undefined) {
      return;
    }

    expect(img2.iccProfile).toBeDefined();
    expect(img2.iccProfile!.data).toBeDefined();
    expect(img2.iccProfile!.data.length).toBe(img.iccProfile!.data.length);
  });

  /**
   * A profile named with a string a PNG keyword cannot hold still encodes a
   * valid iCCP chunk.
   */
  test('iCCP keyword is always one PNG allows', () => {
    // A keyword is 1 to 79 Latin-1 printable bytes with no leading,
    // trailing or doubled space; a profile named otherwise gets a default.
    const keywordOf = (name: string): string => {
      const image = new MemoryImage({ width: 1, height: 1 });
      image.iccProfile = new IccProfile(
        name,
        IccProfileCompression.none,
        Uint8Array.from({ length: 32 }, (_, i) => i)
      );
      const png = new PngEncoder().encode({ image });
      let p = 8;
      while (p + 8 <= png.length) {
        const size =
          (png[p] << 24) | (png[p + 1] << 16) | (png[p + 2] << 8) | png[p + 3];
        if (String.fromCharCode(...png.subarray(p + 4, p + 8)) === 'iCCP') {
          let end = p + 8;
          while (end < png.length && png[end] !== 0) {
            end++;
          }
          return String.fromCharCode(...png.subarray(p + 8, end));
        }
        p += 12 + size;
      }
      throw new LibError('no iCCP chunk');
    };

    expect(keywordOf('sRGB IEC61966-2.1')).toBe('sRGB IEC61966-2.1');
    expect(keywordOf('Café')).toBe('Café');
    for (const bad of [
      '',
      ' lead',
      'trail ',
      'dou  ble',
      'x'.repeat(80),
      'tab\there',
      'Ж',
    ]) {
      expect(keywordOf(bad), `"${bad}"`).toBe('ICC_PROFILE');
    }
    expect(keywordOf('x'.repeat(79))).toBe('x'.repeat(79));
  });

  /**
   * Issue #518: an interlaced image less than 5 pixels wide has empty passes,
   * and no filter type bytes are present in an empty pass.
   */
  for (const size of ['01', '02', '03', '04']) {
    test(`interlaced s${size}i3p01 matches s${size}n3p01`, () => {
      const interlaced = decodePng({
        data: TestUtils.readFromFile(
          TestFolder.input,
          TestSection.png,
          `s${size}i3p01.png`
        ),
      });
      const expected = decodePng({
        data: TestUtils.readFromFile(
          TestFolder.input,
          TestSection.png,
          `s${size}n3p01.png`
        ),
      });
      expect(interlaced).toBeDefined();
      expect(expected).toBeDefined();
      if (interlaced === undefined || expected === undefined) {
        return;
      }
      ImageTestUtils.testImageEquals(expected, interlaced);
    });
  }

  /**
   * Test decoding and encoding various PNG files from the PngSuite.
   */
  const resFiles = TestUtils.listFiles(
    TestFolder.input,
    TestSection.png,
    '.png'
  );

  for (const file of resFiles) {
    test(`PNG ${file.nameExt}`, () => {
      const input = TestUtils.readFromFilePath(file.path);
      if (file.nameExt.toLowerCase().startsWith('x')) {
        expect(() => {
          const image = decodePng({
            data: input,
          });
          if (image === undefined) {
            throw new LibError('image is undefined.');
          }
        }).toThrow();
      } else {
        const animation = decodePng({
          data: input,
        });
        expect(animation).toBeDefined();
        if (animation === undefined) {
          return;
        }
        if (animation.numFrames === 1) {
          const output = encodePng({
            image: animation.getFrame(0),
          });
          TestUtils.writeToFile(
            TestFolder.output,
            TestSection.png,
            file.nameExt,
            output
          );
        } else {
          for (let i = 0; i < animation.numFrames; ++i) {
            const output = encodePng({
              image: animation.getFrame(i),
            });
            TestUtils.writeToFile(
              TestFolder.output,
              TestSection.png,
              `${file.name}-${i}.png`,
              output
            );
          }
        }
      }
    });
  }

  /**
   * tbwn0g16 and tbbn2c16 are the same picture as 16-bit gray and RGB.
   */
  test('16-bit grayscale tRNS color is transparent', () => {
    const gray = decodePng({
      data: TestUtils.readFromFile(
        TestFolder.input,
        TestSection.png,
        'tbwn0g16.png'
      ),
    });
    const rgb = decodePng({
      data: TestUtils.readFromFile(
        TestFolder.input,
        TestSection.png,
        'tbbn2c16.png'
      ),
    });
    expect(gray).toBeDefined();
    expect(rgb).toBeDefined();
    if (gray === undefined || rgb === undefined) {
      return;
    }
    let transparent = 0;
    for (const p of gray) {
      expect(p.a === 0).toBe(rgb.getPixel(p.x, p.y).a === 0);
      if (p.a === 0) {
        transparent++;
      }
    }
    expect(transparent).toBeGreaterThan(0);
  });

  /**
   * Large frames are split into chunks with consecutive sequence numbers.
   */
  test('large frames are split into chunks with consecutive sequence numbers', () => {
    // Noise doesn't compress, so each frame needs several data chunks.
    let seed = 1;
    const noise = (): MemoryImage => {
      const image = new MemoryImage({ width: 256, height: 256 });
      for (const p of image) {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        p.setRgb(seed & 0xff, (seed >> 8) & 0xff, (seed >> 16) & 0xff);
      }
      return image;
    };

    const anim = noise();
    anim.addFrame(noise());
    anim.addFrame(noise());
    const png = encodePng({ image: anim });

    const bd = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const sequence: number[] = [];
    let idatChunks = 0;
    let fdatChunks = 0;
    for (let offset = 8; offset < png.length;) {
      const length = bd.getUint32(offset);
      const type = String.fromCharCode(
        png[offset + 4],
        png[offset + 5],
        png[offset + 6],
        png[offset + 7]
      );
      if (type === 'fcTL' || type === 'fdAT') {
        sequence.push(bd.getUint32(offset + 8));
      }
      if (type === 'IDAT') {
        idatChunks++;
      } else if (type === 'fdAT') {
        fdatChunks++;
      }
      offset += 12 + length;
    }
    expect(idatChunks).toBeGreaterThan(1);
    expect(fdatChunks).toBeGreaterThan(2);
    expect(sequence).toEqual(sequence.map((_v, i) => i));

    const decoded = decodePng({ data: png });
    expect(decoded).toBeDefined();
    if (decoded === undefined) {
      return;
    }
    expect(decoded.numFrames).toBe(3);
    for (let i = 0; i < 3; ++i) {
      ImageTestUtils.testImageEquals(decoded.frames[i], anim.frames[i]);
    }
  });

  /**
   * Returns **png** with the data of its last IDAT chunk replaced by **edit**,
   * and the chunk's CRC updated to match.
   */
  function editIdat(
    png: Uint8Array,
    edit: (data: Uint8Array) => Uint8Array
  ): Uint8Array {
    const bd = new DataView(png.buffer, png.byteOffset, png.byteLength);
    let last = -1;
    for (let offset = 8; offset < png.length;) {
      if (
        String.fromCharCode(
          png[offset + 4],
          png[offset + 5],
          png[offset + 6],
          png[offset + 7]
        ) === 'IDAT'
      ) {
        last = offset;
      }
      offset += 12 + bd.getUint32(offset);
    }
    const offset = last;
    const length = bd.getUint32(offset);
    const data = edit(png.subarray(offset + 8, offset + 8 + length));
    const idat = Uint8Array.from('IDAT', (c) => c.charCodeAt(0));
    const chunk = new Uint8Array(12 + data.length);
    const cbd = new DataView(chunk.buffer);
    cbd.setUint32(0, data.length);
    cbd.setUint32(
      8 + data.length,
      Crc32.getChecksum({
        buffer: Uint8Array.from([...idat, ...data]),
      })
    );
    chunk.set(idat, 4);
    chunk.set(data, 8);
    const out = new Uint8Array(png.length - (12 + length) + chunk.length);
    out.set(png.subarray(0, offset), 0);
    out.set(chunk, offset);
    out.set(png.subarray(offset + 12 + length), offset + chunk.length);
    return out;
  }

  /**
   * A PNG with an unknown row filter type decodes to undefined.
   */
  test('unknown filter type', () => {
    // Small enough for a single IDAT chunk.
    const png = editIdat(
      encodePng({ image: new MemoryImage({ width: 8, height: 8 }) }),
      (zlib) => {
        const rows = inflateZlib(zlib);
        rows[0] = 5;
        return deflateZlib(rows);
      }
    );
    expect(decodePng({ data: png })).toBeUndefined();
  });

  /**
   * A PNG with a wrong Adler-32 checksum decodes to undefined.
   */
  test('wrong Adler-32', () => {
    // The checksum follows the last row, so decoding the rows alone
    // doesn't check it.
    const png = editIdat(
      TestUtils.readFromFile(TestFolder.input, TestSection.png, 'buck_24.png'),
      (data) => {
        const d = Uint8Array.from(data);
        d[d.length - 1] ^= 0xff;
        return d;
      }
    );
    expect(decodePng({ data: png })).toBeUndefined();
  });

  /**
   * A PNG whose IDAT inflates far past the image still decodes: the IDAT is
   * inflated into a buffer the size of the rows, so the megabytes of zeros
   * after them are not kept.
   */
  test('IDAT inflating far past the image', () => {
    const source = new MemoryImage({ width: 100, height: 100, numChannels: 4 });
    source.clear(new ColorRgba8(10, 20, 30, 40));
    const png = editIdat(encodePng({ image: source }), (zlib) => {
      const rows = inflateZlib(zlib);
      return deflateZlib(new Uint8Array([...rows, ...new Uint8Array(8 << 20)]));
    });
    const image = decodePng({ data: png });
    expect(image).toBeDefined();
    expect(image!.width).toBe(100);
    expect(image!.getPixel(99, 99).equals([10, 20, 30, 40])).toBe(true);
  });
});
