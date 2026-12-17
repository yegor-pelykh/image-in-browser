/** @format */

import { describe, expect, test } from 'vitest';
import {
  decodeJpg,
  decodePng,
  decodeTiff,
  encodeJpg,
  JpegChroma,
  LibError,
  MemoryImage,
  TiffCompression,
  TiffDecoder,
  TiffImage,
  TiffPhotometricType,
} from '../../src';
import { expectImagesClose } from '../_utils/test-helpers';
import { TestFolder } from '../_utils/test-folder';
import { TestSection } from '../_utils/test-section';
import { TestUtils } from '../_utils/test-utils';

/**
 * TIFF tag value specification for the test TIFF builder.
 */
type TiffTagSpec = {
  /** The tag number. */
  tag: number;
  /** The TIFF value type number. */
  type: number;
  /** The number of values. */
  count: number;
  /** The encoded value, or a function that encodes it from blob offsets. */
  value: Uint8Array | ((blobOffsets: number[]) => Uint8Array);
};

/**
 * Options for building a TIFF file with JPEG-compressed strips or tiles.
 */
type JpegTiffOptions = {
  /** Image width. */
  width: number;
  /** Image height. */
  height: number;
  /** TIFF photometric interpretation. */
  photometric: number;
  /** Samples per pixel. */
  samplesPerPixel: number;
  /** JPEG streams for the strips or tiles. */
  chunks: Uint8Array[];
  /** JPEGTables data, if the chunks omit their tables. */
  jpegTables?: Uint8Array;
  /** Number of rows per strip, for strip-based files. */
  rowsPerStrip?: number;
  /** Tile width, for tiled files. */
  tileWidth?: number;
  /** Tile height, for tiled files. */
  tileHeight?: number;
  /** Planar configuration tag value. */
  planarConfiguration?: number;
  /** Additional tags to include in the TIFF. */
  extraTags?: TiffTagSpec[];
};

/**
 * Returns the size of a TIFF value type used by the test builder.
 * @param {number} type - The TIFF value type number.
 * @returns {number} The size of one value in bytes.
 */
function tiffTypeSize(type: number): number {
  switch (type) {
    case 3:
      return 2;
    case 4:
      return 4;
    default:
      return 1;
  }
}

/**
 * Encodes little-endian unsigned 16-bit values.
 * @param {number[]} values - The values to encode.
 * @returns {Uint8Array} The encoded bytes.
 */
function uint16Bytes(values: number[]): Uint8Array {
  const bytes = new Uint8Array(values.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < values.length; ++i) {
    view.setUint16(i * 2, values[i], true);
  }
  return bytes;
}

/**
 * Encodes little-endian unsigned 32-bit values.
 * @param {number[]} values - The values to encode.
 * @returns {Uint8Array} The encoded bytes.
 */
function uint32Bytes(values: number[]): Uint8Array {
  const bytes = new Uint8Array(values.length * 4);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < values.length; ++i) {
    view.setUint32(i * 4, values[i], true);
  }
  return bytes;
}

/**
 * Concatenates byte arrays.
 * @param {Uint8Array[]} parts - The arrays to concatenate.
 * @returns {Uint8Array} The concatenated bytes.
 */
function concatBytes(parts: Uint8Array[]): Uint8Array {
  let length = 0;
  for (const part of parts) {
    length += part.length;
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

/**
 * Builds a little-endian TIFF with the given tags and data blobs.
 * @param {TiffTagSpec[]} tags - The IFD tags to write.
 * @param {Uint8Array[]} blobs - The strip or tile data blobs.
 * @returns {Uint8Array} The TIFF file bytes.
 */
function buildTiff(tags: TiffTagSpec[], blobs: Uint8Array[]): Uint8Array {
  const sorted = [...tags].sort((a, b) => a.tag - b.tag);
  const ifdOffset = 8;
  const extraOffset = ifdOffset + 2 + sorted.length * 12 + 4;

  let extraSize = 0;
  const placements = sorted.map((tag) => {
    const size = tiffTypeSize(tag.type) * tag.count;
    if (size <= 4) {
      return -1;
    }
    const offset = extraSize;
    extraSize += (size + 1) & ~1;
    return offset;
  });

  const blobOffsets: number[] = [];
  let cursor = extraOffset + extraSize;
  for (const blob of blobs) {
    blobOffsets.push(cursor);
    cursor += blob.length;
    if ((cursor & 1) !== 0) {
      cursor++;
    }
  }

  const out = new Uint8Array(cursor);
  const view = new DataView(out.buffer);
  out[0] = 0x49;
  out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);
  view.setUint16(ifdOffset, sorted.length, true);

  for (let i = 0; i < sorted.length; ++i) {
    const tag = sorted[i];
    const raw =
      typeof tag.value === 'function' ? tag.value(blobOffsets) : tag.value;
    if (raw.length !== tiffTypeSize(tag.type) * tag.count) {
      throw new Error(`Unexpected value size for TIFF tag ${tag.tag}`);
    }
    const entryOffset = ifdOffset + 2 + i * 12;
    view.setUint16(entryOffset, tag.tag, true);
    view.setUint16(entryOffset + 2, tag.type, true);
    view.setUint32(entryOffset + 4, tag.count, true);
    const extra = placements[i];
    if (extra < 0) {
      out.set(raw, entryOffset + 8);
    } else {
      view.setUint32(entryOffset + 8, extraOffset + extra, true);
      out.set(raw, extraOffset + extra);
    }
  }

  for (let i = 0; i < blobs.length; ++i) {
    out.set(blobs[i], blobOffsets[i]);
  }
  return out;
}

/**
 * Builds a TIFF file with Compression=7 (JPEG) from JPEG strip or tile streams.
 * @param {JpegTiffOptions} opt - The TIFF options.
 * @returns {Uint8Array} The TIFF file bytes.
 */
function buildJpegTiff(opt: JpegTiffOptions): Uint8Array {
  const tiled = opt.tileWidth !== undefined && opt.tileHeight !== undefined;
  const tags: TiffTagSpec[] = [
    { tag: 256, type: 4, count: 1, value: uint32Bytes([opt.width]) },
    { tag: 257, type: 4, count: 1, value: uint32Bytes([opt.height]) },
    {
      tag: 258,
      type: 3,
      count: opt.samplesPerPixel,
      value: uint16Bytes(Array.from({ length: opt.samplesPerPixel }, () => 8)),
    },
    { tag: 259, type: 3, count: 1, value: uint16Bytes([TiffCompression.jpeg]) },
    { tag: 262, type: 3, count: 1, value: uint16Bytes([opt.photometric]) },
    { tag: 277, type: 3, count: 1, value: uint16Bytes([opt.samplesPerPixel]) },
    {
      tag: 284,
      type: 3,
      count: 1,
      value: uint16Bytes([opt.planarConfiguration ?? 1]),
    },
    ...(opt.extraTags ?? []),
  ];

  if (tiled) {
    tags.push(
      {
        tag: 324,
        type: 4,
        count: opt.chunks.length,
        value: (offsets) => uint32Bytes(offsets),
      },
      {
        tag: 322,
        type: 4,
        count: 1,
        value: uint32Bytes([opt.tileWidth!]),
      },
      {
        tag: 323,
        type: 4,
        count: 1,
        value: uint32Bytes([opt.tileHeight!]),
      },
      {
        tag: 325,
        type: 4,
        count: opt.chunks.length,
        value: () => uint32Bytes(opt.chunks.map((chunk) => chunk.length)),
      }
    );
  } else {
    const rowsPerStrip = opt.rowsPerStrip ?? opt.height;
    tags.push(
      {
        tag: 273,
        type: 4,
        count: opt.chunks.length,
        value: (offsets) => uint32Bytes(offsets),
      },
      { tag: 278, type: 4, count: 1, value: uint32Bytes([rowsPerStrip]) },
      {
        tag: 279,
        type: 4,
        count: opt.chunks.length,
        value: () => uint32Bytes(opt.chunks.map((chunk) => chunk.length)),
      }
    );
  }

  if (opt.jpegTables !== undefined) {
    tags.push({
      tag: 0x015b,
      type: 7,
      count: opt.jpegTables.length,
      value: opt.jpegTables,
    });
  }

  return buildTiff(tags, opt.chunks);
}

/**
 * Splits a JPEG stream into a JPEGTables stream and a strip/tile body stream.
 * @param {Uint8Array} jpeg - The complete JPEG stream.
 * @returns {{ tables: Uint8Array; body: Uint8Array }} The split streams.
 */
function splitJpegTables(jpeg: Uint8Array): {
  tables: Uint8Array;
  body: Uint8Array;
} {
  const soi = Uint8Array.of(0xff, 0xd8);
  const eoi = Uint8Array.of(0xff, 0xd9);
  const tables: Uint8Array[] = [soi];
  const body: Uint8Array[] = [soi];

  let pos = 2;
  while (pos + 1 < jpeg.length) {
    let markerPos = pos + 1;
    while (jpeg[markerPos] === 0xff) {
      markerPos++;
    }
    const marker = jpeg[markerPos];
    if (marker === 0xda || marker === 0xd9) {
      body.push(jpeg.subarray(pos));
      break;
    }
    const length = (jpeg[markerPos + 1] << 8) | jpeg[markerPos + 2];
    const end = markerPos + 1 + length;
    const segment = jpeg.subarray(pos, end);
    if (marker === 0xdb || marker === 0xc4 || marker === 0xdd) {
      tables.push(segment);
    } else {
      body.push(segment);
    }
    pos = end;
  }

  tables.push(eoi);
  return { tables: concatBytes(tables), body: concatBytes(body) };
}

/**
 * Returns the index of the first marker segment in a JPEG stream.
 * @param {Uint8Array} jpeg - The JPEG stream.
 * @param {number} marker - The marker byte.
 * @returns {number} The index of the marker.
 */
function findMarker(jpeg: Uint8Array, marker: number): number {
  for (let i = 0; i + 1 < jpeg.length; ++i) {
    if (jpeg[i] === 0xff && jpeg[i + 1] === marker) {
      return i;
    }
  }
  throw new Error(`JPEG marker ${marker.toString(16)} not found`);
}

/**
 * Inserts an Adobe APP14 marker with the given color transform after SOI.
 * @param {Uint8Array} jpeg - The JPEG stream.
 * @param {number} transform - The Adobe transform code.
 * @returns {Uint8Array} The patched JPEG stream.
 */
function withAdobe(jpeg: Uint8Array, transform: number): Uint8Array {
  return concatBytes([
    jpeg.subarray(0, 2),
    Uint8Array.from([
      0xff,
      0xee,
      0,
      14,
      0x41,
      0x64,
      0x6f,
      0x62,
      0x65,
      0,
      100,
      0,
      0,
      0,
      0,
      transform,
    ]),
    jpeg.subarray(2),
  ]);
}

/**
 * Removes the JFIF APP0 marker that follows SOI.
 * @param {Uint8Array} jpeg - The JPEG stream.
 * @returns {Uint8Array} The JPEG stream without the JFIF marker.
 */
function withoutJfif(jpeg: Uint8Array): Uint8Array {
  expect(jpeg[2] === 0xff && jpeg[3] === 0xe0).toBe(true);
  const end = 4 + ((jpeg[4] << 8) | jpeg[5]);
  return concatBytes([jpeg.subarray(0, 2), jpeg.subarray(end)]);
}

/**
 * Sets the component identifiers of the frame and scan to 0, 1, 2, ...
 * @param {Uint8Array} jpeg - The JPEG stream.
 * @returns {Uint8Array} The patched JPEG stream.
 */
function withIndexComponentIds(jpeg: Uint8Array): Uint8Array {
  const out = Uint8Array.from(jpeg);
  const sof = findMarker(out, 0xc0);
  for (let k = 0; k < out[sof + 9]; ++k) {
    out[sof + 10 + 3 * k] = k;
  }
  const sos = findMarker(out, 0xda);
  for (let k = 0; k < out[sos + 4]; ++k) {
    out[sos + 5 + 2 * k] = k;
  }
  return out;
}

/**
 * Returns the strips of the first image of a TIFF, and its JPEGTables.
 * @param {Uint8Array} bytes - The TIFF bytes.
 * @returns {{ strips: Uint8Array[]; tables: Uint8Array | undefined; info: TiffImage }} The strips, tables and info.
 */
function tiffStrips(bytes: Uint8Array): {
  strips: Uint8Array[];
  tables: Uint8Array | undefined;
  info: TiffImage;
} {
  const info = new TiffDecoder().startDecode(bytes)!.images[0];
  const strips: Uint8Array[] = [];
  for (let i = 0; i < info.tileOffsets!.length; ++i) {
    const offset = info.tileOffsets![i];
    strips.push(bytes.subarray(offset, offset + info.tileByteCounts![i]));
  }
  return {
    strips,
    tables: info.tags.get(0x015b)?.read()?.toData(),
    info,
  };
}

/**
 * Creates a deterministic RGB test image.
 * @param {number} width - The image width.
 * @param {number} height - The image height.
 * @returns {MemoryImage} The test image.
 */
function testImage(width: number, height: number): MemoryImage {
  const image = new MemoryImage({ width, height });
  for (const p of image) {
    p.setRgb(
      Math.round((p.x * 255) / Math.max(1, width - 1)),
      Math.round((p.y * 255) / Math.max(1, height - 1)),
      (p.x * 7 + p.y * 13) & 0xff
    );
  }
  return image;
}

/**
 * Copies a rectangular region of an image into a new image.
 * @param {MemoryImage} source - The source image.
 * @param {number} x0 - The source x coordinate.
 * @param {number} y0 - The source y coordinate.
 * @param {number} width - The region width.
 * @param {number} height - The region height.
 * @returns {MemoryImage} The cropped image.
 */
function cropImage(
  source: MemoryImage,
  x0: number,
  y0: number,
  width: number,
  height: number
): MemoryImage {
  const result = new MemoryImage({ width, height });
  for (let y = 0; y < height; ++y) {
    for (let x = 0; x < width; ++x) {
      const p = source.getPixel(x0 + x, y0 + y);
      result.setPixelRgb(x, y, p.r, p.g, p.b);
    }
  }
  return result;
}

/**
 * Copies a rectangular region of a source image into a destination image.
 * @param {MemoryImage} source - The source image.
 * @param {MemoryImage} dest - The destination image.
 * @param {number} x0 - The destination x coordinate.
 * @param {number} y0 - The destination y coordinate.
 * @param {number} width - The region width.
 * @param {number} height - The region height.
 */
function copyRegion(
  source: MemoryImage,
  dest: MemoryImage,
  x0: number,
  y0: number,
  width: number,
  height: number
): void {
  for (let y = 0; y < height; ++y) {
    for (let x = 0; x < width; ++x) {
      const p = source.getPixel(x, y);
      dest.setPixelRgb(x0 + x, y0 + y, p.r, p.g, p.b);
    }
  }
}

/**
 * TIFF files with JPEG compression (=7).
 */
describe('Format: TIFF JPEG compression', () => {
  /**
   * Decodes JPEGTables RGB, grayscale, CMYK and planar TIFF fixtures.
   */
  test('fixtures', () => {
    const fixtures: {
      tif: string;
      png: string;
      photometric: TiffPhotometricType;
      planarConfiguration: number;
      numChannels: number;
    }[] = [
      {
        tif: 'jpeg_tables.tif',
        png: 'jpeg_tables.png',
        photometric: TiffPhotometricType.rgb,
        planarConfiguration: 1,
        numChannels: 3,
      },
      {
        tif: 'jpeg_tables_gray.tif',
        png: 'jpeg_tables_gray.png',
        photometric: TiffPhotometricType.blackIsZero,
        planarConfiguration: 1,
        numChannels: 1,
      },
      {
        tif: 'jpeg_tables_cmyk.tif',
        png: 'jpeg_tables_cmyk.png',
        photometric: TiffPhotometricType.cmyk,
        planarConfiguration: 1,
        numChannels: 3,
      },
      {
        tif: 'jpeg_planar_rgb.tif',
        png: 'jpeg_planar_rgb.png',
        photometric: TiffPhotometricType.rgb,
        planarConfiguration: 2,
        numChannels: 3,
      },
    ];

    for (const fixture of fixtures) {
      const bytes = TestUtils.readFromFile(
        TestFolder.input,
        TestSection.tiff,
        fixture.tif
      );
      const info = new TiffDecoder().startDecode(bytes);
      expect(info).toBeDefined();
      if (info === undefined) {
        continue;
      }
      const frame = info.images[0];
      expect(frame.compression).toBe(TiffCompression.jpeg);
      expect(frame.photometricType).toBe(fixture.photometric);
      expect(frame.planarConfiguration).toBe(fixture.planarConfiguration);

      const image = decodeTiff({ data: bytes });
      expect(image).toBeDefined();
      if (image === undefined) {
        continue;
      }
      expect(image.numChannels).toBe(fixture.numChannels);

      const ref = decodePng({
        data: TestUtils.readFromFile(
          TestFolder.input,
          TestSection.tiff,
          fixture.png
        ),
      });
      expect(ref).toBeDefined();
      if (ref === undefined) {
        continue;
      }
      expectImagesClose(ref, image, 2);
    }
  });

  /**
   * Decodes RGB strips whose JPEG tables are stored in the JPEGTables tag.
   */
  test('strips with JPEGTables', () => {
    const width = 61;
    const height = 47;
    const rowsPerStrip = 24;
    const source = testImage(width, height);
    const jpegs: Uint8Array[] = [];
    const expected = new MemoryImage({ width, height });

    for (let y0 = 0; y0 < height; y0 += rowsPerStrip) {
      const stripHeight = Math.min(rowsPerStrip, height - y0);
      const strip = cropImage(source, 0, y0, width, stripHeight);
      const jpeg = encodeJpg({
        image: strip,
        quality: 90,
        chroma: JpegChroma.yuv420,
        skipExif: true,
      });
      const decoded = decodeJpg({ data: jpeg });
      expect(decoded).toBeDefined();
      if (decoded === undefined) {
        continue;
      }
      copyRegion(decoded, expected, 0, y0, width, stripHeight);
      jpegs.push(jpeg);
    }

    const split = jpegs.map((jpeg) => splitJpegTables(jpeg));
    const tables = split[0].tables;

    for (const photometric of [
      TiffPhotometricType.rgb,
      TiffPhotometricType.yCbCr,
    ]) {
      for (const withTables of [true, false]) {
        const tiff = buildJpegTiff({
          width,
          height,
          photometric,
          samplesPerPixel: 3,
          rowsPerStrip,
          chunks: withTables ? split.map((s) => s.body) : jpegs,
          jpegTables: withTables ? tables : undefined,
        });
        const image = decodeTiff({ data: tiff });
        expect(image).toBeDefined();
        if (image === undefined) {
          continue;
        }
        expect(image.width).toBe(width);
        expect(image.height).toBe(height);
        expect(image.numChannels).toBe(3);
        expectImagesClose(expected, image, 0);
      }
    }
  });

  /**
   * Decodes a tiled RGB JPEG TIFF, clipping the edge tiles to the image.
   */
  test('tiled with JPEGTables', () => {
    const width = 37;
    const height = 29;
    const tileWidth = 16;
    const tileHeight = 16;
    const tilesX = Math.ceil(width / tileWidth);
    const tilesY = Math.ceil(height / tileHeight);
    const source = testImage(width, height);
    const jpegs: Uint8Array[] = [];
    const expected = new MemoryImage({ width, height });

    for (let tileY = 0; tileY < tilesY; ++tileY) {
      for (let tileX = 0; tileX < tilesX; ++tileX) {
        const x0 = tileX * tileWidth;
        const y0 = tileY * tileHeight;
        const tile = new MemoryImage({ width: tileWidth, height: tileHeight });
        for (let y = 0; y < tileHeight; ++y) {
          for (let x = 0; x < tileWidth; ++x) {
            if (x0 + x < width && y0 + y < height) {
              const p = source.getPixel(x0 + x, y0 + y);
              tile.setPixelRgb(x, y, p.r, p.g, p.b);
            }
          }
        }
        const jpeg = encodeJpg({
          image: tile,
          quality: 90,
          chroma: JpegChroma.yuv420,
          skipExif: true,
        });
        const decoded = decodeJpg({ data: jpeg });
        expect(decoded).toBeDefined();
        if (decoded !== undefined) {
          copyRegion(
            decoded,
            expected,
            x0,
            y0,
            Math.min(tileWidth, width - x0),
            Math.min(tileHeight, height - y0)
          );
        }
        jpegs.push(jpeg);
      }
    }

    const split = jpegs.map((jpeg) => splitJpegTables(jpeg));
    const tiff = buildJpegTiff({
      width,
      height,
      photometric: TiffPhotometricType.rgb,
      samplesPerPixel: 3,
      tileWidth,
      tileHeight,
      chunks: split.map((s) => s.body),
      jpegTables: split[0].tables,
    });

    const image = decodeTiff({ data: tiff });
    expect(image).toBeDefined();
    if (image === undefined) {
      return;
    }
    expect(image.width).toBe(width);
    expect(image.height).toBe(height);
    expect(image.numChannels).toBe(3);
    expectImagesClose(expected, image, 0);
  });

  /**
   * Decodes RGB photometric samples without a JFIF or Adobe marker as stored.
   */
  test('RGB photometric with unmarked samples', () => {
    const width = 24;
    const height = 16;
    const jpeg = encodeJpg({
      image: testImage(width, height),
      quality: 90,
      skipExif: true,
    });
    const unmarked = withoutJfif(jpeg);
    const raw = decodeJpg({ data: withAdobe(unmarked, 0) })!;
    const converted = decodeJpg({ data: jpeg })!;

    const decode = (strip: Uint8Array): MemoryImage | undefined =>
      decodeTiff({
        data: buildJpegTiff({
          width,
          height,
          photometric: TiffPhotometricType.rgb,
          samplesPerPixel: 3,
          chunks: [strip],
        }),
      });

    expectImagesClose(raw, decode(unmarked)!, 0);
    expectImagesClose(converted, decode(jpeg)!, 0);
    expectImagesClose(converted, decode(withAdobe(unmarked, 1))!, 0);
    expect(raw.getPixel(5, 5).equals(converted.getPixel(5, 5))).toBe(false);
  });

  /**
   * Decodes CMYK photometric samples as plain ink values regardless of JPEG
   * markers.
   */
  test('CMYK photometric ignores Adobe and component ids', () => {
    const bytes = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.tiff,
      'jpeg_tables_cmyk.tif'
    );
    const ref = decodePng({
      data: TestUtils.readFromFile(
        TestFolder.input,
        TestSection.tiff,
        'jpeg_tables_cmyk.png'
      ),
    })!;
    const tiff = tiffStrips(bytes);

    for (const patch of [
      (s: Uint8Array): Uint8Array => withAdobe(s, 0),
      withIndexComponentIds,
    ]) {
      const image = decodeTiff({
        data: buildJpegTiff({
          width: tiff.info.width,
          height: tiff.info.height,
          photometric: TiffPhotometricType.cmyk,
          samplesPerPixel: 4,
          rowsPerStrip: tiff.info.tileHeight,
          chunks: tiff.strips.map(patch),
          jpegTables: tiff.tables,
        }),
      });
      expect(image).toBeDefined();
      expectImagesClose(ref, image!, 2);
    }
  });

  /**
   * Refuses unmarked JPEGs with 4 components and ids 0 to 3 outside TIFF.
   */
  test('JPEG with unmarked 4 components is refused', () => {
    const bytes = TestUtils.readFromFile(
      TestFolder.input,
      TestSection.tiff,
      'jpeg_tables_cmyk.tif'
    );
    const tiff = tiffStrips(bytes);
    const tables = tiff.tables!;
    const strip = tiff.strips[0];
    const jpeg = withIndexComponentIds(
      concatBytes([
        strip.subarray(0, 2),
        tables.subarray(2, tables.length - 2),
        strip.subarray(2),
      ])
    );
    expect(() => decodeJpg({ data: jpeg })).toThrow(LibError);
  });

  /**
   * Decodes separate Y, Cb and Cr planes with subsampled chroma.
   */
  test('planar YCbCr', () => {
    const width = 37;
    const height = 29;
    const sub = 2;
    const cw = Math.trunc((width + sub - 1) / sub);
    const ch = Math.trunc((height + sub - 1) / sub);
    const source = testImage(width, height);
    const planeSizes = [
      [width, height],
      [cw, ch],
      [cw, ch],
    ];
    const planeJpegs: Uint8Array[] = [];
    const planes: MemoryImage[] = [];
    for (let plane = 0; plane < 3; ++plane) {
      const [pw, ph] = planeSizes[plane];
      const gray = new MemoryImage({ width: pw, height: ph });
      for (const p of gray) {
        const s = source.getPixel(
          Math.min(p.x * (plane > 0 ? sub : 1), width - 1),
          Math.min(p.y * (plane > 0 ? sub : 1), height - 1)
        );
        const v = plane === 0 ? s.r : plane === 1 ? s.g : s.b;
        p.setRgb(v, v, v);
      }
      const jpeg = encodeJpg({ image: gray, quality: 95, skipExif: true });
      planeJpegs.push(jpeg);
      planes.push(decodeJpg({ data: jpeg })!);
    }

    const expected = new MemoryImage({ width, height });
    for (const p of expected) {
      const l = planes[0].getPixel(p.x, p.y).r;
      const cb =
        planes[1].getPixel(Math.trunc(p.x / sub), Math.trunc(p.y / sub)).r -
        128;
      const cr =
        planes[2].getPixel(Math.trunc(p.x / sub), Math.trunc(p.y / sub)).r -
        128;
      p.setRgb(
        Math.min(255, Math.max(0, Math.round(l + 1.402 * cr))),
        Math.min(
          255,
          Math.max(0, Math.round(l - 0.344136 * cb - 0.714136 * cr))
        ),
        Math.min(255, Math.max(0, Math.round(l + 1.772 * cb)))
      );
    }

    const image = decodeTiff({
      data: buildJpegTiff({
        width,
        height,
        photometric: TiffPhotometricType.yCbCr,
        samplesPerPixel: 3,
        planarConfiguration: 2,
        chunks: planeJpegs,
        extraTags: [
          { tag: 530, type: 3, count: 2, value: uint16Bytes([sub, sub]) },
        ],
      }),
    });
    expect(image).toBeDefined();
    expectImagesClose(expected, image!);
  });

  /**
   * Gets JPEGTables segments from a stream without an EOI marker.
   */
  test('JPEGTables without EOI', () => {
    const width = 24;
    const height = 16;
    const jpeg = encodeJpg({
      image: testImage(width, height),
      quality: 90,
      skipExif: true,
    });
    const split = splitJpegTables(jpeg);
    const tables = split.tables.subarray(0, split.tables.length - 2);
    const image = decodeTiff({
      data: buildJpegTiff({
        width,
        height,
        photometric: TiffPhotometricType.rgb,
        samplesPerPixel: 3,
        chunks: [split.body],
        jpegTables: tables,
      }),
    });
    expect(image).toBeDefined();
    expectImagesClose(decodeJpg({ data: jpeg })!, image!, 0);
  });
});
