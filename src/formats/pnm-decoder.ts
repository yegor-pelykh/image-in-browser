/** @format */

import { Format } from '../color/format.js';
import { InputBuffer } from '../common/input-buffer.js';
import { LibError } from '../error/lib-error.js';
import { MemoryImage } from '../image/image.js';
import { Decoder, DecoderDecodeOptions, defaultMaxPixels } from './decoder.js';
import { guardDecode } from './guard-decode.js';
import { ImageFormat } from './image-format.js';
import { checkPixels } from './max-pixels.js';
import { PnmFormat } from './pnm/pnm-format.js';
import { PnmInfo } from './pnm/pnm-info.js';

/**
 * Decode a PNM (PBM, PGM or PPM) image.
 */
export class PnmDecoder implements Decoder {
  /**
   * Input buffer for the PNM decoder.
   */
  private _input?: InputBuffer<Uint8Array>;

  /**
   * Gets the input buffer.
   * @returns {InputBuffer<Uint8Array> | undefined} The input buffer or undefined if not set.
   */
  public get input(): InputBuffer<Uint8Array> | undefined {
    return this._input;
  }

  /**
   * Information about the PNM image.
   */
  private _info?: PnmInfo;

  /**
   * Gets the PNM image information.
   * @returns {PnmInfo | undefined} The PNM image information or undefined if not set.
   */
  public get info(): PnmInfo | undefined {
    return this._info;
  }

  /**
   * Gets the image format.
   * @returns {ImageFormat} The image format.
   */
  get format(): ImageFormat {
    return ImageFormat.pnm;
  }

  /**
   * Gets the number of frames in the image.
   * @returns {number} The number of frames.
   */
  public get numFrames(): number {
    return this._info !== undefined ? 1 : 0;
  }

  /**
   * The maximum number of pixels (width * height) of the image. Larger
   * images throw a {@link LibError}. A value <= 0 disables the limit.
   */
  private readonly _maxPixels: number;

  /**
   * Gets the maximum number of pixels (width * height) of the image.
   */
  public get maxPixels(): number {
    return this._maxPixels;
  }

  /**
   * Create a PNM decoder.
   * @param {number} [maxPixels] - The maximum number of pixels (width * height)
   * to decode. If not given, {@link defaultMaxPixels} is used.
   */
  constructor(maxPixels?: number) {
    this._maxPixels = maxPixels ?? defaultMaxPixels;
  }

  /**
   * Reads the next header token, leaving the input at the character after it.
   * @returns {string} The next token.
   */
  private getNextToken(): string {
    if (this._input === undefined) {
      return '';
    }
    this.skipSpace();
    const inp = this._input;
    const codes: number[] = [];
    while (!inp.isEOS && codes.length < 20) {
      const c = inp.get(0);
      if (PnmDecoder.isSpace(c) || c === 0x23) {
        break;
      }
      codes.push(c);
      inp.offset++;
    }
    return String.fromCharCode(...codes);
  }

  /**
   * Parses the next integer from the input buffer.
   * @returns {number} The next integer.
   */
  private parseNextInt(): number {
    const tk = this.getNextToken();
    if (tk.length === 0) {
      return 0;
    }
    const res = parseInt(tk);
    return isNaN(res) ? 0 : res;
  }

  /**
   * Determines the format based on the maximum value.
   * @param {number} maxValue The maximum value.
   * @returns {Format} The format.
   */
  private formatFromMaxValue(maxValue: number): Format {
    if (maxValue > 255) {
      return Format.uint16;
    }
    if (maxValue > 15) {
      return Format.uint8;
    }
    if (maxValue > 3) {
      return Format.uint4;
    }
    if (maxValue > 1) {
      return Format.uint2;
    }
    return Format.uint1;
  }

  /**
   * Maps a PNM magic string to its format.
   * @param {string} tk The magic string.
   * @returns {PnmFormat} The PNM format, or {@link PnmFormat.invalid} if unknown.
   */
  private static formatFromMagic(tk: string): PnmFormat {
    switch (tk) {
      case 'P1':
        return PnmFormat.pbm;
      case 'P2':
        return PnmFormat.pgm2;
      case 'P3':
        return PnmFormat.ppm3;
      case 'P4':
        return PnmFormat.pbm4;
      case 'P5':
        return PnmFormat.pgm5;
      case 'P6':
        return PnmFormat.ppm6;
      default:
        return PnmFormat.invalid;
    }
  }

  /**
   * Checks whether a character code is PNM whitespace.
   * @param {number} c The character code.
   * @returns {boolean} True if the character is whitespace.
   */
  private static isSpace(c: number): boolean {
    return c === 0x20 || (c >= 0x09 && c <= 0x0d);
  }

  /**
   * Skips whitespace and comments, which run from '#' to the end of the line.
   */
  private skipSpace(): void {
    const inp = this._input!;
    while (!inp.isEOS) {
      const c = inp.get(0);
      if (c === 0x23) {
        while (!inp.isEOS && inp.get(0) !== 0x0a && inp.get(0) !== 0x0d) {
          inp.offset++;
        }
      } else if (PnmDecoder.isSpace(c)) {
        inp.offset++;
      } else {
        break;
      }
    }
  }

  /**
   * Checks if the given file is a valid PNM image.
   * @param {Uint8Array} bytes The file bytes.
   * @returns {boolean} True if the file is a valid PNM image, otherwise false.
   */
  public isValidFile(bytes: Uint8Array): boolean {
    this._input = new InputBuffer({
      buffer: bytes,
    });
    return (
      PnmDecoder.formatFromMagic(this.getNextToken()) !== PnmFormat.invalid
    );
  }

  /**
   * Starts decoding the PNM image.
   * @param {Uint8Array} bytes The file bytes.
   * @returns {PnmInfo | undefined} The PNM image information or undefined if decoding fails.
   */
  public startDecode(bytes: Uint8Array): PnmInfo | undefined {
    return guardDecode(() => this._startDecode(bytes));
  }

  private _startDecode(bytes: Uint8Array): PnmInfo | undefined {
    this._input = new InputBuffer({
      buffer: bytes,
    });

    const format = PnmDecoder.formatFromMagic(this.getNextToken());
    if (format === PnmFormat.invalid) {
      this._input = undefined;
      return undefined;
    }
    this._info = new PnmInfo(format);

    this._info.width = this.parseNextInt();
    this._info.height = this.parseNextInt();

    if (this._info.width < 1 || this._info.height < 1) {
      this._input = undefined;
      this._info = undefined;
      return undefined;
    }
    checkPixels(this._info.width, this._info.height, this._maxPixels);

    return this._info;
  }

  /**
   * Decodes the PNM image.
   * @param {DecoderDecodeOptions} opt The decode options.
   * @param {Uint8Array} opt.bytes The file bytes.
   * @param {number} [opt.frameIndex] The frame index (optional).
   * @returns {MemoryImage | undefined} The decoded image or undefined if decoding fails.
   */
  public decode(opt: DecoderDecodeOptions): MemoryImage | undefined {
    return guardDecode(() => this._decode(opt));
  }

  private _decode(opt: DecoderDecodeOptions): MemoryImage | undefined {
    if (this.startDecode(opt.bytes) === undefined) {
      return undefined;
    }
    return this.decodeFrame(opt.frameIndex ?? 0);
  }

  /**
   * Decodes a specific frame of the PNM image.
   * @param {number} _frameIndex The frame index.
   * @returns {MemoryImage | undefined} The decoded image or undefined if decoding fails.
   */
  public decodeFrame(_frameIndex: number): MemoryImage | undefined {
    return guardDecode(() => this._decodeFrame(_frameIndex));
  }

  private _decodeFrame(_frameIndex: number): MemoryImage | undefined {
    if (this._info === undefined) {
      return undefined;
    }

    const format = this._info.format;
    const width = this._info.width;
    const height = this._info.height;

    if (format === PnmFormat.pbm || format === PnmFormat.pbm4) {
      const image = new MemoryImage({
        width: width,
        height: height,
        numChannels: 1,
        format: Format.uint1,
      });
      if (format === PnmFormat.pbm4) {
        this._input!.skip(1);
        const rowBytes = (width + 7) >> 3;
        this.checkLength(rowBytes * height);
        for (let y = 0; y < height; ++y) {
          const row = this._input!.readRange(rowBytes).toUint8Array();
          for (let x = 0; x < width; ++x) {
            const bit = (row[x >> 3] >> (7 - (x & 7))) & 1;
            image.setPixelRgb(x, y, 1 - bit, 0, 0);
          }
        }
      } else {
        this.checkLength(width * height);
        for (const p of image) {
          this.skipSpace();
          if (this._input!.isEOS) {
            throw new LibError('Truncated PNM data');
          }
          p.r = this._input!.read() === 0x31 ? 0 : 1;
        }
      }
      return image;
    }

    const maxValue = this.parseNextInt();
    if (maxValue <= 0 || maxValue > 65535) {
      return undefined;
    }

    const binary = format === PnmFormat.pgm5 || format === PnmFormat.ppm6;
    const numChannels =
      format === PnmFormat.pgm2 || format === PnmFormat.pgm5 ? 1 : 3;
    const wide = binary && maxValue > 255;

    if (binary) {
      this._input!.skip(1);
    }
    this.checkLength(width * height * numChannels * (wide ? 2 : 1));

    const image = new MemoryImage({
      width: width,
      height: height,
      numChannels: numChannels,
      format: this.formatFromMaxValue(maxValue),
    });

    const formatMax = Math.trunc(image.maxChannelValue);
    const readValue = (): number => {
      const v = binary
        ? wide
          ? (this._input!.read() << 8) | this._input!.read()
          : this._input!.read()
        : this.parseNextInt();
      const c = v < 0 ? 0 : v > maxValue ? maxValue : v;
      return maxValue === formatMax
        ? c
        : Math.trunc((c * formatMax + (maxValue >> 1)) / maxValue);
    };

    for (const p of image) {
      if (numChannels === 1) {
        p.r = readValue();
      } else {
        const r = readValue();
        const g = readValue();
        const b = readValue();
        p.setRgb(r, g, b);
      }
    }
    return image;
  }

  /**
   * Checks that the input has at least the given number of bytes remaining.
   * @param {number} bytes The number of bytes needed.
   */
  private checkLength(bytes: number): void {
    if (this._input!.length < bytes) {
      throw new LibError('Truncated PNM data');
    }
  }
}
