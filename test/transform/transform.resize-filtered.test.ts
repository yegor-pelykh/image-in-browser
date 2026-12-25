/** @format */

import { describe, expect, test } from 'vitest';
import {
  ColorRgb8,
  Format,
  FormatType,
  Interpolation,
  MemoryImage,
  Rectangle,
  Transform,
} from '../../src';

const filters = [
  Interpolation.linear,
  Interpolation.cubic,
  Interpolation.lanczos,
];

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

function pattern(
  width: number,
  height: number,
  {
    numChannels = 3,
    format = Format.uint8,
  }: { numChannels?: number; format?: Format } = {}
): MemoryImage {
  const image = new MemoryImage({
    width,
    height,
    numChannels,
    format,
  });
  for (const p of image) {
    for (let c = 0; c < numChannels; ++c) {
      const v = ((p.x * 71 + p.y * 19 + p.x * p.y * 13 + c * 37) % 256) / 255;
      p.setChannel(
        c,
        image.formatType === FormatType.float
          ? v
          : Math.round(v * image.maxChannelValue)
      );
    }
  }
  return image;
}

function expectClose(
  actual: MemoryImage,
  expected: MemoryImage,
  tolerance: number,
  reason: string
): void {
  expect([actual.width, actual.height]).toEqual([
    expected.width,
    expected.height,
  ]);
  for (const p of actual) {
    const q = expected.getPixel(p.x, p.y);
    const pv = p.toArray();
    const qv = q.toArray();
    for (let c = 0; c < p.length; ++c) {
      expect(
        Math.abs(pv[c] - qv[c]),
        `${reason}: channel ${c} at ${p.x},${p.y}`
      ).toBeLessThanOrEqual(tolerance);
    }
  }
}

describe('Transform resize filters', () => {
  test('match Pillow when shrinking', () => {
    const expected = new Map<Interpolation, number[]>([
      [
        Interpolation.linear,
        [
          88, 115, 112, 118, 120, 112, 130, 123, 110, 136, 125, 138, 113, 104,
          117, 113, 121, 122, 120, 128,
        ],
      ],
      [
        Interpolation.cubic,
        [
          84, 119, 110, 121, 117, 111, 133, 122, 106, 138, 123, 139, 115, 101,
          117, 115, 121, 119, 124, 127,
        ],
      ],
      [
        Interpolation.lanczos,
        [
          84, 120, 108, 125, 116, 113, 137, 120, 102, 137, 121, 138, 119, 101,
          116, 119, 118, 117, 130, 126,
        ],
      ],
    ]);
    const src = pattern(12, 9, { numChannels: 1 });
    for (const [interpolation, values] of expected) {
      const dst = Transform.copyResize({
        image: src,
        width: 5,
        height: 4,
        interpolation,
      });
      const actual = dst.toUint8Array();
      for (let i = 0; i < values.length; ++i) {
        expect(
          Math.abs(actual[i] - values[i]),
          `${Interpolation[interpolation]} at ${i}`
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  for (const interpolation of filters) {
    const name = Interpolation[interpolation];

    test(`${name} keeps thin lines when shrinking`, () => {
      for (let x = 16; x < 48; ++x) {
        const src = new MemoryImage({
          width: 64,
          height: 8,
          format: Format.float32,
        });
        for (let y = 0; y < 8; ++y) {
          src.setPixelRgb(x, y, 1, 1, 1);
        }
        const dst = Transform.copyResize({
          image: src,
          width: 8,
          height: 1,
          interpolation,
        });
        let total = 0;
        for (const p of dst) total += p.r;
        expect(Math.abs(total - 1 / 8), `line at ${x}`).toBeLessThanOrEqual(
          0.005
        );
      }
    });

    test(`${name} gives the same result in every format`, () => {
      const expected = Transform.copyResize({
        image: pattern(13, 11, { format: Format.float64 }),
        width: 5,
        height: 4,
        interpolation,
      });
      for (const format of [
        Format.uint8,
        Format.uint16,
        Format.uint32,
        Format.float32,
      ]) {
        const src = pattern(13, 11, { format });
        const dst = Transform.copyResize({
          image: src,
          width: 5,
          height: 4,
          interpolation,
        });
        expect(dst.format).toBe(format);
        const scale =
          dst.formatType === FormatType.float ? 1 : dst.maxChannelValue;
        for (const p of dst) {
          const q = expected.getPixel(p.x, p.y);
          const pv = p.toArray();
          const qv = q.toArray();
          for (let c = 0; c < 3; ++c) {
            if (scale === 1 && (qv[c] < 0 || qv[c] > 1)) continue;
            const target = Math.min(Math.max(qv[c], 0), 1);
            expect(
              Math.abs(pv[c] / scale - target),
              `${Format[format]} at ${p.x},${p.y}`
            ).toBeLessThanOrEqual(1.01 / 255);
          }
        }
        const inPlace = Transform.resize({
          image: src.clone(),
          width: 5,
          height: 4,
          interpolation,
        });
        expectClose(inPlace, dst, 0, `${Format[format]} resize`);
      }
    });

    test(`${name} keeps a solid color in every format`, () => {
      for (const format of formats) {
        const src = new MemoryImage({ width: 9, height: 7, format });
        const color = src.formatType === FormatType.float ? 0.5 : 1;
        for (const p of src) {
          p.setRgb(color, color, color);
        }
        const dst = Transform.copyResize({
          image: src,
          width: 4,
          height: 3,
          interpolation,
        });
        for (const p of dst) {
          expect(Math.abs(p.r - color), Format[format]).toBeLessThanOrEqual(
            1e-6
          );
        }
      }
    });

    test(`${name} ignores the color of transparent pixels`, () => {
      for (const format of [Format.uint8, Format.uint16, Format.float32]) {
        const src = new MemoryImage({
          width: 16,
          height: 16,
          numChannels: 4,
          format,
        });
        const high = src.maxChannelValue;
        for (const p of src) {
          if ((p.x + p.y) % 3 === 0) {
            p.setRgba(high, 0, 0, high);
          } else {
            p.setRgba(0, high, high, 0);
          }
        }
        const dst = Transform.copyResize({
          image: src,
          width: 5,
          height: 5,
          interpolation,
        });
        for (const p of dst) {
          if (p.a > 0) {
            expect(Math.abs(p.r - high)).toBeLessThanOrEqual(high * 1e-6);
            expect(Math.abs(p.g)).toBeLessThanOrEqual(high * 1e-6);
            expect(Math.abs(p.b)).toBeLessThanOrEqual(high * 1e-6);
          }
        }
      }
    });

    test(`${name} applies the EXIF orientation`, () => {
      for (let orientation = 1; orientation <= 8; ++orientation) {
        const src = pattern(17, 12, { numChannels: 4 });
        src.exifData.imageIfd.orientation = orientation;
        const baked = Transform.bakeOrientation({ image: src });
        const expected = Transform.copyResize({
          image: baked,
          width: 5,
          height: 6,
          interpolation,
        });
        const dst = Transform.copyResize({
          image: src,
          width: 5,
          height: 6,
          interpolation,
        });
        expectClose(dst, expected, 0, `orientation ${orientation}`);
      }
    });

    test(`${name} copyResizeCropSquare is a resize and a crop`, () => {
      for (const [w, h] of [
        [40, 24],
        [24, 40],
      ]) {
        const src = pattern(w, h);
        const dst = Transform.copyResizeCropSquare({
          image: src,
          size: 8,
          interpolation,
        });
        const full = Transform.copyResize({
          image: src,
          width: Math.trunc((w * 8) / 24),
          height: Math.trunc((h * 8) / 24),
          interpolation,
        });
        const expected = Transform.copyCrop({
          image: full,
          rect: Rectangle.fromXYWH(
            Math.trunc((full.width - 8) / 2),
            Math.trunc((full.height - 8) / 2),
            8,
            8
          ),
        });
        expectClose(dst, expected, 1, `${w}x${h}`);
      }
    });
  }

  test('lanczos enlarges', () => {
    const src = new MemoryImage({ width: 4, height: 4 });
    src.clear(new ColorRgb8(10, 200, 90));
    const dst = Transform.copyResize({
      image: src,
      width: 11,
      height: 9,
      interpolation: Interpolation.lanczos,
    });
    expect([dst.width, dst.height]).toEqual([11, 9]);
    for (const p of dst) {
      expect([p.r, p.g, p.b]).toEqual([10, 200, 90]);
    }
  });
});
