/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodeBmp,
  decodeImage,
  encodeBmp,
  Format,
  MemoryImage,
  PaletteUint8,
} from '../../src';

function bytesOf(values: number[]): Uint8Array {
  return Uint8Array.from(values);
}

function rleBmp({
  width,
  height,
  bitsPerPixel,
  compression,
  palette,
  data,
}: {
  width: number;
  height: number;
  bitsPerPixel: number;
  compression: number;
  palette: number[][];
  data: number[];
}): Uint8Array {
  const paletteBytes = palette.length * 4;
  const offset = 14 + 40 + paletteBytes;
  const fileSize = offset + data.length;
  const out: number[] = [];
  const u16 = (v: number): void => {
    out.push(v & 0xff, (v >> 8) & 0xff);
  };
  const u32 = (v: number): void => {
    out.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff);
  };
  out.push(0x42, 0x4d);
  u32(fileSize);
  u32(0);
  u32(offset);
  u32(40);
  u32(width);
  u32(height);
  u16(1);
  u16(bitsPerPixel);
  u32(compression);
  u32(data.length);
  u32(0);
  u32(0);
  u32(palette.length);
  u32(0);
  for (const c of palette) {
    out.push(c[2], c[1], c[0], 0);
  }
  out.push(...data);
  return bytesOf(out);
}

describe('Format: BMP additions', () => {
  test('decodes BI_RLE8 encoded and absolute runs', () => {
    const bmp = rleBmp({
      width: 4,
      height: 2,
      bitsPerPixel: 8,
      compression: 1,
      palette: [
        [0, 0, 0],
        [255, 0, 0],
        [0, 255, 0],
      ],
      data: [4, 1, 0, 0, 0, 3, 2, 1, 2, 0, 0, 1],
    });
    const image = decodeBmp({ data: bmp })!;
    expect(image.width).toBe(4);
    expect(image.height).toBe(2);
    for (let x = 0; x < 4; ++x) {
      expect([image.getPixel(x, 1).r, image.getPixel(x, 1).g]).toEqual([
        255, 0,
      ]);
    }
    expect([image.getPixel(0, 0).r, image.getPixel(0, 0).g]).toEqual([0, 255]);
    expect([image.getPixel(1, 0).r, image.getPixel(1, 0).g]).toEqual([255, 0]);
    expect([image.getPixel(2, 0).r, image.getPixel(2, 0).g]).toEqual([0, 255]);
  });

  test('decodes BI_RLE4 runs and a delta skip', () => {
    const bmp = rleBmp({
      width: 4,
      height: 2,
      bitsPerPixel: 4,
      compression: 2,
      palette: [
        [0, 0, 0],
        [0, 0, 255],
        [255, 255, 0],
      ],
      data: [4, 0x11, 0, 0, 0, 2, 1, 0, 2, 0x22, 0, 1],
    });
    const image = decodeBmp({ data: bmp })!;
    expect([image.getPixel(0, 1).b, image.getPixel(3, 1).b]).toEqual([
      255, 255,
    ]);
    expect([image.getPixel(0, 0).r, image.getPixel(0, 0).g]).toEqual([0, 0]);
    expect([image.getPixel(1, 0).r, image.getPixel(1, 0).g]).toEqual([
      255, 255,
    ]);
    expect([image.getPixel(2, 0).r, image.getPixel(2, 0).g]).toEqual([
      255, 255,
    ]);
  });

  test('8-bit grayscale keeps black and white', () => {
    const img = new MemoryImage({ width: 4, height: 2, numChannels: 1 });
    for (const p of img) {
      p.r = (p.x + p.y) % 2 === 0 ? 255 : 0;
    }
    const bmp = encodeBmp({ image: img });
    const back = decodeBmp({ data: bmp })!;
    for (const p of back) {
      const v = (p.x + p.y) % 2 === 0 ? 255 : 0;
      expect([p.r, p.g, p.b]).toEqual([v, v, v]);
    }
    const header = new DataView(bmp.buffer, bmp.byteOffset, bmp.byteLength);
    expect(header.getUint32(46, true)).toBe(256);
  });

  test('8-bit palette keeps the last of 256 colors', () => {
    const palette = new PaletteUint8(256, 3);
    for (let i = 0; i < 256; ++i) {
      palette.setRgb(i, i, 255 - i, 100);
    }
    const img = new MemoryImage({
      width: 256,
      height: 1,
      withPalette: true,
      palette,
    });
    for (const p of img) {
      p.index = p.x;
    }
    const back = decodeBmp({ data: encodeBmp({ image: img }) })!;
    for (const p of back) {
      expect([p.r, p.g, p.b]).toEqual([p.x, 255 - p.x, 100]);
    }
  });

  test('images under 8 bits per channel keep pixels', () => {
    for (const format of [Format.uint1, Format.uint2, Format.uint4]) {
      for (let numChannels = 1; numChannels <= 4; ++numChannels) {
        for (const withPalette of [false, true]) {
          if (withPalette && numChannels < 3) continue;
          const image = new MemoryImage({
            width: 9,
            height: 3,
            format,
            numChannels,
            withPalette,
          });
          const max = image.maxChannelValue;
          if (withPalette) {
            const palette = image.palette!;
            for (let i = 0; i < palette.numColors; ++i) {
              palette.setRgba(i, (i * 17) % 256, 255 - i, (i * 5) % 256, 255);
            }
          }
          let i = 0;
          for (const p of image) {
            if (withPalette) {
              p.index = i++ % (max + 1);
            } else {
              for (let c = 0; c < numChannels; ++c) {
                p.setChannel(c, i++ % (max + 1));
              }
            }
          }
          const decoded = decodeBmp({ data: encodeBmp({ image }) })!;
          const reason = `${Format[format]}, ${numChannels} channels, ${withPalette}`;
          for (const p of image) {
            const q = decoded.getPixel(p.x, p.y);
            const source = (c: number): number =>
              withPalette
                ? [p.r, p.g, p.b, p.a][c] / 255
                : p.toArray()[c] / max;
            // 1 and 2 channels are grayscale, and grayscale and alpha.
            const expected = [
              source(0),
              source(numChannels < 3 ? 0 : 1),
              source(numChannels < 3 ? 0 : 2),
              ...(numChannels === 2 ? [source(1)] : []),
              ...(numChannels === 4 ? [source(3)] : []),
              ...(numChannels % 2 === 1 ? [1.0] : []),
            ];
            const actual = [q.r, q.g, q.b, q.a];
            for (let c = 0; c < 4; ++c) {
              // A decoded grayscale image only has the one channel.
              const v =
                decoded.numChannels === 1 && c > 0 && c < 3
                  ? actual[0]
                  : actual[c];
              const value =
                decoded.numChannels === 1 && c === 3
                  ? 1.0
                  : v / q.maxChannelValue;
              expect(Math.abs(value - expected[c]), reason).toBeLessThanOrEqual(
                0.01
              );
            }
          }
        }
      }
    }
  });

  test('2 bit images and 4 bit grayscale are written with 4 bits', () => {
    for (const [format, numChannels, withPalette] of [
      [Format.uint2, 1, false],
      [Format.uint2, 3, true],
      [Format.uint4, 1, false],
    ] as const) {
      const image = new MemoryImage({
        width: 5,
        height: 3,
        format,
        numChannels,
        withPalette,
      });
      const numValues = format === Format.uint2 ? 4 : 16;
      for (let i = 0; withPalette && i < numValues; ++i) {
        image.palette!.setRgb(i, 200 - i * 50, i * 10, i * 60);
      }
      for (const p of image) {
        p.index = (p.x + p.y * 5) % numValues;
      }
      const bytes = encodeBmp({ image });
      expect(bytes[28]).toBe(4);
      const decoded = decodeBmp({ data: bytes })!;
      expect(decoded.format).toBe(Format.uint4);
      for (const p of image) {
        const q = decoded.getPixel(p.x, p.y);
        const v = Math.round(p.rNormalized * 255);
        expect(
          [q.r, q.g, q.b],
          `${Format[format]} ${numChannels} ${withPalette}`
        ).toEqual(numChannels === 1 ? [v, v, v] : [p.r, p.g, p.b]);
      }
    }
  });

  test('a palette of grays keeps its grays', () => {
    for (const format of [
      Format.uint1,
      Format.uint2,
      Format.uint4,
      Format.uint8,
    ]) {
      const image = new MemoryImage({
        width: 2,
        height: 1,
        format,
        numChannels: 1,
        withPalette: true,
      });
      image.palette!.setRgb(0, 201, 0, 0);
      image.palette!.setRgb(1, 77, 0, 0);
      image.setPixelIndex(1, 0, 1);
      const decoded = decodeBmp({ data: encodeBmp({ image }) })!;
      for (const [x, v] of [
        [0, 201],
        [1, 77],
      ]) {
        const p = decoded.getPixel(x, 0);
        expect([p.r, p.g, p.b], Format[format]).toEqual([v, v, v]);
      }
    }
  });
});
