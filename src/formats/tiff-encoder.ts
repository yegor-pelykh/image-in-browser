/** @format */

import { Format, FormatType } from '../color/format.js';
import { OutputBuffer } from '../common/output-buffer.js';
import { LibError } from '../error/lib-error.js';
import { ExifData } from '../exif/exif-data.js';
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
   * @param {boolean} [opt.skipExif] - Whether to skip embedding EXIF metadata (optional).
   * @returns {Uint8Array} The encoded image.
   */
  public encode(opt: EncoderEncodeOptions): Uint8Array {
    checkEncode(opt.image);
    const skipExif = opt.skipExif ?? false;
    let image = opt.image;

    // TIFF is really just an EXIF structure (or, really, EXIF is just a TIFF
    // structure).

    const exif = new ExifData();
    if (image.exifData.size > 0 && !skipExif) {
      exif.imageIfd.copyFrom(image.exifData.imageIfd);
    }

    // TODO: support encoding HDR images to TIFF.
    if (image.isHdrFormat) {
      image = image.convert({
        format: Format.uint8,
      });
    }

    const type =
      image.numChannels === 1
        ? TiffPhotometricType.blackIsZero
        : image.hasPalette
          ? TiffPhotometricType.palette
          : TiffPhotometricType.rgb;

    const nc = image.numChannels;

    const ifd0 = exif.imageIfd;
    ifd0.set('ImageWidth', image.width);
    ifd0.set('ImageHeight', image.height);
    ifd0.set('BitsPerSample', image.bitsPerChannel);
    ifd0.set('SampleFormat', this.getSampleFormat(image));
    ifd0.set('SamplesPerPixel', image.hasPalette ? 1 : nc);
    ifd0.set('Compression', TiffCompression.none);
    ifd0.set('PhotometricInterpretation', type);
    ifd0.set('RowsPerStrip', image.height);
    ifd0.set('PlanarConfiguration', 1);
    for (const tag of TiffEncoder.staleLayoutTags) {
      ifd0.set(tag, undefined);
    }
    if (!image.hasPalette && (nc === 2 || nc === 4)) {
      ifd0.set('ExtraSamples', 2);
    }
    ifd0.set('StripByteCounts', image.byteLength);
    // The pixel data is written straight from the image, without a copy.
    ifd0.set('StripOffsets', new IfdUndefinedValue(image.toUint8Array()));

    if (image.hasPalette) {
      const p = image.palette!;
      // Only support RGB palettes
      const numCh = 3;
      const numC = p.numColors;
      const colorMap = new Uint16Array(numC * numCh);
      for (let c = 0, ci = 0; c < numCh; ++c) {
        for (let i = 0; i < numC; ++i) {
          colorMap[ci++] = Math.trunc(p.get(i, c)) << 8;
        }
      }

      ifd0.set('ColorMap', colorMap);
    }

    const out = new OutputBuffer({ size: image.byteLength + 0x2000 });

    exif.write(out);

    return out.getBytes();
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
