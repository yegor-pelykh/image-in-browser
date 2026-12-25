/** @format */

import { Format } from '../color/format.js';
import { InputBuffer } from '../common/input-buffer.js';
import { LibError } from '../error/lib-error.js';
import { MemoryImage } from '../image/image.js';
import { BmpCompressionMode } from './bmp/bmp-compression-mode.js';
import { BmpFileHeader } from './bmp/bmp-file-header.js';
import { BmpInfo } from './bmp/bmp-info.js';
import { Decoder, DecoderDecodeOptions, defaultMaxPixels } from './decoder.js';
import { guardDecode } from './guard-decode.js';
import { ImageFormat } from './image-format.js';
import { checkPixels } from './max-pixels.js';

/**
 * Class representing a BMP decoder.
 */
export class BmpDecoder implements Decoder {
  /**
   * Input buffer for the BMP data.
   */
  protected _input?: InputBuffer<Uint8Array>;

  /**
   * Information about the BMP file.
   */
  protected _info?: BmpInfo;

  /**
   * Flag to force RGBA format.
   */
  protected _forceRgba: boolean;

  /**
   * The maximum number of pixels (width * height) of the image. Larger
   * images throw a {@link LibError}. A value <= 0 disables the limit.
   */
  protected readonly _maxPixels: number;

  /**
   * Gets the maximum number of pixels (width * height) of the image.
   */
  public get maxPixels(): number {
    return this._maxPixels;
  }

  /**
   * Get the image format.
   * @returns {ImageFormat} The image format.
   */
  get format(): ImageFormat {
    return ImageFormat.bmp;
  }

  /**
   * Get the number of frames in the BMP image.
   * @returns {number} The number of frames.
   */
  public get numFrames(): number {
    return this._info !== undefined ? this._info.numFrames : 0;
  }

  /**
   * Create a BMP decoder.
   * @param {boolean} [forceRgba=false] - Flag to force RGBA format.
   * @param {number} [maxPixels] - The maximum number of pixels (width * height)
   * to decode. If not given, {@link defaultMaxPixels} is used.
   */
  constructor(forceRgba = false, maxPixels?: number) {
    this._forceRgba = forceRgba;
    this._maxPixels = maxPixels ?? defaultMaxPixels;
  }

  /**
   * Check if the given file is a valid BMP image.
   * @param {Uint8Array} bytes - The file bytes.
   * @returns {boolean} True if the file is a valid BMP image, false otherwise.
   */
  public isValidFile(bytes: Uint8Array): boolean {
    const fileHeader = new InputBuffer<Uint8Array>({
      buffer: bytes,
    });
    if (!BmpFileHeader.isValidFile(fileHeader)) {
      return false;
    }
    const dibHeaderSize = new InputBuffer<Uint8Array>({
      buffer: bytes,
      offset: 14,
    }).readUint32();
    if (dibHeaderSize < 12 || dibHeaderSize > 124) {
      return false;
    }
    return true;
  }

  /**
   * Start decoding the BMP file.
   * @param {Uint8Array} bytes - The file bytes.
   * @returns {BmpInfo | undefined} The BMP information or undefined if invalid.
   */
  public startDecode(bytes: Uint8Array): BmpInfo | undefined {
    return guardDecode(() => this._startDecode(bytes));
  }

  private _startDecode(bytes: Uint8Array): BmpInfo | undefined {
    if (!this.isValidFile(bytes)) {
      return undefined;
    }
    this._input = new InputBuffer<Uint8Array>({
      buffer: bytes,
    });
    this._info = new BmpInfo(this._input);
    return this._info;
  }

  /**
   * Decode a single frame from the BMP file.
   * @param {number} _frameIndex - The index of the frame to decode.
   * @returns {MemoryImage | undefined} The decoded image or undefined if there was an error.
   */
  public decodeFrame(_frameIndex: number): MemoryImage | undefined {
    return guardDecode(() => this._decodeFrame(_frameIndex));
  }

  private _decodeFrame(_frameIndex: number): MemoryImage | undefined {
    if (this._input === undefined || this._info === undefined) {
      return undefined;
    }

    const inf = this._info;
    this._input.offset = inf.header.imageOffset;

    checkPixels(inf.width, inf.height, this._maxPixels);
    const bpp = inf.bitsPerPixel;
    const rle =
      inf.compression === BmpCompressionMode.rle8 ||
      inf.compression === BmpCompressionMode.rle4;
    if (!rle) {
      const rowStride = Math.trunc((inf.width * bpp + 31) / 32) * 4;
      if (rowStride * inf.height > this._input.length) {
        throw new LibError('Truncated BMP data');
      }
    }
    const nc = this._forceRgba
      ? 4
      : bpp === 1 || bpp === 4 || bpp === 8
        ? 1
        : bpp === 32
          ? 4
          : 3;
    const format = this._forceRgba
      ? Format.uint8
      : bpp === 1
        ? Format.uint1
        : bpp === 2
          ? Format.uint2
          : bpp === 4
            ? Format.uint4
            : bpp === 8
              ? Format.uint8
              : bpp === 16
                ? Format.uint8
                : bpp === 24
                  ? Format.uint8
                  : bpp === 32
                    ? Format.uint8
                    : Format.uint8;
    const palette = this._forceRgba ? undefined : inf.palette;

    const image = new MemoryImage({
      width: inf.width,
      height: inf.height,
      format: format,
      numChannels: nc,
      palette: palette,
    });

    if (rle) {
      this.decodeRle(inf, image);
      return image;
    }

    const rowStride = Math.trunc((inf.width * bpp + 31) / 32) * 4;
    for (let y = image.height - 1; y >= 0; --y) {
      const line = inf.readBottomUp ? y : image.height - 1 - y;
      const row = this._input.readRange(rowStride);
      const w = image.width;
      let x = 0;
      const p = image.getPixel(0, line);
      while (x < w) {
        inf.decodePixel(row, (r, g, b, a) => {
          if (x < w) {
            if (this._forceRgba && inf.palette !== undefined) {
              const pi = Math.trunc(r);
              const pr = inf.palette.getRed(pi);
              const pg = inf.palette.getGreen(pi);
              const pb = inf.palette.getBlue(pi);
              const pa = inf.palette.getAlpha(pi);
              p.setRgba(pr, pg, pb, pa);
            } else {
              p.setRgba(r, g, b, a);
            }
            p.next();
            x++;
          }
        });
      }
    }

    return image;
  }

  private readRleByte(input: InputBuffer<Uint8Array>): number {
    if (input.isEOS) {
      throw new LibError('Truncated BMP data');
    }
    return input.read();
  }

  private setBmpPixel(
    inf: BmpInfo,
    image: MemoryImage,
    x: number,
    y: number,
    index: number
  ): void {
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) {
      return;
    }
    const line = inf.readBottomUp ? image.height - 1 - y : y;
    const p = image.getPixel(x, line);
    if (this._forceRgba && inf.palette !== undefined) {
      p.setRgba(
        inf.palette.getRed(index),
        inf.palette.getGreen(index),
        inf.palette.getBlue(index),
        inf.palette.getAlpha(index)
      );
    } else {
      p.setRgba(index, 0, 0, 0);
    }
  }

  /**
   * Decode BI_RLE8 or BI_RLE4 pixel data into **image**.
   *
   * The first encoded row is the bottom of the image when the height is
   * positive, matching uncompressed BMP storage.
   */
  private decodeRle(inf: BmpInfo, image: MemoryImage): void {
    if (inf.palette === undefined) {
      throw new LibError('BMP RLE data requires a palette');
    }
    if (inf.compression === BmpCompressionMode.rle8 && inf.bitsPerPixel !== 8) {
      throw new LibError(
        `Unsupported bitsPerPixel (${inf.bitsPerPixel}) or compression (${inf.compression}).`
      );
    }
    if (inf.compression === BmpCompressionMode.rle4 && inf.bitsPerPixel !== 4) {
      throw new LibError(
        `Unsupported bitsPerPixel (${inf.bitsPerPixel}) or compression (${inf.compression}).`
      );
    }

    const input = this._input!;
    const rle4 = inf.compression === BmpCompressionMode.rle4;
    let x = 0;
    let y = 0;
    while (!input.isEOS) {
      const count = this.readRleByte(input);
      if (count !== 0) {
        const value = this.readRleByte(input);
        if (rle4) {
          const hi = (value >> 4) & 0xf;
          const lo = value & 0xf;
          for (let i = 0; i < count; ++i) {
            this.setBmpPixel(inf, image, x, y, (i & 1) === 0 ? hi : lo);
            x++;
          }
        } else {
          for (let i = 0; i < count; ++i) {
            this.setBmpPixel(inf, image, x, y, value);
            x++;
          }
        }
        continue;
      }

      const op = this.readRleByte(input);
      if (op === 0) {
        x = 0;
        y++;
      } else if (op === 1) {
        break;
      } else if (op === 2) {
        x += this.readRleByte(input);
        y += this.readRleByte(input);
      } else if (rle4) {
        let i = 0;
        while (i < op) {
          const value = this.readRleByte(input);
          this.setBmpPixel(inf, image, x, y, (value >> 4) & 0xf);
          x++;
          i++;
          if (i < op) {
            this.setBmpPixel(inf, image, x, y, value & 0xf);
            x++;
            i++;
          }
        }
        const nbytes = (op + 1) >> 1;
        if ((nbytes & 1) !== 0) {
          this.readRleByte(input);
        }
      } else {
        for (let i = 0; i < op; ++i) {
          this.setBmpPixel(inf, image, x, y, this.readRleByte(input));
          x++;
        }
        if ((op & 1) !== 0) {
          this.readRleByte(input);
        }
      }
    }
  }

  /**
   * Decode the BMP file and extract a single image from it.
   * If the file is animated, the specified frameIndex will be decoded.
   * @param {DecoderDecodeOptions} opt - The decode options.
   * @param {Uint8Array} opt.bytes - The file bytes.
   * @param {number} [opt.frameIndex=0] - The index of the frame to decode.
   * @returns {MemoryImage | undefined} The decoded image or undefined if there was an error.
   */
  public decode(opt: DecoderDecodeOptions): MemoryImage | undefined {
    return guardDecode(() => this._decode(opt));
  }

  private _decode(opt: DecoderDecodeOptions): MemoryImage | undefined {
    const bytes = opt.bytes;
    const frameIndex = opt.frameIndex ?? 0;

    const info = this.startDecode(bytes);
    if (info === undefined || info.width < 1 || info.height < 1) {
      return undefined;
    }
    return this.decodeFrame(frameIndex);
  }
}
