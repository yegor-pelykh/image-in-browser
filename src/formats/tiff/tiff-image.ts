/** @format */

import { inflate } from '../../common/inflate.js';
import { ColorUtils } from '../../color/color-utils.js';
import { Format } from '../../color/format.js';
import { ArrayUtils } from '../../common/array-utils.js';
import { BitUtils } from '../../common/bit-utils.js';
import { Float16 } from '../../common/float16.js';
import { InputBuffer } from '../../common/input-buffer.js';
import { MathUtils } from '../../common/math-utils.js';
import { OutputBuffer } from '../../common/output-buffer.js';
import { LibError } from '../../error/lib-error.js';
import { ExifTagNameToID } from '../../exif/exif-tag.js';
import { IfdValueType, IfdValueTypeSize } from '../../exif/ifd-value-type.js';
import { MemoryImage } from '../../image/image.js';
import type { Pixel } from '../../image/pixel.js';
import { guardDecode } from '../guard-decode.js';
import { JpegColorMode } from '../jpeg/jpeg-color-mode.js';
import { JpegData } from '../jpeg/jpeg-data.js';
import { JpegDecoder } from '../jpeg-decoder.js';
import { TiffCompression } from './tiff-compression.js';
import { TiffEntry } from './tiff-entry.js';
import { TiffFaxDecoder } from './tiff-fax-decoder.js';
import { TiffFormat } from './tiff-format.js';
import { TiffImageType } from './tiff-image-type.js';
import { LzwDecoder } from './tiff-lzw-decoder.js';
import {
  TiffPhotometricType,
  TiffPhotometricTypeLength,
} from './tiff-photometric-type.js';
import { YCbCrToRgb } from './tiff-ycbcr-to-rgb.js';

/**
 * Represents a TIFF image and provides methods to decode it.
 */
export class TiffImage {
  /**
   * TIFF tag number for JPEGTables.
   */
  private static readonly jpegTablesTag = 0x015b;

  /**
   * Map of TIFF tags to their corresponding entries.
   */
  private readonly _tags: Map<number, TiffEntry> = new Map<number, TiffEntry>();

  /**
   * Gets the TIFF tags.
   */
  public get tags(): Map<number, TiffEntry> {
    return this._tags;
  }

  /**
   * Width of the image.
   */
  private readonly _width: number = 0;

  /**
   * Gets the width of the image.
   */
  public get width(): number {
    return this._width;
  }

  /**
   * Height of the image.
   */
  private readonly _height: number = 0;

  /**
   * Gets the height of the image.
   */
  public get height(): number {
    return this._height;
  }

  /**
   * Photometric type of the image.
   */
  private _photometricType: TiffPhotometricType = TiffPhotometricType.unknown;

  /**
   * Gets the photometric type of the image.
   */
  public get photometricType(): TiffPhotometricType {
    return this._photometricType;
  }

  /**
   * Compression type of the image.
   */
  private _compression: TiffCompression = TiffCompression.none;

  /**
   * Gets the compression type of the image.
   */
  public get compression(): TiffCompression {
    return this._compression;
  }

  /**
   * Bits per sample in the image.
   */
  private _bitsPerSample = 1;

  /**
   * Gets the bits per sample in the image.
   */
  public get bitsPerSample(): number {
    return this._bitsPerSample;
  }

  /**
   * Samples per pixel in the image.
   */
  private _samplesPerPixel = 1;

  /**
   * Gets the samples per pixel in the image.
   */
  public get samplesPerPixel(): number {
    return this._samplesPerPixel;
  }

  /**
   * Channels per pixel in the image.
   */
  private _channelsPerPixel = 1;

  /**
   * Gets the channels per pixel in the image.
   */
  public get channelsPerPixel(): number {
    return this._channelsPerPixel;
  }

  /**
   * Sample format of the image.
   */
  private _sampleFormat: TiffFormat = TiffFormat.uint;

  /**
   * Gets the sample format of the image.
   */
  public get sampleFormat(): TiffFormat {
    return this._sampleFormat;
  }

  /**
   * Type of the image.
   */
  private _imageType: TiffImageType = TiffImageType.invalid;

  /**
   * Gets the type of the image.
   */
  public get imageType(): TiffImageType {
    return this._imageType;
  }

  /**
   * Indicates if white is zero in the image.
   */
  private _isWhiteZero = false;

  /**
   * Gets whether white is zero in the image.
   */
  public get isWhiteZero(): boolean {
    return this._isWhiteZero;
  }

  /**
   * Predictor value for the image.
   */
  private _predictor = 1;

  /**
   * Gets the predictor value for the image.
   */
  public get predictor(): number {
    return this._predictor;
  }

  /**
   * Horizontal chroma subsampling value.
   */
  private _chromaSubH = 0;

  /**
   * Gets the horizontal chroma subsampling value.
   */
  public get chromaSubH(): number {
    return this._chromaSubH;
  }

  /**
   * Vertical chroma subsampling value.
   */
  private _chromaSubV = 0;

  /**
   * Gets the vertical chroma subsampling value.
   */
  public get chromaSubV(): number {
    return this._chromaSubV;
  }

  /**
   * YCbCr to RGB conversion: ReferenceBlackWhite and luma coefficients.
   */
  private readonly yCbCrRef: number[] = [0, 255, 128, 255, 128, 255];

  /**
   * Luma coefficients used to convert YCbCr to RGB.
   */
  private readonly yCbCrLuma: number[] = [0.299, 0.587, 0.114];

  /**
   * Parsed JPEG table segments from the JPEGTables tag, without SOI/EOI.
   */
  private _jpegTableData: Uint8Array | undefined = undefined;

  /**
   * Indicates if the JPEGTables tag has been read.
   */
  private _jpegTablesRead = false;

  /**
   * Planar configuration: 1 for contig, 2 for separate planes.
   */
  private _planarConfiguration = 1;

  /**
   * Gets the planar configuration.
   */
  public get planarConfiguration(): number {
    return this._planarConfiguration;
  }

  /**
   * Indicates if the image is tiled.
   */
  private _tiled = false;

  /**
   * Gets whether the image is tiled.
   */
  public get tiled(): boolean {
    return this._tiled;
  }

  /**
   * Width of the tiles in the image.
   */
  private _tileWidth = 0;

  /**
   * Gets the width of the tiles in the image.
   */
  public get tileWidth(): number {
    return this._tileWidth;
  }

  /**
   * Height of the tiles in the image.
   */
  private _tileHeight = 0;

  /**
   * Gets the height of the tiles in the image.
   */
  public get tileHeight(): number {
    return this._tileHeight;
  }

  /**
   * Offsets of the tiles in the image.
   */
  private _tileOffsets: number[] | undefined;

  /**
   * Gets the offsets of the tiles in the image.
   */
  public get tileOffsets(): number[] | undefined {
    return this._tileOffsets;
  }

  /**
   * Byte counts of the tiles in the image.
   */
  private _tileByteCounts: number[] | undefined;

  /**
   * Gets the byte counts of the tiles in the image.
   */
  public get tileByteCounts(): number[] | undefined {
    return this._tileByteCounts;
  }

  /**
   * Number of tiles in the horizontal direction.
   */
  private _tilesX = 0;

  /**
   * Gets the number of tiles in the horizontal direction.
   */
  public get tilesX(): number {
    return this._tilesX;
  }

  /**
   * Number of tiles in the vertical direction.
   */
  private _tilesY = 0;

  /**
   * Gets the number of tiles in the vertical direction.
   */
  public get tilesY(): number {
    return this._tilesY;
  }

  /**
   * Size of the tiles in bytes.
   */
  private _tileSize: number | undefined;

  /**
   * Gets the size of the tiles in bytes.
   */
  public get tileSize(): number | undefined {
    return this._tileSize;
  }

  /**
   * Fill order of the image.
   */
  private _fillOrder = 1;

  /**
   * Gets the fill order of the image.
   */
  public get fillOrder(): number {
    return this._fillOrder;
  }

  /**
   * T4 options for the image.
   */
  private _t4Options = 0;

  /**
   * Gets the T4 options for the image.
   */
  public get t4Options(): number {
    return this._t4Options;
  }

  /**
   * T6 options for the image.
   */
  private _t6Options = 0;

  /**
   * Gets the T6 options for the image.
   */
  public get t6Options(): number {
    return this._t6Options;
  }

  /**
   * Extra samples in the image.
   */
  private _extraSamples: number | undefined;

  /**
   * Gets the extra samples in the image.
   */
  public get extraSamples(): number | undefined {
    return this._extraSamples;
  }

  /**
   * Number of color map samples in the image.
   */
  private _colorMapSamples = 0;

  /**
   * Gets the number of color map samples in the image.
   */
  public get colorMapSamples(): number {
    return this._colorMapSamples;
  }

  /**
   * Color map of the image.
   */
  private _colorMap: Uint16Array | undefined;

  /**
   * Gets the color map of the image.
   */
  public get colorMap(): Uint16Array | undefined {
    return this._colorMap;
  }

  /**
   * Starting index in the color map for the red channel.
   */
  private _colorMapRed = 0;

  /**
   * Starting index in the color map for the green channel.
   */
  private _colorMapGreen = 0;

  /**
   * Starting index in the color map for the blue channel.
   */
  private _colorMapBlue = 0;

  /**
   * Gets whether the image is valid.
   */
  public get isValid(): boolean {
    return this._width !== 0 && this._height !== 0;
  }

  /**
   * Whether a byte holds more than one sample.
   */
  private get isPacked(): boolean {
    return (
      this._bitsPerSample === 1 ||
      this._bitsPerSample === 2 ||
      this._bitsPerSample === 4
    );
  }

  /**
   * Constructs a new TiffImage instance.
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the TIFF image data.
   */
  constructor(p: InputBuffer<Uint8Array>) {
    const p3 = InputBuffer.from(p);

    const numDirEntries = p.readUint16();
    for (let i = 0; i < numDirEntries; ++i) {
      const tag = p.readUint16();
      const ti = p.readUint16();
      const count = p.readUint32();
      if (ti > 13 || ti < 0) {
        // Skip invalid tag types
        p.skip(4);
        continue;
      }
      const type = ti;
      const typeSize = IfdValueTypeSize[ti];
      let valueOffset = 0;
      // The value for the tag is either stored in another location,
      // or within the tag itself (if the size fits in 4 bytes).
      // We're not reading the data here, just storing offsets.
      if (count * typeSize > 4) {
        valueOffset = p.readUint32();
      } else {
        valueOffset = p.offset;
        p.skip(4);
      }

      const entry = new TiffEntry({
        tag: tag,
        type: type,
        count: count,
        p: p3,
        valueOffset: valueOffset,
      });

      this._tags.set(entry.tag, entry);

      if (tag === ExifTagNameToID.get('ImageWidth')) {
        this._width = entry.read()?.toInt() ?? 0;
      } else if (tag === ExifTagNameToID.get('ImageLength')) {
        this._height = entry.read()?.toInt() ?? 0;
      } else if (tag === ExifTagNameToID.get('PhotometricInterpretation')) {
        const v = entry.read();
        if (v === undefined) {
          this._photometricType = TiffPhotometricType.unknown;
        } else {
          const pt = v.toInt();
          if (pt < TiffPhotometricTypeLength) {
            this._photometricType = pt;
          } else {
            this._photometricType = TiffPhotometricType.unknown;
          }
        }
      } else if (tag === ExifTagNameToID.get('Compression')) {
        this._compression = entry.read()?.toInt() ?? TiffCompression.none;
      } else if (tag === ExifTagNameToID.get('BitsPerSample')) {
        this._bitsPerSample = entry.read()?.toInt() ?? 0;
      } else if (tag === ExifTagNameToID.get('SamplesPerPixel')) {
        this._samplesPerPixel = entry.read()?.toInt() ?? 0;
      } else if (tag === ExifTagNameToID.get('Predictor')) {
        this._predictor = entry.read()?.toInt() ?? 0;
      } else if (tag === ExifTagNameToID.get('SampleFormat')) {
        const v = entry.read()?.toInt() ?? 0;
        this._sampleFormat = v;
      } else if (tag === ExifTagNameToID.get('ColorMap')) {
        const v = entry.read();
        if (v !== undefined) {
          this._colorMap = new Uint16Array(v.toData().buffer);
          this._colorMapRed = 0;
          this._colorMapGreen = Math.trunc(this._colorMap.length / 3);
          this._colorMapBlue = this._colorMapGreen * 2;
        }
      }
    }

    if (
      this._colorMap !== undefined &&
      this._photometricType === TiffPhotometricType.palette
    ) {
      // Only support RGB palettes.
      this._colorMapSamples = 3;
      this._samplesPerPixel = 1;
    }

    if (this._width === 0 || this._height === 0) {
      return;
    }

    if (this._colorMap !== undefined && this._bitsPerSample <= 8) {
      const cm = this._colorMap;
      const len = cm.length;
      for (let i = 0; i < len; ++i) {
        cm[i] >>>= 8;
      }
    }

    if (this._photometricType === TiffPhotometricType.whiteIsZero) {
      this._isWhiteZero = true;
    }

    this._channelsPerPixel = this._samplesPerPixel;

    if (this.hasTag(ExifTagNameToID.get('TileOffsets')!)) {
      this._tiled = true;
      // Image is in tiled format
      this._tileWidth = this.readTag(ExifTagNameToID.get('TileWidth')!);
      this._tileHeight = this.readTag(ExifTagNameToID.get('TileLength')!);
      this._tileOffsets = this.readTagList(ExifTagNameToID.get('TileOffsets')!);
      this._tileByteCounts = this.readTagList(
        ExifTagNameToID.get('TileByteCounts')!
      );
    } else {
      this._tiled = false;

      this._tileWidth = this.readTag(
        ExifTagNameToID.get('TileWidth')!,
        this._width
      );
      if (!this.hasTag(ExifTagNameToID.get('RowsPerStrip')!)) {
        this._tileHeight = this.readTag(
          ExifTagNameToID.get('TileLength')!,
          this._height
        );
      } else {
        const l = this.readTag(ExifTagNameToID.get('RowsPerStrip')!);
        let infinity = 1;
        infinity = (infinity << 32) - 1;
        if (l === infinity) {
          // 2^32 - 1 (effectively infinity, entire image is 1 strip)
          this._tileHeight = this._height;
        } else {
          this._tileHeight = l;
        }
      }
      // The last strip holds the rows that remain.
      if (this._tileHeight > this._height) {
        this._tileHeight = this._height;
      }

      this._tileOffsets = this.readTagList(
        ExifTagNameToID.get('StripOffsets')!
      );
      this._tileByteCounts = this.readTagList(
        ExifTagNameToID.get('StripByteCounts')!
      );
    }

    // Calculate number of tiles and the tileSize in bytes
    this._tilesX = Math.trunc(
      (this._width + this._tileWidth - 1) / this._tileWidth
    );
    this._tilesY = Math.trunc(
      (this._height + this._tileHeight - 1) / this._tileHeight
    );
    this._tileSize = this._tileWidth * this._tileHeight * this._samplesPerPixel;

    this._fillOrder = this.readTag(ExifTagNameToID.get('FillOrder')!, 1);
    this._t4Options = this.readTag(ExifTagNameToID.get('T4Options')!);
    this._t6Options = this.readTag(ExifTagNameToID.get('T6Options')!);
    this._extraSamples = this.readTag(ExifTagNameToID.get('ExtraSamples')!);
    this._planarConfiguration = this.readTag(
      ExifTagNameToID.get('PlanarConfiguration')!,
      1
    );

    // Determine which kind of image we are dealing with.
    switch (this._photometricType) {
      case TiffPhotometricType.whiteIsZero:
      case TiffPhotometricType.blackIsZero:
        if (this._bitsPerSample === 1 && this._samplesPerPixel === 1) {
          this._imageType = TiffImageType.bilevel;
        } else if (this._bitsPerSample === 4 && this._samplesPerPixel === 1) {
          this._imageType = TiffImageType.gray4bit;
        } else if (this.isPacked || this._bitsPerSample % 8 === 0) {
          if (this._samplesPerPixel === 1) {
            this._imageType = TiffImageType.gray;
          } else if (this._samplesPerPixel === 2) {
            this._imageType = TiffImageType.grayAlpha;
          } else {
            this._imageType = TiffImageType.generic;
          }
        }
        break;
      case TiffPhotometricType.rgb:
        if (this.isPacked || this._bitsPerSample % 8 === 0) {
          if (this._samplesPerPixel === 3) {
            this._imageType = TiffImageType.rgb;
          } else if (this._samplesPerPixel === 4) {
            this._imageType = TiffImageType.rgba;
          } else {
            this._imageType = TiffImageType.generic;
          }
        }
        break;
      case TiffPhotometricType.palette:
        if (
          this._samplesPerPixel === 1 &&
          this._colorMap !== undefined &&
          (this.isPacked ||
            this._bitsPerSample === 8 ||
            this._bitsPerSample === 16)
        ) {
          this._imageType = TiffImageType.palette;
        }
        break;
      case TiffPhotometricType.transparencyMask:
        // Transparency mask
        if (this._bitsPerSample === 1 && this._samplesPerPixel === 1) {
          this._imageType = TiffImageType.bilevel;
        }
        break;
      case TiffPhotometricType.yCbCr: {
        this._chromaSubH = 2;
        this._chromaSubV = 2;
        const subTag = this._tags
          .get(ExifTagNameToID.get('YCbCrSubSampling')!)
          ?.read();
        if (subTag !== undefined && subTag.length >= 2) {
          this._chromaSubH = subTag.toInt();
          this._chromaSubV = subTag.toInt(1);
        }
        const refTag = this._tags
          .get(ExifTagNameToID.get('ReferenceBlackWhite')!)
          ?.read();
        if (refTag !== undefined && refTag.length >= 6) {
          for (let i = 0; i < 6; ++i) {
            this.yCbCrRef[i] = refTag.toDouble(i);
          }
        }
        const lumaTag = this._tags
          .get(ExifTagNameToID.get('YCbCrCoefficients')!)
          ?.read();
        if (lumaTag !== undefined && lumaTag.length >= 3) {
          for (let i = 0; i < 3; ++i) {
            this.yCbCrLuma[i] = lumaTag.toDouble(i);
          }
        }
        if (
          (this._compression === TiffCompression.jpeg ||
            this._compression === TiffCompression.oldJpeg) &&
          this._bitsPerSample === 8 &&
          this._samplesPerPixel === 3
        ) {
          this._imageType = TiffImageType.rgb;
        } else {
          const validSub =
            (this._chromaSubH === 1 ||
              this._chromaSubH === 2 ||
              this._chromaSubH === 4) &&
            (this._chromaSubV === 1 ||
              this._chromaSubV === 2 ||
              this._chromaSubV === 4);
          if (
            this._bitsPerSample === 8 &&
            this._samplesPerPixel === 3 &&
            validSub
          ) {
            this._imageType = TiffImageType.yCbCrSub;
          } else if (this._chromaSubH * this._chromaSubV === 1) {
            this._imageType = TiffImageType.generic;
          }
        }
        break;
      }
      case TiffPhotometricType.cmyk:
        if (this._bitsPerSample % 8 === 0) {
          this._imageType = TiffImageType.generic;
        }
        if (this._samplesPerPixel === 4) {
          this._channelsPerPixel = 3;
        } else if (this._samplesPerPixel === 5) {
          this._channelsPerPixel = 4;
        }
        break;
      default:
        // Other including CMYK, CIE L*a*b*, unknown.
        if (this._bitsPerSample % 8 === 0) {
          this._imageType = TiffImageType.generic;
        }
        break;
    }
  }

  /**
   * Reads the value of a tag of the specified type.
   *
   * @param {number} type - The type of the tag to read.
   * @param {number} [defaultValue=0] - The default value to return if the tag does not exist.
   * @returns {number} - The value of the tag, or the default value if the tag does not exist.
   */
  private readTag(type: number, defaultValue = 0): number {
    if (!this.hasTag(type)) {
      return defaultValue;
    }
    return this._tags.get(type)!.read()?.toInt() ?? 0;
  }

  /**
   * Reads a list of tags of the specified type.
   *
   * @param {number} type - The type of tags to read.
   * @returns {number[] | undefined} - An array of numbers representing the tags, or undefined if the tag type does not exist.
   */
  private readTagList(type: number): number[] | undefined {
    if (!this.hasTag(type)) {
      return undefined;
    }
    const tag = this._tags.get(type)!;
    const value = tag.read()!;
    return ArrayUtils.generate<number>(tag.count, (i) => value.toInt(i));
  }

  /**
   * Restores the samples of a tile or strip from their differences to the
   * pixel on their left, as LZW and Deflate data can store them.
   * @param {InputBuffer<Uint8Array>} data - The uncompressed tile data.
   */
  private undoPredictor(data: InputBuffer<Uint8Array>): void {
    if (this._predictor !== 2 && this._predictor !== 3) {
      return;
    }
    const bytes = data.buffer;
    const sampleBytes = this._bitsPerSample >> 3;
    const rowSamples = this._tileWidth * this._samplesPerPixel;
    const rowBytes = rowSamples * sampleBytes;
    const isFloat = this._predictor === 3;
    const size = isFloat ? 1 : sampleBytes;
    const stride = this._samplesPerPixel * size;
    const low = data.bigEndian ? size - 1 : 0;
    const next = data.bigEndian ? -1 : 1;
    const grouped = isFloat ? new Uint8Array(rowBytes) : undefined;

    for (let row = 0; row + rowBytes <= bytes.length; row += rowBytes) {
      for (let i = row + stride; i < row + rowBytes; i += size) {
        let carry = 0;
        for (let b = 0, j = i + low; b < size; ++b, j += next) {
          carry += bytes[j] + bytes[j - stride];
          bytes[j] = carry & 0xff;
          carry >>= 8;
        }
      }
      if (grouped !== undefined) {
        grouped.set(bytes.subarray(row, row + rowBytes));
        for (let b = 0; b < sampleBytes; ++b) {
          const place = data.bigEndian ? b : sampleBytes - 1 - b;
          for (let i = 0; i < rowSamples; ++i) {
            bytes[row + i * sampleBytes + place] = grouped[b * rowSamples + i];
          }
        }
      }
    }
  }

  /**
   * Decode a tile or strip with 1, 2 or 4 bits per sample.
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the encoded tile data.
   * @param {MemoryImage} image - The image object where the decoded tile data will be written.
   * @param {number} tileX - The x-coordinate of the tile in the image.
   * @param {number} tileY - The y-coordinate of the tile in the image.
   * @throws {LibError} Throws an error if the compression type is unsupported.
   */
  private decodePackedTile(
    p: InputBuffer<Uint8Array>,
    image: MemoryImage,
    tileX: number,
    tileY: number
  ): void {
    const tileIndex = tileY * this._tilesX + tileX;
    p.offset = this._tileOffsets![tileIndex];

    const outX = tileX * this._tileWidth;
    const outY = tileY * this._tileHeight;

    const byteCount = this._tileByteCounts![tileIndex];

    const rows = this.rowsInTile(outY);
    const rowBytes =
      (this._tileWidth * this._samplesPerPixel * this._bitsPerSample + 7) >> 3;
    const size = rowBytes * rows;

    const isFax =
      this._compression === TiffCompression.ccittRle ||
      this._compression === TiffCompression.ccittFax3 ||
      this._compression === TiffCompression.ccittFax4;
    if (isFax && (this._bitsPerSample !== 1 || this._samplesPerPixel !== 1)) {
      throw new LibError('Fax compression needs 1 bit per pixel');
    }

    let byteData: InputBuffer<Uint8Array> = p;
    if (this._compression === TiffCompression.packBits) {
      byteData = new InputBuffer<Uint8Array>({
        buffer: new Uint8Array(size),
      });
      this.decodePackBits(
        InputBuffer.from(p, 0, byteCount),
        size,
        byteData.buffer
      );
    } else if (this._compression === TiffCompression.lzw) {
      byteData = new InputBuffer<Uint8Array>({
        buffer: new Uint8Array(size),
      });
      try {
        new LzwDecoder().decode(
          InputBuffer.from(p, 0, byteCount),
          byteData.buffer
        );
      } catch {
        // ignore
      }
    } else if (this._compression === TiffCompression.ccittRle) {
      byteData = new InputBuffer<Uint8Array>({
        buffer: new Uint8Array(this._tileWidth * this._tileHeight),
      });
      try {
        new TiffFaxDecoder({
          fillOrder: this._fillOrder,
          width: this._tileWidth,
          height: this._tileHeight,
        }).decode1D(byteData, p, 0, this._tileHeight);
      } catch {
        // ignore
      }
    } else if (this._compression === TiffCompression.ccittFax3) {
      byteData = new InputBuffer<Uint8Array>({
        buffer: new Uint8Array(this._tileWidth * this._tileHeight),
      });
      try {
        new TiffFaxDecoder({
          fillOrder: this._fillOrder,
          width: this._tileWidth,
          height: this._tileHeight,
        }).decode2D(byteData, p, 0, this._tileHeight, this._t4Options);
      } catch {
        // ignore
      }
    } else if (this._compression === TiffCompression.ccittFax4) {
      byteData = new InputBuffer<Uint8Array>({
        buffer: new Uint8Array(this._tileWidth * this._tileHeight),
      });
      try {
        new TiffFaxDecoder({
          fillOrder: this._fillOrder,
          width: this._tileWidth,
          height: this._tileHeight,
        }).decodeT6(byteData, p, 0, this._tileHeight, this._t6Options);
      } catch {
        // ignore
      }
    } else if (
      this._compression === TiffCompression.zip ||
      this._compression === TiffCompression.deflate
    ) {
      byteData = new InputBuffer<Uint8Array>({
        buffer: inflate(p.toUint8Array(0, byteCount), size),
      });
    } else if (this._compression === TiffCompression.none) {
      byteData = p;
    } else {
      throw new LibError(`Unsupported Compression Type: ${this._compression}`);
    }

    const bits = this._bitsPerSample;
    const mask = (1 << bits) - 1;
    const numSamples = Math.min(this._samplesPerPixel, image.numChannels);
    const endX = Math.min(this._tileWidth, image.width - outX);
    const endY = Math.min(rows, image.height - outY);
    let pixel: Pixel | undefined = undefined;
    for (let y = 0; y < endY; ++y) {
      const row = y * rowBytes;
      for (let x = 0; x < endX; ++x) {
        pixel = image.getPixel(outX + x, outY + y, pixel);
        const dst = pixel;
        for (let c = 0; c < numSamples; ++c) {
          const bit = (x * this._samplesPerPixel + c) * bits;
          const index = row + (bit >> 3);
          if (index >= byteData.length) {
            return;
          }
          let v = (byteData.get(index) >> (8 - bits - (bit & 7))) & mask;
          if (this._isWhiteZero && c === 0) {
            v = mask - v;
          }
          if (image.hasPalette) {
            dst.index = v;
          } else {
            dst.setChannel(c, v);
          }
        }
      }
    }
  }

  /**
   * Decodes a tile from the input buffer and writes the decoded data to the image.
   * A JPEG tile is decoded with maxPixels set to the tile size, so a JPEG
   * declaring more is refused rather than allocated.
   *
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the tile data.
   * @param {MemoryImage} image - The image to write the decoded tile data to.
   * @param {number} tileX - The x-coordinate of the tile.
   * @param {number} tileY - The y-coordinate of the tile.
   * @throws {LibError} If an unsupported compression type or bits per sample is encountered.
   */
  private decodeTile(
    p: InputBuffer<Uint8Array>,
    image: MemoryImage,
    tileX: number,
    tileY: number
  ): void {
    if (
      this.isPacked &&
      this._imageType !== TiffImageType.invalid &&
      (this._samplesPerPixel === 1 || this._planarConfiguration === 1)
    ) {
      this.decodePackedTile(p, image, tileX, tileY);
      return;
    }
    if (this._imageType === TiffImageType.yCbCrSub) {
      this.decodeYCbCrSubTile(p, image, tileX, tileY);
      return;
    }

    const tileIndex = tileY * this._tilesX + tileX;
    p.offset = this._tileOffsets![tileIndex];

    const outX = tileX * this._tileWidth;
    const outY = tileY * this._tileHeight;

    const byteCount = this._tileByteCounts![tileIndex];
    const rows = this.rowsInTile(outY);
    const sampleBytes = (this._bitsPerSample + 7) >> 3;
    const bytesInThisTile =
      this._tileWidth * rows * this._samplesPerPixel * sampleBytes;

    let byteData: InputBuffer<Uint8Array> | undefined = undefined;
    if (
      this._bitsPerSample === 8 ||
      this._bitsPerSample === 16 ||
      this._bitsPerSample === 32 ||
      this._bitsPerSample === 64
    ) {
      if (this._compression === TiffCompression.none) {
        byteData = p;
      } else if (this._compression === TiffCompression.lzw) {
        byteData = new InputBuffer<Uint8Array>({
          buffer: new Uint8Array(bytesInThisTile),
          bigEndian: p.bigEndian,
        });
        const decoder = new LzwDecoder();
        try {
          decoder.decode(InputBuffer.from(p, 0, byteCount), byteData.buffer);
        } catch {
          // ignore
        }
        this.undoPredictor(byteData);
      } else if (this._compression === TiffCompression.packBits) {
        byteData = new InputBuffer<Uint8Array>({
          buffer: new Uint8Array(bytesInThisTile),
          bigEndian: p.bigEndian,
        });
        this.decodePackBits(
          InputBuffer.from(p, 0, byteCount),
          bytesInThisTile,
          byteData.buffer
        );
      } else if (
        this._compression === TiffCompression.deflate ||
        this._compression === TiffCompression.zip
      ) {
        const data = p.toUint8Array(0, byteCount);
        byteData = new InputBuffer<Uint8Array>({
          buffer: inflate(data, bytesInThisTile),
          bigEndian: p.bigEndian,
        });
        this.undoPredictor(byteData);
      } else if (
        this._compression === TiffCompression.oldJpeg ||
        this._compression === TiffCompression.jpeg
      ) {
        const tile = this.decodeJpegTile(p, byteCount);
        if (tile !== undefined) {
          this.jpegToImage(
            tile,
            image,
            outX,
            outY,
            this._tileWidth,
            this._tileHeight
          );
        }
        return;
      } else {
        throw new LibError(
          `Unsupported Compression Type: ${this._compression}`
        );
      }

      const rgb: number[] = [0, 0, 0];

      const dataStart = byteData.offset;
      const rowBytes = this._tileWidth * this._samplesPerPixel * sampleBytes;
      for (let y = 0, py = outY; y < this._tileHeight; ++y, ++py) {
        byteData.offset = dataStart + y * rowBytes;
        for (let x = 0, px = outX; x < this._tileWidth; ++x, ++px) {
          if (byteData.isEOS || px >= this._width || py >= this._height) {
            break;
          }
          if (this._samplesPerPixel === 1) {
            if (this._sampleFormat === TiffFormat.float) {
              let sample = 0;
              if (this._bitsPerSample === 32) {
                sample = byteData.readFloat32();
              } else if (this._bitsPerSample === 64) {
                sample = byteData.readFloat64();
              } else if (this._bitsPerSample === 16) {
                sample = Float16.float16ToDouble(byteData.readUint16());
              }
              image.setPixelR(px, py, sample);
            } else {
              let sample = 0;
              if (this._bitsPerSample === 8) {
                sample =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
              } else if (this._bitsPerSample === 16) {
                sample =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
              } else if (this._bitsPerSample === 32) {
                sample =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
              }

              if (this._photometricType === TiffPhotometricType.whiteIsZero) {
                const mx = Math.trunc(image.maxChannelValue);
                sample = mx - sample;
              }
              image.setPixelR(px, py, sample);
            }
          } else if (this._samplesPerPixel === 2) {
            let gray = 0;
            let alpha = 0;
            if (this._bitsPerSample === 8) {
              gray =
                this._sampleFormat === TiffFormat.int
                  ? byteData.readInt8()
                  : byteData.read();
              alpha =
                this._sampleFormat === TiffFormat.int
                  ? byteData.readInt8()
                  : byteData.read();
            } else if (this._bitsPerSample === 16) {
              gray =
                this._sampleFormat === TiffFormat.int
                  ? byteData.readInt16()
                  : byteData.readUint16();
              alpha =
                this._sampleFormat === TiffFormat.int
                  ? byteData.readInt16()
                  : byteData.readUint16();
            } else if (this._bitsPerSample === 32) {
              gray =
                this._sampleFormat === TiffFormat.int
                  ? byteData.readInt32()
                  : byteData.readUint32();
              alpha =
                this._sampleFormat === TiffFormat.int
                  ? byteData.readInt32()
                  : byteData.readUint32();
            }
            image.setPixelRgba(px, py, gray, 0, 0, alpha);
          } else if (this._samplesPerPixel === 3) {
            if (this._sampleFormat === TiffFormat.float) {
              let r = 0.0;
              let g = 0.0;
              let b = 0.0;
              if (this._bitsPerSample === 32) {
                r = byteData.readFloat32();
                g = byteData.readFloat32();
                b = byteData.readFloat32();
              } else if (this._bitsPerSample === 64) {
                r = byteData.readFloat64();
                g = byteData.readFloat64();
                b = byteData.readFloat64();
              } else if (this._bitsPerSample === 16) {
                r = Float16.float16ToDouble(byteData.readUint16());
                g = Float16.float16ToDouble(byteData.readUint16());
                b = Float16.float16ToDouble(byteData.readUint16());
              }
              image.setPixelRgb(px, py, r, g, b);
            } else {
              let r = 0;
              let g = 0;
              let b = 0;
              if (this._bitsPerSample === 8) {
                r =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
                g =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
                b =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
              } else if (this._bitsPerSample === 16) {
                r =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
                g =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
                b =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
              } else if (this._bitsPerSample === 32) {
                r =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
                g =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
                b =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
              }
              image.setPixelRgb(px, py, r, g, b);
            }
          } else if (this._samplesPerPixel >= 4) {
            if (this._sampleFormat === TiffFormat.float) {
              let r = 0.0;
              let g = 0.0;
              let b = 0.0;
              let a = 0.0;
              if (this._bitsPerSample === 32) {
                r = byteData.readFloat32();
                g = byteData.readFloat32();
                b = byteData.readFloat32();
                a = byteData.readFloat32();
              } else if (this._bitsPerSample === 64) {
                r = byteData.readFloat64();
                g = byteData.readFloat64();
                b = byteData.readFloat64();
                a = byteData.readFloat64();
              } else if (this._bitsPerSample === 16) {
                r = Float16.float16ToDouble(byteData.readUint16());
                g = Float16.float16ToDouble(byteData.readUint16());
                b = Float16.float16ToDouble(byteData.readUint16());
                a = Float16.float16ToDouble(byteData.readUint16());
              }
              image.setPixelRgba(px, py, r, g, b, a);
            } else {
              let r = 0;
              let g = 0;
              let b = 0;
              let a = 0;
              let alpha = image.maxChannelValue;
              if (this._bitsPerSample === 8) {
                r =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
                g =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
                b =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
                a =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt8()
                    : byteData.read();
                if (this._samplesPerPixel === 5) {
                  alpha =
                    this._sampleFormat === TiffFormat.int
                      ? byteData.readInt8()
                      : byteData.read();
                }
              } else if (this._bitsPerSample === 16) {
                r =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
                g =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
                b =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
                a =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt16()
                    : byteData.readUint16();
                if (this._samplesPerPixel === 5) {
                  alpha =
                    this._sampleFormat === TiffFormat.int
                      ? byteData.readInt16()
                      : byteData.readUint16();
                }
              } else if (this._bitsPerSample === 32) {
                r =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
                g =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
                b =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
                a =
                  this._sampleFormat === TiffFormat.int
                    ? byteData.readInt32()
                    : byteData.readUint32();
                if (this._samplesPerPixel === 5) {
                  alpha =
                    this._sampleFormat === TiffFormat.int
                      ? byteData.readInt32()
                      : byteData.readUint32();
                }
              }

              if (this._photometricType === TiffPhotometricType.cmyk) {
                ColorUtils.cmykToRgb(r, g, b, a, rgb);
                r = rgb[0];
                g = rgb[1];
                b = rgb[2];
                a = alpha;
              }
              image.setPixelRgba(px, py, r, g, b, a);
            }
          }
        }
      }
    } else {
      throw new LibError(`Unsupported bitsPerSample: ${this._bitsPerSample}`);
    }
  }

  /**
   * Copies a JPEG tile image into a larger image at a specified position.
   *
   * @param {MemoryImage} tile - The source tile image in memory.
   * @param {MemoryImage} image - The destination image in memory.
   * @param {number} outX - The x-coordinate in the destination image where the tile should be placed.
   * @param {number} outY - The y-coordinate in the destination image where the tile should be placed.
   * @param {number} tileWidth - The width of the tile image.
   * @param {number} tileHeight - The height of the tile image.
   */
  private jpegToImage(
    tile: MemoryImage,
    image: MemoryImage,
    outX: number,
    outY: number,
    tileWidth: number,
    tileHeight: number
  ): void {
    const width = Math.min(tileWidth, tile.width, image.width - outX);
    const height = Math.min(tileHeight, tile.height, image.height - outY);
    if (width <= 0 || height <= 0) {
      return;
    }
    const invert = this._photometricType === TiffPhotometricType.whiteIsZero;
    const mx = Math.trunc(image.maxChannelValue);
    const channels = image.numChannels;
    const p = tile.getPixel(0, 0);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        tile.getPixel(x, y, p);
        let r = p.r;
        let g = p.g;
        let b = p.b;
        if (invert) {
          r = mx - r;
          if (channels >= 3) {
            g = mx - g;
            b = mx - b;
          }
        }
        if (channels === 1) {
          image.setPixelR(x + outX, y + outY, r);
        } else if (channels === 2) {
          image.setPixelRgba(x + outX, y + outY, r, 0, 0, p.a);
        } else if (channels === 3) {
          image.setPixelRgb(x + outX, y + outY, r, g, b);
        } else {
          image.setPixelRgba(x + outX, y + outY, r, g, b, p.a);
        }
      }
    }
  }

  /**
   * The color space of the JPEG samples as the TIFF declares it. libtiff
   * decodes the samples as they're stored, converting only YCbCr, rather
   * than going by the JPEG's markers. Old-style JPEG keeps guessing from the
   * markers, as its streams often don't match the photometric.
   * @returns {JpegColorMode | undefined} The declared color mode, or undefined.
   */
  private jpegColorMode(): JpegColorMode | undefined {
    if (this._compression !== TiffCompression.jpeg) {
      return undefined;
    }
    if (this._planarConfiguration === 2) {
      return JpegColorMode.grayscale;
    }
    switch (this._photometricType) {
      case TiffPhotometricType.whiteIsZero:
      case TiffPhotometricType.blackIsZero:
        return this._samplesPerPixel === 1
          ? JpegColorMode.grayscale
          : this._samplesPerPixel === 2
            ? JpegColorMode.grayscaleAlpha
            : undefined;
      case TiffPhotometricType.rgb:
        return this._samplesPerPixel === 3
          ? JpegColorMode.rgb
          : this._samplesPerPixel === 4
            ? JpegColorMode.rgba
            : undefined;
      case TiffPhotometricType.yCbCr:
        return this._samplesPerPixel === 3 ? JpegColorMode.yCbCr : undefined;
      case TiffPhotometricType.cmyk:
        return this._samplesPerPixel === 4 ? JpegColorMode.cmyk : undefined;
      default:
        return undefined;
    }
  }

  /**
   * Decodes a JPEG strip or tile from the current input buffer offset.
   * @param {InputBuffer<Uint8Array>} p - The input buffer positioned at the tile.
   * @param {number} byteCount - The byte count of the tile.
   * @returns {MemoryImage | undefined} The decoded tile, or undefined.
   */
  private decodeJpegTile(
    p: InputBuffer<Uint8Array>,
    byteCount: number
  ): MemoryImage | undefined {
    let data = p.toUint8Array(0, byteCount);
    if (this._compression === TiffCompression.jpeg) {
      data = this.jpegStream(data);
    }
    const fancyUpsampling = this._compression !== TiffCompression.oldJpeg;
    const colorMode = this.jpegColorMode();
    return guardDecode(() => {
      const jpeg = new JpegData();
      jpeg.maxPixels = this._tileWidth * this._tileHeight;
      jpeg.fancyUpsampling = fancyUpsampling;
      jpeg.declaredColorMode = colorMode;
      return jpeg.decodeImage(data);
    });
  }

  /**
   * Decodes planar-separated JPEG strips or tiles, where each component plane
   * is encoded independently as a single-component JPEG stream. The chroma
   * planes of YCbCr images are subsampled.
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the TIFF data.
   * @param {MemoryImage} image - The image to write the decoded data to.
   */
  private decodePlanarJpeg(
    p: InputBuffer<Uint8Array>,
    image: MemoryImage
  ): void {
    const offsets = this._tileOffsets;
    const counts = this._tileByteCounts;
    if (offsets === undefined || counts === undefined) {
      throw new LibError('Missing planar JPEG tile offsets');
    }
    const width = this._width;
    const height = this._height;
    const samples = this._samplesPerPixel;
    const tilesPerPlane = this._tilesX * this._tilesY;
    const isCmyk =
      this._photometricType === TiffPhotometricType.cmyk && samples === 4;
    const isYCbCr =
      this._photometricType === TiffPhotometricType.yCbCr &&
      samples === 3 &&
      image.format === Format.uint8 &&
      image.numChannels === 3;
    const isDirect =
      !isCmyk &&
      image.format === Format.uint8 &&
      image.numChannels === samples &&
      (this._photometricType === TiffPhotometricType.rgb ||
        this._photometricType === TiffPhotometricType.blackIsZero ||
        this._photometricType === TiffPhotometricType.whiteIsZero);
    if (!isCmyk && !isYCbCr && !isDirect) {
      throw new LibError(
        `Unsupported planar JPEG: photometric ${TiffPhotometricType[this._photometricType]}, ${samples} samples`
      );
    }
    const subH = isYCbCr ? this._chromaSubH : 1;
    const subV = isYCbCr ? this._chromaSubV : 1;
    if (!TiffImage.validChromaSub(subH) || !TiffImage.validChromaSub(subV)) {
      throw new LibError(`Invalid YCbCrSubSampling: ${subH} x ${subV}`);
    }

    const planes: Uint8Array[] = [];
    const target = isDirect ? image.data!.toUint8Array() : undefined;
    const destChannels = isDirect ? image.numChannels : 1;
    const invertWhite =
      this._photometricType === TiffPhotometricType.whiteIsZero;
    for (let plane = 0; plane < samples; ++plane) {
      const sh = plane > 0 ? subH : 1;
      const sv = plane > 0 ? subV : 1;
      const planeWidth = Math.trunc((width + sh - 1) / sh);
      const planeHeight = Math.trunc((height + sv - 1) / sv);
      const planeTileWidth = Math.trunc((this._tileWidth + sh - 1) / sh);
      const planeTileHeight = Math.trunc((this._tileHeight + sv - 1) / sv);
      const dest = target ?? new Uint8Array(planeWidth * planeHeight);
      if (!isDirect) {
        planes.push(dest);
      }
      const destStride = isDirect ? image.data!.rowStride : planeWidth;
      const destChannel = isDirect ? plane : 0;
      for (let tileY = 0, ti = 0; tileY < this._tilesY; ++tileY) {
        for (let tileX = 0; tileX < this._tilesX; ++tileX, ++ti) {
          const tileIndex = plane * tilesPerPlane + ti;
          const offset = offsets[tileIndex];
          const count = counts[tileIndex];
          if (offset === undefined || count === undefined) {
            throw new LibError(`Invalid planar JPEG tile: ${tileIndex}`);
          }
          p.offset = offset;
          const tile = this.decodeJpegTile(p, count);
          if (tile === undefined) {
            continue;
          }
          const outX = Math.trunc((tileX * this._tileWidth) / sh);
          const outY = Math.trunc((tileY * this._tileHeight) / sv);
          const copyW = Math.min(tile.width, planeTileWidth, planeWidth - outX);
          const copyH = Math.min(
            tile.height,
            planeTileHeight,
            planeHeight - outY
          );
          const tileData = tile.data!.toUint8Array();
          const tileStride = tile.data!.rowStride;
          const tileChannels = tile.numChannels;
          const invert = invertWhite && plane === 0;
          for (let y = 0; y < copyH; ++y) {
            let si = y * tileStride;
            let di =
              (outY + y) * destStride + outX * destChannels + destChannel;
            for (let x = 0; x < copyW; ++x, si += tileChannels) {
              let v = tileData[si];
              if (invert) {
                v = 255 - v;
              }
              dest[di] = v;
              di += destChannels;
            }
          }
        }
      }
    }

    if (isCmyk) {
      const [c, m, y, k] = planes;
      const rgb = [0, 0, 0];
      for (let py = 0; py < height; ++py) {
        let di = py * width;
        for (let px = 0; px < width; ++px, ++di) {
          ColorUtils.cmykToRgb(c[di], m[di], y[di], k[di], rgb);
          image.setPixelRgb(px, py, rgb[0], rgb[1], rgb[2]);
        }
      }
    } else if (isYCbCr) {
      const lum = planes[0];
      const cbPlane = planes[1];
      const crPlane = planes[2];
      const chromaWidth = Math.trunc((width + subH - 1) / subH);
      const yc = new YCbCrToRgb(this.yCbCrRef, this.yCbCrLuma);
      const out = image.data!.toUint8Array();
      const stride = image.data!.rowStride;
      for (let py = 0; py < height; ++py) {
        const chromaRow = Math.trunc(py / subV) * chromaWidth;
        let li = py * width;
        let di = py * stride;
        for (let px = 0; px < width; ++px, ++li, di += 3) {
          const ci = chromaRow + Math.trunc(px / subH);
          const cb = (cbPlane[ci] - yc.cbBlack) * yc.cbScale;
          const cr = (crPlane[ci] - yc.crBlack) * yc.crScale;
          const l = (lum[li] - yc.yBlack) * yc.yScale;
          out[di] = MathUtils.clamp(Math.round(l + yc.crToR * cr), 0, 255);
          out[di + 1] = MathUtils.clamp(
            Math.round(l - yc.cbToG * cb - yc.crToG * cr),
            0,
            255
          );
          out[di + 2] = MathUtils.clamp(Math.round(l + yc.cbToB * cb), 0, 255);
        }
      }
    }
  }

  /**
   * Checks if a YCbCr chroma subsampling factor is supported.
   * @param {number} s - The subsampling factor.
   * @returns {boolean} True if supported.
   */
  private static validChromaSub(s: number): boolean {
    return s === 1 || s === 2 || s === 4;
  }

  /**
   * Gets the parsed JPEG table segments from the JPEGTables tag.
   *
   * @returns {Uint8Array | undefined} The table data without SOI/EOI, or undefined.
   */
  private getJpegTableData(): Uint8Array | undefined {
    if (!this._jpegTablesRead) {
      this._jpegTablesRead = true;
      const entry = this._tags.get(TiffImage.jpegTablesTag);
      if (entry !== undefined) {
        const tables = entry.read()?.toData();
        if (tables !== undefined) {
          this._jpegTableData = TiffImage.parseJpegTables(tables);
        }
      }
    }
    return this._jpegTableData;
  }

  /**
   * Parses a JPEGTables stream (SOI, table segments, EOI). If the stream
   * ends without an EOI, or with a damaged segment, the segments before it
   * are used.
   *
   * @param {Uint8Array} tables - The JPEGTables tag data.
   * @returns {Uint8Array | undefined} The table segments without SOI/EOI, or undefined if invalid.
   */
  private static parseJpegTables(tables: Uint8Array): Uint8Array | undefined {
    if (tables.length < 4 || tables[0] !== 0xff || tables[1] !== 0xd8) {
      return undefined;
    }

    let pos = 2;
    while (pos + 1 < tables.length) {
      if (tables[pos] !== 0xff) {
        break;
      }
      const markerStart = pos;
      let markerPos = pos + 1;
      while (markerPos < tables.length && tables[markerPos] === 0xff) {
        markerPos++;
      }
      if (markerPos >= tables.length) {
        break;
      }
      const marker = tables[markerPos];
      if (marker === 0xd9) {
        break;
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        pos = markerPos + 1;
        continue;
      }
      if (markerPos + 2 >= tables.length) {
        pos = markerStart;
        break;
      }
      const length = (tables[markerPos + 1] << 8) | tables[markerPos + 2];
      if (length < 2 || markerPos + 1 + length > tables.length) {
        pos = markerStart;
        break;
      }
      pos = markerPos + 1 + length;
    }
    return pos > 2 ? tables.subarray(2, pos) : undefined;
  }

  /**
   * Builds a complete JPEG stream for a TIFF JPEG strip or tile. New-style
   * TIFF JPEG stores the DQT/DHT segments in JPEGTables (a standalone
   * SOI..EOI stream), while each strip or tile is another SOI..EOI stream
   * that may omit those tables. The table segments are inserted between the
   * strip's SOI and its remaining markers.
   *
   * @param {Uint8Array} data - The JPEG strip or tile data.
   * @returns {Uint8Array} The complete JPEG stream.
   */
  private jpegStream(data: Uint8Array): Uint8Array {
    const tableData = this.getJpegTableData();
    if (tableData === undefined) {
      return data;
    }

    let start = 0;
    if (data.length >= 2 && data[0] === 0xff && data[1] === 0xd8) {
      start = 2;
    }
    const hasEoi =
      data.length >= 2 &&
      data[data.length - 2] === 0xff &&
      data[data.length - 1] === 0xd9;
    const bodyLength = data.length - start;
    const out = new Uint8Array(
      2 + tableData.length + bodyLength + (hasEoi ? 0 : 2)
    );
    let offset = 0;
    out[offset++] = 0xff;
    out[offset++] = 0xd8;
    out.set(tableData, offset);
    offset += tableData.length;
    out.set(data.subarray(start), offset);
    offset += bodyLength;
    if (!hasEoi) {
      out[offset++] = 0xff;
      out[offset] = 0xd9;
    }
    return out;
  }

  /**
   * Returns the number of rows stored in the tile or strip starting at row
   * **outY**. Tiles are always full size, but the last strip holds only the
   * rows left.
   *
   * @param {number} outY - The starting row of the tile or strip.
   * @returns {number} The number of rows stored in the tile or strip.
   */
  private rowsInTile(outY: number): number {
    return this._tiled
      ? this._tileHeight
      : Math.min(this._tileHeight, this._height - outY);
  }

  /**
   * Decodes a tile or strip of 8-bit YCbCr data, stored as data units of
   * chromaSubH x chromaSubV luma samples followed by one Cb and one Cr.
   *
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the encoded tile data.
   * @param {MemoryImage} image - The image object where the decoded tile data will be written.
   * @param {number} tileX - The x-coordinate of the tile in the image.
   * @param {number} tileY - The y-coordinate of the tile in the image.
   * @throws {LibError} Throws an error if the compression type is unsupported.
   */
  private decodeYCbCrSubTile(
    p: InputBuffer<Uint8Array>,
    image: MemoryImage,
    tileX: number,
    tileY: number
  ): void {
    const tileIndex = tileY * this._tilesX + tileX;
    p.offset = this._tileOffsets![tileIndex];
    const src = InputBuffer.from(p, 0, this._tileByteCounts![tileIndex]);

    const outX = tileX * this._tileWidth;
    const outY = tileY * this._tileHeight;
    const subH = this._chromaSubH;
    const subV = this._chromaSubV;
    const blocksX = Math.trunc((this._tileWidth + subH - 1) / subH);
    const blocksY = Math.trunc((this.rowsInTile(outY) + subV - 1) / subV);
    const unitSize = subH * subV + 2;
    const size = blocksX * blocksY * unitSize;

    let data: Uint8Array = new Uint8Array();
    if (this._compression === TiffCompression.none) {
      data = src.toUint8Array(0, Math.min(size, src.length));
    } else if (this._compression === TiffCompression.lzw) {
      data = new Uint8Array(size);
      try {
        new LzwDecoder().decode(src, data);
      } catch (_) {
        // ignore
      }
    } else if (this._compression === TiffCompression.packBits) {
      data = new Uint8Array(size);
      this.decodePackBits(src, size, data);
    } else if (
      this._compression === TiffCompression.deflate ||
      this._compression === TiffCompression.zip
    ) {
      data = inflate(src.toUint8Array(), size);
    } else {
      throw new LibError(`Unsupported Compression Type: ${this._compression}`);
    }

    const yc = new YCbCrToRgb(this.yCbCrRef, this.yCbCrLuma);
    const yBlack = yc.yBlack;
    const cbBlack = yc.cbBlack;
    const crBlack = yc.crBlack;
    const yScale = yc.yScale;
    const cbScale = yc.cbScale;
    const crScale = yc.crScale;
    const crToR = yc.crToR;
    const cbToB = yc.cbToB;
    const cbToG = yc.cbToG;
    const crToG = yc.crToG;

    const dataSize = data.length;
    let di = 0;
    for (let by = 0; by < blocksY; ++by) {
      for (let bx = 0; bx < blocksX; ++bx, di += unitSize) {
        if (di + unitSize > dataSize) {
          return;
        }
        const cb = (data[di + unitSize - 2] - cbBlack) * cbScale;
        const cr = (data[di + unitSize - 1] - crBlack) * crScale;
        const dr = crToR * cr;
        const dg = cbToG * cb + crToG * cr;
        const db = cbToB * cb;
        for (let j = 0, yi = di; j < subV; ++j) {
          const py = outY + by * subV + j;
          for (let i = 0; i < subH; ++i, ++yi) {
            const px = outX + bx * subH + i;
            if (px >= this._width || py >= this._height) {
              continue;
            }
            const lum = (data[yi] - yBlack) * yScale;
            image.setPixelRgb(
              px,
              py,
              MathUtils.clamp(Math.round(lum + dr), 0, 255),
              MathUtils.clamp(Math.round(lum - dg), 0, 255),
              MathUtils.clamp(Math.round(lum + db), 0, 255)
            );
          }
        }
      }
    }
  }

  /**
   * Decodes PackBits data into **dst**, until **arraySize** bytes are written
   * or **data** runs out.
   *
   * @param {InputBuffer<Uint8Array>} data - The input buffer containing the PackBits encoded data.
   * @param {number} arraySize - The size of the destination array.
   * @param {Uint8Array} dst - The destination array where the decoded data will be stored.
   */
  private decodePackBits(
    data: InputBuffer<Uint8Array>,
    arraySize: number,
    dst: Uint8Array
  ): void {
    const srcSize = data.length;
    const dstSize = Math.min(arraySize, dst.length);
    let srcCount = 0;
    let dstCount = 0;

    while (dstCount < dstSize && srcCount < srcSize) {
      const b = BitUtils.uint8ToInt8(data.get(srcCount++));
      if (b >= 0) {
        const n = Math.min(
          b + 1,
          Math.min(dstSize - dstCount, srcSize - srcCount)
        );
        for (let i = 0; i < n; ++i) {
          dst[dstCount++] = data.get(srcCount++);
        }
      } else if (b !== -128) {
        if (srcCount >= srcSize) {
          break;
        }
        const repeat = data.get(srcCount++);
        const n = Math.min(-b + 1, dstSize - dstCount);
        for (let i = 0; i < n; ++i) {
          dst[dstCount++] = repeat;
        }
      }
    }
  }

  /**
   * Decodes the input buffer into a MemoryImage.
   *
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the image data.
   * @returns {MemoryImage} - The decoded MemoryImage.
   */
  public decode(p: InputBuffer<Uint8Array>): MemoryImage {
    const isFloat = this._sampleFormat === TiffFormat.float;
    const isInt = this._sampleFormat === TiffFormat.int;
    const format =
      this._bitsPerSample === 1
        ? Format.uint1
        : this._bitsPerSample === 2
          ? Format.uint2
          : this._bitsPerSample === 4
            ? Format.uint4
            : isFloat && this._bitsPerSample === 16
              ? Format.float16
              : isFloat && this._bitsPerSample === 32
                ? Format.float32
                : isFloat && this._bitsPerSample === 64
                  ? Format.float64
                  : isInt && this._bitsPerSample === 8
                    ? Format.int8
                    : isInt && this._bitsPerSample === 16
                      ? Format.int16
                      : isInt && this._bitsPerSample === 32
                        ? Format.int32
                        : this._bitsPerSample === 16
                          ? Format.uint16
                          : this._bitsPerSample === 32
                            ? Format.uint32
                            : Format.uint8;
    const hasPalette =
      this._colorMap !== undefined &&
      this._photometricType === TiffPhotometricType.palette;
    const numChannels = hasPalette ? 3 : this._channelsPerPixel;

    const image = new MemoryImage({
      width: this._width,
      height: this._height,
      format: format,
      numChannels: numChannels,
      withPalette: hasPalette,
      paletteFormat: this.isPacked ? Format.uint8 : format,
    });

    if (hasPalette) {
      const p = image.palette!;
      const cm = this._colorMap!;
      const numChannels = 3;
      // Only support RGB palettes
      const numColors = Math.min(
        Math.trunc(cm.length / numChannels),
        p.numColors
      );
      let ri = this._colorMapRed;
      let gi = this._colorMapGreen;
      let bi = this._colorMapBlue;
      const colorMapSize = cm.length;
      for (let i = 0; i < numColors; ++i, ++ri, ++gi, ++bi) {
        if (bi >= colorMapSize) {
          break;
        }
        p.setRgb(i, cm[ri], cm[gi], cm[bi]);
      }
    }

    if (this._compression === TiffCompression.oldJpeg) {
      const stream = this.oldJpegStream(p);
      if (stream !== undefined) {
        const jpeg = new JpegDecoder(
          this._width * this._height,
          1,
          false
        ).decode({
          bytes: stream,
        });
        if (jpeg !== undefined) {
          this.jpegToImage(
            jpeg,
            image,
            0,
            0,
            Math.min(this._width, jpeg.width),
            Math.min(this._height, jpeg.height)
          );
        }
        return image;
      }
    }

    if (
      this._planarConfiguration === 2 &&
      this._compression === TiffCompression.jpeg
    ) {
      this.decodePlanarJpeg(p, image);
      return image;
    }

    for (let tileY = 0, ti = 0; tileY < this._tilesY; ++tileY) {
      for (let tileX = 0; tileX < this._tilesX; ++tileX, ++ti) {
        this.decodeTile(p, image, tileX, tileY);
      }
    }

    return image;
  }

  /**
   * Old-style JPEG (TIFF Technical Note #2) can keep the JPEG header at
   * JPEGInterchangeFormat and split one scan across the strips, the first
   * strip starting with the SOS marker. Joins them into one JPEG stream, with
   * a restart marker between strips as libtiff does. Returns undefined when
   * the file isn't laid out that way.
   *
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the TIFF image data.
   * @returns {Uint8Array | undefined} The joined JPEG stream, or undefined.
   */
  private oldJpegStream(p: InputBuffer<Uint8Array>): Uint8Array | undefined {
    const headerOffset = this.readTag(
      ExifTagNameToID.get('JPEGInterchangeFormat')!
    );
    const headerLength = this.readTag(
      ExifTagNameToID.get('JPEGInterchangeFormatLength')!
    );
    const offsets = this._tileOffsets;
    const counts = this._tileByteCounts;
    const bytes = p.buffer;
    if (
      this._tiled ||
      headerOffset <= 0 ||
      headerLength < 4 ||
      headerOffset + headerLength > bytes.length ||
      offsets === undefined ||
      counts === undefined ||
      offsets.length === 0 ||
      counts.length < offsets.length
    ) {
      return undefined;
    }

    const headerEnd = headerOffset + headerLength;
    if (bytes[headerOffset] !== 0xff || bytes[headerOffset + 1] !== 0xd8) {
      return undefined;
    }

    let pos = headerOffset + 2;
    let hMax = 1;
    let vMax = 1;
    let hasDri = false;
    while (pos + 4 <= headerEnd && bytes[pos] === 0xff) {
      const marker = bytes[pos + 1];
      if (marker === 0xd9) {
        break;
      }
      if (marker === 0xda) {
        return Uint8Array.from(bytes.subarray(headerOffset, headerEnd));
      }
      const length = (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (length < 2 || pos + 2 + length > headerEnd) {
        return undefined;
      }
      if (marker === 0xdd) {
        hasDri = true;
      } else if (marker >= 0xc0 && marker <= 0xc2 && length >= 8) {
        const numComponents = bytes[pos + 9];
        for (let i = 0; i < numComponents; ++i) {
          const c = pos + 10 + i * 3;
          if (c + 2 >= pos + 2 + length) {
            break;
          }
          hMax = Math.max(hMax, bytes[c + 1] >> 4);
          vMax = Math.max(vMax, bytes[c + 1] & 0xf);
        }
      }
      pos += 2 + length;
    }

    const numStrips = offsets.length;
    for (let i = 0; i < numStrips; ++i) {
      if (offsets[i] + counts[i] > bytes.length || counts[i] < 2) {
        return undefined;
      }
    }
    if (bytes[offsets[0]] !== 0xff || bytes[offsets[0] + 1] !== 0xda) {
      return undefined;
    }

    let restartInterval = 0;
    if (numStrips > 1 && !hasDri) {
      const mcuWidth = 8 * hMax;
      const mcuHeight = 8 * vMax;
      if (this._tileHeight % mcuHeight !== 0) {
        return undefined;
      }
      restartInterval =
        Math.trunc((this._width + mcuWidth - 1) / mcuWidth) *
        Math.trunc(this._tileHeight / mcuHeight);
      if (restartInterval === 0 || restartInterval > 0xffff) {
        return undefined;
      }
    }

    const out = new OutputBuffer();
    out.writeBytes(bytes.subarray(headerOffset, pos));
    if (restartInterval !== 0) {
      out.writeBytes(
        new Uint8Array([
          0xff,
          0xdd,
          0,
          4,
          restartInterval >> 8,
          restartInterval & 0xff,
        ])
      );
    }
    for (let i = 0; i < numStrips; ++i) {
      if (i > 0 && restartInterval !== 0) {
        out.writeBytes(new Uint8Array([0xff, 0xd0 + ((i - 1) & 7)]));
      }
      out.writeBytes(bytes.subarray(offsets[i], offsets[i] + counts[i]));
    }
    out.writeBytes(new Uint8Array([0xff, 0xd9]));
    return out.getBytes();
  }

  /**
   * Checks if the specified tag exists in the tags set.
   *
   * @param {number} tag - The tag to check for existence.
   * @returns {boolean} - Returns true if the tag exists, otherwise false.
   */
  public hasTag(tag: number): boolean {
    return this._tags.has(tag);
  }
}
