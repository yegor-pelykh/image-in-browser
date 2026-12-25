/** @format */

import { Format, FormatType } from '../color/format.js';
import { OutputBuffer } from '../common/output-buffer.js';
import { LibError } from '../error/lib-error.js';
import { ExifData } from '../exif/exif-data.js';
import { IfdDirectory } from '../exif/ifd-directory.js';
import { IfdUndefinedValue } from '../exif/ifd-value/ifd-undefined-value.js';
import { MemoryImage } from '../image/image.js';
import { checkEncode } from './check-encode.js';
import { Encoder, EncoderEncodeOptions } from './encoder.js';
import { TiffCompression } from './tiff/tiff-compression.js';
import { TiffFormat } from './tiff/tiff-format.js';
import { TiffPhotometricType } from './tiff/tiff-photometric-type.js';

/**
 * Encode a MemoryImage to the TIFF format.
 */
export class TiffEncoder implements Encoder {
  /**
   * Indicates if the encoder supports animation.
   */
  private _supportsAnimation = false;

  /**
   * Gets the value indicating whether the encoder supports animation.
   * @returns {boolean} True if animation is supported; otherwise, false.
   */
  public get supportsAnimation(): boolean {
    return this._supportsAnimation;
  }

  /**
   * Gets the sample format for the given image.
   * @param {MemoryImage} image - The image to get the sample format for.
   * @returns {number} The sample format.
   * @throws {LibError} If the format type is unknown.
   */
  private getSampleFormat(image: MemoryImage): number {
    switch (image.formatType) {
      case FormatType.uint:
        return TiffFormat.uint;
      case FormatType.int:
        return TiffFormat.int;
      case FormatType.float:
        return TiffFormat.float;
    }
    throw new LibError('Unknown TIFF format type.');
  }

  /**
   * Encodes the given image to the TIFF format.
   * @param {EncoderEncodeOptions} opt - The encoding options.
   * @param {MemoryImage} opt.image - The image to encode.
   * @param {boolean} [opt.singleFrame] - Whether to encode only the first frame (optional).
   * @param {boolean} [opt.skipExif] - Whether to skip embedding EXIF metadata (optional).
   * @returns {Uint8Array} The encoded image.
   */
  public encode(opt: EncoderEncodeOptions): Uint8Array {
    checkEncode(opt.image);
    const singleFrame = opt.singleFrame ?? false;
    const skipExif = opt.skipExif ?? false;
    const image = opt.image;

    const frames =
      singleFrame || image.frames.length === 0 ? [image] : image.frames;
    for (const frame of frames) {
      checkEncode(frame);
    }

    const exif = new ExifData();
    let size = 0;
    for (let i = 0; i < frames.length; ++i) {
      const ifd = new IfdDirectory();
      exif.set(`ifd${i}`, ifd);
      size += this.addFrame(ifd, frames[i], skipExif) + 0x2000;
      if (frames.length > 1) {
        ifd.set('SubfileType', 2);
        ifd.set('PageNumber', [i, frames.length]);
      }
    }

    const out = new OutputBuffer({ size: size });
    exif.write(out);

    return out.getBytes();
  }

  /**
   * Fills **ifd0** with the tags and pixel data of **image**, returning the
   * size of the pixel data.
   * @param {IfdDirectory} ifd0 - The IFD to fill.
   * @param {MemoryImage} image - The frame to encode.
   * @param {boolean} skipExif - Whether to skip copying the source EXIF.
   * @returns {number} The size of the pixel data.
   */
  private addFrame(
    ifd0: IfdDirectory,
    image: MemoryImage,
    skipExif: boolean
  ): number {
    let frame = image;

    if (frame.exifData.size > 0 && !skipExif) {
      ifd0.copyFrom(frame.exifData.imageIfd);
    }

    let allOpaque = true;
    if (frame.hasPalette && frame.numChannels === 4) {
      for (const p of frame) {
        if (p.aNormalized !== 1) {
          allOpaque = false;
          break;
        }
      }
    }
    const keepsFormat = frame.hasPalette
      ? frame.numChannels === 3 || (frame.numChannels === 4 && allOpaque)
      : frame.numChannels === 1;

    if (
      frame.isHdrFormat ||
      (frame.hasPalette && frame.numChannels < 3) ||
      (frame.bitsPerChannel < 8 && !keepsFormat)
    ) {
      frame = frame.convert({ format: Format.uint8 });
    }

    const type =
      frame.numChannels === 1 || (frame.numChannels === 2 && !frame.hasPalette)
        ? TiffPhotometricType.blackIsZero
        : frame.hasPalette
          ? TiffPhotometricType.palette
          : TiffPhotometricType.rgb;

    const nc = frame.numChannels;

    ifd0.set('ImageWidth', frame.width);
    ifd0.set('ImageHeight', frame.height);
    ifd0.set('BitsPerSample', frame.bitsPerChannel);
    ifd0.set('SampleFormat', this.getSampleFormat(frame));
    ifd0.set('SamplesPerPixel', frame.hasPalette ? 1 : nc);
    ifd0.set('Compression', TiffCompression.none);
    ifd0.set('PhotometricInterpretation', type);
    ifd0.set('RowsPerStrip', frame.height);
    ifd0.set('PlanarConfiguration', 1);
    for (const tag of TiffEncoder.staleLayoutTags) {
      ifd0.set(tag, undefined);
    }
    if (!frame.hasPalette && (nc === 2 || nc === 4)) {
      ifd0.set('ExtraSamples', 2);
    }
    ifd0.set('StripByteCounts', frame.byteLength);
    let pixels = frame.toUint8Array();
    if (pixels.length <= 4) {
      const padded = new Uint8Array(5);
      padded.set(pixels, 0);
      pixels = padded;
    }
    ifd0.set('StripOffsets', new IfdUndefinedValue(pixels));

    if (frame.hasPalette) {
      const p = frame.palette!;
      const numCh = 3;
      const numC = 1 << frame.bitsPerChannel;
      const numUsed = Math.min(numC, p.numColors);
      const colorMap = new Uint16Array(numC * numCh);
      for (let c = 0; c < numCh; ++c) {
        for (let i = 0; i < numUsed; ++i) {
          colorMap[c * numC + i] = Math.trunc(p.get(i, c)) << 8;
        }
      }

      ifd0.set('ColorMap', colorMap);
    }

    return frame.byteLength;
  }

  /**
   * The layout and codec tags copied from the source EXIF no longer describe
   * the uncompressed strip data written by the encoder, and strict readers
   * reject them.
   */
  private static readonly staleLayoutTags: (string | number)[] = [
    'TileWidth',
    'TileLength',
    'TileOffsets',
    'TileByteCounts',
    'SubfileType',
    'OldSubfileType',
    'PageNumber',
    'ExtraSamples',
    'ColorMap',
    'Predictor',
    'FillOrder',
    'T4Options',
    'T6Options',
    'YCbCrCoefficients',
    'YCbCrSubSampling',
    'YCbCrPositioning',
    'JPEGProc',
    'JPEGInterchangeFormat',
    'JPEGInterchangeFormatLength',
    // SubIFDs
    0x014a,
    // JPEGTables
    0x015b,
  ];
}
