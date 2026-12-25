/** @format */

import type { MemoryImage } from '../image/image.js';

/**
 * True if the frames of **image** don't all have the same size.
 * @param {MemoryImage} image - The image to check.
 * @returns {boolean} True if the frames have different sizes.
 */
export function hasMixedFrameSizes(image: MemoryImage): boolean {
  return image.frames.some(
    (f) => f.width !== image.width || f.height !== image.height
  );
}

/**
 * The frame of **image** with the most pixels, the first of them if several
 * do.
 * @param {MemoryImage} image - The image whose frames to inspect.
 * @returns {MemoryImage} The largest frame.
 */
export function largestFrame(image: MemoryImage): MemoryImage {
  return image.frames.reduce((a, b) =>
    b.width * b.height > a.width * a.height ? b : a
  );
}
