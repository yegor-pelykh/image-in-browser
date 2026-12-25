/** @format */

import { Format } from '../color/format.js';
import { OutputBuffer } from '../common/output-buffer.js';
import { MemoryImage } from '../image/image.js';
import { MemoryImageDataUint16 } from '../image/image-data-uint16.js';
import { checkEncode } from './check-encode.js';
import { Encoder, EncoderEncodeOptions } from './encoder.js';

/**
 * Encode a farbfeld image, which is always 16-bit RGBA. Images in other
 * formats are converted.
 *
 * See <https://tools.suckless.org/farbfeld/>.
 */
export class FarbfeldEncoder implements Encoder {
  /** Gets whether this encoder supports animation. */
  public get supportsAnimation(): boolean {
    return false;
  }

  /**
   * Encode an image to the farbfeld format.
   * @param {EncoderEncodeOptions} opt - The encoding options.
   * @param {MemoryImage} opt.image - The image to encode.
   * @returns {Uint8Array} The encoded farbfeld bytes.
   */
  public encode(opt: EncoderEncodeOptions): Uint8Array {
    checkEncode(opt.image);
    let image = opt.image;
    if (
      image.format !== Format.uint16 ||
      image.numChannels !== 4 ||
      image.hasPalette
    ) {
      image = image.convert({
        format: Format.uint16,
        numChannels: 4,
        skipAnimation: true,
      });
    }

    const samples = (image.data as MemoryImageDataUint16).data;
    const n = image.width * image.height * 4;
    const out = new OutputBuffer({
      size: 16 + n * 2,
      bigEndian: true,
    });
    out.writeBytes(
      new Uint8Array([0x66, 0x61, 0x72, 0x62, 0x66, 0x65, 0x6c, 0x64])
    );
    out.writeUint32(image.width);
    out.writeUint32(image.height);
    for (let i = 0; i < n; ++i) {
      out.writeUint16(samples[i]);
    }
    return out.getBytes();
  }
}
