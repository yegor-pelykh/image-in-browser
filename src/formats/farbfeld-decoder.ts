/** @format */

import { Format } from '../color/format.js';
import { InputBuffer } from '../common/input-buffer.js';
import { LibError } from '../error/lib-error.js';
import { MemoryImage } from '../image/image.js';
import { MemoryImageDataUint16 } from '../image/image-data-uint16.js';
import { Decoder, DecoderDecodeOptions, defaultMaxPixels } from './decoder.js';
import { DecodeInfo } from './decode-info.js';
import { guardDecode } from './guard-decode.js';
import { ImageFormat } from './image-format.js';
import { checkPixels } from './max-pixels.js';
import { FarbfeldInfo } from './farbfeld-info.js';

/**
 * Decode a farbfeld image, which is always 16-bit RGBA.
 *
 * See <https://tools.suckless.org/farbfeld/>.
 */
export class FarbfeldDecoder implements Decoder {
  private static readonly magic = new Uint8Array([
    0x66, 0x61, 0x72, 0x62, 0x66, 0x65, 0x6c, 0x64,
  ]);
  private static readonly headerSize = 16;

  private info?: FarbfeldInfo;
  private bytes?: Uint8Array;
  private readonly maxPixelsValue: number;

  /**
   * The maximum number of pixels (width * height) of the image. Larger
   * images throw a {@link LibError}. A value <= 0 disables the limit.
   */
  public get maxPixels(): number {
    return this.maxPixelsValue;
  }

  /**
   * Creates a FarbfeldDecoder.
   * @param {number} [maxPixels] - The maximum number of pixels (width * height)
   * to decode. If not given, {@link defaultMaxPixels} is used.
   */
  constructor(maxPixels?: number) {
    this.maxPixelsValue = maxPixels ?? defaultMaxPixels;
  }

  /** Gets the image format. */
  get format(): ImageFormat {
    return ImageFormat.farbfeld;
  }

  /** Gets the number of frames that can be decoded. */
  public get numFrames(): number {
    return this.info !== undefined ? 1 : 0;
  }

  /**
   * Is the given file a valid farbfeld image?
   * @param {Uint8Array} bytes - The file data.
   * @returns {boolean} True if the file is a valid farbfeld image.
   */
  public isValidFile(bytes: Uint8Array): boolean {
    if (bytes.length < FarbfeldDecoder.headerSize) {
      return false;
    }
    for (let i = 0; i < FarbfeldDecoder.magic.length; ++i) {
      if (bytes[i] !== FarbfeldDecoder.magic[i]) {
        return false;
      }
    }
    return true;
  }

  /**
   * Start decoding the farbfeld image.
   * @param {Uint8Array} bytes - The file data.
   * @returns {DecodeInfo | undefined} The farbfeld information or undefined if invalid.
   */
  public startDecode(bytes: Uint8Array): DecodeInfo | undefined {
    return guardDecode(() => this.startDecodeImpl(bytes));
  }

  private startDecodeImpl(bytes: Uint8Array): DecodeInfo | undefined {
    this.info = undefined;
    this.bytes = undefined;
    if (!this.isValidFile(bytes)) {
      return undefined;
    }

    const header = new InputBuffer<Uint8Array>({
      buffer: bytes,
      offset: 8,
      bigEndian: true,
    });
    const width = header.readUint32();
    const height = header.readUint32();
    checkPixels(width, height, this.maxPixelsValue);

    this.bytes = bytes;
    this.info = new FarbfeldInfo(width, height);
    return this.info;
  }

  /**
   * Decode a specific frame from the farbfeld image.
   * @param {number} _frameIndex - The frame index.
   * @returns {MemoryImage | undefined} The decoded image.
   */
  public decodeFrame(_frameIndex: number): MemoryImage | undefined {
    return guardDecode(() => this.decodeFrameImpl());
  }

  private decodeFrameImpl(): MemoryImage | undefined {
    const info = this.info;
    const bytes = this.bytes;
    if (info === undefined || bytes === undefined) {
      return undefined;
    }

    if (
      Math.floor((bytes.length - FarbfeldDecoder.headerSize) / 8 / info.width) <
      info.height
    ) {
      throw new LibError('Truncated farbfeld image');
    }

    const image = new MemoryImage({
      width: info.width,
      height: info.height,
      format: Format.uint16,
      numChannels: 4,
    });

    const samples = (image.data as MemoryImageDataUint16).data;
    const data = new InputBuffer<Uint8Array>({
      buffer: bytes,
      offset: FarbfeldDecoder.headerSize,
      bigEndian: true,
    });
    for (let i = 0, n = samples.length; i < n; ++i) {
      samples[i] = data.readUint16();
    }
    return image;
  }

  /**
   * Decode a farbfeld image.
   * @param {DecoderDecodeOptions} opt - The decode options.
   * @param {Uint8Array} opt.bytes - The file data.
   * @param {number} [opt.frameIndex] - The frame index to decode.
   * @returns {MemoryImage | undefined} The decoded image or undefined if decoding fails.
   */
  public decode(opt: DecoderDecodeOptions): MemoryImage | undefined {
    if (this.startDecode(opt.bytes) === undefined) {
      return undefined;
    }
    return this.decodeFrame(opt.frameIndex ?? 0);
  }
}
