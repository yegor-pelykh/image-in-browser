/** @format */

import { Format } from '../color/format.js';
import { MemoryImage } from '../image/image.js';

/**
 * The quantizers and ditherers read 8-bit red, green and blue values, so
 * converts any other format, and grayscale images, to that.
 * @param {MemoryImage} image - The image to convert.
 * @returns {MemoryImage} An 8-bit RGB(A) image.
 */
export function toRgb8(image: MemoryImage): MemoryImage {
  if (image.format === Format.uint8 && image.numChannels >= 3) {
    return image;
  }
  const converted = image.convert({
    format: Format.uint8,
    numChannels: image.numChannels === 4 ? 4 : 3,
    skipAnimation: true,
  });
  converted.frameIndex = image.frameIndex;
  return converted;
}
