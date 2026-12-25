/** @format */

import { Format } from '../color/format.js';
import { MemoryImage } from '../image/image.js';
import { MemoryImageDataFloat32 } from '../image/image-data-float32.js';
import { MemoryImageDataUint16 } from '../image/image-data-uint16.js';
import type { Pixel } from '../image/pixel.js';
import {
  OrientedSource,
  orientedWidth,
  orientedHeight,
} from './resize-bytes.js';

/**
 * Reads the rows of an image as doubles.
 */
export class ResizeSource {
  readonly image: MemoryImage;
  readonly width: number;
  readonly height: number;
  readonly channels: number;
  readonly bytes: OrientedSource | undefined;
  private pixel?: Pixel;

  constructor(image: MemoryImage, orientation: number) {
    this.image = image;
    this.width = orientedWidth(image, orientation);
    this.height = orientedHeight(image, orientation);
    this.channels = image.numChannels;
    this.bytes =
      image.format === Format.uint8
        ? new OrientedSource(image, orientation)
        : undefined;
  }

  /**
   * Reads pixels **x0** to **x1** of row **y** to the same positions of
   * **out**.
   * @param {number} y - The row to read.
   * @param {number} x0 - The first source X.
   * @param {number} x1 - The source X after the last one.
   * @param {Float64Array} out - The destination row.
   */
  read(y: number, x0: number, x1: number, out: Float64Array): void {
    const nc = this.channels;
    const start = x0 * nc;
    const end = x1 * nc;
    const bytes = this.bytes;
    const data = this.image.data;
    if (bytes !== undefined) {
      const src = bytes.bytes;
      const step = bytes.colStep;
      let si = bytes.row(y) + x0 * step;
      if (step === nc) {
        for (let i = start; i < end; ++i) {
          out[i] = src[si++];
        }
      } else {
        for (let i = start; i < end; si += step) {
          for (let c = 0; c < nc; ++c) {
            out[i++] = src[si + c];
          }
        }
      }
    } else if (
      data instanceof MemoryImageDataUint16 &&
      !this.image.hasPalette
    ) {
      const src = data.data;
      const row = y * this.width * nc;
      for (let i = start; i < end; ++i) {
        out[i] = src[row + i];
      }
    } else if (data instanceof MemoryImageDataFloat32) {
      const src = data.data;
      const row = y * this.width * nc;
      for (let i = start; i < end; ++i) {
        out[i] = src[row + i];
      }
    } else {
      for (let x = x0, i = start; x < x1; ++x) {
        const p = this.image.getPixel(x, y, this.pixel);
        this.pixel = p;
        if (nc === 2) {
          out[i++] = p.r;
          out[i++] = p.a;
        } else {
          const values = p.toArray();
          for (let c = 0; c < nc; ++c) {
            out[i++] = values[c];
          }
        }
      }
    }
  }

  /**
   * Whether pixels have different alpha, none of it negative, as signed and
   * float formats allow. Colors are only weighted by alpha if so.
   * @returns {boolean} True if alpha is mixed and non-negative.
   */
  hasMixedAlpha(): boolean {
    const nc = this.channels;
    if (nc % 2 === 1) {
      return false;
    }
    const bytes = this.bytes?.bytes;
    if (bytes !== undefined) {
      const first = bytes[nc - 1];
      for (let i = nc - 1, n = this.width * this.height * nc; i < n; i += nc) {
        if (bytes[i] !== first) {
          return true;
        }
      }
      return false;
    }
    let first: number | undefined = undefined;
    let isMixed = false;
    for (const p of this.image) {
      const a = p.a;
      first ??= a;
      isMixed = isMixed || a !== first;
      if (a < 0) {
        return false;
      }
    }
    return isMixed;
  }
}
