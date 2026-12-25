/** @format */

import { describe, expect, test } from 'vitest';
import { ColorRgb8, Format, MemoryImage, Transform } from '../../src';
import { TestSection } from '../_utils/test-section';
import { decodeTestImage } from '../_utils/transform-test-helpers';
import { solidImage } from '../_utils/test-helpers';

describe('Transform copyCropSquircle', () => {
  test('copyCropSquircle', () => {
    const image = decodeTestImage(TestSection.png, 'buck_24.png').convert({
      numChannels: 4,
    });
    const result = Transform.copyCropSquircle({ image });
    expect([result.width, result.height]).toEqual([186, 186]);
    expect(result.getPixel(0, 0).a).toBe(0);
    for (let y = 60; y < 120; ++y) {
      for (let x = 60; x < 120; ++x) {
        expect(result.getPixel(x, y).equals(image.getPixel(x + 57, y))).toBe(
          true
        );
      }
    }
  });

  for (const size of [1, 7, 64, 101]) {
    for (const exponent of [2, 5]) {
      test(`copyCropSquircle size ${size} exponent ${exponent}`, () => {
        const image = solidImage(size, size, new ColorRgb8(10, 200, 90), 4);
        const result = Transform.copyCropSquircle({ image, exponent });
        let area = 0.0;
        for (const p of result) {
          area += p.aNormalized;
          const q = result.getPixel(size - 1 - p.x, p.y);
          expect(p.a).toBe(q.a);
          expect(p.a).toBe(result.getPixel(p.y, p.x).a);
          if (p.a > 0) {
            expect([p.r, p.g, p.b]).toEqual([10, 200, 90]);
          }
        }
        const expected = exponent === 2 ? Math.PI / 4 : 0.9501;
        expect(area / (size * size)).toBeGreaterThan(
          expected - (0.04 / size + 0.002)
        );
        expect(area / (size * size)).toBeLessThan(
          expected + (0.04 / size + 0.002)
        );
      });
    }
  }

  test('copyCropSquircle without antialias has hard edges', () => {
    const image = solidImage(40, 40, new ColorRgb8(10, 200, 90), 4);
    const result = Transform.copyCropSquircle({
      image,
      antialias: false,
    });
    const alphas = new Set<number>();
    for (const p of result) alphas.add(p.a);
    expect(alphas).toEqual(new Set([0, 255]));
  });

  test('copyCropSquircle size and center', () => {
    const image = new MemoryImage({ width: 60, height: 40, numChannels: 4 });
    for (const p of image) {
      p.setRgba(p.x, p.y, 0, 255);
    }
    const result = Transform.copyCropSquircle({
      image,
      size: 20,
      centerX: 45,
      centerY: 5,
    });
    expect([result.width, result.height]).toEqual([20, 20]);
    const p = result.getPixel(10, 10);
    expect([p.r, p.g]).toEqual([45, 5]);
    expect(result.getPixel(10, 4).a).toBe(0);
    expect(result.getPixel(10, 5).a).toBe(255);
  });

  test('copyCropSquircle converts a palette', () => {
    const image = new MemoryImage({ width: 16, height: 16, withPalette: true });
    image.palette!.setRgb(0, 10, 200, 90);
    const result = Transform.copyCropSquircle({ image });
    expect(result.hasPalette).toBe(false);
    expect(result.getPixel(0, 0).a).toBe(0);
    expect(result.getPixel(8, 8).toArray()).toEqual([10, 200, 90, 255]);
  });

  test('copyCropSquircle rejects invalid arguments', () => {
    const image = new MemoryImage({ width: 8, height: 8 });
    expect(() => Transform.copyCropSquircle({ image, size: 0 })).toThrow();
    expect(() => Transform.copyCropSquircle({ image, exponent: 0 })).toThrow();
  });

  test('copyCropSquircle keeps animation', () => {
    const image = new MemoryImage({ width: 32, height: 32, numChannels: 4 });
    image.addFrame(new MemoryImage({ width: 32, height: 32, numChannels: 4 }));
    const result = Transform.copyCropSquircle({ image, size: 16 });
    expect(result.numFrames).toBe(2);
    expect(result.frames[1].width).toBe(16);
    expect(result.frames[1].height).toBe(16);
  });
});
