/** @format */

import { describe, expect, test } from 'vitest';
import {
  BlendMode,
  ColorRgb8,
  ColorRgba8,
  Draw,
  Format,
  Line,
  MemoryImage,
  Rectangle,
} from '../../src';
import { ImageTestUtils } from '../_utils/image-test-utils';

function row(image: MemoryImage, y = 0): number[] {
  const values: number[] = [];
  for (let x = 0; x < image.width; ++x) {
    values.push(image.getPixel(x, y).r);
  }
  return values;
}

describe('Draw gradient', () => {
  const black = new ColorRgb8(0, 0, 0);
  const white = new ColorRgb8(255, 255, 255);
  const red = new ColorRgb8(255, 0, 0);

  test('linear horizontal with clamped ends', () => {
    const image = new MemoryImage({ width: 7, height: 2 });
    const result = Draw.fillLinearGradient({
      image,
      x1: 1,
      y1: 0,
      x2: 5,
      y2: 0,
      colors: [black, white],
    });
    expect(result).toBe(image);
    expect(row(image)).toEqual([0, 0, 64, 128, 191, 255, 255]);
    expect(row(image, 1)).toEqual(row(image));
  });

  test('linear diagonal and stops', () => {
    const image = new MemoryImage({ width: 3, height: 3 });
    Draw.fillLinearGradient({
      image,
      x1: 0,
      y1: 0,
      x2: 2,
      y2: 2,
      colors: [black, white],
    });
    expect(row(image)).toEqual([0, 64, 128]);
    expect(row(image, 1)).toEqual([64, 128, 191]);
    expect(row(image, 2)).toEqual([128, 191, 255]);

    const stopsImage = new MemoryImage({ width: 5, height: 1 });
    Draw.fillLinearGradient({
      image: stopsImage,
      x1: 0,
      y1: 0,
      x2: 4,
      y2: 0,
      colors: [black, white, black],
      stops: [0, 0.25, 0.75],
    });
    expect(row(stopsImage)).toEqual([0, 255, 128, 0, 0]);

    Draw.fillLinearGradient({
      image: stopsImage,
      x1: 0,
      y1: 0,
      x2: 4,
      y2: 0,
      colors: [black, black, white, white],
      stops: [0, 0.5, 0.5, 1],
    });
    expect(row(stopsImage)).toEqual([0, 0, 255, 255, 255]);
  });

  test('gradient colors scale to image format', () => {
    const u16 = new MemoryImage({ width: 2, height: 1, format: Format.uint16 });
    Draw.fillLinearGradient({
      image: u16,
      x1: 0,
      y1: 0,
      x2: 1,
      y2: 0,
      colors: [black, white],
    });
    expect(row(u16)).toEqual([0, 65535]);
    const f32 = new MemoryImage({
      width: 3,
      height: 1,
      format: Format.float32,
    });
    Draw.fillLinearGradient({
      image: f32,
      x1: 0,
      y1: 0,
      x2: 2,
      y2: 0,
      colors: [black, white],
    });
    expect(row(f32)).toEqual([0, 0.5, 1]);
  });

  test('gradient alpha and mask', () => {
    for (const nc of [2, 4]) {
      const image = new MemoryImage({ width: 3, height: 1, numChannels: nc });
      Draw.fillLinearGradient({
        image,
        x1: 0,
        y1: 0,
        x2: 2,
        y2: 0,
        colors: [new ColorRgba8(255, 255, 255, 0), white],
      });
      const alphas: number[] = [];
      for (const p of image) alphas.push(p.a);
      expect(alphas).toEqual([0, 128, 255]);
      expect(row(image)).toEqual([255, 255, 255]);
    }

    const image = new MemoryImage({ width: 3, height: 1 });
    const mask = new MemoryImage({ width: 3, height: 1 });
    mask.setPixelRgb(1, 0, 128, 128, 128);
    mask.setPixelRgb(2, 0, 255, 255, 255);
    Draw.fillLinearGradient({
      image,
      x1: 0,
      y1: 0,
      x2: 2,
      y2: 0,
      colors: [red],
      mask,
    });
    expect(row(image)).toEqual([0, 128, 255]);

    const single = new MemoryImage({ width: 2, height: 1 });
    Draw.fillLinearGradient({
      image: single,
      x1: 1,
      y1: 0,
      x2: 1,
      y2: 0,
      colors: [black, white],
    });
    expect(row(single)).toEqual([255, 255]);

    expect(() =>
      Draw.fillLinearGradient({
        image: new MemoryImage({ width: 2, height: 1 }),
        x1: 0,
        y1: 0,
        x2: 1,
        y2: 0,
        colors: [],
      })
    ).toThrow();
    expect(() =>
      Draw.fillLinearGradient({
        image: new MemoryImage({ width: 2, height: 1 }),
        x1: 0,
        y1: 0,
        x2: 1,
        y2: 0,
        colors: [black, white],
        stops: [0],
      })
    ).toThrow();
    expect(() =>
      Draw.fillLinearGradient({
        image: new MemoryImage({ width: 2, height: 1 }),
        x1: 0,
        y1: 0,
        x2: 1,
        y2: 0,
        colors: [black, white],
        stops: [1, 0],
      })
    ).toThrow();
    expect(() =>
      Draw.fillLinearGradient({
        image: new MemoryImage({
          width: 2,
          height: 1,
          withPalette: true,
        }),
        x1: 0,
        y1: 0,
        x2: 1,
        y2: 0,
        colors: [black],
      })
    ).toThrow();
  });

  test('radial gradient', () => {
    const image = new MemoryImage({ width: 7, height: 7 });
    Draw.fillRadialGradient({
      image,
      x: 3,
      y: 3,
      radius: 2,
      colors: [white, black],
    });
    expect(row(image, 3)).toEqual([0, 0, 128, 255, 128, 0, 0]);
    expect(image.getPixel(0, 0).r).toBe(0);

    const target = new MemoryImage({ width: 5, height: 1 });
    const mask = new MemoryImage({ width: 5, height: 1 });
    Draw.fillRadialGradient({
      image: mask,
      x: 2,
      y: 0,
      radius: 2,
      colors: [white, black],
    });
    Draw.fill({ image: target, color: red, mask });
    expect(row(target)).toEqual([0, 128, 255, 128, 0]);
  });

  test('drawLine and fillRect additions', () => {
    const masked = new MemoryImage({ width: 10, height: 10 });
    Draw.drawLine({
      image: masked,
      line: new Line(0, 1, 9, 6),
      color: new ColorRgb8(255, 255, 255),
      antialias: true,
      mask: new MemoryImage({ width: 10, height: 10 }),
    });
    let maskedRed = 0;
    for (const p of masked) if (p.r !== 0) maskedRed++;
    expect(maskedRed).toBe(0);

    const blended = new MemoryImage({ width: 10, height: 10 });
    blended.clear(new ColorRgb8(100, 100, 100));
    Draw.drawLine({
      image: blended,
      line: new Line(2, 0, 6, 9),
      color: new ColorRgb8(0, 0, 0),
      antialias: true,
      thickness: 3,
      blend: BlendMode.addition,
    });
    let blendedMin = 255;
    for (const p of blended) blendedMin = Math.min(blendedMin, p.r);
    expect(blendedMin).toBeGreaterThanOrEqual(99);

    for (const offset of [-1, 8]) {
      for (const horizontal of [true, false]) {
        const image = new MemoryImage({ width: 8, height: 8 });
        Draw.drawLine({
          image,
          line: new Line(
            horizontal ? 0 : offset,
            horizontal ? offset : 0,
            horizontal ? 7 : offset,
            horizontal ? offset : 7
          ),
          color: new ColorRgb8(255, 0, 0),
          thickness: 3,
        });
        let count = 0;
        for (const p of image) if (p.r === 255) count++;
        expect(count).toBe(8);
      }
    }

    for (const radius of [0, 3]) {
      const image = new MemoryImage({ width: 10, height: 10 });
      const color = new ColorRgb8(255, 0, 0);
      Draw.fillRect({
        image,
        rect: new Rectangle(20, 2, 30, 8),
        color,
        radius,
      });
      Draw.fillRect({
        image,
        rect: new Rectangle(2, -30, 8, -20),
        color,
        radius,
      });
      let nonZero = 0;
      for (const p of image) if (p.r !== 0) nonZero++;
      expect(nonZero).toBe(0);
    }

    const color = new ColorRgb8(255, 0, 0);
    const whole = new MemoryImage({ width: 30, height: 30 });
    Draw.fillRect({
      image: whole,
      rect: new Rectangle(0, 0, 19, 19),
      color,
      radius: 6,
    });
    const part = new MemoryImage({ width: 20, height: 20 });
    Draw.fillRect({
      image: part,
      rect: new Rectangle(-10, -10, 9, 9),
      color,
      radius: 6,
    });
    ImageTestUtils.testImageEquals(
      Draw.compositeImage({
        dst: new MemoryImage({ width: 10, height: 10 }),
        src: part,
        srcX: 0,
        srcY: 0,
        srcW: 10,
        srcH: 10,
      }),
      Draw.compositeImage({
        dst: new MemoryImage({ width: 10, height: 10 }),
        src: whole,
        srcX: 10,
        srcY: 10,
        srcW: 10,
        srcH: 10,
      })
    );
  });
});
