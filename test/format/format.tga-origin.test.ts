/** @format */

import { describe, expect, test } from 'vitest';
import { decodeTga } from '../../src';

describe('Format: TGA origin additions', () => {
  test('decodes all TGA image origins', () => {
    const colors = [
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [255, 255, 255],
    ];
    for (const imageType of [2, 10]) {
      for (const descriptor of [0, 16, 32, 48]) {
        const bytes: number[] = new Array<number>(18).fill(0);
        bytes[2] = imageType;
        bytes[12] = 2;
        bytes[14] = 2;
        bytes[16] = 24;
        bytes[17] = descriptor;
        if (imageType === 10) bytes.push(3);
        const ys = (descriptor & 32) === 0 ? [1, 0] : [0, 1];
        const xs = (descriptor & 16) === 0 ? [0, 1] : [1, 0];
        for (const y of ys) {
          for (const x of xs) {
            const color = colors[y * 2 + x];
            bytes.push(color[2], color[1], color[0]);
          }
        }
        const image = decodeTga({ data: new Uint8Array(bytes) })!;
        for (let y = 0; y < 2; ++y) {
          for (let x = 0; x < 2; ++x) {
            const pixel = image.getPixel(x, y);
            expect(
              [pixel.r, pixel.g, pixel.b],
              `type=${imageType} desc=${descriptor} x=${x} y=${y}`
            ).toEqual(colors[y * 2 + x]);
          }
        }
      }
    }
  });
});
