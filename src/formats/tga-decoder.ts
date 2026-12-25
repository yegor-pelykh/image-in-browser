/** @format */

import { Transform } from '../transform/transform.js';
import { InputBuffer } from '../common/input-buffer.js';
import { MemoryImage } from '../image/image.js';
import { Palette } from '../image/palette.js';
import { Decoder, DecoderDecodeOptions, defaultMaxPixels } from './decoder.js';
import { guardDecode } from './guard-decode.js';
import { ImageFormat } from './image-format.js';
import { checkPixels } from './max-pixels.js';
import { TgaImageType } from './tga/tga-image-type.js';
import { TgaInfo } from './tga/tga-info.js';

/**
 * Decode a TGA image. This supports uncompressed and RLE color-mapped and
 * true-color images, as well as 8-bit grayscale images. 16-bit grayscale
 * (grayscale+alpha) is not supported and decodes to undefined.
 */
export class TgaDecoder implements Decoder {
  /**
   * Input buffer for the TGA image.
   */
  private _input: InputBuffer<Uint8Array> | undefined = undefined;

  /**
   * Information about the TGA image.
   */
  private _info: TgaInfo | undefined = undefined;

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
   * Create a TGA decoder.
   * @param {number} [maxPixels] - The maximum number of pixels (width * height)
   * to decode. If not given, {@link defaultMaxPixels} is used.
   */
  constructor(maxPixels?: number) {
    this._maxPixels = maxPixels ?? defaultMaxPixels;
  }

  /**
   * Get the image format.
   * @returns {ImageFormat} The image format.
   */
  get format(): ImageFormat {
    return ImageFormat.tga;
  }

  /**
   * Get the number of frames in the image.
   * @returns {number} The number of frames.
   */
  public get numFrames(): number {
    return this._info !== undefined ? 1 : 0;
  }

  /**
   * Decode the color map of the TGA image.
   * @param {Uint8Array} colorMap - The color map data.
   * @param {Palette} palette - The palette to store the decoded colors.
   */
  private decodeColorMap(colorMap: Uint8Array, palette: Palette): void {
    if (this._info === undefined || this._input === undefined) {
      return;
    }

    const cm = new InputBuffer<Uint8Array>({
      buffer: colorMap,
    });

    if (this._info.colorMapDepth === 16) {
      const color = this._input.readUint16();
      const r = (color & 0x7c00) >>> 7;
      const g = (color & 0x3e0) >>> 2;
      const b = (color & 0x1f) << 3;
      const a = (color & 0x8000) !== 0 ? 0 : 255;
      for (let i = 0; i < this._info.colorMapLength; ++i) {
        palette.setRed(i, r);
        palette.setGreen(i, g);
        palette.setBlue(i, b);
        palette.setAlpha(i, a);
      }
    } else {
      const hasAlpha = this._info.colorMapDepth === 32;
      for (let i = 0; i < this._info.colorMapLength; ++i) {
        const b = cm.read();
        const g = cm.read();
        const r = cm.read();
        const a = hasAlpha ? cm.read() : 255;
        palette.setRed(i, r);
        palette.setGreen(i, g);
        palette.setBlue(i, b);
        palette.setAlpha(i, a);
      }
    }
  }

  /**
   * Decode the RLE compressed TGA image.
   * @returns {MemoryImage | undefined} The decoded image or undefined if decoding fails.
   */
  private decodeRle(): MemoryImage | undefined {
    if (this._info === undefined || this._input === undefined) {
      return undefined;
    }

    this._input.offset = this._info.imageOffset;

    const bpp = this._info.pixelDepth;
    const hasAlpha = bpp === 16 || bpp === 32;
    const isGray = this._info.imageType === TgaImageType.grayRle;
    const image = new MemoryImage({
      width: this._info.width,
      height: this._info.height,
      numChannels: isGray ? 1 : hasAlpha ? 4 : 3,
      withPalette: this._info.hasColorMap,
    });

    const rleBit = 0x80;
    const rleMask = 0x7f;

    if (image.palette !== undefined && this._info.colorMap !== undefined) {
      this.decodeColorMap(this._info.colorMap, image.palette);
    }

    const w = image.width;
    const h = image.height;
    let y = h - 1;
    let x = 0;
    while (!this._input.isEOS && y >= 0) {
      const c = this._input.read();
      const count = (c & rleMask) + 1;

      if ((c & rleBit) !== 0) {
        if (bpp === 8) {
          const r = this._input.read();
          for (let i = 0; i < count; ++i) {
            image.setPixelR(x++, y, r);
            if (x >= w) {
              x = 0;
              y--;
              if (y < 0) {
                break;
              }
            }
          }
        } else if (bpp === 16) {
          const color = this._input.readUint16();
          const r = (color & 0x7c00) >>> 7;
          const g = (color & 0x3e0) >>> 2;
          const b = (color & 0x1f) << 3;
          const a = (color & 0x8000) !== 0 ? 0 : 255;
          for (let i = 0; i < count; ++i) {
            image.setPixelRgba(x++, y, r, g, b, a);
            if (x >= w) {
              x = 0;
              y--;
              if (y < 0) {
                break;
              }
            }
          }
        } else {
          const b = this._input.read();
          const g = this._input.read();
          const r = this._input.read();
          const a = hasAlpha ? this._input.read() : 255;
          for (let i = 0; i < count; ++i) {
            image.setPixelRgba(x++, y, r, g, b, a);
            if (x >= w) {
              x = 0;
              y--;
              if (y < 0) {
                break;
              }
            }
          }
        }
      } else {
        if (bpp === 8) {
          for (let i = 0; i < count; ++i) {
            const r = this._input.read();
            image.setPixelR(x++, y, r);
            if (x >= w) {
              x = 0;
              y--;
              if (y < 0) {
                break;
              }
            }
          }
        } else if (bpp === 16) {
          for (let i = 0; i < count; ++i) {
            const color = this._input.readUint16();
            const r = (color & 0x7c00) >>> 7;
            const g = (color & 0x3e0) >>> 2;
            const b = (color & 0x1f) << 3;
            const a = (color & 0x8000) !== 0 ? 0 : 255;
            image.setPixelRgba(x++, y, r, g, b, a);
            if (this._input.isEOS) {
              break;
            }
            if (x >= w) {
              x = 0;
              y--;
              if (y < 0) {
                break;
              }
            }
          }
        } else {
          for (let i = 0; i < count; ++i) {
            const b = this._input.read();
            const g = this._input.read();
            const r = this._input.read();
            const a = hasAlpha ? this._input.read() : 255;
            image.setPixelRgba(x++, y, r, g, b, a);
            if (x >= w) {
              x = 0;
              y--;
              if (y < 0) {
                break;
              }
            }
          }
        }
      }

      if (x >= w) {
        x = 0;
        y--;
        if (y < 0) {
          break;
        }
      }
    }

    return image;
  }

  /**
   * Decode the RGB TGA image.
   * @returns {MemoryImage | undefined} The decoded image or undefined if decoding fails.
   */
  private decodeRgb(): MemoryImage | undefined {
    if (this._info === undefined || this._input === undefined) {
      return undefined;
    }

    this._input.offset = this._info.imageOffset;

    const bpp = this._info.pixelDepth;
    const hasAlpha =
      bpp === 16 ||
      bpp === 32 ||
      (this._info.hasColorMap &&
        (this._info.colorMapDepth === 16 || this._info.colorMapDepth === 32));
    const isGray = this._info.imageType === TgaImageType.gray;

    const image = new MemoryImage({
      width: this._info.width,
      height: this._info.height,
      numChannels: isGray ? 1 : hasAlpha ? 4 : 3,
      withPalette: this._info.hasColorMap,
    });

    if (this._info.hasColorMap) {
      this.decodeColorMap(this._info.colorMap!, image.palette!);
    }

    if (bpp === 8) {
      for (let y = image.height - 1; y >= 0; --y) {
        for (let x = 0; x < image.width; ++x) {
          const index = this._input.read();
          image.setPixelR(x, y, index);
        }
      }
    } else if (bpp === 16) {
      for (let y = image.height - 1; y >= 0; --y) {
        for (let x = 0; x < image.width; ++x) {
          const color = this._input.readUint16();
          const r = (color & 0x7c00) >>> 7;
          const g = (color & 0x3e0) >>> 2;
          const b = (color & 0x1f) << 3;
          const a = (color & 0x8000) !== 0 ? 0 : 255;
          image.setPixelRgba(x, y, r, g, b, a);
        }
      }
    } else {
      for (let y = image.height - 1; y >= 0; --y) {
        for (let x = 0; x < image.width; ++x) {
          const b = this._input.read();
          const g = this._input.read();
          const r = this._input.read();
          const a = hasAlpha ? this._input.read() : 255;
          image.setPixelRgba(x, y, r, g, b, a);
        }
      }
    }

    return image;
  }

  /**
   * Is the given file a valid TGA image?
   * @param {Uint8Array} bytes - The file data.
   * @returns {boolean} True if the file is a valid TGA image, false otherwise.
   */
  public isValidFile(bytes: Uint8Array): boolean {
    const input = new InputBuffer<Uint8Array>({
      buffer: bytes,
    });

    this._info = new TgaInfo();
    this._info.read(input);
    return this._info.isValid();
  }

  /**
   * Start decoding the TGA image.
   * @param {Uint8Array} bytes - The file data.
   * @returns {TgaInfo | undefined} The TGA image information or undefined if decoding fails.
   */
  public startDecode(bytes: Uint8Array): TgaInfo | undefined {
    return guardDecode(() => this._startDecode(bytes));
  }

  private _startDecode(bytes: Uint8Array): TgaInfo | undefined {
    this._info = new TgaInfo();
    this._input = new InputBuffer<Uint8Array>({ buffer: bytes });

    const header = this._input.readRange(18);
    this._info.read(header);
    if (
      !this._info.isValid() ||
      this._info.width < 1 ||
      this._info.height < 1
    ) {
      return undefined;
    }

    this._input.skip(this._info.idLength);

    // Decode colormap
    if (this._info.hasColorMap) {
      const size = this._info.colorMapLength * (this._info.colorMapDepth >>> 3);
      this._info.colorMap = this._input.readRange(size).toUint8Array();
    }

    this._info.imageOffset = this._input.offset;

    return this._info;
  }

  /**
   * Decode the TGA image.
   * @param {DecoderDecodeOptions} opt - The decode options.
   * @param {Uint8Array} opt.bytes - The file data.
   * @param {number} [opt.frameIndex] - The frame index to decode.
   * @returns {MemoryImage | undefined} The decoded image or undefined if decoding fails.
   */
  public decode(opt: DecoderDecodeOptions): MemoryImage | undefined {
    return guardDecode(() => this._decode(opt));
  }

  private _decode(opt: DecoderDecodeOptions): MemoryImage | undefined {
    const bytes = opt.bytes;

    if (this.startDecode(bytes) === undefined) {
      return undefined;
    }

    return this.decodeFrame(opt.frameIndex ?? 0);
  }

  /**
   * Decode a specific frame of the TGA image.
   * @param {number} _frameIndex - The frame index to decode.
   * @returns {MemoryImage | undefined} The decoded image or undefined if decoding fails.
   */
  public decodeFrame(_frameIndex: number): MemoryImage | undefined {
    return guardDecode(() => this._decodeFrame(_frameIndex));
  }

  private _decodeFrame(_frameIndex: number): MemoryImage | undefined {
    if (this._info === undefined || this._input === undefined) {
      return undefined;
    }

    checkPixels(this._info.width, this._info.height, this._maxPixels);
    let image: MemoryImage | undefined = undefined;
    if (this._info.imageType === TgaImageType.rgb) {
      image = this.decodeRgb();
    } else if (
      this._info.imageType === TgaImageType.rgbRle ||
      this._info.imageType === TgaImageType.paletteRle
    ) {
      image = this.decodeRle();
    } else if (this._info.imageType === TgaImageType.palette) {
      image = this.decodeRgb();
    } else if (this._info.pixelDepth === 8) {
      // 8-bit grayscale is read like the 8-bit palette indices.
      if (this._info.imageType === TgaImageType.gray) {
        image = this.decodeRgb();
      } else if (this._info.imageType === TgaImageType.grayRle) {
        image = this.decodeRle();
      }
    }

    if (image === undefined) {
      return undefined;
    }

    switch (this._info.screenOrigin) {
      case 1:
        return Transform.flipHorizontal({ image });
      case 2:
        return Transform.flipVertical({ image });
      case 3:
        return Transform.flipHorizontalVertical({ image });
    }

    return image;
  }
}
