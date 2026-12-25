/** @format */

import { describe, expect, test } from 'vitest';
import {
  Channel,
  ColorRgb8,
  ColorRgba8,
  ContrastMode,
  DitherKernel,
  Draw,
  Filter,
  Format,
  HistogramEqualizeMode,
  Interpolation,
  MemoryImage,
  Point,
  QuantizeMethod,
  Rectangle,
  SolarizeMode,
  Transform,
} from '../../src';
import { TestSection } from '../_utils/test-section';
import { decodeTestImage } from '../_utils/transform-test-helpers';
import {
  expectSolidColor,
  horizontalGradient,
  imagesAreEqual,
  quadrantImage,
  solidImage,
} from '../_utils/test-helpers';
import { ImageTestUtils } from '../_utils/image-test-utils';

void 0;

const formats = [
  Format.uint1,
  Format.uint2,
  Format.uint4,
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

describe('Filter updates', () => {
  test('barrelDistortion samples coordinates', () => {
    const coordinates = (width: number, height: number): MemoryImage => {
      const image = new MemoryImage({
        width,
        height,
        numChannels: 4,
        format: Format.float32,
      });
      for (const p of image) {
        p.setRgba(p.x, p.y, 1, 1);
      }
      return image;
    };
    for (const [k1, k2, zoom] of [
      [0.3, 0.0, 1.0],
      [-0.3, 0.0, 1.0],
      [-0.4, 0.5, 1.0],
      [0.3, 0.1, 1.4],
    ]) {
      const image = coordinates(41, 31);
      const result = Filter.barrelDistortion({
        image,
        k1,
        k2,
        zoom,
        interpolation: Interpolation.linear,
      });
      expect(result).toBe(image);
      let inside = 0;
      for (const p of image) {
        const dx = p.x - 20;
        const dy = p.y - 15;
        const r2 = (dx * dx + dy * dy) / ((41 * 41 + 31 * 31) / 4);
        const scale = (1 + k1 * r2 + k2 * r2 * r2) / zoom;
        const x = 20 + dx * scale;
        const y = 15 + dy * scale;
        if (x < -0.5 || y < -0.5 || x > 40.5 || y > 30.5) {
          expect([p.r, p.g, p.b, p.a]).toEqual([0, 0, 0, 0]);
        } else if (x >= 0 && y >= 0 && x < 40 && y < 30) {
          ++inside;
          expect(p.r).toBeCloseTo(x, 3);
          expect(p.g).toBeCloseTo(y, 3);
          expect(p.a).toBeCloseTo(1, 6);
        }
      }
      expect(inside).toBeGreaterThan(500);
    }
  });

  test('barrelDistortion is symmetrical and supports mask/palette', () => {
    const image = new MemoryImage({ width: 20, height: 16, numChannels: 4 });
    for (const p of image) {
      const v = Math.abs(p.x - 9.5) * 10 + Math.abs(p.y - 7.5) * 7;
      p.setRgba(v, v, v, 255);
    }
    const original = image.clone();
    Filter.barrelDistortion({
      image,
      k1: 0.4,
      interpolation: Interpolation.linear,
    });
    for (const p of image) {
      const q = image.getPixel(19 - p.x, 15 - p.y);
      expect(Math.abs(p.r - q.r)).toBeLessThanOrEqual(3);
    }
    expect(
      imagesAreEqual(
        Filter.barrelDistortion({
          image: original.clone(),
          k1: 0,
          interpolation: Interpolation.nearest,
        }),
        original
      )
    ).toBe(true);

    const indexed = new MemoryImage({
      width: 16,
      height: 16,
      withPalette: true,
    });
    indexed.palette!.setRgb(0, 10, 200, 90);
    const result = Filter.barrelDistortion({ image: indexed });
    expect(result.hasPalette).toBe(false);
    expect(result.getPixel(8, 8).toArray()).toEqual([10, 200, 90]);
    expect(result.getPixel(0, 0).toArray()).toEqual([0, 0, 0]);

    const solid = solidImage(16, 16, new ColorRgb8(10, 200, 90));
    expectSolidColor(
      Filter.barrelDistortion({
        image: solid,
        k1: -0.2,
        interpolation: Interpolation.linear,
        linearBlend: true,
      }),
      new ColorRgb8(10, 200, 90)
    );
  });

  test('barrelDistortion linearBlend converts palette frames first', () => {
    const paletteFrame = new MemoryImage({
      width: 8,
      height: 8,
      withPalette: true,
    });
    paletteFrame.palette!.setRgb(0, 10, 60, 200);
    paletteFrame.palette!.setRgb(1, 220, 80, 30);
    const expectedFrame = new MemoryImage({ width: 8, height: 8 });
    for (let y = 0; y < 8; ++y) {
      for (let x = 0; x < 8; ++x) {
        const i = (x + y) & 1;
        paletteFrame.setPixelIndex(x, y, i);
        expectedFrame.setPixelRgb(
          x,
          y,
          i === 0 ? 10 : 220,
          i === 0 ? 60 : 80,
          i === 0 ? 200 : 30
        );
      }
    }
    const mixed = solidImage(8, 8, new ColorRgb8(40, 50, 60));
    mixed.addFrame(paletteFrame);
    const expected = solidImage(8, 8, new ColorRgb8(40, 50, 60));
    expected.addFrame(expectedFrame);
    const options = {
      k1: -0.2,
      interpolation: Interpolation.linear,
      linearBlend: true,
    };
    const actual = Filter.barrelDistortion({ image: mixed, ...options });
    const wanted = Filter.barrelDistortion({ image: expected, ...options });
    expect(actual.numFrames).toBe(2);
    expect(actual.frames[1].hasPalette).toBe(false);
    for (let i = 0; i < actual.numFrames; ++i) {
      ImageTestUtils.testImageEquals(actual.frames[i], wanted.frames[i]);
    }
  });

  test('adjustColor temperature and tint adjust white balance', () => {
    const gray = (
      temperature?: number,
      tint?: number,
      format = Format.uint8
    ): MemoryImage => {
      const image = new MemoryImage({ width: 1, height: 1, format });
      const v = image.maxChannelValue / 2;
      image.setPixelRgb(0, 0, v, v, v);
      return Filter.adjustColor({ image, temperature, tint });
    };
    for (const format of [Format.uint8, Format.uint16, Format.float32]) {
      const original = gray(undefined, undefined, format).getPixel(0, 0);
      for (const amount of [0.3, 1.0, 5.0]) {
        const warm = gray(amount, undefined, format).getPixel(0, 0);
        expect(warm.r > warm.g && warm.g > warm.b).toBe(true);
        const cool = gray(-amount, undefined, format).getPixel(0, 0);
        expect(cool.r < cool.g && cool.g < cool.b).toBe(true);
        const magenta = gray(undefined, amount, format).getPixel(0, 0);
        expect(magenta.r > magenta.g && magenta.r === magenta.b).toBe(true);
        const green = gray(undefined, -amount, format).getPixel(0, 0);
        expect(green.r < green.g && green.r === green.b).toBe(true);
        for (const p of [warm, cool, magenta, green]) {
          expect(
            Math.abs(p.luminanceNormalized - original.luminanceNormalized)
          ).toBeLessThanOrEqual(1.5 / 255);
        }
      }
    }
  });

  test('histogram filters spread a gradient in every format', () => {
    for (const format of [
      Format.uint8,
      Format.uint16,
      Format.uint32,
      Format.int8,
      Format.int16,
      Format.int32,
    ]) {
      for (const [name, fn] of [
        [
          'equalize',
          (image: MemoryImage, mode: HistogramEqualizeMode) =>
            Filter.histogramEqualization({ image, mode }),
        ],
        [
          'stretch',
          (image: MemoryImage, mode: HistogramEqualizeMode) =>
            Filter.histogramStretch({ image, mode }),
        ],
      ] as const) {
        for (const mode of [
          HistogramEqualizeMode.grayscale,
          HistogramEqualizeMode.color,
        ]) {
          const image = new MemoryImage({
            width: 16,
            height: 1,
            format,
          });
          const max = image.maxChannelValue;
          for (const p of image) {
            const v = max * (0.25 + p.x / 30);
            p.setRgb(v, v, v);
          }
          const result = fn(image, mode);
          const m = result.maxChannelValue;
          const reason = `${name} ${Format[format]} ${mode}`;
          expect(Math.abs(result.getPixel(0, 0).r / m)).toBeLessThan(0.1);
          expect(result.getPixel(15, 0).r / m).toBeGreaterThan(0.9);
          expect(reason.length).toBeGreaterThan(0);
        }
      }
    }
  });

  test('histogram filters accept negative values', () => {
    for (const format of [Format.int8, Format.int16, Format.int32]) {
      for (const fn of [
        (image: MemoryImage, mode: HistogramEqualizeMode) =>
          Filter.histogramEqualization({ image, mode }),
        (image: MemoryImage, mode: HistogramEqualizeMode) =>
          Filter.histogramStretch({ image, mode }),
      ]) {
        for (const mode of [
          HistogramEqualizeMode.grayscale,
          HistogramEqualizeMode.color,
        ]) {
          const image = new MemoryImage({ width: 16, height: 1, format });
          const max = image.maxChannelValue;
          for (const p of image) {
            const v = max * (0.25 + p.x / 30);
            p.setRgb(v, v, v);
          }
          image.setPixelRgb(0, 0, -5, -5, -5);
          image.setPixelRgb(1, 0, -5, 5, 0);
          expect(() => fn(image, mode)).not.toThrow();
        }
      }
    }
  });

  test('low bit depth palette images keep colors across filters', () => {
    const paletteImage = (
      format: Format,
      numColors: number,
      numChannels: number
    ): MemoryImage => {
      const image = new MemoryImage({
        width: 12,
        height: 10,
        format,
        numChannels,
        withPalette: true,
      });
      for (let i = 0; i < numColors; ++i) {
        image.palette!.setRgba(
          i,
          100 + i * 9,
          150 - i * 7,
          (200 + i * 31) % 256,
          255 - i * 10
        );
      }
      for (const p of image) {
        p.index = (p.x * 3 + p.y * 5) % numColors;
      }
      return image;
    };
    const functions: [string, (image: MemoryImage) => MemoryImage][] = [
      ['adjustColor', (i) => Filter.adjustColor({ image: i, brightness: 1.1 })],
      ['barrelDistortion', (i) => Filter.barrelDistortion({ image: i })],
      ['billboard', (i) => Filter.billboard({ image: i })],
      ['bleachBypass', (i) => Filter.bleachBypass({ image: i })],
      ['bulgeDistortion', (i) => Filter.bulgeDistortion({ image: i })],
      ['bumpToNormal', (i) => Filter.bumpToNormal({ image: i })],
      ['chromaticAberration', (i) => Filter.chromaticAberration({ image: i })],
      ['colorHalftone', (i) => Filter.colorHalftone({ image: i })],
      ['colorOffset', (i) => Filter.colorOffset({ image: i, red: 10 })],
      ['contrast', (i) => Filter.contrast({ image: i, contrast: 110 })],
      [
        'convolution',
        (i) =>
          Filter.convolution({
            image: i,
            filter: [0, 1, 0, 1, 1, 1, 0, 1, 0],
            div: 5,
          }),
      ],
      [
        'copyImageChannels',
        (i) =>
          Filter.copyImageChannels({
            image: i,
            from: i.clone(),
            red: Channel.green,
          }),
      ],
      ['ditherImage', (i) => Filter.ditherImage({ image: i })],
      ['ditherImageBayer', (i) => Filter.ditherImageBayer({ image: i })],
      ['dotScreen', (i) => Filter.dotScreen({ image: i })],
      ['edgeGlow', (i) => Filter.edgeGlow({ image: i })],
      ['gamma', (i) => Filter.gamma({ image: i, gamma: 1.1 })],
      ['gaussianBlur', (i) => Filter.gaussianBlur({ image: i, radius: 1 })],
      ['grayscale', (i) => Filter.grayscale({ image: i })],
      ['hexagonPixelate', (i) => Filter.hexagonPixelate({ image: i })],
      [
        'histogramEqualization',
        (i) => Filter.histogramEqualization({ image: i }),
      ],
      [
        'histogramEqualization color',
        (i) =>
          Filter.histogramEqualization({
            image: i,
            mode: HistogramEqualizeMode.color,
          }),
      ],
      ['histogramStretch', (i) => Filter.histogramStretch({ image: i })],
      ['invert', (i) => Filter.invert({ image: i })],
      ['luminanceThreshold', (i) => Filter.luminanceThreshold({ image: i })],
      ['monochrome', (i) => Filter.monochrome({ image: i })],
      ['normalize', (i) => Filter.normalize({ image: i, min: 20, max: 220 })],
      ['pixelate', (i) => Filter.pixelate({ image: i, size: 3 })],
      ['quantize', (i) => Filter.quantize({ image: i })],
      [
        'remapColors',
        (i) => Filter.remapColors({ image: i, red: Channel.blue }),
      ],
      [
        'scaleRgba',
        (i) =>
          Filter.scaleRgba({
            image: i,
            scale: new ColorRgba8(200, 200, 200, 255),
          }),
      ],
      ['sepia', (i) => Filter.sepia({ image: i })],
      ['sketch', (i) => Filter.sketch({ image: i })],
      ['smooth', (i) => Filter.smooth({ image: i, weight: 2 })],
      ['sobel', (i) => Filter.sobel({ image: i })],
      ['solarize', (i) => Filter.solarize({ image: i, threshold: 100 })],
      ['stretchDistortion', (i) => Filter.stretchDistortion({ image: i })],
      ['vignette', (i) => Filter.vignette({ image: i })],
      [
        'compositeImage',
        (i) => {
          const src = new MemoryImage({
            width: 6,
            height: 6,
            numChannels: 4,
          });
          src.clear(new ColorRgba8(10, 90, 60, 128));
          return Draw.compositeImage({ dst: i, src });
        },
      ],
      [
        'copyCrop',
        (i) =>
          Transform.copyCrop({
            image: i,
            rect: Rectangle.fromXYWH(1, 1, 9, 8),
            radius: 3,
          }),
      ],
      ['copyCropCircle', (i) => Transform.copyCropCircle({ image: i })],
      ['copyCropSquircle', (i) => Transform.copyCropSquircle({ image: i })],
      [
        'copyExpandCanvas',
        (i) => Transform.copyExpandCanvas({ image: i, padding: 2 }),
      ],
      [
        'copyRectify',
        (i) =>
          Transform.copyRectify({
            image: i,
            topLeft: new Point(1, 1),
            topRight: new Point(10, 1),
            bottomLeft: new Point(0, 9),
            bottomRight: new Point(11, 8),
            interpolation: Interpolation.linear,
          }),
      ],
      [
        'copyResize',
        (i) =>
          Transform.copyResize({
            image: i,
            width: 7,
            interpolation: Interpolation.average,
          }),
      ],
      [
        'copyResizeCropSquare',
        (i) => Transform.copyResizeCropSquare({ image: i, size: 8, radius: 3 }),
      ],
      [
        'copyRotate',
        (i) =>
          Transform.copyRotate({
            image: i,
            angle: 30,
            interpolation: Interpolation.linear,
          }),
      ],
    ];

    for (const format of [Format.uint1, Format.uint2, Format.uint4]) {
      const p = paletteImage(format, 2, 4).getPixel(1, 0);
      expect([
        p.getChannel(Channel.red),
        p.getChannel(Channel.green),
        p.getChannel(Channel.blue),
        p.getChannel(Channel.alpha),
      ]).toEqual([p.r, p.g, p.b, p.a]);
    }

    for (const [name, fn] of functions) {
      for (const [format, numColors] of [
        [Format.uint1, 2],
        [Format.uint2, 4],
        [Format.uint4, 16],
      ] as const) {
        for (const nc of [3, 4]) {
          const actual = fn(paletteImage(format, numColors, nc));
          const expected = fn(paletteImage(Format.uint8, numColors, nc));
          expect(actual.width, name).toBe(expected.width);
          expect(actual.height, name).toBe(expected.height);
          for (const p of actual) {
            const e = expected.getPixel(p.x, p.y);
            expect(
              [p.r, p.g, p.b, p.a],
              `${name} ${Format[format]}, ${nc}, ${p.x},${p.y}`
            ).toEqual([e.r, e.g, e.b, e.a]);
          }
        }
      }
    }
  });

  test('one pixel images can be filtered and transformed', () => {
    const functions: [string, (image: MemoryImage) => MemoryImage][] = [
      ['billboard', (image) => Filter.billboard({ image })],
      ['dotScreen', (image) => Filter.dotScreen({ image })],
      ['stretchDistortion', (image) => Filter.stretchDistortion({ image })],
      ['vignette', (image) => Filter.vignette({ image })],
      [
        'copyRectify',
        (image) =>
          Transform.copyRectify({
            image,
            topLeft: new Point(0, 0),
            topRight: new Point(image.width - 1, 0),
            bottomLeft: new Point(0, image.height - 1),
            bottomRight: new Point(image.width - 1, image.height - 1),
          }),
      ],
    ];
    for (const format of formats) {
      for (let nc = 1; nc <= 4; ++nc) {
        for (const [width, height] of [
          [1, 1],
          [1, 8],
          [8, 1],
        ]) {
          const image = new MemoryImage({
            width,
            height,
            format,
            numChannels: nc,
          });
          for (const [name, fn] of functions) {
            expect(
              () => fn(image.clone()),
              `${name} ${Format[format]} ${nc} ${width}x${height}`
            ).not.toThrow();
          }
        }
      }
    }
    const image = new MemoryImage({ width: 1, height: 1 });
    image.setPixelRgb(0, 0, 100, 150, 200);
    const p = Filter.vignette({ image }).getPixel(0, 0);
    expect([p.r, p.g, p.b]).toEqual([100, 150, 200]);
  });

  test('quantize and dither keep gradients in every format', () => {
    const functions: [string, (image: MemoryImage) => MemoryImage][] = [
      ...Object.values(QuantizeMethod)
        .filter((v): v is QuantizeMethod => typeof v === 'number')
        .map((method): [string, (image: MemoryImage) => MemoryImage] => [
          `quantize ${QuantizeMethod[method]}`,
          (image) =>
            Filter.quantize({
              image,
              numberOfColors: 4,
              method,
            }),
        ]),
      ['ditherImage', (image) => Filter.ditherImage({ image })],
      [
        'ditherImage bayer',
        (image) => Filter.ditherImage({ image, kernel: DitherKernel.bayer4x4 }),
      ],
      ['ditherImageBayer', (image) => Filter.ditherImageBayer({ image })],
    ];
    for (const format of formats) {
      for (let nc = 1; nc <= 4; ++nc) {
        const image = new MemoryImage({
          width: 4,
          height: 4,
          format,
          numChannels: nc,
        });
        const max = image.maxChannelValue;
        for (const p of image) {
          for (let c = 0; c < nc; ++c) {
            p.setChannel(c, (max * (p.y * 4 + p.x)) / 15);
          }
          if (nc % 2 === 0) {
            p.setChannel(nc - 1, max);
          }
        }
        for (const [name, fn] of functions) {
          const result = fn(image.clone());
          const values: number[] = [];
          for (const p of result) values.push(p.rNormalized);
          values.sort((a, b) => a - b);
          const reason = `${name} ${Format[format]} ${nc}`;
          expect(values[0], reason).toBeLessThan(0.4);
          expect(values[values.length - 1], reason).toBeGreaterThan(0.6);
        }
      }
    }
  });

  test('contrast and luminance filters handle low bit and masks', () => {
    const mask = solidImage(16, 16, new ColorRgb8(255, 255, 255));
    for (const mode of [ContrastMode.proportional, ContrastMode.scurve]) {
      for (let nc = 1; nc <= 4; ++nc) {
        const src = new MemoryImage({ width: 16, height: 16, numChannels: nc });
        for (const p of src) {
          const v = p.y * 16 + p.x;
          p.setRgba(v, 255 - v, Math.trunc(v / 2), v);
        }
        ImageTestUtils.testImageEquals(
          Filter.contrast({ image: src.clone(), contrast: 150, mode }),
          Filter.contrast({
            image: src.clone(),
            contrast: 150,
            mode,
            mask,
          })
        );
      }
    }

    for (const nc of [1, 2]) {
      const filtered = (
        gray: number,
        filter: (image: MemoryImage) => MemoryImage
      ): number => {
        const src = new MemoryImage({ width: 1, height: 1, numChannels: nc });
        const p = src.getPixel(0, 0);
        p.r = gray;
        p.a = 255;
        const out = filter(src).getPixel(0, 0);
        expect(out.a).toBe(255);
        return out.r;
      };
      expect(filtered(200, (i) => Filter.grayscale({ image: i }))).toBe(200);
      expect(
        filtered(200, (i) => Filter.luminanceThreshold({ image: i }))
      ).toBe(255);
      expect(
        filtered(100, (i) => Filter.luminanceThreshold({ image: i }))
      ).toBe(0);
      expect(
        filtered(200, (i) =>
          Filter.luminanceThreshold({ image: i, outputColor: true })
        )
      ).toBe(200);
      expect(
        filtered(200, (i) =>
          Filter.remapColors({ image: i, red: Channel.luminance })
        )
      ).toBe(200);
      const rgb = new MemoryImage({ width: 1, height: 1 });
      rgb.setPixelRgb(0, 0, 200, 200, 200);
      expect(
        Math.abs(
          filtered(200, (i) => Filter.bleachBypass({ image: i })) -
            Filter.bleachBypass({ image: rgb }).getPixel(0, 0).r
        )
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(
          filtered(100, (i) => Filter.sepia({ image: i })) - (100 + 0.15 * 255)
        )
      ).toBeLessThanOrEqual(1);
    }
  });

  test('solarize keeps channels and alpha', () => {
    for (const mode of [SolarizeMode.highlights, SolarizeMode.shadows]) {
      const rgb = new MemoryImage({ width: 4, height: 4 });
      const gray = new MemoryImage({ width: 4, height: 4, numChannels: 1 });
      const rgba = new MemoryImage({ width: 4, height: 4, numChannels: 4 });
      const grayAlpha = new MemoryImage({
        width: 4,
        height: 4,
        numChannels: 2,
      });
      const palette = new MemoryImage({
        width: 4,
        height: 4,
        numChannels: 2,
        withPalette: true,
      });
      for (let i = 0; i < 16; ++i) {
        const x = i % 4;
        const y = Math.trunc(i / 4);
        const v = 40 + i * 11;
        const a = i * 17;
        rgb.setPixelRgb(x, y, v, v, v);
        gray.setPixelRgb(x, y, v, v, v);
        rgba.setPixelRgba(x, y, v, v, v, a);
        grayAlpha.setPixelRgba(x, y, v, v, v, a);
        palette.palette!.setRgba(i, v, v, v, a);
        palette.setPixelIndex(x, y, i);
      }
      const expected = Filter.solarize({ image: rgb, threshold: 128, mode });
      const grayOut = Filter.solarize({ image: gray, threshold: 128, mode });
      for (const p of grayOut) {
        expect(p.r).toBe(expected.getPixel(p.x, p.y).r);
      }
      for (const image of [rgba, grayAlpha, palette]) {
        const out = Filter.solarize({ image, threshold: 128, mode });
        for (const p of out) {
          const e = expected.getPixel(p.x, p.y);
          expect([p.r, p.g, p.b, p.a]).toEqual([
            e.r,
            e.g,
            e.b,
            (p.y * 4 + p.x) * 17,
          ]);
        }
      }
    }
  });

  test('quantize keeps gray and frame index', () => {
    const sources: MemoryImage[] = [];
    for (const format of [Format.uint8, Format.uint16]) {
      for (const nc of [1, 2]) {
        const src = new MemoryImage({
          width: 64,
          height: 64,
          format,
          numChannels: nc,
        });
        for (const p of src) {
          p.r = (p.x / 63) * src.maxChannelValue;
          p.a = src.maxChannelValue;
        }
        sources.push(src);
      }
    }
    sources.push(sources[0].convert({ withPalette: true }));
    for (const src of sources) {
      for (const method of [QuantizeMethod.neuralNet, QuantizeMethod.octree]) {
        for (const dither of [DitherKernel.none, DitherKernel.floydSteinberg]) {
          const result = Filter.quantize({
            image: src,
            method,
            dither,
          });
          for (const p of result) {
            const gray = (p.x / 63) * 255;
            expect(Math.abs(p.r - gray)).toBeLessThanOrEqual(8);
            expect(Math.abs(p.g - gray)).toBeLessThanOrEqual(8);
            expect(Math.abs(p.b - gray)).toBeLessThanOrEqual(8);
          }
        }
      }
    }
  });

  test('adjustColor histogram ranges', () => {
    const src = decodeTestImage(TestSection.png, 'buck_24.png');
    for (const [name, fn] of [
      [
        'equalize',
        (i: MemoryImage) =>
          Filter.histogramEqualization({
            image: i,
            mode: HistogramEqualizeMode.color,
          }),
      ],
      [
        'stretch',
        (i: MemoryImage) =>
          Filter.histogramStretch({
            image: i,
            mode: HistogramEqualizeMode.color,
          }),
      ],
    ] as const) {
      const i8 = src;
      const i16 = i8.convert({ format: Format.uint16 });
      const o8 = fn(i8);
      const o16 = fn(i16);
      expect(o16.format).toBe(Format.uint16);
      let total = 0;
      let count = 0;
      for (const p of o16) {
        const e = o8.getPixel(p.x, p.y);
        for (const d of [p.r - e.r * 257, p.g - e.g * 257, p.b - e.b * 257]) {
          expect(Math.abs(d), `${name} at ${p.x},${p.y}`).toBeLessThanOrEqual(
            5 * 257
          );
          total += Math.abs(d);
          count++;
        }
      }
      expect(total / count).toBeLessThan(257);
    }
    const i4 = new MemoryImage({ width: 16, height: 1, format: Format.uint4 });
    for (const p of i4) {
      p.setRgb(p.x, Math.trunc(p.x / 2), 0);
    }
    for (const fn of [
      (i: MemoryImage) =>
        Filter.histogramEqualization({
          image: i,
          mode: HistogramEqualizeMode.color,
        }),
      (i: MemoryImage) =>
        Filter.histogramStretch({
          image: i,
          mode: HistogramEqualizeMode.color,
        }),
    ]) {
      const out = fn(i4.clone());
      const reds = new Set<number>();
      for (const p of out) reds.add(p.r);
      expect(reds.has(0)).toBe(true);
      expect(reds.has(15)).toBe(true);
      expect(reds.size).toBeGreaterThan(8);
    }
  });

  test('one pixel wide masks and compose', () => {
    const src = decodeTestImage(TestSection.png, 'buck_24.png');
    const result = Filter.adjustColor({
      image: src.clone(),
      temperature: 0.6,
      tint: -0.2,
    });
    const withMask = Filter.adjustColor({
      image: src.clone(),
      temperature: 0.6,
      tint: -0.2,
      mask: solidImage(src.width, src.height, new ColorRgb8(255, 255, 255)),
    });
    for (const p of result) {
      const q = withMask.getPixel(p.x, p.y);
      expect(Math.abs(p.r - q.r)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.g - q.g)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.b - q.b)).toBeLessThanOrEqual(1);
    }
    Filter.barrelDistortion({ image: src, k1: 0.5 });
  });

  test('filter transparent mask behavior', () => {
    const src = quadrantImage(16, 16);
    expect(
      imagesAreEqual(
        Filter.adjustColor({ image: src.clone(), temperature: 0, tint: 0 }),
        src
      )
    ).toBe(true);
    const gray = horizontalGradient(16, 16).convert({ numChannels: 1 });
    expect(
      imagesAreEqual(
        Filter.adjustColor({ image: gray.clone(), temperature: 1, tint: 1 }),
        gray
      )
    ).toBe(true);
  });
});
