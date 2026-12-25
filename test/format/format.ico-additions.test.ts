/** @format */

import { describe, expect, test } from 'vitest';
import {
  ColorRgb8,
  decodeIco,
  decodePng,
  encodeIcoImages,
  encodePng,
  MemoryImage,
} from '../../src';

function iconBytes(topDown: boolean): Uint8Array {
  const color = [
    [1, 2, 3, 4, 5, 6, 0, 0],
    [11, 12, 13, 14, 15, 16, 0, 0],
    [21, 22, 23, 24, 25, 26, 0, 0],
  ];
  const mask = [
    [0x80, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  const heightBuffer = new ArrayBuffer(4);
  new DataView(heightBuffer).setInt32(0, topDown ? -6 : 6, true);
  const heightBytes = Array.from(new Uint8Array(heightBuffer));
  const dib = [
    40,
    0,
    0,
    0,
    2,
    0,
    0,
    0,
    ...heightBytes,
    1,
    0,
    24,
    0,
    ...new Array<number>(24).fill(0),
  ];
  for (const row of topDown ? color : [...color].reverse()) dib.push(...row);
  for (const row of topDown ? mask : [...mask].reverse()) dib.push(...row);
  return new Uint8Array([
    0,
    0,
    1,
    0,
    1,
    0,
    2,
    3,
    0,
    0,
    1,
    0,
    24,
    0,
    dib.length,
    0,
    0,
    0,
    22,
    0,
    0,
    0,
    ...dib,
  ]);
}

describe('Format: ICO additions', () => {
  test('encodePng writes the largest size', () => {
    const sizes = [16, 48, 32].map((s) => {
      const image = new MemoryImage({ width: s, height: s });
      image.clear(new ColorRgb8(s, 0, 0));
      return image;
    });
    const icon = decodeIco({
      data: encodeIcoImages({ images: sizes }),
    })!;
    expect(icon.numFrames).toBe(3);
    const png = decodePng({ data: encodePng({ image: icon }) })!;
    expect([png.numFrames, png.width, png.getPixel(0, 0).r]).toEqual([
      1, 48, 48,
    ]);
    const animation = new MemoryImage({ width: 8, height: 8 });
    animation.addFrame(new MemoryImage({ width: 8, height: 8 }));
    expect(
      decodePng({ data: encodePng({ image: animation }) })!.numFrames
    ).toBe(2);
  });

  test('decode transparency mask', () => {
    for (const topDown of [false, true]) {
      const image = decodeIco({ data: iconBytes(topDown) })!;
      expect([image.width, image.height]).toEqual([2, 3]);
      const values: number[][] = [];
      for (const p of image) values.push([p.b, p.a]);
      expect(values).toEqual([
        [1, 0],
        [4, 255],
        [11, 255],
        [14, 255],
        [21, 255],
        [24, 255],
      ]);
    }
  });
});
