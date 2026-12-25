/** @format */

import { describe, expect, test } from 'vitest';
import {
  ColorRgb8,
  Draw,
  Filter,
  Format,
  Interpolation,
  MemoryImage,
  Rectangle,
  Transform,
} from '../../src';
import { ImageTestUtils } from '../_utils/image-test-utils';

const interpolations = [
  Interpolation.nearest,
  Interpolation.linear,
  Interpolation.cubic,
  Interpolation.average,
  Interpolation.lanczos,
];

function icon(sizes: [number, number][]): MemoryImage {
  let image: MemoryImage | undefined = undefined;
  for (let i = 0; i < sizes.length; ++i) {
    const [w, h] = sizes[i];
    const frame = new MemoryImage({ width: w, height: h });
    frame.clear(new ColorRgb8(50 + i * 50, 0, 0));
    if (image === undefined) {
      image = frame;
    } else {
      image.addFrame(frame);
    }
  }
  return image!;
}

function sizesOf(image: MemoryImage): [number, number][] {
  return image.frames.map((f) => [f.width, f.height]);
}

describe('Transform resize updates', () => {
  describe('frames of different sizes', () => {
    for (const interpolation of interpolations) {
      for (const [name, fn] of [
        [
          'copyResize',
          (image: MemoryImage) =>
            Transform.copyResize({ image, width: 192, interpolation }),
        ],
        [
          'resize',
          (image: MemoryImage) =>
            Transform.resize({ image, width: 192, interpolation }),
        ],
      ] as const) {
        test(`${name} ${Interpolation[interpolation]}`, () => {
          const src = icon([
            [48, 48],
            [16, 16],
            [96, 48],
            [32, 32],
          ]);
          const out = fn(src);
          expect(sizesOf(out)).toEqual([
            [96, 96],
            [32, 32],
            [192, 96],
            [64, 64],
          ]);
          out.frames.forEach((frame, i) => {
            expect(frame.frameIndex).toBe(i);
            for (const p of frame) {
              expect(p.r, `${i} ${p.x},${p.y}`).toBe(50 + i * 50);
            }
          });
          expect(sizesOf(src)).toEqual([
            [48, 48],
            [16, 16],
            [96, 48],
            [32, 32],
          ]);
        });
      }
    }

    test('proportionalResize false', () => {
      const out = Transform.copyResize({
        image: icon([
          [48, 48],
          [16, 16],
        ]),
        width: 32,
        proportionalResize: false,
      });
      expect(sizesOf(out)).toEqual([
        [32, 32],
        [32, 32],
      ]);
    });

    test('frames keep at least one pixel', () => {
      const out = Transform.copyResize({
        image: icon([
          [256, 256],
          [16, 16],
        ]),
        width: 4,
      });
      expect(sizesOf(out)).toEqual([
        [4, 4],
        [1, 1],
      ]);
    });

    test('maintainAspect', () => {
      const out = Transform.copyResize({
        image: icon([
          [16, 16],
          [32, 32],
        ]),
        width: 64,
        height: 32,
        maintainAspect: true,
      });
      expect(sizesOf(out)).toEqual([
        [32, 16],
        [64, 32],
      ]);
      expect(out.frames[1].getPixel(0, 0).r).toBe(0);
      expect(out.frames[1].getPixel(32, 16).r).toBe(100);
    });
  });

  test('rounded square crop preserves palette colors and alpha', () => {
    const source = new MemoryImage({
      width: 12,
      height: 8,
      numChannels: 4,
      withPalette: true,
    });
    source.palette!.setRgba(1, 42, 100, 200, 180);
    for (const pixel of source) {
      pixel.index = 1;
    }
    const cropped = Transform.copyResizeCropSquare({
      image: source,
      size: 16,
      radius: 8,
    });
    const center = cropped.getPixel(8, 8);
    expect([center.r, center.g, center.b, center.a]).toEqual([
      42, 100, 200, 180,
    ]);
    expect(cropped.getPixel(0, 0).a).toBe(0);
    expect(source.hasPalette).toBe(true);
  });

  test('copyResizeCropSquare of frames with different sizes', () => {
    const frame = (width: number, height: number): MemoryImage => {
      const image = new MemoryImage({ width, height, numChannels: 4 });
      const size = Math.min(width, height);
      const x0 = Math.trunc((width - size) / 2);
      const y0 = Math.trunc((height - size) / 2);
      for (const p of image) {
        const inside =
          p.x >= x0 && p.x < x0 + size && p.y >= y0 && p.y < y0 + size;
        p.setRgba(inside ? 0 : 255, inside ? 255 : 0, 0, 255);
      }
      Draw.fillRect({
        image,
        rect: new Rectangle(
          x0 + Math.trunc(size / 2),
          y0 + Math.trunc(size / 2),
          x0 + size - 1,
          y0 + size - 1
        ),
        color: new ColorRgb8(0, 0, 255),
      });
      return image;
    };

    const sizes: [number, number][] = [
      [16, 16],
      [48, 48],
      [32, 16],
      [16, 64],
      [8, 8],
    ];
    for (const order of [sizes, [...sizes].reverse()]) {
      for (const interpolation of interpolations) {
        for (const radius of [0, 4]) {
          const frames = order.map(([w, h]) => frame(w, h));
          const src = MemoryImage.from(frames[0], true);
          frames.slice(1).forEach((f) => src.addFrame(f));
          const crop = (image: MemoryImage): MemoryImage =>
            Transform.copyResizeCropSquare({
              image,
              size: 24,
              interpolation,
              radius,
            });
          const result = crop(src);
          expect(result.numFrames).toBe(frames.length);
          for (let i = 0; i < frames.length; ++i) {
            const reason = `${Interpolation[interpolation]} radius ${radius} frame ${i}`;
            ImageTestUtils.testImageEquals(result.frames[i], crop(frames[i]));
            expect(result.frames[i].width, reason).toBe(24);
            expect(
              Math.abs(result.frames[i].getPixel(6, 6).g - 255),
              reason
            ).toBeLessThanOrEqual(8);
            expect(
              Math.abs(result.frames[i].getPixel(18, 18).b - 255),
              reason
            ).toBeLessThanOrEqual(8);
          }
        }
      }
    }
  });

  test('new filters preserve animation frames', () => {
    const source = new MemoryImage({ width: 16, height: 16, numChannels: 4 });
    source.clear(new ColorRgb8(20, 100, 200));
    source.frameDuration = 30;
    const second = new MemoryImage({
      width: 16,
      height: 16,
      numChannels: 4,
    });
    second.clear(new ColorRgb8(200, 100, 20));
    second.frameDuration = 50;
    source.addFrame(second);

    const squircle = Transform.copyCropSquircle({ image: source, size: 8 });
    expect(squircle.numFrames).toBe(2);
    expect(squircle.frames.map((f) => f.frameDuration)).toEqual([30, 50]);

    const barrel = Filter.barrelDistortion({
      image: source.clone(),
      k1: 0.2,
    });
    expect(barrel.numFrames).toBe(2);
    expect(barrel.frames.map((f) => f.frameDuration)).toEqual([30, 50]);
  });
});
