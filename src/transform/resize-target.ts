/** @format */

import { FormatType } from '../color/format.js';
import { MemoryImage } from '../image/image.js';
import { MemoryImageDataFloat32 } from '../image/image-data-float32.js';
import { MemoryImageDataUint16 } from '../image/image-data-uint16.js';
import { MemoryImageDataUint8 } from '../image/image-data-uint8.js';
import type { Pixel } from '../image/pixel.js';

/**
 * Writes the rows of an image, seen as **width** pixels wide.
 */
export class ResizeTarget {
  readonly image: MemoryImage;
  readonly width: number;
  private readonly low: number;
  private readonly high: number;
  private pixel?: Pixel;

  constructor(image: MemoryImage, width: number) {
    this.image = image;
    this.width = width;
    this.low =
      image.formatType === FormatType.int ? -image.maxChannelValue - 1 : 0;
    this.high = image.maxChannelValue;
  }

  private round(v: number): number {
    return Math.round(
      v <= this.low ? this.low : v >= this.high ? this.high : v
    );
  }

  /**
   * Writes the **w** pixels of **row** to (**x**, **y**).
   * @param {number} x - The destination X coordinate.
   * @param {number} y - The destination Y coordinate.
   * @param {number} w - The number of pixels.
   * @param {Float64Array} row - The pixel values.
   */
  write(x: number, y: number, w: number, row: Float64Array): void {
    const nc = this.image.numChannels;
    const n = w * nc;
    const data = this.image.data;
    let di = (y * this.width + x) * nc;
    if (data instanceof MemoryImageDataUint8) {
      const out = data.data;
      for (let i = 0; i < n; ++i) {
        const v = row[i];
        out[di++] = v <= 0 ? 0 : v >= 255 ? 255 : Math.trunc(v + 0.5);
      }
    } else if (data instanceof MemoryImageDataUint16) {
      const out = data.data;
      for (let i = 0; i < n; ++i) {
        const v = row[i];
        out[di++] = v <= 0 ? 0 : v >= 65535 ? 65535 : Math.trunc(v + 0.5);
      }
    } else if (data instanceof MemoryImageDataFloat32) {
      const out = data.data;
      for (let i = 0; i < n; ++i) {
        out[di++] = row[i];
      }
    } else {
      const isFloat = this.image.formatType === FormatType.float;
      for (let i = 0, px = x; i < n; ++px) {
        const p = this.image.getPixel(px, y, this.pixel);
        this.pixel = p;
        for (let c = 0; c < nc; ++c, ++i) {
          p.setChannel(c, isFloat ? row[i] : this.round(row[i]));
        }
      }
    }
  }
}
