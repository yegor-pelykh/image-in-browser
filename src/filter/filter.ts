/** @format */

import { Channel } from '../color/channel.js';
import type { Color } from '../color/color.js';
import { ColorRgba8 } from '../color/color-rgba8.js';
import { Interpolation } from '../common/interpolation.js';
import { MathUtils } from '../common/math-utils.js';
import { withoutPalette, withoutPalettes } from '../common/without-palette.js';
import { toRgb8 } from '../common/to-rgb8.js';
import { NeuralQuantizer } from '../image/neural-quantizer.js';
import { OctreeQuantizer } from '../image/octree-quantizer.js';
import type { Quantizer } from '../image/quantizer.js';
import { RandomUtils } from '../common/random-utils.js';
import { Draw } from '../draw/draw.js';
import { MemoryImage } from '../image/image.js';
import {
  bayerMatrices,
  errorDiffusionKernels,
  DitherKernel,
} from './dither-kernel.js';
import { NoiseType } from './noise-type.js';
import { PixelateMode } from './pixelate-mode.js';
import { QuantizeMethod } from './quantize-method.js';
import { SeparableKernel } from './separable-kernel.js';
import { ColorUtils } from '../color/color-utils.js';
import { SolarizeMode } from './solarize-mode.js';
import { BinaryQuantizer } from '../image/binary-quantizer.js';
import { ContrastMode } from './contrast-mode.js';
import { HistogramEqualizeMode } from './histogram-equalize-mode.js';
import { Format, FormatType } from '../color/format.js';
import { ArrayUtils } from '../common/array-utils.js';
import { DitherScanOrder } from './dither-scan-order.js';
import { reflectIndex } from './reflect-index.js';
import { PaletteUint8 } from '../image/palette-uint8.js';
import type { Pixel } from '../image/pixel.js';
import { MemoryImageDataFloat32 } from '../image/image-data-float32.js';
import { filterLinear, linearColor } from '../common/linear-rgb.js';

/**
 * A fast path for uint8 images, giving the same result as
 * {@link SeparableKernel.apply}: each channel is filtered horizontally and
 * stored as uint8, then filtered vertically, summing the taps in the same
 * order.
 *
 * The vertical pass writes each row in place, so instead of a whole image of
 * horizontal results it keeps a ring of the 2 * size + 1 rows it needs. The
 * rows it reads (including reflected ones) are always within that window, and
 * the source rows still to be filtered horizontally are below the row being
 * written.
 *
 * Returns false if the frame isn't uint8, or is a single row or column, which
 * {@link SeparableKernel.apply} leaves unchanged.
 * @param {MemoryImage} frame - The frame to convolve.
 * @param {SeparableKernel} kernel - The kernel to apply.
 * @returns {boolean} True if the fast path was used.
 */
function convolveUint8(frame: MemoryImage, kernel: SeparableKernel): boolean {
  const size = kernel.size;
  const w = frame.width;
  const h = frame.height;
  if (frame.format !== Format.uint8 || w < 2 || h < 2) {
    return false;
  }

  const data = frame.data!.toUint8Array();
  const nc = frame.data!.numChannels;
  const stride = frame.data!.rowStride;
  const taps = 2 * size + 1;
  const k = new Float64Array(taps);
  for (let i = 0; i < taps; ++i) {
    k[i] = kernel.getCoefficient(i);
  }

  // The source pixel of each position of a row padded by size pixels on each
  // side, reflecting past the edges.
  const padSource = new Int32Array(w + 2 * size);
  for (let x = -size; x < w + size; ++x) {
    padSource[x + size] = reflectIndex(w, x) * nc;
  }
  const padded = new Uint8Array((w + 2 * size) * nc);

  const ring = new Uint8Array(taps * stride);
  const acc = new Float64Array(stride);
  const rowOffsets = new Int32Array(taps);
  let nextRow = 0;

  for (let y = 0; y < h; ++y) {
    // Filter the source rows the window needs horizontally.
    const last = y + size < h ? y + size : h - 1;
    for (; nextRow <= last; ++nextRow) {
      padRow(data, nextRow * stride, padded, padSource, nc);
      filterRow(padded, ring, (nextRow % taps) * stride, stride, nc, k, acc);
    }

    for (let j = 0; j < taps; ++j) {
      rowOffsets[j] = (reflectIndex(h, y + j - size) % taps) * stride;
    }
    filterColumn(ring, rowOffsets, data, y * stride, stride, k, acc);
  }

  return true;
}

/**
 * The same as {@link convolveUint8} for float32 images, which also store the
 * horizontal results as float32, so it gives the same values as
 * {@link SeparableKernel.apply}.
 * @param {MemoryImage} frame - The frame to convolve.
 * @param {SeparableKernel} kernel - The kernel to apply.
 * @returns {boolean} True if the fast path was used.
 */
function convolveFloat32(frame: MemoryImage, kernel: SeparableKernel): boolean {
  const size = kernel.size;
  const w = frame.width;
  const h = frame.height;
  if (frame.format !== Format.float32 || frame.hasPalette || w < 2 || h < 2) {
    return false;
  }

  const data = (frame.data as MemoryImageDataFloat32).data;
  const nc = frame.numChannels;
  const stride = w * nc;
  const taps = 2 * size + 1;
  const k = new Float64Array(taps);
  for (let i = 0; i < taps; ++i) {
    k[i] = kernel.getCoefficient(i);
  }

  const padSource = new Int32Array(w + 2 * size);
  for (let x = -size; x < w + size; ++x) {
    padSource[x + size] = reflectIndex(w, x) * nc;
  }
  const padded = new Float32Array((w + 2 * size) * nc);

  const ring = new Float32Array(taps * stride);
  const acc = new Float64Array(stride);
  const rowOffsets = new Int32Array(taps);
  let nextRow = 0;

  for (let y = 0; y < h; ++y) {
    const last = y + size < h ? y + size : h - 1;
    for (; nextRow <= last; ++nextRow) {
      const s = nextRow * stride;
      for (let x = 0, i = 0; x < padSource.length; ++x) {
        const si = s + padSource[x];
        for (let ch = 0; ch < nc; ++ch) {
          padded[i++] = data[si + ch];
        }
      }
      const o = (nextRow % taps) * stride;
      const c0 = k[0];
      for (let i = 0; i < stride; ++i) {
        acc[i] = c0 * padded[i];
      }
      for (let j = 1; j < taps; ++j) {
        const c = k[j];
        const po = j * nc;
        for (let i = 0; i < stride; ++i) {
          acc[i] += c * padded[po + i];
        }
      }
      for (let i = 0; i < stride; ++i) {
        ring[o + i] = acc[i];
      }
    }

    for (let j = 0; j < taps; ++j) {
      rowOffsets[j] = (reflectIndex(h, y + j - size) % taps) * stride;
    }
    const c0 = k[0];
    const o0 = rowOffsets[0];
    for (let i = 0; i < stride; ++i) {
      acc[i] = c0 * ring[o0 + i];
    }
    for (let j = 1; j < taps; ++j) {
      const c = k[j];
      const o = rowOffsets[j];
      for (let i = 0; i < stride; ++i) {
        acc[i] += c * ring[o + i];
      }
    }
    const d = y * stride;
    for (let i = 0; i < stride; ++i) {
      data[d + i] = acc[i];
    }
  }

  return true;
}

/**
 * Copies the row at **srcOffset** in **src** to **padded**, with its reflected
 * edges.
 * @param {Uint8Array} src - The source data.
 * @param {number} srcOffset - The offset of the row in the source.
 * @param {Uint8Array} padded - The padded row buffer.
 * @param {Int32Array} padSource - The source offset of each padded position.
 * @param {number} nc - The number of channels.
 */
function padRow(
  src: Uint8Array,
  srcOffset: number,
  padded: Uint8Array,
  padSource: Int32Array,
  nc: number
): void {
  for (let x = 0, i = 0; x < padSource.length; ++x) {
    const s = srcOffset + padSource[x];
    for (let ch = 0; ch < nc; ++ch) {
      padded[i++] = src[s + ch];
    }
  }
}

/**
 * Filters a padded row horizontally, to the n bytes at **dstOffset** in
 * **dst**.
 * @param {Uint8Array} padded - The padded row.
 * @param {Uint8Array} dst - The destination buffer.
 * @param {number} dstOffset - The offset in the destination.
 * @param {number} n - The number of bytes to write.
 * @param {number} nc - The number of channels.
 * @param {Float64Array} k - The kernel coefficients.
 * @param {Float64Array} acc - The accumulator.
 */
function filterRow(
  padded: Uint8Array,
  dst: Uint8Array,
  dstOffset: number,
  n: number,
  nc: number,
  k: Float64Array,
  acc: Float64Array
): void {
  // The first tap assigns rather than adds to zero, which gives the same
  // values.
  const c0 = k[0];
  for (let i = 0; i < n; ++i) {
    acc[i] = c0 * padded[i];
  }
  for (let j = 1; j < k.length; ++j) {
    const c = k[j];
    const o = j * nc;
    for (let i = 0; i < n; ++i) {
      acc[i] += c * padded[o + i];
    }
  }
  for (let i = 0; i < n; ++i) {
    dst[dstOffset + i] = Math.trunc(acc[i]);
  }
}

/**
 * Filters one row vertically, from the ring rows at **rowOffsets** to **dst**
 * at **dstOffset**.
 * @param {Uint8Array} ring - The ring of horizontally filtered rows.
 * @param {Int32Array} rowOffsets - The ring offset of each tap.
 * @param {Uint8Array} dst - The destination buffer.
 * @param {number} dstOffset - The offset in the destination.
 * @param {number} n - The number of bytes to write.
 * @param {Float64Array} k - The kernel coefficients.
 * @param {Float64Array} acc - The accumulator.
 */
function filterColumn(
  ring: Uint8Array,
  rowOffsets: Int32Array,
  dst: Uint8Array,
  dstOffset: number,
  n: number,
  k: Float64Array,
  acc: Float64Array
): void {
  const c0 = k[0];
  const o0 = rowOffsets[0];
  for (let i = 0; i < n; ++i) {
    acc[i] = c0 * ring[o0 + i];
  }
  for (let j = 1; j < k.length; ++j) {
    const c = k[j];
    const o = rowOffsets[j];
    for (let i = 0; i < n; ++i) {
      acc[i] += c * ring[o + i];
    }
  }
  for (let i = 0; i < n; ++i) {
    dst[dstOffset + i] = Math.trunc(acc[i]);
  }
}

/**
 * A fast path for RGB(A) uint8 images, computing the same values as the
 * generic path.
 * @param {Uint8Array} data - The image pixel data.
 * @param {number} nc - The number of channels.
 * @param {number} amount - The amount of grayscale effect.
 */
function grayscaleUint8(data: Uint8Array, nc: number, amount: number): void {
  const a = amount;
  const n = data.length;
  if (a === 1) {
    for (let i = 0; i < n; i += nc) {
      const l = Math.trunc(
        0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
      );
      data[i] = l;
      data[i + 1] = l;
      data[i + 2] = l;
    }
    return;
  }
  const ia = 1 - a;
  for (let i = 0; i < n; i += nc) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    data[i] = Math.trunc(MathUtils.clamp(r * ia + l * a, 0, 255));
    data[i + 1] = Math.trunc(MathUtils.clamp(g * ia + l * a, 0, 255));
    data[i + 2] = Math.trunc(MathUtils.clamp(b * ia + l * a, 0, 255));
  }
}

/**
 * Adds an error to a channel value, clamping and truncating as the Pixel
 * setters do.
 * @param {number} v - The channel value.
 * @param {number} e - The error to add.
 * @returns {number} The new channel value.
 */
function addError(v: number, e: number): number {
  const n = v + e;
  return n < 0 ? 0 : n > 255 ? 255 : Math.trunc(n);
}

/**
 * The normalized value of each uint8 channel value, as rNormalized gives it.
 */
const normalized = Float64Array.from(
  Array.from({ length: 256 }, (_v, v) => v / 255)
);

/**
 * A fast path for RGB(A) uint8 images, computing the same values as the
 * general path from the original pixels in **src**.
 * @param {Uint8Array} src - The original image pixel data.
 * @param {Uint8Array} out - The image pixel data to write to.
 * @param {number} width - The image width.
 * @param {number} height - The image height.
 * @param {number} nc - The number of channels.
 * @param {number} amount - The amount of the effect.
 */
function edgeGlowUint8(
  src: Uint8Array,
  out: Uint8Array,
  width: number,
  height: number,
  nc: number,
  amount: number
): void {
  const n = normalized;
  const mx = amount;
  const invMx = 1 - mx;
  const stride = width * nc;
  for (let y = 0; y < height; ++y) {
    const ny = (y > 0 ? y - 1 : 0) * stride;
    const cy = y * stride;
    const py = (y + 1 < height ? y + 1 : height - 1) * stride;
    for (let x = 0; x < width; ++x) {
      const nx = (x > 0 ? x - 1 : 0) * nc;
      const cx = x * nc;
      const px = (x + 1 < width ? x + 1 : width - 1) * nc;
      for (let c = 0; c < 3; ++c) {
        const t1 = n[src[ny + nx + c]];
        const t2 = n[src[ny + cx + c]];
        const t3 = n[src[ny + px + c]];
        const t4 = n[src[cy + nx + c]];
        const t5 = n[src[cy + cx + c]];
        const t6 = n[src[cy + px + c]];
        const t7 = n[src[py + nx + c]];
        const t8 = n[src[py + cx + c]];
        const t9 = n[src[py + px + c]];
        const xx = t1 + 2 * t2 + t3 - t7 - 2 * t8 - t9;
        const yy = t1 - t3 + 2 * t4 - 2 * t6 + t7 - t9;
        const rr = Math.sqrt(xx * xx + yy * yy);
        const v = rr * 2 * t5 * 255;
        const i = cy + cx + c;
        const m = src[i] * invMx + v * mx;
        out[i] = m < 0 ? 0 : m > 255 ? 255 : Math.trunc(m);
      }
    }
  }
}

/**
 * Maps the RGB channels of the RGB(A) uint8 **image** through the lookup
 * tables.
 * @param {MemoryImage} image - The image to map.
 * @param {Uint8Array} r - The red lookup table.
 * @param {Uint8Array} g - The green lookup table.
 * @param {Uint8Array} b - The blue lookup table.
 */
function applyRgbLut(
  image: MemoryImage,
  r: Uint8Array,
  g: Uint8Array,
  b: Uint8Array
): void {
  const data = image.toUint8Array();
  const nc = image.numChannels;
  for (let i = 0; i < data.length; i += nc) {
    data[i] = r[data[i]];
    data[i + 1] = g[data[i + 1]];
    data[i + 2] = b[data[i + 2]];
  }
}

/**
 * Returns a copy of the pixels of **frame**, for filters that read the
 * original while writing the frame. **scratch**, the copy made for a previous
 * frame, is reused when it has the same layout.
 * @param {MemoryImage} frame - The frame to copy.
 * @param {MemoryImage} [scratch] - The copy made for a previous frame.
 * @returns {MemoryImage} The frame copy.
 */
function copyFrameReusing(
  frame: MemoryImage,
  scratch?: MemoryImage
): MemoryImage {
  if (
    scratch !== undefined &&
    scratch.width === frame.width &&
    scratch.height === frame.height &&
    scratch.format === frame.format &&
    scratch.numChannels === frame.numChannels &&
    !frame.hasPalette &&
    !scratch.hasPalette
  ) {
    const bytes = frame.toUint8Array();
    scratch.toUint8Array().set(bytes, 0);
    return scratch;
  }
  return MemoryImage.from(frame, true);
}

/**
 * A fast path for RGB(A) uint8 images, computing the same values as the
 * general path. Rows are filtered in place, keeping copies of the original
 * rows above; the row below hasn't been written yet.
 * @param {MemoryImage} frame - The frame to convolve.
 * @param {number[]} filter - The 3x3 convolution filter.
 * @param {number} div - The divisor.
 * @param {number} offset - The offset.
 * @param {number} amount - The amount of the effect.
 */
function convolutionUint8(
  frame: MemoryImage,
  filter: number[],
  div: number,
  offset: number,
  amount: number
): void {
  const w = frame.width;
  const h = frame.height;
  const nc = frame.numChannels;
  const stride = frame.data!.rowStride;
  const data = frame.toUint8Array();
  const k = new Float64Array(9);
  for (let i = 0; i < 9; ++i) {
    k[i] = filter[i];
  }
  const d = div;
  const o = offset;
  const mx = amount;
  const invMx = 1 - mx;

  // The byte offsets of each pixel's left, center and right neighbors.
  const cols = new Int32Array(w * 3);
  for (let x = 0; x < w; ++x) {
    cols[x * 3] = Math.max(x - 1, 0) * nc;
    cols[x * 3 + 1] = x * nc;
    cols[x * 3 + 2] = Math.min(x + 1, w - 1) * nc;
  }

  let above = new Uint8Array(data.subarray(0, stride));
  let center = new Uint8Array(above);
  for (let y = 0; y < h; ++y) {
    // The last row's row below is itself, whose original is center.
    const last = y + 1 === h;
    const belowOffset = last ? 0 : (y + 1) * stride;
    convolutionRow(
      above,
      center,
      last ? center : data,
      belowOffset,
      data,
      y * stride,
      w,
      k,
      d,
      o,
      mx,
      invMx,
      cols
    );
    // The next row's above is this row's original, and its center is the row
    // below, which is still unmodified.
    const t = above;
    above = center;
    center = t;
    if (y + 1 < h) {
      center.set(data.subarray(belowOffset, belowOffset + stride), 0);
    }
  }
}

/**
 * Filters one row of a uint8 convolution.
 * @param {Uint8Array} above - The original row above.
 * @param {Uint8Array} center - The original center row.
 * @param {Uint8Array} below - The data of the row below.
 * @param {number} belowOffset - The byte offset of the row below.
 * @param {Uint8Array} out - The destination data.
 * @param {number} outOffset - The destination byte offset.
 * @param {number} w - The width.
 * @param {Float64Array} k - The kernel coefficients.
 * @param {number} div - The divisor.
 * @param {number} offset - The offset.
 * @param {number} mx - The amount of the effect.
 * @param {number} invMx - One minus the amount.
 * @param {Int32Array} cols - The neighbor byte offsets of each pixel.
 */
function convolutionRow(
  above: Uint8Array,
  center: Uint8Array,
  below: Uint8Array,
  belowOffset: number,
  out: Uint8Array,
  outOffset: number,
  w: number,
  k: Float64Array,
  div: number,
  offset: number,
  mx: number,
  invMx: number,
  cols: Int32Array
): void {
  for (let x = 0; x < w; ++x) {
    const l = cols[x * 3];
    const c = cols[x * 3 + 1];
    const r = cols[x * 3 + 2];
    for (let ch = 0; ch < 3; ++ch) {
      let sum = 0.0;
      sum += above[l + ch] * k[0];
      sum += above[c + ch] * k[1];
      sum += above[r + ch] * k[2];
      sum += center[l + ch] * k[3];
      sum += center[c + ch] * k[4];
      sum += center[r + ch] * k[5];
      sum += below[belowOffset + l + ch] * k[6];
      sum += below[belowOffset + c + ch] * k[7];
      sum += below[belowOffset + r + ch] * k[8];
      let v = sum / div + offset;
      v = v < 0 ? 0.0 : v > 255 ? 255.0 : v;
      const i = outOffset + c + ch;
      const m = center[c + ch] * invMx + v * mx;
      out[i] = m < 0 ? 0 : m > 255 ? 255 : Math.trunc(m);
    }
  }
}

/**
 * A fast path for RGB(A) uint8 images, computing the same values as the
 * general path. Rows are filtered in place from the luminance of the
 * original rows above, at and below, computed before they're overwritten.
 * @param {MemoryImage} frame - The frame to filter.
 * @param {number} amount - The amount of the effect.
 */
function sobelUint8(frame: MemoryImage, amount: number): void {
  const w = frame.width;
  const h = frame.height;
  const nc = frame.numChannels;
  const stride = frame.data!.rowStride;
  const data = frame.toUint8Array();
  const mx = amount;
  const invMx = 1 - mx;

  let above = new Float64Array(w);
  let center = new Float64Array(w);
  let below = new Float64Array(w);
  luminanceRow(data, 0, nc, center);
  above.set(center, 0);
  for (let y = 0; y < h; ++y) {
    if (y + 1 < h) {
      luminanceRow(data, (y + 1) * stride, nc, below);
    } else {
      below.set(center, 0);
    }
    sobelRow(above, center, below, data, y * stride, w, nc, mx, invMx);
    const t = above;
    above = center;
    center = below;
    below = t;
  }
}

/**
 * The normalized luminance of each pixel of the row at offset **o**, as
 * PixelUint8.luminanceNormalized computes it.
 * @param {Uint8Array} data - The image pixel data.
 * @param {number} o - The byte offset of the row.
 * @param {number} nc - The number of channels.
 * @param {Float64Array} out - The output luminance row.
 */
function luminanceRow(
  data: Uint8Array,
  o: number,
  nc: number,
  out: Float64Array
): void {
  for (let x = 0, i = o; x < out.length; ++x, i += nc) {
    out[x] =
      0.299 * (data[i] / 255) +
      0.587 * (data[i + 1] / 255) +
      0.114 * (data[i + 2] / 255);
  }
}

/**
 * Filters one row of a uint8 sobel.
 * @param {Float64Array} above - The luminance of the row above.
 * @param {Float64Array} center - The luminance of the center row.
 * @param {Float64Array} below - The luminance of the row below.
 * @param {Uint8Array} out - The image pixel data.
 * @param {number} o - The byte offset of the row.
 * @param {number} w - The width.
 * @param {number} nc - The number of channels.
 * @param {number} mx - The amount of the effect.
 * @param {number} invMx - One minus the amount.
 */
function sobelRow(
  above: Float64Array,
  center: Float64Array,
  below: Float64Array,
  out: Uint8Array,
  o: number,
  w: number,
  nc: number,
  mx: number,
  invMx: number
): void {
  for (let x = 0; x < w; ++x) {
    const nx = x > 0 ? x - 1 : 0;
    const px = x + 1 < w ? x + 1 : w - 1;
    const bottomLeft = below[nx];
    const topLeft = above[nx];
    const bottomRight = below[px];
    const topRight = above[px];
    const left = center[nx];
    const right = center[px];
    const bottom = below[x];
    const top = above[x];

    const h =
      -topLeft - 2 * top - topRight + bottomLeft + 2 * bottom + bottomRight;
    const v =
      -bottomLeft - 2 * left - topLeft + bottomRight + 2 * right + topRight;
    const mag = Math.sqrt(h * h + v * v) * 255;

    const i = o + x * nc;
    for (let c = 0; c < 3; ++c) {
      const m = mag * mx + out[i + c] * invMx;
      out[i + c] = m < 0 ? 0 : m > 255 ? 255 : Math.trunc(m);
    }
  }
}

/**
 * Interface representing a cache for contrast adjustments.
 */
interface ContrastCache {
  /** The last contrast value used. */
  lastContrast: number;
  /** The last contrast mode used. */
  lastMode: ContrastMode;
  /** The contrast data as a Uint8Array. */
  contrast: Uint8Array;
}

/**
 * Options for adjusting the color of an image.
 */
export interface AdjustColorOptions {
  /** The image to adjust. */
  image: MemoryImage;
  /** The black color adjustment. */
  blacks?: Color;
  /** The white color adjustment. */
  whites?: Color;
  /** The midtone color adjustment. */
  mids?: Color;
  /** The contrast adjustment value. */
  contrast?: number;
  /** The saturation adjustment value. */
  saturation?: number;
  /** The brightness adjustment value. */
  brightness?: number;
  /** The gamma adjustment value. */
  gamma?: number;
  /** The exposure adjustment value. */
  exposure?: number;
  /** The hue adjustment value. */
  hue?: number;
  /** The white balance temperature adjustment from -1 to 1. */
  temperature?: number;
  /** The white balance tint adjustment from -1 to 1. */
  tint?: number;
  /** The amount of adjustment to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a barrel distortion effect to an image.
 */
export interface BarrelDistortionOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The radial distortion coefficient. */
  k1?: number;
  /** The higher order radial distortion coefficient. */
  k2?: number;
  /** The magnification of the result. */
  zoom?: number;
  /** The X coordinate of the distortion center. */
  centerX?: number;
  /** The Y coordinate of the distortion center. */
  centerY?: number;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** Whether to interpolate as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for creating a billboard effect on an image.
 */
export interface BillboardOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The grid size for the effect. */
  grid?: number;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a bleach bypass effect to an image.
 */
export interface BleachBypassOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a bulge distortion effect to an image.
 */
export interface BulgeDistortionOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The X coordinate of the center of the bulge. */
  centerX?: number;
  /** The Y coordinate of the center of the bulge. */
  centerY?: number;
  /** The radius of the bulge. */
  radius?: number;
  /** The scale of the bulge. */
  scale?: number;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** Whether to blend as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for converting a bump map to a normal map.
 */
export interface BumpToNormalOptions {
  /** The image to convert. */
  image: MemoryImage;
  /** The strength of the conversion. */
  strength?: number;
}

/**
 * Options for applying a chromatic aberration effect to an image.
 */
export interface ChromaticAberrationOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The amount of shift for the chromatic aberration. */
  shift?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a color halftone effect to an image.
 */
export interface ColorHalftone {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The X coordinate of the center of the effect. */
  centerX?: number;
  /** The Y coordinate of the center of the effect. */
  centerY?: number;
  /** The angle of the halftone pattern. */
  angle?: number;
  /** The size of the halftone dots. */
  size?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a color offset effect to an image.
 */
export interface ColorOffsetOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The red channel offset. */
  red?: number;
  /** The green channel offset. */
  green?: number;
  /** The blue channel offset. */
  blue?: number;
  /** The alpha channel offset. */
  alpha?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for adjusting the contrast of an image.
 */
export interface ContrastOptions {
  /** The image to adjust. */
  image: MemoryImage;
  /** The contrast adjustment value. */
  contrast: number;
  /** The mode of contrast adjustment. */
  mode?: ContrastMode;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a convolution filter to an image.
 */
export interface ConvolutionOptions {
  /** The image to apply the filter to. */
  image: MemoryImage;
  /** The convolution filter to apply. */
  filter: number[];
  /** The divisor for the filter. */
  div?: number;
  /** The offset for the filter. */
  offset?: number;
  /** The amount of the filter to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for copying image channels.
 */
export interface CopyImageChannelsOptions {
  /** The image to copy channels from. */
  image: MemoryImage;
  /** The image to copy channels to. */
  from: MemoryImage;
  /** Whether to scale the copied channels. */
  scaled?: boolean;
  /** The red channel to copy. */
  red?: Channel;
  /** The green channel to copy. */
  green?: Channel;
  /** The blue channel to copy. */
  blue?: Channel;
  /** The alpha channel to copy. */
  alpha?: Channel;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for dithering an image.
 */
export interface DitherImageBayerOptions {
  /** The image to dither. */
  image: MemoryImage;
  /** The quantizer to use for dithering. */
  quantizer?: Quantizer;
  /** The dithering kernel to use. */
  kernel?: DitherKernel;
  /** The strength of the Bayer dither effect. */
  strength?: number;
}

/**
 * Options for dithering an image.
 */
export interface DitherImageOptions extends DitherImageBayerOptions {
  /** Whether to use serpentine scanning. */
  serpentine?: boolean;
  /** The scan order for error-diffusion dithering. */
  scanOrder?: DitherScanOrder;
  /** The strength of the Bayer dither effect. */
  strength?: number;
}

/**
 * Options for applying a dot screen effect to an image.
 */
export interface DotScreenOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The angle of the dot screen pattern. */
  angle?: number;
  /** The size of the dots. */
  size?: number;
  /** The X coordinate of the center of the effect. */
  centerX?: number;
  /** The Y coordinate of the center of the effect. */
  centerY?: number;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a drop shadow to an image.
 */
export interface DropShadowOptions {
  /** The image to apply the shadow to. */
  image: MemoryImage;
  /** The horizontal shadow offset. */
  hShadow: number;
  /** The vertical shadow offset. */
  vShadow: number;
  /** The blur radius of the shadow. */
  blur: number;
  /** The color of the shadow. */
  shadowColor?: Color;
}

/**
 * Converts **p** to HSL, scaling its normalized channels to 0 to 255 and
 * treating negative values as 0.
 * @param {Pixel} p - The pixel to convert.
 * @returns {number[]} The HSL components.
 */
function pixelToHsl(p: Pixel): number[] {
  return ColorUtils.rgbToHsl(
    Math.max(p.rNormalized, 0) * 255,
    Math.max(p.gNormalized, 0) * 255,
    Math.max(p.bNormalized, 0) * 255
  );
}

/**
 * Options for applying an edge glow effect to an image.
 */
export interface EdgeGlowOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying an emboss effect to an image.
 */
export interface EmbossOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for adjusting the gamma of an image.
 */
export interface GammaOptions {
  /** The image to adjust. */
  image: MemoryImage;
  /** The gamma adjustment value. */
  gamma: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a Gaussian blur to an image.
 */
export interface GaussianBlurOptions {
  /** The image to blur. */
  image: MemoryImage;
  /** The radius of the blur. */
  radius: number;
  /** Whether to average as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for converting an image to grayscale.
 */
export interface GrayscaleOptions {
  /** The image to convert. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for converting an HDR image to LDR.
 */
export interface HdrToLdrOptions {
  /** The image to convert. */
  image: MemoryImage;
  /** The exposure adjustment value. */
  exposure?: number;
}

/**
 * Options for applying a hexagon pixelate effect to an image.
 */
export interface HexagonPixelateOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The X coordinate of the center of the effect. */
  centerX?: number;
  /** The Y coordinate of the center of the effect. */
  centerY?: number;
  /** The size of the hexagons. */
  size?: number;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for inverting the colors of an image.
 */
export interface InvertOptions {
  /** The image to invert. */
  image: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a luminance threshold effect to an image.
 */
export interface LuminanceThresholdOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The luminance threshold value. */
  threshold?: number;
  /** Whether to output the result as a color image. */
  outputColor?: boolean;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for converting an image to monochrome.
 */
export interface MonochromeOptions {
  /** The image to convert. */
  image: MemoryImage;
  /** The color to use for the monochrome conversion. */
  color?: Color;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for adding noise to an image.
 */
export interface NoiseOptions {
  /** The image to add noise to. */
  image: MemoryImage;
  /** The sigma value for the noise. */
  sigma: number;
  /** The type of noise to add. */
  type?: NoiseType;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for normalizing the colors of an image.
 */
export interface NormalizeOptions {
  /** The image to normalize. */
  image: MemoryImage;
  /** The minimum value for normalization. */
  min: number;
  /** The maximum value for normalization. */
  max: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a pixelate effect to an image.
 */
export interface PixelateOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The size of the pixels. */
  size: number;
  /** The mode of pixelation. */
  mode?: PixelateMode;
  /** The amount of the effect to apply. */
  amount?: number;
  /** Whether to average and mix as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for quantizing the colors of an image.
 */
export interface QuantizeOptions {
  /** The image to quantize. */
  image: MemoryImage;
  /** The number of colors to quantize to. */
  numberOfColors?: number;
  /** The method of quantization. */
  method?: QuantizeMethod;
  /** The dithering kernel to use. */
  dither?: DitherKernel;
  /** Whether to use serpentine dithering. */
  ditherSerpentine?: boolean;
  /** The scan order for error-diffusion dithering. */
  ditherScanOrder?: DitherScanOrder;
  /** The strength of the Bayer dither effect. */
  ditherStrength?: number;
}

/**
 * Options for applying a Reinhard tone mapping to an image.
 */
export interface ReinhardToneMapOptions {
  /** The image to apply the tone mapping to. */
  image: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for remapping the colors of an image.
 */
export interface RemapColorsOptions {
  /** The image to remap the colors of. */
  image: MemoryImage;
  /** The red channel to remap. */
  red?: Channel;
  /** The green channel to remap. */
  green?: Channel;
  /** The blue channel to remap. */
  blue?: Channel;
  /** The alpha channel to remap. */
  alpha?: Channel;
}

/**
 * Options for scaling the RGBA values of an image.
 */
export interface ScaleRgbaOptions {
  /** The image to scale. */
  image: MemoryImage;
  /** The scale factor for the colors. */
  scale: Color;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a separable convolution filter to an image.
 */
export interface SeparableConvolutionOptions {
  /** The image to apply the filter to. */
  image: MemoryImage;
  /** The separable kernel to use for the filter. */
  kernel: SeparableKernel;
  /** Whether to filter as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a sepia effect to an image.
 */
export interface SepiaOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a sketch effect to an image.
 */
export interface SketchOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for smoothing an image.
 */
export interface SmoothOptions {
  /** The image to smooth. */
  image: MemoryImage;
  /** The weight of the smoothing effect. */
  weight: number;
  /** Whether to average as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a Sobel filter to an image.
 */
export interface SobelOptions {
  /** The image to apply the filter to. */
  image: MemoryImage;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a solarize effect to an image.
 */
export interface SolarizeOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The threshold for the solarize effect. */
  threshold: number;
  /** The mode of the solarize effect. */
  mode?: SolarizeMode;
}

/**
 * Options for applying a stretch distortion effect to an image.
 */
export interface StretchDistortionOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The X coordinate of the center of the effect. */
  centerX?: number;
  /** The Y coordinate of the center of the effect. */
  centerY?: number;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** Whether to interpolate as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying a vignette effect to an image.
 */
export interface VignetteOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The start radius of the vignette. */
  start?: number;
  /** The end radius of the vignette. */
  end?: number;
  /** The amount of the effect to apply. */
  amount?: number;
  /** The color of the vignette. */
  color?: Color;
  /** Whether to blend as linear light. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying histogram equalization to an image.
 */
export interface HistogramEqualizationOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The mode of histogram equalization (grayscale or color). */
  mode?: HistogramEqualizeMode;
  /** The minimum output range for intensity values. */
  outputRangeMin?: number;
  /** The maximum output range for intensity values. */
  outputRangeMax?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for applying histogram stretching to an image.
 */
export interface HistogramStretchOptions {
  /** The image to apply the effect to. */
  image: MemoryImage;
  /** The mode of histogram stretching (grayscale or color). */
  mode?: HistogramEqualizeMode;
  /** The minimum output range for intensity values. */
  outputRangeMin?: number;
  /** The maximum output range for intensity values. */
  outputRangeMax?: number;
  /** The ratio of intensity levels to clip from both ends of the histogram. */
  stretchClipRatio?: number;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

export abstract class Filter {
  /**
   * Cache for contrast values.
   * @private
   */
  private static _contrastCache?: ContrastCache;

  /**
   * Cache for Gaussian kernels, mapped by a number.
   * @private
   */
  private static readonly _gaussianKernelCache: Map<number, SeparableKernel> =
    new Map<number, SeparableKernel>();

  /**
   * Converts a Hilbert curve index to (x, y) coordinates for an nxn grid,
   * where n MUST be a power of 2. The result is written into out in-place
   * (out[0] = x, out[1] = y) to avoid per-pixel allocations.
   *
   * @param {number} n - The size of the grid (must be a power of 2).
   * @param {number} d - The Hilbert curve index.
   * @param {Array<number>} out - The output array, mutated in-place.
   */
  private static hilbertDtoXY(n: number, d: number, out: Array<number>): void {
    out[0] = 0;
    out[1] = 0;
    let t: number = d;
    for (let s = 1; s < n; s <<= 1) {
      const rx = (t >> 1) & 1;
      const ry = (t ^ rx) & 1;
      if (ry === 0) {
        if (rx === 1) {
          out[0] = s - 1 - out[0];
          out[1] = s - 1 - out[1];
        }
        const temp = out[0];
        out[0] = out[1];
        out[1] = temp;
      }
      out[0] += s * rx;
      out[1] += s * ry;
      t >>= 2;
    }
  }

  /**
   * Applies a histogram transformation map to an image frame.
   *
   * @param {MemoryImage} frame - The image frame to transform.
   * @param {number[]} Hmap - The histogram mapping array.
   * @param {HistogramEqualizeMode} mode - The histogram equalization mode.
   * @param {number} maxChannelValue - The maximum channel value of the image.
   * @param {Channel} [maskChannel] - The channel to use for masking.
   * @param {MemoryImage} [mask] - The mask image.
   */
  private static applyHistogramTransform(
    frame: MemoryImage,
    Hmap: number[],
    mode: HistogramEqualizeMode,
    maxChannelValue: number,
    scale: number,
    maskChannel?: Channel,
    mask?: MemoryImage
  ) {
    const mc = maskChannel ?? Channel.luminance;
    for (const p of frame) {
      if (frame.hasAlpha && p.a === 0) {
        continue;
      }
      if (mode === HistogramEqualizeMode.grayscale) {
        const oriLuminance =
          MathUtils.clamp(p.luminance, 0, maxChannelValue) * scale;
        const baseIndex = Math.min(Math.floor(oriLuminance), Hmap.length - 1);
        const frac = oriLuminance - baseIndex;
        const newl = Math.round(
          (Hmap[baseIndex] * (1 - frac) +
            Hmap[Math.min(baseIndex + 1, Hmap.length - 1)] * frac) /
            scale
        );
        const msk = mask?.getPixel(p.x, p.y).getChannelNormalized(mc);
        if (msk === undefined) {
          p.r = newl;
          p.g = newl;
          p.b = newl;
        } else {
          p.r = MathUtils.mix(p.r, newl, msk);
          p.g = MathUtils.mix(p.g, newl, msk);
          p.b = MathUtils.mix(p.b, newl, msk);
        }
      } else {
        const hsl = pixelToHsl(p);
        const oriLuminance = MathUtils.clamp(hsl[2], 0, 1) * (Hmap.length - 1);
        const baseIndex = Math.min(Math.floor(oriLuminance), Hmap.length - 1);
        const frac = oriLuminance - baseIndex;
        const newl = Math.round(
          (Hmap[baseIndex] * (1 - frac) +
            Hmap[Math.min(baseIndex + 1, Hmap.length - 1)] * frac) /
            scale
        );
        const newRGB = [0, 0, 0];
        ColorUtils.hslToRgb(
          hsl[0],
          hsl[1],
          newl / maxChannelValue,
          newRGB,
          maxChannelValue
        );
        const msk = mask?.getPixel(p.x, p.y).getChannelNormalized(mc);
        if (msk === undefined) {
          p.r = newRGB[0];
          p.g = newRGB[1];
          p.b = newRGB[2];
        } else {
          p.r = MathUtils.mix(p.r, newRGB[0], msk);
          p.g = MathUtils.mix(p.g, newRGB[1], msk);
          p.b = MathUtils.mix(p.b, newRGB[2], msk);
        }
      }
    }
  }

  /**
   * Adjust the color of the image using various color transformations.
   *
   * @param {AdjustColorOptions} opt - The options for adjusting the color of the image.
   * @param {MemoryImage} opt.image - The image to be adjusted.
   * @param {MemoryImage} [opt.mask] - The mask to be applied to the image.
   * @param {Channel} [opt.maskChannel] - The channel of the mask to be used.
   * @param {Color} [opt.blacks] - The black level of the image, as a color.
   * @param {Color} [opt.whites] - The white level of the image, as a color.
   * @param {Color} [opt.mids] - The mid level of the image, as a color.
   * @param {number} [opt.contrast] - The contrast adjustment factor.
   * @param {number} [opt.saturation] - The saturation adjustment factor.
   * @param {number} [opt.brightness] - The brightness adjustment factor.
   * @param {number} [opt.gamma] - The gamma adjustment factor.
   * @param {number} [opt.exposure] - The exposure adjustment factor.
   * @param {number} [opt.hue] - The hue adjustment factor.
   * @param {number} [opt.amount] - The amount of effect to apply.
   * @returns {MemoryImage} The adjusted image.
   */
  public static adjustColor(opt: AdjustColorOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    const contrast =
      opt.contrast !== undefined
        ? MathUtils.clamp(opt.contrast, 0, 2)
        : undefined;
    const brightness =
      opt.brightness !== undefined ? opt.brightness : undefined;
    const gamma =
      opt.gamma !== undefined ? MathUtils.clamp(opt.gamma, 0, 1000) : undefined;
    let exposure =
      opt.exposure !== undefined
        ? MathUtils.clamp(opt.exposure, 0, 1000)
        : undefined;
    const amount = MathUtils.clamp(opt.amount ?? 1, 0, 1000);

    if (amount === 0) {
      return opt.image;
    }

    const avgLumR = 0.5;
    const avgLumG = 0.5;
    const avgLumB = 0.5;

    const useBlacksWhitesMids =
      opt.blacks !== undefined ||
      opt.whites !== undefined ||
      opt.mids !== undefined;
    let br = 0;
    let bg = 0;
    let bb = 0;
    let wr = 0;
    let wg = 0;
    let wb = 0;
    let mr = 0;
    let mg = 0;
    let mb = 0;
    if (useBlacksWhitesMids) {
      br = opt.blacks?.rNormalized ?? 0;
      bg = opt.blacks?.gNormalized ?? 0;
      bb = opt.blacks?.bNormalized ?? 0;

      wr = opt.whites?.rNormalized ?? 0;
      wg = opt.whites?.gNormalized ?? 0;
      wb = opt.whites?.bNormalized ?? 0;

      mr = opt.mids?.rNormalized ?? 0;
      mg = opt.mids?.gNormalized ?? 0;
      mb = opt.mids?.bNormalized ?? 0;

      mr = 1 / (1 + 2 * (mr - 0.5));
      mg = 1 / (1 + 2 * (mg - 0.5));
      mb = 1 / (1 + 2 * (mb - 0.5));
    }

    const invContrast = contrast !== undefined ? 1 - contrast : 0;

    if (exposure !== undefined) {
      exposure = 2 ** exposure;
    }

    let rGain = 1.0;
    let gGain = 1.0;
    let bGain = 1.0;
    if ((opt.temperature ?? 0) !== 0 || (opt.tint ?? 0) !== 0) {
      const t = MathUtils.clamp(opt.temperature ?? 0, -1, 1) / 2;
      rGain = 2 ** t;
      gGain = 2 ** (-MathUtils.clamp(opt.tint ?? 0, -1, 1) / 2);
      bGain = 2 ** -t;
      const gray = ColorUtils.getLuminanceRgb(rGain, gGain, bGain);
      rGain /= gray;
      gGain /= gray;
      bGain /= gray;
    }

    const hsv: number[] = [0, 0, 0];

    // Without saturation and hue, each channel only depends on itself, so for
    // RGB(A) uint8 images lookup tables give the same result, computed with the
    // same steps as the per-pixel code below.
    const channelLut = (
      gain: number,
      bl: number,
      wh: number,
      md: number
    ): Uint8Array => {
      const lut = new Uint8Array(256);
      for (let v = 0; v < 256; ++v) {
        const o = v / 255;
        let c = o * gain;
        if (useBlacksWhitesMids) {
          c = ((c + bl) * wh) ** md;
        }
        if (brightness !== undefined && brightness !== 1.0) {
          c *= MathUtils.clamp(brightness, 0, 1000);
        }
        if (contrast !== undefined) {
          c = avgLumR * invContrast + c * contrast;
        }
        if (gamma !== undefined) {
          c **= gamma;
        }
        if (exposure !== undefined) {
          c *= exposure;
        }
        c = MathUtils.mix(o, c, amount);
        lut[v] = Math.trunc(
          MathUtils.clamp(MathUtils.clamp(c, 0.0, 1.0) * 255, 0, 255)
        );
      }
      return lut;
    };

    const useLut =
      opt.mask === undefined &&
      opt.saturation === undefined &&
      opt.hue === undefined;

    for (const frame of image.frames) {
      if (useLut && frame.format === Format.uint8 && frame.numChannels >= 3) {
        applyRgbLut(
          frame,
          channelLut(
            rGain,
            useBlacksWhitesMids ? br : 0,
            useBlacksWhitesMids ? wr : 0,
            useBlacksWhitesMids ? mr : 0
          ),
          channelLut(
            gGain,
            useBlacksWhitesMids ? bg : 0,
            useBlacksWhitesMids ? wg : 0,
            useBlacksWhitesMids ? mg : 0
          ),
          channelLut(
            bGain,
            useBlacksWhitesMids ? bb : 0,
            useBlacksWhitesMids ? wb : 0,
            useBlacksWhitesMids ? mb : 0
          )
        );
        continue;
      }
      const hasColor = frame.numChannels >= 3;
      for (const p of frame) {
        const or = p.rNormalized;
        const og = p.gNormalized;
        const ob = p.bNormalized;

        let r = or;
        let g = og;
        let b = ob;

        if (hasColor) {
          r *= rGain;
          g *= gGain;
          b *= bGain;
        }

        if (useBlacksWhitesMids) {
          r = ((r + br) * wr) ** mr;
          g = ((g + bg) * wg) ** mg;
          b = ((b + bb) * wb) ** mb;
        }

        if (brightness !== undefined && brightness !== 1.0) {
          const tb = MathUtils.clamp(brightness, 0, 1000);
          r *= tb;
          g *= tb;
          b *= tb;
        }

        if (opt.saturation !== undefined || opt.hue !== undefined) {
          ColorUtils.rgbToHsv(r, g, b, hsv);
          hsv[0] += opt.hue ?? 0;
          hsv[1] *= opt.saturation ?? 1;
          ColorUtils.hsvToRgb(hsv[0], hsv[1], hsv[2], hsv);
          r = hsv[0];
          g = hsv[1];
          b = hsv[2];
        }

        if (contrast !== undefined) {
          r = avgLumR * invContrast + r * contrast;
          g = avgLumG * invContrast + g * contrast;
          b = avgLumB * invContrast + b * contrast;
        }

        if (gamma !== undefined) {
          r **= gamma;
          g **= gamma;
          b **= gamma;
        }

        if (exposure !== undefined) {
          r *= exposure;
          g *= exposure;
          b *= exposure;
        }

        const msk =
          opt.mask?.getPixel(p.x, p.y).getChannelNormalized(maskChannel) ?? 1;
        const blend = msk * amount;

        r = MathUtils.mix(or, r, blend);
        g = MathUtils.mix(og, g, blend);
        b = MathUtils.mix(ob, b, blend);

        p.rNormalized = MathUtils.clamp(r, 0, 1);
        p.gNormalized = MathUtils.clamp(g, 0, 1);
        p.bNormalized = MathUtils.clamp(b, 0, 1);
      }
    }

    return image;
  }

  /**
   * Applies, or corrects, the radial distortion of a lens.
   *
   * Positive **k1** values give barrel distortion and negative values
   * pincushion distortion. Channels outside the image are transparent or black
   * without alpha.
   *
   * @param {BarrelDistortionOptions} opt - The barrel distortion options.
   * @returns {MemoryImage} The modified image.
   */
  public static barrelDistortion(opt: BarrelDistortionOptions): MemoryImage {
    const k1 = opt.k1 ?? 0.2;
    const k2 = opt.k2 ?? 0;
    const zoom = opt.zoom ?? 1;
    const interpolation = opt.interpolation ?? Interpolation.nearest;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const image = withoutPalettes(opt.image);

    if (opt.linearBlend && interpolation !== Interpolation.nearest) {
      return filterLinear(image, (linear) =>
        Filter.barrelDistortion({
          image: linear,
          k1: k1,
          k2: k2,
          zoom: zoom,
          centerX: opt.centerX,
          centerY: opt.centerY,
          interpolation: interpolation,
          mask: opt.mask,
          maskChannel: maskChannel,
        })
      );
    }

    let scratch: MemoryImage | undefined = undefined;
    for (const frame of image.frames) {
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;
      const w = frame.width;
      const h = frame.height;
      const cx = opt.centerX ?? (w - 1) / 2;
      const cy = opt.centerY ?? (h - 1) / 2;
      const invRadiusSqr = 4 / (w * w + h * h);
      for (const p of frame) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const r2 = (dx * dx + dy * dy) * invRadiusSqr;
        const scale = (1 + r2 * (k1 + r2 * k2)) / zoom;
        let x = cx + dx * scale;
        let y = cy + dy * scale;

        const msk =
          opt.mask?.getPixel(p.x, p.y).getChannelNormalized(maskChannel) ?? 1;

        if (!(x >= -0.5 && y >= -0.5 && x < w - 0.5 && y < h - 0.5)) {
          p.setRgba(
            MathUtils.mix(p.r, 0, msk),
            MathUtils.mix(p.g, 0, msk),
            MathUtils.mix(p.b, 0, msk),
            MathUtils.mix(p.a, 0, msk)
          );
          continue;
        }
        x = MathUtils.clamp(x, 0, w - 1);
        y = MathUtils.clamp(y, 0, h - 1);
        if (interpolation === Interpolation.nearest) {
          x = Math.round(x);
          y = Math.round(y);
        }

        const p2 = orig.getPixelInterpolate(x, y, interpolation);
        if (msk === 1) {
          p.set(p2);
        } else {
          p.setRgba(
            MathUtils.mix(p.r, p2.r, msk),
            MathUtils.mix(p.g, p2.g, msk),
            MathUtils.mix(p.b, p2.b, msk),
            MathUtils.mix(p.a, p2.a, msk)
          );
        }
      }
    }
    return image;
  }

  /**
   * Apply the billboard filter to the image.
   *
   * @param {BillboardOptions} opt - Options for the billboard filter.
   * @param {MemoryImage} opt.image - The image to apply the filter to.
   * @param {number} [opt.grid=10] - The size of the grid for the billboard effect.
   * @param {number} [opt.amount=1] - The amount of the billboard effect.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for the mask.
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the effect.
   * @returns {MemoryImage} The image with the billboard filter applied.
   */
  public static billboard(opt: BillboardOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const grid = opt.grid ?? 10;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    // Math.pow(0.45, 2);
    const rs = 0.2025;

    let scratch: MemoryImage | undefined = undefined;

    for (const frame of image.frames) {
      const w = frame.width;
      const h = frame.height;
      const aspect = w / h;
      const stepX = 0.0015625;
      const stepY = 0.0015625 * aspect;
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;
      for (const p of frame) {
        const uvX = p.x / Math.max(w - 1, 1);
        const uvY = p.y / Math.max(h - 1, 1);

        const offX = Math.floor(uvX / (grid * stepX));
        const offY = Math.floor(uvY / (grid * stepY));

        const x2 = Math.floor(offX * grid * stepX * (w - 1));
        const y2 = Math.floor(offY * grid * stepY * (h - 1));

        if (x2 >= w || y2 >= h) {
          continue;
        }

        const op = orig.getPixel(x2, y2);

        const prcX = MathUtils.fract(uvX / (grid * stepX));
        const prcY = MathUtils.fract(uvY / (grid * stepY));
        const pwX = Math.abs(prcX - 0.5) ** 2;
        const pwY = Math.abs(prcY - 0.5) ** 2;

        let r = op.r / p.maxChannelValue;
        let g = op.g / p.maxChannelValue;
        let b = op.b / p.maxChannelValue;

        const gr = MathUtils.smoothStep(rs - 0.1, rs + 0.1, pwX + pwY);
        const y = (r + g + b) / 3.0;

        const ls = 0.3;
        const lb = Math.ceil(y / ls);
        const lf = ls * lb + 0.3;

        r = MathUtils.mix(lf * r, 0.1, gr);
        g = MathUtils.mix(lf * g, 0.1, gr);
        b = MathUtils.mix(lf * b, 0.1, gr);

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;

        p.r = MathUtils.mix(p.r, r * p.maxChannelValue, mx);
        p.g = MathUtils.mix(p.g, g * p.maxChannelValue, mx);
        p.b = MathUtils.mix(p.b, b * p.maxChannelValue, mx);
      }
    }
    return image;
  }

  /**
   * Applies a bleach bypass effect to the given image.
   *
   * @param {BleachBypassOptions} opt - The options for the bleach bypass effect.
   * @param {MemoryImage} opt.image - The image to apply the effect to.
   * @param {number} [opt.amount=1] - The amount of the effect to apply.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel of the mask to use.
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the effect.
   * @returns {MemoryImage} The image with the bleach bypass effect applied.
   */
  public static bleachBypass(opt: BleachBypassOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const luminanceR = 0.2125;
    const luminanceG = 0.7154;
    const luminanceB = 0.0721;
    for (const frame of image.frames) {
      for (const p of frame) {
        const r = p.rNormalized;
        const g = p.gNormalized;
        const b = p.bNormalized;
        const lr = r * luminanceR;
        const lg = g * luminanceG;
        const lb = b * luminanceB;
        const l = p.length < 3 ? r : lr + lg + lb;

        const mixAmount = MathUtils.clamp((l - 0.45) * 10, 0, 1);
        const branch1R = 2 * r * l;
        const branch1G = 2 * g * l;
        const branch1B = 2 * b * l;
        const branch2R = 1 - 2 * (1 - r) * (1 - l);
        const branch2G = 1 - 2 * (1 - g) * (1 - l);
        const branch2B = 1 - 2 * (1 - b) * (1 - l);

        const msk =
          opt.mask?.getPixel(p.x, p.y).getChannelNormalized(maskChannel) ?? 1;
        const mx = msk * amount;

        if (mx !== 1) {
          const nr =
            MathUtils.mix(branch1R, branch2R, mixAmount) * p.maxChannelValue;
          const ng =
            MathUtils.mix(branch1G, branch2G, mixAmount) * p.maxChannelValue;
          const nb =
            MathUtils.mix(branch1B, branch2B, mixAmount) * p.maxChannelValue;
          p.r = MathUtils.mix(p.r, nr, amount);
          p.g = MathUtils.mix(p.g, ng, amount);
          p.b = MathUtils.mix(p.b, nb, amount);
        } else {
          p.rNormalized = MathUtils.mix(branch1R, branch2R, mixAmount);
          p.gNormalized = MathUtils.mix(branch1G, branch2G, mixAmount);
          p.bNormalized = MathUtils.mix(branch1B, branch2B, mixAmount);
        }
      }
    }
    return image;
  }

  /**
   * Applies a bulge distortion effect to the given image.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are interpolated as
   * linear light, which is slower but keeps fine bright details from
   * darkening. It has no effect with **Interpolation.nearest**.
   *
   * @param {BulgeDistortionOptions} opt - The options for the bulge distortion effect.
   * @param {MemoryImage} opt.image - The image to apply the effect to.
   * @param {number} [opt.scale=0.5] - The scale of the bulge effect.
   * @param {Interpolation} [opt.interpolation=Interpolation.nearest] - The interpolation method to use.
   * @param {number} [opt.centerX] - The x-coordinate of the center of the bulge.
   * @param {number} [opt.centerY] - The y-coordinate of the center of the bulge.
   * @param {number} [opt.radius] - The radius of the bulge effect.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel of the mask to use.
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the effect.
   * @returns {MemoryImage} The image with the bulge distortion effect applied.
   */
  public static bulgeDistortion(opt: BulgeDistortionOptions): MemoryImage {
    const scale = opt.scale ?? 0.5;
    const interpolation = opt.interpolation ?? Interpolation.nearest;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.linearBlend && interpolation !== Interpolation.nearest) {
      return filterLinear(opt.image, (linear) =>
        Filter.bulgeDistortion({
          image: linear,
          centerX: opt.centerX,
          centerY: opt.centerY,
          radius: opt.radius,
          scale: scale,
          interpolation: interpolation,
          mask: opt.mask,
          maskChannel: maskChannel,
        })
      );
    }

    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;

    let scratch: MemoryImage | undefined = undefined;
    for (const frame of image.frames) {
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;
      const w = frame.width;
      const h = frame.height;
      const cx = opt.centerX ?? Math.trunc(w / 2);
      const cy = opt.centerY ?? Math.trunc(h / 2);
      const rad = opt.radius ?? Math.trunc(Math.min(w, h) / 2);
      const radSqr = rad * rad;
      for (const p of frame) {
        let x = p.x;
        let y = p.y;
        const deltaX = cx - x;
        const deltaY = cy - y;
        const dist = deltaX * deltaX + deltaY * deltaY;
        x -= cx;
        y -= cy;
        if (dist < radSqr) {
          const percent = 1 - ((radSqr - dist) / radSqr) * scale;
          const percentSqr = percent * percent;
          x *= percentSqr;
          y *= percentSqr;
        }
        x += cx;
        y += cy;

        const p2 = orig.getPixelInterpolate(x, y, interpolation);
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);

        if (msk === undefined) {
          p.set(p2);
        } else {
          p.r = MathUtils.mix(p.r, p2.r, msk);
          p.g = MathUtils.mix(p.g, p2.g, msk);
          p.b = MathUtils.mix(p.b, p2.b, msk);
          p.a = MathUtils.mix(p.a, p2.a, msk);
        }
      }
    }
    return image;
  }

  /**
   * Generate a normal map from a heightfield bump image.
   *
   * The red channel of the **image** is used as an input, 0 represents a low
   * height and 1 a high value. The optional **strength** parameter allows to set
   * the strength of the normal image.
   *
   * @param {BumpToNormalOptions} opt - The options for generating the normal map.
   * @param {MemoryImage} opt.image - The image from which to generate the normal map.
   * @param {number} [opt.strength=2] - The strength of the normal image.
   * @returns {MemoryImage} The generated normal map as a MemoryImage.
   */
  public static bumpToNormal(opt: BumpToNormalOptions): MemoryImage {
    const strength = opt.strength ?? 2;

    const dest = opt.image.hasPalette
      ? withoutPalette(opt.image)
      : MemoryImage.from(opt.image);

    const mx = opt.image.maxChannelValue;
    for (const frame of opt.image.frames) {
      for (let y = 0; y < frame.height; ++y) {
        for (let x = 0; x < frame.width; ++x) {
          const height = frame.getPixel(x, y).r / mx;
          let du =
            (height -
              frame.getPixel(x < frame.width - 1 ? x + 1 : x, y).r / mx) *
            strength;
          let dv =
            (height -
              frame.getPixel(x, y < frame.height - 1 ? y + 1 : y).r / mx) *
            strength;
          const z = Math.abs(du) + Math.abs(dv);

          if (z > 1) {
            du /= z;
            dv /= z;
          }

          const dw = Math.sqrt(1 - du * du - dv * dv);
          const nX = du * 0.5 + 0.5;
          const nY = dv * 0.5 + 0.5;
          const nZ = dw;

          dest.frames[frame.frameIndex].setPixelRgb(
            x,
            y,
            nX * mx,
            nY * mx,
            nZ * mx
          );
        }
      }
    }

    return dest;
  }

  /**
   * Apply chromatic aberration filter to the image.
   *
   * @param {ChromaticAberrationOptions} opt - Options for the chromatic aberration filter.
   * @param {MemoryImage} opt.image - The image to apply the filter to.
   * @param {number} [opt.shift=5] - The amount of shift for the chromatic aberration effect. Default is 5.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for the mask. Default is Channel.luminance.
   * @param {MemoryImage} [opt.mask] - The mask image to control the effect.
   * @returns {MemoryImage} The image with the chromatic aberration filter applied.
   */
  public static chromaticAberration(
    opt: ChromaticAberrationOptions
  ): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const shift = opt.shift ?? 5;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    let scratch: MemoryImage | undefined = undefined;
    for (const frame of image.frames) {
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;
      const w = frame.width - 1;
      for (const p of frame) {
        const shiftLeft = MathUtils.clamp(p.x - shift, 0, w);
        const shiftRight = MathUtils.clamp(p.x + shift, 0, w);
        const lc = orig.getPixel(shiftLeft, p.y);
        const rc = orig.getPixel(shiftRight, p.y);

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);

        if (msk === undefined) {
          p.r = rc.r;
          p.b = lc.b;
        } else {
          p.r = MathUtils.mix(p.r, rc.r, msk);
          p.b = MathUtils.mix(p.b, lc.b, msk);
        }
      }
    }
    return image;
  }

  /**
   * Apply color halftone filter to the image.
   *
   * @param {ColorHalftone} opt - The options for the color halftone filter.
   * @param {MemoryImage} opt.image - The image to apply the filter to.
   * @param {number} [opt.amount=1] - The amount of the effect to apply, default is 1.
   * @param {number} [opt.angle=1] - The angle of the halftone pattern, default is 1.
   * @param {number} [opt.size=5] - The size of the halftone dots, default is 5.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for the mask, default is luminance.
   * @param {number} [opt.centerX] - The x-coordinate of the center of the halftone pattern, default is the image center.
   * @param {number} [opt.centerY] - The y-coordinate of the center of the halftone pattern, default is the image center.
   * @param {Mask} [opt.mask] - Optional mask to apply the effect selectively.
   * @returns {MemoryImage} The image with the color halftone filter applied.
   */
  public static colorHalftone(opt: ColorHalftone): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    let angle = opt.angle ?? 1;
    const size = opt.size ?? 5;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    angle *= 0.0174533;

    const pattern = (
      x: number,
      y: number,
      cx: number,
      cy: number,
      angle: number
    ): number => {
      const scale = 3.14159 / size;
      const s = Math.sin(angle);
      const c = Math.cos(angle);
      const tx = x - cx;
      const ty = y - cy;
      const px = (c * tx - s * ty) * scale;
      const py = (s * tx + c * ty) * scale;
      return Math.sin(px) * Math.sin(py) * 4.0;
    };

    for (const frame of image.frames) {
      const w = frame.width;
      const h = frame.height;
      const cx = opt.centerX ?? Math.trunc(w / 2);
      const cy = opt.centerY ?? Math.trunc(h / 2);
      for (const p of frame) {
        const x = p.x;
        const y = p.y;
        let cmyC = 1 - p.rNormalized;
        let cmyM = 1 - p.gNormalized;
        let cmyY = 1 - p.bNormalized;
        let cmyK = Math.min(cmyC, Math.min(cmyM, cmyY));
        cmyC = (cmyC - cmyK) / (1 - cmyK);
        cmyM = (cmyM - cmyK) / (1 - cmyK);
        cmyY = (cmyY - cmyK) / (1 - cmyK);
        cmyC = MathUtils.clamp(
          cmyC * 10 - 3 + pattern(x, y, cx, cy, angle + 0.26179),
          0,
          1
        );
        cmyM = MathUtils.clamp(
          cmyM * 10 - 3 + pattern(x, y, cx, cy, angle + 1.30899),
          0,
          1
        );
        cmyY = MathUtils.clamp(
          cmyY * 10 - 3 + pattern(x, y, cx, cy, angle),
          0,
          1
        );
        cmyK = MathUtils.clamp(
          cmyK * 10 - 5 + pattern(x, y, cx, cy, angle + 0.78539),
          0,
          1
        );

        const r = (1 - cmyC - cmyK) * p.maxChannelValue;
        const g = (1 - cmyM - cmyK) * p.maxChannelValue;
        const b = (1 - cmyY - cmyK) * p.maxChannelValue;

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;

        if (mx !== 1) {
          p.r = MathUtils.mix(p.r, r, mx);
          p.g = MathUtils.mix(p.g, g, mx);
          p.b = MathUtils.mix(p.b, b, mx);
        } else {
          p.r = r;
          p.g = g;
          p.b = b;
        }
      }
    }
    return image;
  }

  /**
   * Add the red, green, blue, and alpha values to the image colors,
   * applying a per-channel brightness adjustment.
   *
   * @param {ColorOffsetOptions} opt - Options for color offset.
   * @param {MemoryImage} opt.image - The image to be processed.
   * @param {number} [opt.red] - The red channel offset value.
   * @param {number} [opt.green] - The green channel offset value.
   * @param {number} [opt.blue] - The blue channel offset value.
   * @param {number} [opt.alpha] - The alpha channel offset value.
   * @param {MemoryImage} [opt.mask] - The mask image to be used for selective offset.
   * @param {Channel} [opt.maskChannel] - The channel of the mask image to be used.
   * @returns {MemoryImage} The processed image with color offsets applied.
   */
  public static colorOffset(opt: ColorOffsetOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const red = opt.red ?? 0;
    const green = opt.green ?? 0;
    const blue = opt.blue ?? 0;
    const alpha = opt.alpha ?? 0;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    for (const frame of image.frames) {
      for (const p of frame) {
        const scale = p.maxChannelValue / 255;
        const r = red * scale;
        const g = green * scale;
        const b = blue * scale;
        const a = alpha * scale;
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        if (msk === undefined) {
          p.r += r;
          p.g += g;
          p.b += b;
          p.a += a;
        } else {
          p.r = MathUtils.mix(p.r, p.r + r, msk);
          p.g = MathUtils.mix(p.g, p.g + g, msk);
          p.b = MathUtils.mix(p.b, p.b + b, msk);
          p.a = MathUtils.mix(p.a, p.a + a, msk);
        }
      }
    }
    return image;
  }

  /**
   * Set the contrast level for the image.
   *
   * @param {ContrastOptions} opt - The options for contrast adjustment.
   * @param {MemoryImage} opt.image - The image to be processed.
   * @param {number} opt.contrast - The contrast level to be applied.
   * @param {MemoryImage} [opt.mask] - Optional mask image.
   * @param {Channel} [opt.maskChannel] - Optional mask channel.
   * @param {ContrastMode} [opt.mode] - Optional contrast mode.
   * @returns {MemoryImage} The processed image with adjusted contrast.
   */
  public static contrast(opt: ContrastOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    const mode = opt.mode ?? ContrastMode.proportional;

    if (opt.contrast === 100) {
      return opt.image;
    }

    const c =
      mode === ContrastMode.proportional
        ? (opt.contrast / 100) * (opt.contrast / 100)
        : opt.contrast / 100 - 0.12;
    const curve: (i: number) => number =
      mode === ContrastMode.proportional
        ? (i) => ((i / 255 - 0.5) * c + 0.5) * 255
        : (i) => ((Math.tan((i / 128 - 1) * c) + 1) / 2) * 255;

    if (
      Filter._contrastCache === undefined ||
      opt.contrast !== Filter._contrastCache.lastContrast ||
      mode !== Filter._contrastCache.lastMode
    ) {
      Filter._contrastCache = {
        lastContrast: opt.contrast,
        lastMode: mode,
        contrast: new Uint8Array(256),
      };
      for (let i = 0; i < 256; ++i) {
        Filter._contrastCache.contrast[i] = MathUtils.clampInt255(curve(i));
      }
    }

    const max = image.maxChannelValue;
    const isFloat = image.formatType === FormatType.float;
    const apply = (v: number): number => {
      if (image.format === Format.uint8) {
        return Filter._contrastCache!.contrast[Math.trunc(v)];
      }
      const result = MathUtils.clamp(
        (curve((v * 255) / max) * max) / 255,
        0,
        max
      );
      return isFloat ? result : Math.round(result);
    };

    for (const frame of image.frames) {
      if (
        opt.mask === undefined &&
        frame.format === Format.uint8 &&
        frame.numChannels >= 3
      ) {
        applyRgbLut(
          frame,
          Filter._contrastCache.contrast,
          Filter._contrastCache.contrast,
          Filter._contrastCache.contrast
        );
        continue;
      }
      for (const p of frame) {
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        if (msk === undefined) {
          p.r = apply(p.r);
          p.g = apply(p.g);
          p.b = apply(p.b);
        } else {
          p.r = MathUtils.mix(p.r, apply(p.r), msk);
          p.g = MathUtils.mix(p.g, apply(p.g), msk);
          p.b = MathUtils.mix(p.b, apply(p.b), msk);
        }
      }
    }

    return image;
  }

  /**
   * Apply a 3x3 convolution filter to the image. The filter should be a
   * list of 9 numbers.
   *
   * The rgb channels will be divided by div and add offset, allowing
   * filters to normalize and offset the filtered pixel value.
   *
   * @param {ConvolutionOptions} opt - The options for the convolution filter.
   * @param {MemoryImage} opt.image - The image to which the convolution filter will be applied.
   * @param {number[]} opt.filter - A list of 9 numbers representing the 3x3 convolution filter.
   * @param {number} [opt.div=1] - The divisor for the rgb channels. Default is 1.
   * @param {number} [opt.offset=0] - The offset to add to the rgb channels. Default is 0.
   * @param {number} [opt.amount=1] - The amount to apply the filter. Default is 1.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The mask channel to use. Default is Channel.luminance.
   * @param {MemoryImage} [opt.mask] - Optional mask image.
   * @returns {MemoryImage} The image after applying the convolution filter.
   */
  public static convolution(opt: ConvolutionOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const div = opt.div ?? 1;
    const offset = opt.offset ?? 0;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (
      opt.mask === undefined &&
      image.format === Format.uint8 &&
      image.numChannels >= 3 &&
      opt.filter.length >= 9
    ) {
      for (const frame of image.frames) {
        convolutionUint8(frame, opt.filter, div, offset, amount);
      }
      return image;
    }

    const tmp = MemoryImage.from(image);
    for (const frame of image.frames) {
      const tmpFrame = tmp.frames[frame.frameIndex];
      for (const c of tmpFrame) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let j = 0, fi = 0; j < 3; ++j) {
          const yv = Math.min(Math.max(c.y - 1 + j, 0), image.height - 1);
          for (let i = 0; i < 3; ++i, ++fi) {
            const xv = Math.min(Math.max(c.x - 1 + i, 0), image.width - 1);
            const c2 = tmpFrame.getPixel(xv, yv);
            r += c2.r * opt.filter[fi];
            g += c2.g * opt.filter[fi];
            b += c2.b * opt.filter[fi];
          }
        }

        r = MathUtils.clampInt255(r / div + offset);
        g = MathUtils.clampInt255(g / div + offset);
        b = MathUtils.clampInt255(b / div + offset);

        const p = frame.getPixel(c.x, c.y);

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;

        p.r = MathUtils.mix(p.r, r, mx);
        p.g = MathUtils.mix(p.g, g, mx);
        p.b = MathUtils.mix(p.b, b, mx);
      }
    }

    return image;
  }

  /**
   * Copy channels from the **from** image to the **image**. If **scaled** is
   * true, then the **from** image will be scaled to the **image** resolution.
   *
   * @param {CopyImageChannelsOptions} opt - The options for copying image channels.
   * @param {MemoryImage} opt.image - The target image to copy channels to.
   * @param {MemoryImage} opt.from - The source image to copy channels from.
   * @param {boolean} [opt.scaled] - Whether the source image should be scaled to the target image resolution.
   * @param {Channel} [opt.maskChannel] - The channel to use for masking.
   * @param {number} [opt.red] - The red channel index to copy from the source image.
   * @param {number} [opt.green] - The green channel index to copy from the source image.
   * @param {number} [opt.blue] - The blue channel index to copy from the source image.
   * @param {number} [opt.alpha] - The alpha channel index to copy from the source image.
   * @param {MemoryImage} [opt.mask] - An optional mask image.
   *
   * @returns {MemoryImage} The modified target image with copied channels.
   */
  public static copyImageChannels(opt: CopyImageChannelsOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const scaled = opt.scaled ?? false;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const dx = opt.from.width / image.width;
    const dy = opt.from.height / image.height;
    const fromPixel = opt.from.getPixel(0, 0);
    for (const frame of image.frames) {
      for (const p of frame) {
        if (scaled) {
          fromPixel.setPosition(Math.floor(p.x * dx), Math.floor(p.y * dy));
        } else {
          fromPixel.setPosition(p.x, p.y);
        }

        const r =
          opt.red !== undefined
            ? fromPixel.getChannelNormalized(opt.red)
            : p.rNormalized;
        const g =
          opt.green !== undefined
            ? fromPixel.getChannelNormalized(opt.green)
            : p.gNormalized;
        const b =
          opt.blue !== undefined
            ? fromPixel.getChannelNormalized(opt.blue)
            : p.bNormalized;
        const a =
          opt.alpha !== undefined
            ? fromPixel.getChannelNormalized(opt.alpha)
            : p.aNormalized;

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        if (msk === undefined) {
          p.rNormalized = r;
          p.gNormalized = g;
          p.bNormalized = b;
          p.aNormalized = a;
        } else {
          p.rNormalized = MathUtils.mix(p.rNormalized, r, msk);
          p.gNormalized = MathUtils.mix(p.gNormalized, g, msk);
          p.bNormalized = MathUtils.mix(p.bNormalized, b, msk);
          p.aNormalized = MathUtils.mix(p.aNormalized, a, msk);
        }
      }
    }
    return image;
  }

  /**
   * Dither an image using an ordered (Bayer) threshold matrix. Unlike the
   * error-diffusion kernels, the dither pattern is position-based and does
   * not propagate error to neighboring pixels, making it deterministic and
   * fast.
   *
   * kernel must be one of the Bayer variants
   * (DitherKernel.bayer2x2, DitherKernel.bayer4x4 or DitherKernel.bayer8x8);
   * passing any other DitherKernel may produce unexpected results.
   *
   * quantizer is the color reducer used to map each pixel to the palette;
   * if undefined (the default) a NeuralQuantizer is built from the image.
   *
   * strength scales the dither offset (defaults to 1.0 for the classic
   * full-range Bayer look; smaller values give subtler banding reduction).
   *
   * @param {DitherImageBayerOptions} opt - Options for Bayer dithering.
   * @param {MemoryImage} opt.image - The image to be dithered.
   * @param {Quantizer} [opt.quantizer] - Optional quantizer to use.
   * @param {DitherKernel} [opt.kernel] - The dithering kernel to use.
   * @param {number} [opt.strength] - The strength of the dither effect.
   * @returns {MemoryImage} The Bayer-dithered image.
   */
  public static ditherImageBayer(opt: DitherImageBayerOptions): MemoryImage {
    const image = toRgb8(opt.image);
    const kernel: DitherKernel = opt.kernel ?? DitherKernel.bayer4x4;
    const strength: number = opt.strength ?? 1;
    const quantizer = opt.quantizer ?? new NeuralQuantizer(image);

    const matrix = bayerMatrices.get(kernel)!;
    const n = matrix.length;

    const height = image.height;
    const width = image.width;

    const palette = quantizer.palette;
    const indexedImage = new MemoryImage({
      width: width,
      height: height,
      numChannels: 1,
      palette: palette,
    });

    for (let y = 0; y < height; y++) {
      const row = matrix[y % n];
      for (let x = 0; x < width; x++) {
        const pc = image.getPixel(x, y);
        // Centered threshold in the range [-0.5, 0.5).
        const t = row[x % n] - 0.5;
        const d = t * 255 * strength;
        const r = Math.round(MathUtils.clamp(pc.getChannel(0) + d, 0, 255));
        const g = Math.round(MathUtils.clamp(pc.getChannel(1) + d, 0, 255));
        const b = Math.round(MathUtils.clamp(pc.getChannel(2) + d, 0, 255));
        const idx = quantizer.getColorIndexRgb(r, g, b);
        indexedImage.setPixelIndex(x, y, idx);
      }
    }

    return indexedImage;
  }

  /**
   * Dither an image to reduce banding patterns when reducing the number of
   * colors.
   * Derived from http://jsbin.com/iXofIji/2/edit
   *
   * kernel selects the dithering algorithm: error-diffusion kernels
   * (e.g. DitherKernel.floydSteinberg) propagate quantization error to
   * neighbors, while the ordered Bayer kernels (DitherKernel.bayer2x2,
   * DitherKernel.bayer4x4, DitherKernel.bayer8x8) use a fixed
   * position-based threshold matrix.
   *
   * scanOrder selects the order in which pixels are visited by the
   * error-diffusion kernels (DitherScanOrder.raster,
   * DitherScanOrder.serpentine, the diagonal DitherScanOrder.zigzag, or
   * the space-filling DitherScanOrder.hilbert curve).
   * It has no effect on the Bayer kernels.
   *
   * strength scales the dither offset and is only used for the Bayer
   * kernels; it is ignored by the error-diffusion kernels.
   *
   * @param {DitherImageOptions} opt - Options for dithering the image
   * @param {MemoryImage} opt.image - The image to be dithered
   * @param {Quantizer} [opt.quantizer] - Optional quantizer to use
   * @param {DitherKernel} [opt.kernel] - Optional dithering kernel to use
   * @param {boolean} [opt.serpentine] - Optional flag to use serpentine scanning
   * @param {DitherScanOrder} [opt.scanOrder] - Optional scan order for error-diffusion dithering
   * @param {number} [opt.strength] - Optional strength of the Bayer dither effect
   * @returns {MemoryImage} The dithered image
   */
  public static ditherImage(opt: DitherImageOptions): MemoryImage {
    let image = toRgb8(opt.image);
    if (image.hasPalette) {
      image = withoutPalette(image);
    }
    const quantizer = opt.quantizer ?? new NeuralQuantizer(image);
    const kernel = opt.kernel ?? DitherKernel.floydSteinberg;
    const serpentine = opt.serpentine ?? false;
    const scanOrder = opt.scanOrder ?? DitherScanOrder.zigzag;
    const strength = opt.strength ?? 1;

    if (kernel === DitherKernel.none) {
      return quantizer.getIndexImage(image);
    }

    if (bayerMatrices.has(kernel)) {
      return this.ditherImageBayer({
        image: image,
        quantizer,
        kernel,
        strength,
      });
    }

    const order = serpentine ? DitherScanOrder.serpentine : scanOrder;

    const q = quantizer;
    const ds = errorDiffusionKernels.get(kernel)!;
    const height = image.height;
    const width = image.width;

    const palette = quantizer.palette;
    const indexedImage = new MemoryImage({
      width: width,
      height: height,
      numChannels: 1,
      palette: palette,
    });

    const fast =
      image.format === Format.uint8 &&
      !image.hasPalette &&
      image.numChannels >= 3 &&
      palette instanceof PaletteUint8;
    const nc = image.numChannels;
    const pixels = fast ? Uint8Array.from(image.toUint8Array()) : undefined;
    const indices = indexedImage.toUint8Array();
    const paletteRgb = new Int32Array(fast ? palette.numColors * 3 : 0);
    if (fast) {
      for (let i = 0, j = 0; i < palette.numColors; ++i) {
        paletteRgb[j++] = Math.trunc(palette.get(i, 0));
        paletteRgb[j++] = Math.trunc(palette.get(i, 1));
        paletteRgb[j++] = Math.trunc(palette.get(i, 2));
      }
    }
    const numTaps = ds.length;
    const tapW = Float64Array.from(ds.map((t) => t[0]));
    const tapX = Int32Array.from(ds.map((t) => Math.trunc(t[1])));
    const tapY = Int32Array.from(ds.map((t) => Math.trunc(t[2])));

    // A fast path for RGB(A) uint8 images with a uint8 palette, working on the
    // bytes. The error is accumulated in a copy of the pixels exactly as the
    // Pixel setters of the general path do: clamped to [0, 255] and truncated.
    const diffusePixelFast = (x: number, y: number, direction: number) => {
      const c = pixels!;
      const i = (y * width + x) * nc;
      const r1 = c[i];
      const g1 = c[i + 1];
      const b1 = c[i + 2];

      const idx = q.getColorIndexRgb(r1, g1, b1);
      indices[y * width + x] = idx;

      const er = r1 - paletteRgb[idx * 3];
      const eg = g1 - paletteRgb[idx * 3 + 1];
      const eb = b1 - paletteRgb[idx * 3 + 2];
      if (er === 0 && eg === 0 && eb === 0) {
        return;
      }

      const i0 = direction === 1 ? 0 : numTaps - 1;
      const i1 = direction === 1 ? numTaps : -1;
      for (let t = i0; t !== i1; t += direction) {
        const nx = x + tapX[t];
        const ny = y + tapY[t];
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const d = tapW[t];
          const j = (ny * width + nx) * nc;
          c[j] = addError(c[j], er * d);
          c[j + 1] = addError(c[j + 1], eg * d);
          c[j + 2] = addError(c[j + 2], eb * d);
        }
      }
    };

    const imageCopy = fast ? image : image.clone();

    // Quantizes the pixel at (x, y) and diffuses its error to the neighbors.
    // direction is the horizontal scan direction (1 or -1) and controls the
    // order in which the kernel taps are applied.
    const diffusePixelGeneral = (x: number, y: number, direction: number) => {
      // Get original color
      const pc = imageCopy.getPixel(x, y);
      const r1 = Math.trunc(pc.getChannel(0));
      const g1 = Math.trunc(pc.getChannel(1));
      const b1 = Math.trunc(pc.getChannel(2));

      // Get converted color
      const idx = q.getColorIndexRgb(r1, g1, b1);
      indexedImage.setPixelIndex(x, y, idx);

      const r2 = palette.get(idx, 0);
      const g2 = palette.get(idx, 1);
      const b2 = palette.get(idx, 2);

      const er = r1 - r2;
      const eg = g1 - g2;
      const eb = b1 - b2;

      if (er === 0 && eg === 0 && eb === 0) {
        return;
      }

      const i0 = direction === 1 ? 0 : ds.length - 1;
      const i1 = direction === 1 ? ds.length : 0;
      for (let i = i0; i !== i1; i += direction) {
        const x1 = Math.trunc(ds[i][1]);
        const y1 = Math.trunc(ds[i][2]);
        if (x1 + x >= 0 && x1 + x < width && y1 + y >= 0 && y1 + y < height) {
          const d = ds[i][0];
          const nx = x + x1;
          const ny = y + y1;
          const p2 = imageCopy.getPixel(nx, ny);
          p2.r += er * d;
          p2.g += eg * d;
          p2.b += eb * d;
        }
      }
    };

    const diffusePixel = fast ? diffusePixelFast : diffusePixelGeneral;

    if (order === DitherScanOrder.zigzag) {
      // Walk the anti-diagonals x + y == d, alternating their direction.
      const numDiagonals = width + height - 1;
      for (let d = 0; d < numDiagonals; d++) {
        const xMin = d < height ? 0 : d - height + 1;
        const xMax = d < width ? d : width - 1;
        if (MathUtils.isEven(d)) {
          for (let x = xMin; x <= xMax; x++) {
            diffusePixel(x, d - x, 1);
          }
        } else {
          for (let x = xMax; x >= xMin; x--) {
            diffusePixel(x, d - x, 1);
          }
        }
      }
      return indexedImage;
    }

    if (order === DitherScanOrder.hilbert) {
      // Walk pixels in Hilbert space-filling curve order.
      // The curve is defined on a power-of-2 square; pixels outside the image
      // bounds are simply skipped.
      const maxDim = Math.max(width, height);
      let n = 1;
      while (n < maxDim) {
        n <<= 1;
      }
      const xy = [0, 0];
      const total = n * n;
      for (let d = 0; d < total; d++) {
        Filter.hilbertDtoXY(n, d, xy);
        if (xy[0] < width && xy[1] < height) {
          diffusePixel(xy[0], xy[1], 1);
        }
      }
      return indexedImage;
    }

    const isSerpentine = order === DitherScanOrder.serpentine;
    let direction = isSerpentine ? -1 : 1;

    for (let y = 0; y < height; y++) {
      if (isSerpentine) {
        direction *= -1;
      }

      const x0 = direction === 1 ? 0 : width - 1;
      const x1 = direction === 1 ? width : 0;
      for (let x = x0; x !== x1; x += direction) {
        diffusePixel(x, y, direction);
      }
    }

    return indexedImage;
  }

  /**
   * Apply the dot screen filter to the image.
   *
   * @param {DotScreenOptions} opt - The options for the dot screen filter.
   * @param {MemoryImage} image - The image to apply the filter to.
   * @param {number} [opt.size=5.75] - The size of the dot pattern. Default is 5.75.
   * @param {number} [opt.amount=1] - The amount of the effect to apply. Default is 1.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use as a mask. Default is Channel.luminance.
   * @param {number} [opt.angle=180] - The angle of the dot pattern in degrees. Default is 180.
   * @param {number} [opt.centerX] - The X coordinate of the center of the dot pattern. Default is the center of the image.
   * @param {number} [opt.centerY] - The Y coordinate of the center of the dot pattern. Default is the center of the image.
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the effect.
   * @returns {MemoryImage} The image with the dot screen filter applied.
   */
  public static dotScreen(opt: DotScreenOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const size = opt.size ?? 5.75;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    let angle = opt.angle ?? 180;
    angle *= 0.0174533;
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    for (const frame of image.frames) {
      const w = Math.max(frame.width - 1, 1);
      const h = Math.max(frame.height - 1, 1);
      const cntX = (opt.centerX ?? Math.trunc(w / 2)) / w;
      const cntY = (opt.centerY ?? Math.trunc(h / 2)) / h;

      const pattern = (
        cntX: number,
        cntY: number,
        tx: number,
        ty: number
      ): number => {
        const texX = (tx - cntX) * w;
        const texY = (ty - cntY) * h;
        const pointX = (c * texX - s * texY) * size;
        const pointY = (s * texX + c * texY) * size;
        return Math.sin(pointX) * Math.sin(pointY) * 4;
      };

      for (const p of frame) {
        const average = p.luminanceNormalized;
        const pat = pattern(cntX, cntY, p.x / w, p.y / h);
        const c = (average * 10 - 5 + pat) * p.maxChannelValue;
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;
        p.r = MathUtils.mix(p.r, c, mx);
        p.g = MathUtils.mix(p.g, c, mx);
        p.b = MathUtils.mix(p.b, c, mx);
      }
    }

    return image;
  }

  /**
   * Create a drop-shadow effect for the image.
   *
   * @param {DropShadowOptions} opt - Options for the drop shadow effect.
   * @param {MemoryImage} opt.image - The image to which the drop shadow will be applied.
   * @param {number} opt.hShadow - The horizontal shadow offset.
   * @param {number} opt.vShadow - The vertical shadow offset.
   * @param {number} opt.blur - The blur radius for the shadow.
   * @param {ColorRgba8} opt.shadowColor - The color of the shadow.
   * @returns {MemoryImage} A new image with the drop shadow effect applied.
   */
  public static dropShadow(opt: DropShadowOptions): MemoryImage {
    const blur = opt.blur >= 0 ? opt.blur : 0;
    const shadowColor = opt.shadowColor ?? new ColorRgba8(0, 0, 0, 128);

    const shadowWidth = opt.image.width + blur * 2;
    const shadowHeight = opt.image.height + blur * 2;
    let shadowOffsetX = -blur;
    let shadowOffsetY = -blur;

    let newImageWidth = shadowWidth;
    let newImageHeight = shadowHeight;
    let imageOffsetX = 0;
    let imageOffsetY = 0;

    if (shadowOffsetX + opt.hShadow < 0) {
      imageOffsetX = -(shadowOffsetX + opt.hShadow);
      shadowOffsetX = -shadowOffsetX;
      newImageWidth = imageOffsetX;
    }

    if (shadowOffsetY + opt.vShadow < 0) {
      imageOffsetY = -(shadowOffsetY + opt.vShadow);
      shadowOffsetY = -shadowOffsetY;
      newImageHeight += imageOffsetY;
    }

    if (shadowWidth + shadowOffsetX + opt.hShadow > newImageWidth) {
      newImageWidth = shadowWidth + shadowOffsetX + opt.hShadow;
    }

    if (shadowHeight + shadowOffsetY + opt.vShadow > newImageHeight) {
      newImageHeight = shadowHeight + shadowOffsetY + opt.vShadow;
    }

    const dst = new MemoryImage({
      width: newImageWidth,
      height: newImageHeight,
      numChannels: 4,
    });

    dst.clear(new ColorRgba8(255, 255, 255, 0));

    Draw.compositeImage({
      dst: dst,
      src: opt.image,
      dstX: shadowOffsetX,
      dstY: shadowOffsetY,
    });

    Filter.remapColors({
      image: dst,
      red: Channel.alpha,
      green: Channel.alpha,
      blue: Channel.alpha,
    });

    Filter.scaleRgba({
      image: dst,
      scale: shadowColor,
    });

    Filter.gaussianBlur({
      image: dst,
      radius: blur,
    });

    Draw.compositeImage({
      dst: dst,
      src: opt.image,
      dstX: imageOffsetX,
      dstY: imageOffsetY,
    });

    return dst;
  }

  /**
   * Apply the edge glow filter to the image.
   *
   * @param {EdgeGlowOptions} opt - Options for the edge glow filter.
   * @param {MemoryImage} opt.image - The image to which the filter will be applied.
   * @param {number} [opt.amount=1] - The amount of edge glow to apply. Default is 1.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for the mask. Default is luminance.
   * @param {MemoryImage} [opt.mask] - Optional mask image to control the effect.
   * @returns {MemoryImage} The image with the edge glow filter applied.
   */
  public static edgeGlow(opt: EdgeGlowOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (amount === 0) {
      return opt.image;
    }

    let scratch: MemoryImage | undefined = undefined;
    for (const frame of image.frames) {
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;
      const width = frame.width;
      const height = frame.height;
      if (
        opt.mask === undefined &&
        frame.format === Format.uint8 &&
        frame.numChannels >= 3
      ) {
        edgeGlowUint8(
          orig.toUint8Array(),
          frame.toUint8Array(),
          width,
          height,
          frame.numChannels,
          amount
        );
        continue;
      }
      for (const p of frame) {
        const ny = MathUtils.clamp(p.y - 1, 0, height - 1);
        const py = MathUtils.clamp(p.y + 1, 0, height - 1);
        const nx = MathUtils.clamp(p.x - 1, 0, width - 1);
        const px = MathUtils.clamp(p.x + 1, 0, width - 1);

        const t1 = orig.getPixel(nx, ny);
        const t2 = orig.getPixel(p.x, ny);
        const t3 = orig.getPixel(px, ny);
        const t4 = orig.getPixel(nx, p.y);
        const t5 = p;
        const t6 = orig.getPixel(px, p.y);
        const t7 = orig.getPixel(nx, py);
        const t8 = orig.getPixel(p.x, py);
        const t9 = orig.getPixel(px, py);

        const xxR =
          t1.rNormalized +
          2 * t2.rNormalized +
          t3.rNormalized -
          t7.rNormalized -
          2 * t8.rNormalized -
          t9.rNormalized;
        const xxG =
          t1.gNormalized +
          2 * t2.gNormalized +
          t3.gNormalized -
          t7.gNormalized -
          2 * t8.gNormalized -
          t9.gNormalized;
        const xxB =
          t1.bNormalized +
          2 * t2.bNormalized +
          t3.bNormalized -
          t7.bNormalized -
          2 * t8.bNormalized -
          t9.bNormalized;

        const yyR =
          t1.rNormalized -
          t3.rNormalized +
          2 * t4.rNormalized -
          2 * t6.rNormalized +
          t7.rNormalized -
          t9.rNormalized;
        const yyG =
          t1.gNormalized -
          t3.gNormalized +
          2 * t4.gNormalized -
          2 * t6.gNormalized +
          t7.gNormalized -
          t9.gNormalized;
        const yyB =
          t1.bNormalized -
          t3.bNormalized +
          2 * t4.bNormalized -
          2 * t6.bNormalized +
          t7.bNormalized -
          t9.bNormalized;

        const rrR = Math.sqrt(xxR * xxR + yyR * yyR);
        const rrG = Math.sqrt(xxG * xxG + yyG * yyG);
        const rrB = Math.sqrt(xxB * xxB + yyB * yyB);

        const r = rrR * 2 * t5.rNormalized * p.maxChannelValue;
        const g = rrG * 2 * t5.gNormalized * p.maxChannelValue;
        const b = rrB * 2 * t5.bNormalized * p.maxChannelValue;

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;

        p.r = MathUtils.mix(p.r, r, mx);
        p.g = MathUtils.mix(p.g, g, mx);
        p.b = MathUtils.mix(p.b, b, mx);
      }
    }

    return image;
  }

  /**
   * Apply an emboss convolution filter.
   *
   * @param {EmbossOptions} opt - Options for the emboss filter.
   * @param {MemoryImage} opt.image - The image to apply the emboss filter to.
   * @param {number} [opt.amount=1] - The amount of embossing to apply.
   * @param {MemoryImage} [opt.mask] - The mask to apply to the image.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for the mask.
   * @returns {MemoryImage} - The image with the emboss filter applied.
   */
  public static emboss(opt: EmbossOptions): MemoryImage {
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    const filter = [1.5, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, -1.5];
    return Filter.convolution({
      image: opt.image,
      filter: filter,
      div: 1,
      offset: 127,
      amount: amount,
      mask: opt.mask,
      maskChannel: maskChannel,
    });
  }

  /**
   * Apply gamma scaling to an image.
   *
   * @param {GammaOptions} opt - The options for the gamma function.
   * @param {MemoryImage} opt.image - The image to apply gamma scaling to.
   * @param {number} opt.gamma - The gamma value to use for scaling.
   * @param {MemoryImage} [opt.mask] - Optional mask image to apply selective gamma scaling.
   * @param {Channel} [opt.maskChannel] - Optional channel to use from the mask image. Defaults to luminance.
   * @returns {MemoryImage} The image with gamma scaling applied.
   */
  public static gamma(opt: GammaOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    for (const frame of image.frames) {
      if (
        opt.mask === undefined &&
        frame.format === Format.uint8 &&
        frame.numChannels >= 3
      ) {
        // Each channel only depends on itself, so a lookup table computed the
        // same way as the Pixel setters gives the same result.
        const lut = new Uint8Array(256);
        for (let v = 0; v < 256; ++v) {
          lut[v] = Math.trunc(
            MathUtils.clamp((v / 255) ** opt.gamma * 255, 0, 255)
          );
        }
        applyRgbLut(frame, lut, lut, lut);
        continue;
      }
      for (const p of frame) {
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        if (msk === undefined) {
          p.rNormalized **= opt.gamma;
          p.gNormalized **= opt.gamma;
          p.bNormalized **= opt.gamma;
        } else {
          p.rNormalized = MathUtils.mix(
            p.rNormalized,
            p.rNormalized ** opt.gamma,
            msk
          );
          p.gNormalized = MathUtils.mix(
            p.gNormalized,
            p.gNormalized ** opt.gamma,
            msk
          );
          p.bNormalized = MathUtils.mix(
            p.bNormalized,
            p.bNormalized ** opt.gamma,
            msk
          );
        }
      }
    }
    return image;
  }

  /**
   * Apply gaussian blur to the image. The radius determines how many pixels
   * away from the current pixel should contribute to the blur, where 0 is no
   * blur and the larger the radius, the stronger the blur.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are averaged as
   * linear light, which is slower but keeps bright details from fading into
   * darker surroundings.
   *
   * @param {GaussianBlurOptions} opt - Options for the Gaussian blur operation.
   * @param {MemoryImage} opt.image - The image to which the blur will be applied.
   * @param {number} opt.radius - The radius of the blur effect.
   * @param {MemoryImage} [opt.mask] - Optional mask to apply the blur selectively.
   * @param {Channel} [opt.maskChannel] - Optional channel to use for the mask.
   * @returns {MemoryImage} The blurred image.
   */
  public static gaussianBlur(opt: GaussianBlurOptions): MemoryImage {
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.radius <= 0) {
      return opt.image;
    }

    let kernel: SeparableKernel | undefined = undefined;

    if (Filter._gaussianKernelCache.has(opt.radius)) {
      kernel = Filter._gaussianKernelCache.get(opt.radius)!;
    } else {
      // Compute coefficients
      const sigma = (opt.radius * 2) / 3;
      const s = 2 * sigma * sigma;

      kernel = new SeparableKernel(opt.radius);

      let sum = 0;
      for (let x = -opt.radius; x <= opt.radius; ++x) {
        const c = Math.exp(-(x * x) / s);
        sum += c;
        kernel.setCoefficient(x + opt.radius, c);
      }
      // Normalize the coefficients
      kernel.scaleCoefficients(1 / sum);

      // Cache the kernel for this radius so we don't have to recompute it
      // next time.
      Filter._gaussianKernelCache.set(opt.radius, kernel);
    }

    return Filter.separableConvolution({
      image: opt.image,
      kernel: kernel,
      linearBlend: opt.linearBlend,
      mask: opt.mask,
      maskChannel: maskChannel,
    });
  }

  /**
   * Convert the image to grayscale.
   *
   * @param {GrayscaleOptions} opt - Options for the grayscale conversion.
   * @param {MemoryImage} opt.image - The image to be converted.
   * @param {number} [opt.amount=1] - The amount of grayscale effect to apply, where 1 is full grayscale.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for masking.
   * @param {Mask} [opt.mask] - An optional mask to apply the grayscale effect selectively.
   * @returns {MemoryImage} The grayscale image.
   */
  public static grayscale(opt: GrayscaleOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    for (const frame of image.frames) {
      if (frame.hasPalette) {
        const p = frame.palette!;
        const numColors = p.numColors;
        for (let i = 0; i < numColors; ++i) {
          const l = ColorUtils.getLuminanceRgb(
            p.getRed(i),
            p.getGreen(i),
            p.getBlue(i)
          );
          if (amount !== 1) {
            const r = MathUtils.mix(p.getRed(i), l, amount);
            const g = MathUtils.mix(p.getGreen(i), l, amount);
            const b = MathUtils.mix(p.getBlue(i), l, amount);
            p.setRed(i, r);
            p.setGreen(i, g);
            p.setBlue(i, b);
          } else {
            p.setRed(i, l);
            p.setGreen(i, l);
            p.setBlue(i, l);
          }
        }
      } else if (
        opt.mask === undefined &&
        frame.format === Format.uint8 &&
        frame.numChannels >= 3
      ) {
        grayscaleUint8(frame.toUint8Array(), frame.numChannels, amount);
      } else {
        for (const p of frame) {
          const l = p.luminance;
          const msk = opt.mask
            ?.getPixel(p.x, p.y)
            .getChannelNormalized(maskChannel);
          const mx = (msk ?? 1) * amount;
          if (mx !== 1) {
            p.r = MathUtils.mix(p.r, l, mx);
            p.g = MathUtils.mix(p.g, l, mx);
            p.b = MathUtils.mix(p.b, l, mx);
          } else {
            p.r = l;
            p.g = l;
            p.b = l;
          }
        }
      }
    }

    return image;
  }

  /**
   * Convert a high dynamic range image to a low dynamic range image,
   * with optional exposure control.
   *
   * @param {HdrToLdrOptions} opt The options for the conversion.
   * @param {MemoryImage} opt.image The image to be converted.
   * @param {number} [opt.exposure] The exposure level for the conversion.
   * @returns {MemoryImage} The converted low dynamic range image.
   */
  public static hdrToLdr(opt: HdrToLdrOptions): MemoryImage {
    const knee = (x: number, f: number): number => {
      return Math.log(x * f + 1.0) / f;
    };

    const gamma = (h: number, m: number): number => {
      let x = Math.max(0, h * m);
      if (x > 1.0) {
        x = 1 + knee(x - 1, 0.184874);
      }
      return x ** 0.4545 * 84.66;
    };

    const image = new MemoryImage({
      width: opt.image.width,
      height: opt.image.height,
      numChannels: opt.image.numChannels,
    });

    const m =
      opt.exposure !== undefined
        ? 2 ** MathUtils.clamp(opt.exposure + 2.47393, -20, 20)
        : 1;

    const nc = opt.image.numChannels;

    for (let y = 0; y < opt.image.height; ++y) {
      for (let x = 0; x < opt.image.width; ++x) {
        const hp = opt.image.getPixel(x, y);

        let r = hp.rNormalized;
        let g = nc === 1 ? r : hp.gNormalized;
        let b = nc === 1 ? r : hp.bNormalized;

        if (!isFinite(r) || isNaN(r)) {
          r = 0;
        }
        if (!isFinite(g) || isNaN(g)) {
          g = 0;
        }
        if (!isFinite(b) || isNaN(b)) {
          b = 0;
        }

        let ri = 0;
        let gi = 0;
        let bi = 0;
        if (opt.exposure !== undefined) {
          ri = gamma(r, m);
          gi = gamma(g, m);
          bi = gamma(b, m);
        } else {
          ri = MathUtils.clamp(r, 0, 1) * 255;
          gi = MathUtils.clamp(g, 0, 1) * 255;
          bi = MathUtils.clamp(b, 0, 1) * 255;
        }

        // Normalize the color
        const mi = Math.max(ri, Math.max(gi, bi));
        if (mi > 255) {
          ri = 255 * (ri / mi);
          gi = 255 * (gi / mi);
          bi = 255 * (bi / mi);
        }

        if (opt.image.numChannels > 3) {
          let a = hp.a;
          if (!isFinite(a) || isNaN(a)) {
            a = 1;
          }
          image.setPixelRgba(
            x,
            y,
            MathUtils.clampInt255(ri),
            MathUtils.clampInt255(gi),
            MathUtils.clampInt255(bi),
            MathUtils.clampInt255(a * 255)
          );
        } else {
          image.setPixelRgb(
            x,
            y,
            MathUtils.clampInt255(ri),
            MathUtils.clampInt255(gi),
            MathUtils.clampInt255(bi)
          );
        }
      }
    }

    return image;
  }

  /**
   * Apply the hexagon pixelate filter to the image.
   *
   * **centerX** and **centerY** are the pixel position of the hexagon grid's
   * origin. By default the grid keeps its original placement, about half a
   * pixel from the image origin.
   *
   * @param {HexagonPixelateOptions} opt - Options for the hexagon pixelate filter.
   * @param {MemoryImage} opt.image - The image to apply the filter to.
   * @param {number} [opt.size=5] - The size of the hexagons. Default is 5.
   * @param {number} [opt.amount=1] - The amount of the effect. Default is 1.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for masking. Default is luminance.
   * @param {MemoryImage} [opt.mask] - The mask image.
   * @param {number} [opt.centerX] - The X coordinate of the center. Default is the center of the image.
   * @param {number} [opt.centerY] - The Y coordinate of the center. Default is the center of the image.
   * @returns {MemoryImage} The image with the hexagon pixelate filter applied.
   */
  public static hexagonPixelate(opt: HexagonPixelateOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const size = opt.size ?? 5;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    let scratch: MemoryImage | undefined = undefined;
    for (const frame of image.frames) {
      const w = frame.width - 1;
      const h = frame.height - 1;
      const cntX = opt.centerX ?? (w > 0 ? Math.trunc(frame.width / 2) / w : 0);
      const cntY =
        opt.centerY ?? (h > 0 ? Math.trunc(frame.height / 2) / h : 0);
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;

      for (const p of frame) {
        let texX = (p.x - cntX) / size;
        let texY = (p.y - cntY) / size;
        texY /= 0.866025404;
        texX -= texY * 0.5;

        let ax = 0;
        let ay = 0;
        if (texX + texY - Math.floor(texX) - Math.floor(texY) < 1) {
          ax = Math.floor(texX);
          ay = Math.floor(texY);
        } else {
          ax = Math.ceil(texX);
          ay = Math.ceil(texY);
        }

        const bx = Math.ceil(texX);
        const by = Math.floor(texY);
        const cx = Math.floor(texX);
        const cy = Math.ceil(texY);

        const tex2X = texX;
        const tex2Y = texY;
        const tex2Z = 1 - texX - texY;
        const a2x = ax;
        const a2y = ay;
        const a2z = 1 - ax - ay;
        const b2x = bx;
        const b2y = by;
        const b2z = 1 - bx - by;
        const c2x = cx;
        const c2y = cy;
        const c2z = 1 - cx - cy;

        const aLen = MathUtils.length3(tex2X - a2x, tex2Y - a2y, tex2Z - a2z);
        const bLen = MathUtils.length3(tex2X - b2x, tex2Y - b2y, tex2Z - b2z);
        const cLen = MathUtils.length3(tex2X - c2x, tex2Y - c2y, tex2Z - c2z);

        let choiceX = 0;
        let choiceY = 0;
        if (aLen < bLen) {
          if (aLen < cLen) {
            choiceX = ax;
            choiceY = ay;
          } else {
            choiceX = cx;
            choiceY = cy;
          }
        } else {
          if (bLen < cLen) {
            choiceX = bx;
            choiceY = by;
          } else {
            choiceX = cx;
            choiceY = cy;
          }
        }

        choiceX += choiceY * 0.5;
        choiceY *= 0.866025404;

        const x = MathUtils.clamp(choiceX * size + cntX, 0, w);
        const y = MathUtils.clamp(choiceY * size + cntY, 0, h);
        const newColor = orig.getPixel(Math.floor(x), Math.floor(y));

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;

        p.r = MathUtils.mix(p.r, newColor.r, mx);
        p.g = MathUtils.mix(p.g, newColor.g, mx);
        p.b = MathUtils.mix(p.b, newColor.b, mx);
      }
    }
    return image;
  }

  /**
   * Invert the colors of the **image**.
   *
   * @param {InvertOptions} opt - Options for the invert operation.
   * @param {MemoryImage} opt.image - The image to be processed.
   * @param {MemoryImage} [opt.mask] - Optional mask image to apply selective inversion.
   * @param {Channel} [opt.maskChannel] - Optional channel to use for masking. Defaults to luminance.
   * @returns {MemoryImage} The image with inverted colors.
   */
  public static invert(opt: InvertOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const max = image.maxChannelValue;
    for (const frame of image.frames) {
      if (image.hasPalette) {
        const p = frame.palette!;
        const numColors = p.numColors;
        for (let i = 0; i < numColors; ++i) {
          const r = max - p.getRed(i);
          const g = max - p.getGreen(i);
          const b = max - p.getBlue(i);
          p.setRgb(i, r, g, b);
        }
      } else {
        if (max !== 0) {
          for (const p of frame) {
            const msk = opt.mask
              ?.getPixel(p.x, p.y)
              .getChannelNormalized(maskChannel);

            if (msk === undefined) {
              p.r = max - p.r;
              p.g = max - p.g;
              p.b = max - p.b;
            } else {
              p.r = MathUtils.mix(p.r, max - p.r, msk);
              p.g = MathUtils.mix(p.g, max - p.g, msk);
              p.b = MathUtils.mix(p.b, max - p.b, msk);
            }
          }
        }
      }
    }
    return image;
  }

  /**
   * Applies a luminance threshold to an image.
   *
   * @param {LuminanceThresholdOptions} opt - Options for the luminance threshold operation.
   * @param {MemoryImage} opt.image - The image to be processed.
   * @param {number} [opt.threshold=0.5] - The luminance threshold value (default is 0.5).
   * @param {boolean} [opt.outputColor=false] - Whether to output in color (default is false).
   * @param {number} [opt.amount=1] - The amount of the effect to apply (default is 1).
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the effect.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel of the mask to use (default is Channel.luminance).
   *
   * @returns {MemoryImage} The processed image.
   */
  public static luminanceThreshold(
    opt: LuminanceThresholdOptions
  ): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const threshold = opt.threshold ?? 0.5;
    const outputColor = opt.outputColor ?? false;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    for (const frame of image.frames) {
      for (const p of frame) {
        const y =
          p.length < 3
            ? p.rNormalized
            : 0.3 * p.rNormalized + 0.59 * p.gNormalized + 0.11 * p.bNormalized;
        if (outputColor) {
          const l = Math.max(0, y - threshold);
          const sl = Math.sign(l);
          const msk = opt.mask
            ?.getPixel(p.x, p.y)
            .getChannelNormalized(maskChannel);
          const mx = (msk ?? 1) * amount;
          p.r = MathUtils.mix(p.r, p.r * sl, mx);
          p.g = MathUtils.mix(p.g, p.g * sl, mx);
          p.b = MathUtils.mix(p.b, p.b * sl, mx);
        } else {
          const y2 = y < threshold ? 0 : p.maxChannelValue;
          const msk = opt.mask
            ?.getPixel(p.x, p.y)
            .getChannelNormalized(maskChannel);
          const mx = (msk ?? 1) * amount;
          p.r = MathUtils.mix(p.r, y2, mx);
          p.g = MathUtils.mix(p.g, y2, mx);
          p.b = MathUtils.mix(p.b, y2, mx);
        }
      }
    }
    return image;
  }

  /**
   * Apply the monochrome filter to the **image**.
   *
   * @param {MonochromeOptions} opt - Options for the monochrome filter.
   * @param {MemoryImage} opt.image - The image to which the filter will be applied.
   * @param {number} [opt.amount] - Controls the strength of the effect, in the range [0, 1]. Defaults to 1.
   * @param {Channel} [opt.maskChannel] - The channel to use for the mask. Defaults to Channel.luminance.
   * @param {Object} [opt.color] - The color to use for the monochrome effect.
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the effect's application.
   * @returns {MemoryImage} The image with the monochrome filter applied.
   */
  public static monochrome(opt: MonochromeOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (amount === 0) {
      return opt.image;
    }

    const nr = opt.color?.rNormalized ?? 0.45;
    const ng = opt.color?.gNormalized ?? 0.6;
    const nb = opt.color?.bNormalized ?? 0.3;

    for (const frame of image.frames) {
      for (const p of frame) {
        const y = p.luminanceNormalized;

        const r = y < 0.5 ? 2 * y * nr : 1 - 2 * (1 - y) * (1 - nr);
        const g = y < 0.5 ? 2 * y * ng : 1 - 2 * (1 - y) * (1 - ng);
        const b = y < 0.5 ? 2 * y * nb : 1 - 2 * (1 - y) * (1 - nb);
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;
        p.r = MathUtils.mix(p.r, r * p.maxChannelValue, mx);
        p.g = MathUtils.mix(p.g, g * p.maxChannelValue, mx);
        p.b = MathUtils.mix(p.b, b * p.maxChannelValue, mx);
      }
    }

    return image;
  }

  /**
   * Add random noise to pixel values.
   * @param {NoiseOptions} opt - The options for adding noise.
   * @param {MemoryImage} opt.image - The image to which noise will be added.
   * @param {NoiseType} [opt.type] - The type of noise to add.
   * @param {number} [opt.sigma] - The standard deviation of the noise.
   * @param {MemoryImage} [opt.mask] - The mask image to control where noise is applied.
   * @param {Channel} [opt.maskChannel] - The channel of the mask image to use.
   * @returns {MemoryImage} The image with added noise.
   */
  public static noise(opt: NoiseOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const type = opt.type ?? NoiseType.gaussian;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    let nSigma = opt.sigma;
    let min = 0;
    let max = 0;

    if (nSigma === 0 && type !== NoiseType.poisson) {
      return opt.image;
    }

    if (nSigma < 0 || type === NoiseType.saltAndPepper) {
      const extremes = image.getColorExtremes();
      min = extremes.min;
      max = extremes.max;
    }

    if (nSigma < 0) {
      nSigma = (-nSigma * (max - min)) / 100.0;
    }

    for (const frame of image.frames) {
      switch (type) {
        case NoiseType.gaussian:
          for (const p of frame) {
            const r = MathUtils.clamp(
              p.r + nSigma * RandomUtils.grand(),
              0,
              p.maxChannelValue
            );
            const g = MathUtils.clamp(
              p.g + nSigma * RandomUtils.grand(),
              0,
              p.maxChannelValue
            );
            const b = MathUtils.clamp(
              p.b + nSigma * RandomUtils.grand(),
              0,
              p.maxChannelValue
            );
            const a = p.a;
            const msk = opt.mask
              ?.getPixel(p.x, p.y)
              .getChannelNormalized(maskChannel);
            if (msk === undefined) {
              p.setRgba(r, g, b, a);
            } else {
              p.r = MathUtils.mix(p.r, r, msk);
              p.g = MathUtils.mix(p.g, g, msk);
              p.b = MathUtils.mix(p.b, b, msk);
              p.a = MathUtils.mix(p.a, a, msk);
            }
          }
          break;
        case NoiseType.uniform:
          for (const p of frame) {
            const r = MathUtils.clamp(
              p.r + nSigma * RandomUtils.crand(),
              0,
              p.maxChannelValue
            );
            const g = MathUtils.clamp(
              p.g + nSigma * RandomUtils.crand(),
              0,
              p.maxChannelValue
            );
            const b = MathUtils.clamp(
              p.b + nSigma * RandomUtils.crand(),
              0,
              p.maxChannelValue
            );
            const a = p.a;
            const msk = opt.mask
              ?.getPixel(p.x, p.y)
              .getChannelNormalized(maskChannel);
            if (msk === undefined) {
              p.setRgba(r, g, b, a);
            } else {
              p.r = MathUtils.mix(p.r, r, msk);
              p.g = MathUtils.mix(p.g, g, msk);
              p.b = MathUtils.mix(p.b, b, msk);
              p.a = MathUtils.mix(p.a, a, msk);
            }
          }
          break;
        case NoiseType.saltAndPepper:
          if (nSigma < 0) {
            nSigma = -nSigma;
          }
          if (max === min) {
            min = 0;
            max = 255;
          }
          for (const p of frame) {
            if (Math.random() * 100 < nSigma) {
              const v = MathUtils.clamp(
                Math.random() < 0.5 ? max : min,
                0,
                p.maxChannelValue
              );
              const r = v;
              const g = v;
              const b = v;
              const a = p.a;
              const msk = opt.mask
                ?.getPixel(p.x, p.y)
                .getChannelNormalized(maskChannel);
              if (msk === undefined) {
                p.setRgba(r, g, b, a);
              } else {
                p.r = MathUtils.mix(p.r, r, msk);
                p.g = MathUtils.mix(p.g, g, msk);
                p.b = MathUtils.mix(p.b, b, msk);
                p.a = MathUtils.mix(p.a, a, msk);
              }
            }
          }
          break;
        case NoiseType.poisson:
          for (const p of frame) {
            const r = MathUtils.clamp(
              RandomUtils.prand(p.r),
              0,
              p.maxChannelValue
            );
            const g = MathUtils.clamp(
              RandomUtils.prand(p.g),
              0,
              p.maxChannelValue
            );
            const b = MathUtils.clamp(
              RandomUtils.prand(p.b),
              0,
              p.maxChannelValue
            );
            const a = p.a;
            const msk = opt.mask
              ?.getPixel(p.x, p.y)
              .getChannelNormalized(maskChannel);
            if (msk === undefined) {
              p.setRgba(r, g, b, a);
            } else {
              p.r = MathUtils.mix(p.r, r, msk);
              p.g = MathUtils.mix(p.g, g, msk);
              p.b = MathUtils.mix(p.b, b, msk);
              p.a = MathUtils.mix(p.a, a, msk);
            }
          }
          break;
        case NoiseType.rice: {
          const sqrt2 = Math.sqrt(2);
          for (const p of frame) {
            let val0 = p.r / sqrt2;
            let re = val0 + nSigma * RandomUtils.grand();
            let im = val0 + nSigma * RandomUtils.grand();
            let val = Math.sqrt(re * re + im * im);
            const r = MathUtils.clamp(Math.trunc(val), 0, p.maxChannelValue);

            val0 = p.g / sqrt2;
            re = val0 + nSigma * RandomUtils.grand();
            im = val0 + nSigma * RandomUtils.grand();
            val = Math.sqrt(re * re + im * im);
            const g = MathUtils.clamp(Math.trunc(val), 0, p.maxChannelValue);

            val0 = p.b / sqrt2;
            re = val0 + nSigma * RandomUtils.grand();
            im = val0 + nSigma * RandomUtils.grand();
            val = Math.sqrt(re * re + im * im);
            const b = MathUtils.clamp(Math.trunc(val), 0, p.maxChannelValue);

            const a = p.a;

            const msk = opt.mask
              ?.getPixel(p.x, p.y)
              .getChannelNormalized(maskChannel);
            if (msk === undefined) {
              p.setRgba(r, g, b, a);
            } else {
              p.r = MathUtils.mix(p.r, r, msk);
              p.g = MathUtils.mix(p.g, g, msk);
              p.b = MathUtils.mix(p.b, b, msk);
              p.a = MathUtils.mix(p.a, a, msk);
            }
          }
          break;
        }
      }
    }

    return image;
  }

  /**
   * Linearly normalize the colors of the image. All color values will be mapped
   * to the range **min**, **max** inclusive.
   *
   * @param {NormalizeOptions} opt - The options for normalization.
   * @param {MemoryImage} opt.image - The image to be normalized.
   * @param {number} opt.min - The minimum value for normalization.
   * @param {number} opt.max - The maximum value for normalization.
   * @param {MemoryImage} [opt.mask] - Optional mask image.
   * @param {Channel} [opt.maskChannel] - Optional mask channel.
   * @returns {MemoryImage} The normalized image.
   */
  public static normalize(opt: NormalizeOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const a = opt.min < opt.max ? opt.min : opt.max;
    const b = opt.min < opt.max ? opt.max : opt.min;

    const extremes = image.getColorExtremes();
    const mn = extremes.min;
    const mx = extremes.max;

    if (mn === mx) {
      return opt.image;
    }

    const fm = mn;
    const fM = mx;

    if (mn !== a || mx !== b) {
      for (const frame of image.frames) {
        for (const p of frame) {
          const msk = opt.mask
            ?.getPixel(p.x, p.y)
            .getChannelNormalized(maskChannel);
          if (msk === undefined) {
            p.r = ((p.r - fm) / (fM - fm)) * (b - a) + a;
            p.g = ((p.g - fm) / (fM - fm)) * (b - a) + a;
            p.b = ((p.b - fm) / (fM - fm)) * (b - a) + a;
            p.a = ((p.a - fm) / (fM - fm)) * (b - a) + a;
          } else {
            const xr = ((p.r - fm) / (fM - fm)) * (b - a) + a;
            const xg = ((p.g - fm) / (fM - fm)) * (b - a) + a;
            const xb = ((p.b - fm) / (fM - fm)) * (b - a) + a;
            const xa = ((p.a - fm) / (fM - fm)) * (b - a) + a;
            p.r = MathUtils.mix(p.r, xr, msk);
            p.g = MathUtils.mix(p.g, xg, msk);
            p.b = MathUtils.mix(p.b, xb, msk);
            p.a = MathUtils.mix(p.a, xa, msk);
          }
        }
      }
    }

    return image;
  }

  /**
   * Pixelate the image.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are averaged and
   * mixed as linear light, which is slower but keeps the blocks from
   * darkening.
   *
   * @param {PixelateOptions} opt - The options for pixelation.
   * @param {MemoryImage} opt.image - The image to be pixelated.
   * @param {number} opt.size - The size of the pixelated blocks.
   * @param {PixelateMode} opt.mode - The mode of pixelation, either 'upperLeft' or 'average'.
   * @param {number} opt.amount - The amount of pixelation to apply.
   * @param {Channel} opt.maskChannel - The mask channel to use for pixelation.
   * @param {MemoryImage} [opt.mask] - An optional mask image.
   * @returns {MemoryImage} The pixelated image.
   */
  public static pixelate(opt: PixelateOptions): MemoryImage {
    const mode = opt.mode ?? PixelateMode.upperLeft;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.size <= 1) {
      return opt.image;
    }

    if (opt.linearBlend) {
      return filterLinear(opt.image, (linear) =>
        Filter.pixelate({
          image: linear,
          size: opt.size,
          mode: mode,
          amount: amount,
          mask: opt.mask,
          maskChannel: maskChannel,
        })
      );
    }

    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;

    for (const frame of image.frames) {
      const w = frame.width;
      const h = frame.height;
      switch (mode) {
        case PixelateMode.upperLeft:
          for (const p of frame) {
            const x2 = Math.trunc(p.x / opt.size) * opt.size;
            const y2 = Math.trunc(p.y / opt.size) * opt.size;
            const p2 = frame.getPixel(x2, y2);
            const msk = opt.mask
              ?.getPixel(p.x, p.y)
              .getChannelNormalized(maskChannel);
            const mx = (msk ?? 1) * amount;
            if (mx === 1) {
              p.set(p2);
            } else {
              p.r = MathUtils.mix(p.r, p2.r, mx);
              p.g = MathUtils.mix(p.g, p2.g, mx);
              p.b = MathUtils.mix(p.b, p2.b, mx);
              p.a = MathUtils.mix(p.a, p2.a, mx);
            }
          }
          break;
        case PixelateMode.average:
          {
            const bw = Math.trunc((w + opt.size - 1) / opt.size);
            const bh = Math.trunc((h + opt.size - 1) / opt.size);
            const sums = new Float64Array(bw * bh * 4);
            const counts = new Int32Array(bw * bh);
            for (const p of frame) {
              const bi =
                Math.trunc(p.y / opt.size) * bw + Math.trunc(p.x / opt.size);
              const si = bi * 4;
              sums[si] += p.r;
              sums[si + 1] += p.g;
              sums[si + 2] += p.b;
              sums[si + 3] += p.a;
              counts[bi]++;
            }
            for (let bi = 0, si = 0; bi < counts.length; ++bi, si += 4) {
              const total = counts[bi];
              sums[si] /= total;
              sums[si + 1] /= total;
              sums[si + 2] /= total;
              sums[si + 3] /= total;
            }
            for (const p of frame) {
              const si =
                (Math.trunc(p.y / opt.size) * bw + Math.trunc(p.x / opt.size)) *
                4;
              const msk = opt.mask
                ?.getPixel(p.x, p.y)
                .getChannelNormalized(maskChannel);
              const mx = (msk ?? 1) * amount;
              p.r = MathUtils.mix(p.r, sums[si], mx);
              p.g = MathUtils.mix(p.g, sums[si + 1], mx);
              p.b = MathUtils.mix(p.b, sums[si + 2], mx);
              p.a = MathUtils.mix(p.a, sums[si + 3], mx);
            }
          }

          break;
      }
    }
    return image;
  }

  /**
   * Quantize the number of colors in image to 256.
   * @param {QuantizeOptions} opt - Options for quantization.
   * @param {MemoryImage} opt.image - The image to be quantized.
   * @param {number} [opt.numberOfColors=256] - The number of colors to reduce the image to. Default is 256.
   * @param {QuantizeMethod} [opt.method=QuantizeMethod.neuralNet] - The method to use for quantization. Default is QuantizeMethod.neuralNet.
   * @param {DitherKernel} [opt.dither=DitherKernel.none] - The dithering kernel to use. Default is DitherKernel.none.
   * @param {boolean} [opt.ditherSerpentine=false] - Whether to use serpentine dithering. Default is false.
   * @param {DitherScanOrder} [opt.ditherScanOrder] - The scan order for error-diffusion dithering.
   * @param {number} [opt.ditherStrength=1] - The strength of the Bayer dither effect. Default is 1.
   * @returns {MemoryImage} The quantized image.
   */
  public static quantize(opt: QuantizeOptions): MemoryImage {
    const src = toRgb8(opt.image);
    const numberOfColors = opt.numberOfColors ?? 256;
    const method = opt.method ?? QuantizeMethod.neuralNet;
    const dither = opt.dither ?? DitherKernel.none;
    const ditherSerpentine = opt.ditherSerpentine ?? false;
    const ditherStrength = opt.ditherStrength ?? 1;

    let quantizer: Quantizer | undefined = undefined;
    if (method === QuantizeMethod.octree || numberOfColors < 4) {
      quantizer = new OctreeQuantizer(src, numberOfColors);
    } else if (method === QuantizeMethod.neuralNet) {
      quantizer = new NeuralQuantizer(src, numberOfColors);
    } else {
      quantizer = new BinaryQuantizer();
    }

    const order =
      opt.ditherScanOrder ??
      (ditherSerpentine ? DitherScanOrder.serpentine : DitherScanOrder.raster);

    return Filter.ditherImage({
      image: src,
      quantizer: quantizer,
      kernel: dither,
      scanOrder: order,
      strength: ditherStrength,
    });
  }

  /**
   * Applies Reinhard tone mapping to the hdr image, in-place.
   *
   * This is the global operator of Reinhard et al., "Photographic Tone
   * Reproduction for Digital Images". Luminance is scaled so the log-average
   * maps to a key of 0.18, then compressed by L * (1 + L / Lwhite^2) / (1 + L),
   * where Lwhite is the largest scaled luminance, so the luminance of the
   * result is in the 0-1 range.
   *
   * @param {ReinhardToneMapOptions} opt - Options for Reinhard tone mapping.
   * @param {MemoryImage} opt.image - The HDR image to be tone mapped.
   * @param {MemoryImage} [opt.mask] - Optional mask image for selective tone mapping.
   * @param {Channel} [opt.maskChannel] - Optional channel to use from the mask image.
   * @returns {MemoryImage} The tone-mapped image.
   */
  public static reinhardToneMap(opt: ReinhardToneMapOptions): MemoryImage {
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const yw = [0.212671, 0.71516, 0.072169];
    const key = 0.18;

    // Compute world adaptation luminance, _Ywa_
    let ywa = 0.0;
    let yMax = 0.0;
    for (const p of opt.image) {
      const r = p.r;
      const g = p.g;
      const b = p.b;
      const lum = yw[0] * r + yw[1] * g + yw[2] * b;
      if (lum > 1.0e-4) {
        ywa += Math.log(lum);
      }
      if (lum > yMax) {
        yMax = lum;
      }
    }

    if (yMax <= 0.0) {
      return opt.image;
    }

    ywa = Math.exp(ywa / (opt.image.width * opt.image.height));

    const lumScale = key / ywa;
    const white = yMax * lumScale;
    const invY2 = 1 / (white * white);

    for (const p of opt.image) {
      const r = p.r;
      const g = p.g;
      const b = p.b;

      const lum = yw[0] * r + yw[1] * g + yw[2] * b;

      const ys = lum * lumScale;
      const s = (lumScale * (1 + ys * invY2)) / (1 + ys);

      const msk = opt.mask
        ?.getPixel(p.x, p.y)
        .getChannelNormalized(maskChannel);
      if (msk === undefined) {
        p.r = r * s;
        p.g = g * s;
        p.b = b * s;
      } else {
        p.r = MathUtils.mix(p.r, r * s, msk);
        p.g = MathUtils.mix(p.g, g * s, msk);
        p.b = MathUtils.mix(p.b, b * s, msk);
      }
    }

    return opt.image;
  }

  /**
   * Remap the color channels of the image.
   *
   * **red**, **green**, **blue** and **alpha** should be set to one of the following:
   * _Channel.red_, _Channel.green_, _Channel.blue_, _Channel.alpha_, or
   * _Channel.luminance_.
   *
   * @param {RemapColorsOptions} opt - The options for remapping colors.
   * @param {MemoryImage} opt.image - The image to be processed.
   * @param {Channel} opt.red - The channel to map to red.
   * @param {Channel} opt.green - The channel to map to green.
   * @param {Channel} opt.blue - The channel to map to blue.
   * @param {Channel} opt.alpha - The channel to map to alpha.
   * @returns {MemoryImage} The image with remapped color channels.
   */
  public static remapColors(opt: RemapColorsOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const red = opt.red ?? Channel.red;
    const green = opt.green ?? Channel.green;
    const blue = opt.blue ?? Channel.blue;
    const alpha = opt.alpha ?? Channel.alpha;

    const l: number[] = [0, 0, 0, 0, 0];
    for (const frame of image.frames) {
      for (const p of frame) {
        l[0] = p.r;
        l[1] = p.g;
        l[2] = p.b;
        l[3] = p.a;
        if (
          red === Channel.luminance ||
          green === Channel.luminance ||
          blue === Channel.luminance ||
          alpha === Channel.luminance
        ) {
          l[4] = p.luminance;
        }
        p.r = l[red];
        p.g = l[green];
        p.b = l[blue];
        p.a = l[alpha];
      }
    }
    return image;
  }

  /**
   * Scales the RGBA values of an image.
   *
   * @param {ScaleRgbaOptions} opt - The options for scaling RGBA values.
   * @param {MemoryImage} opt.image - The image to be scaled.
   * @param {Channel} [opt.maskChannel] - The channel to be used as a mask. Defaults to luminance.
   * @param {Scale} opt.scale - The scale factors for each channel.
   * @param {Mask} [opt.mask] - An optional mask image.
   *
   * @returns {MemoryImage} The scaled image.
   */
  public static scaleRgba(opt: ScaleRgbaOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const dr = opt.scale.rNormalized;
    const dg = opt.scale.gNormalized;
    const db = opt.scale.bNormalized;
    const da = opt.scale.aNormalized;
    for (const frame of image.frames) {
      for (const p of frame) {
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        if (msk === undefined) {
          p.setRgba(p.r * dr, p.g * dg, p.b * db, p.a * da);
        } else {
          p.r = MathUtils.mix(p.r, p.r * dr, msk);
          p.g = MathUtils.mix(p.g, p.g * dg, msk);
          p.b = MathUtils.mix(p.b, p.b * db, msk);
          p.a = MathUtils.mix(p.a, p.a * da, msk);
        }
      }
    }

    return image;
  }

  /**
   * Apply a generic separable convolution filter to the **image**, using the
   * given **kernel**.
   *
   * **gaussianBlur** is an example of such a filter.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are filtered as
   * linear light, which is slower but keeps bright details from fading into
   * darker surroundings.
   *
   * @param {SeparableConvolutionOptions} opt - Options for the separable convolution operation.
   * @param {MemoryImage} opt.image - The image to which the convolution filter will be applied.
   * @param {Kernel} opt.kernel - The kernel to be used for the convolution filter.
   * @param {Channel} [opt.maskChannel] - The channel to be used as a mask. Defaults to luminance if not provided.
   * @param {MemoryImage} [opt.mask] - An optional mask to be applied during the convolution.
   * @returns {MemoryImage} The image after applying the separable convolution filter.
   */
  public static separableConvolution(
    opt: SeparableConvolutionOptions
  ): MemoryImage {
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.linearBlend) {
      return filterLinear(opt.image, (linear) =>
        Filter.separableConvolution({
          image: linear,
          kernel: opt.kernel,
          mask: opt.mask,
          maskChannel: maskChannel,
        })
      );
    }

    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;

    for (const frame of image.frames) {
      if (
        opt.mask === undefined &&
        (convolveUint8(frame, opt.kernel) || convolveFloat32(frame, opt.kernel))
      ) {
        continue;
      }
      const tmp = MemoryImage.from(frame, true);

      // Apply the filter horizontally
      opt.kernel.apply({
        src: frame,
        dst: tmp,
        maskChannel: maskChannel,
        mask: opt.mask,
      });

      // Apply the filter vertically, applying back to the original image.
      opt.kernel.apply({
        src: tmp,
        dst: frame,
        horizontal: false,
        maskChannel: maskChannel,
        mask: opt.mask,
      });
    }

    return image;
  }

  /**
   * Apply sepia tone to the **image**.
   *
   * @param {SepiaOptions} opt - Options for the sepia effect.
   * @param {MemoryImage} opt.image - The image to which the sepia effect will be applied.
   * @param {number} opt.amount - The strength of the sepia effect, in the range [0, 1].
   * @param {MemoryImage} [opt.mask] - The mask image used to control the application of the sepia effect.
   * @param {Channel} [opt.maskChannel] - The channel of the mask image to use.
   * @returns {MemoryImage} The image with the sepia effect applied.
   */
  public static sepia(opt: SepiaOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (amount === 0) {
      return opt.image;
    }

    for (const frame of image.frames) {
      for (const p of frame) {
        const r = p.rNormalized;
        const g = p.gNormalized;
        const b = p.bNormalized;
        const y = p.luminanceNormalized;
        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;
        p.rNormalized = mx * (y + 0.15) + (1 - mx) * r;
        p.gNormalized = mx * (y + 0.07) + (1 - mx) * g;
        p.bNormalized = mx * (y - 0.12) + (1 - mx) * b;
      }
    }

    return image;
  }

  /**
   * Apply sketch filter to the image.
   *
   * @param {SketchOptions} opt - The options for the sketch filter.
   * @param {MemoryImage} opt.image - The image to which the sketch filter will be applied.
   * @param {number} opt.amount - The strength of the effect, in the range [0, 1].
   * @param {MemoryImage} [opt.mask] - The mask image to control the effect application.
   * @param {Channel} [opt.maskChannel] - The channel to be used from the mask image.
   * @returns {MemoryImage} The image with the sketch filter applied.
   */
  public static sketch(opt: SketchOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (amount === 0) {
      return opt.image;
    }

    let scratch: MemoryImage | undefined = undefined;
    for (const frame of image.frames) {
      const width = frame.width;
      const height = frame.height;
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;
      for (const p of frame) {
        const ny = MathUtils.clamp(p.y - 1, 0, height - 1);
        const py = MathUtils.clamp(p.y + 1, 0, height - 1);
        const nx = MathUtils.clamp(p.x - 1, 0, width - 1);
        const px = MathUtils.clamp(p.x + 1, 0, width - 1);

        const bottomLeft = orig.getPixel(nx, py).luminanceNormalized;
        const topLeft = orig.getPixel(nx, ny).luminanceNormalized;
        const bottomRight = orig.getPixel(px, py).luminanceNormalized;
        const topRight = orig.getPixel(px, ny).luminanceNormalized;
        const left = orig.getPixel(nx, p.y).luminanceNormalized;
        const right = orig.getPixel(px, p.y).luminanceNormalized;
        const bottom = orig.getPixel(p.x, py).luminanceNormalized;
        const top = orig.getPixel(p.x, ny).luminanceNormalized;

        const h =
          -topLeft - 2 * top - topRight + bottomLeft + 2 * bottom + bottomRight;

        const v =
          -bottomLeft - 2 * left - topLeft + bottomRight + 2 * right + topRight;

        const mag = 1 - Math.sqrt(h * h + v * v);

        const r = MathUtils.clamp(mag * p.r, 0, p.maxChannelValue);
        const g = MathUtils.clamp(mag * p.g, 0, p.maxChannelValue);
        const b = MathUtils.clamp(mag * p.b, 0, p.maxChannelValue);

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;

        p.r = MathUtils.mix(p.r, r, mx);
        p.g = MathUtils.mix(p.g, g, mx);
        p.b = MathUtils.mix(p.b, b, mx);
      }
    }

    return image;
  }

  /**
   * Apply a smoothing convolution filter to the image.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are averaged as
   * linear light, which is slower but keeps bright details from fading into
   * darker surroundings.
   *
   * @param {SmoothOptions} opt - The options for the smoothing operation.
   * @param {MemoryImage} opt.image - The image to be processed.
   * @param {number} opt.weight - The weight of the current pixel being filtered. If it's greater than 1, it will make the image sharper.
   * @param {MemoryImage} [opt.mask] - Optional mask to apply during the filtering process.
   * @param {Channel} [opt.maskChannel] - Optional channel to use for the mask. Defaults to luminance if not provided.
   * @returns {MemoryImage} The processed image with the smoothing filter applied.
   */
  public static smooth(opt: SmoothOptions): MemoryImage {
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.linearBlend) {
      return filterLinear(opt.image, (linear) =>
        Filter.smooth({
          image: linear,
          weight: opt.weight,
          mask: opt.mask,
          maskChannel: maskChannel,
        })
      );
    }

    const filter = [1, 1, 1, 1, opt.weight, 1, 1, 1, 1];
    return Filter.convolution({
      image: opt.image,
      filter: filter,
      div: opt.weight + 8,
      offset: 0,
      mask: opt.mask,
      maskChannel: maskChannel,
    });
  }

  /**
   * Apply Sobel edge detection filtering to the **image**.
   *
   * @param {SobelOptions} opt - Options for the Sobel filter.
   * @param {MemoryImage} opt.image - The image to apply the Sobel filter to.
   * @param {number} [opt.amount=1] - The amount of the Sobel effect to apply. Default is 1.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for masking. Default is Channel.luminance.
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the effect.
   * @returns {MemoryImage} The image with the Sobel filter applied.
   */
  public static sobel(opt: SobelOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const amount = opt.amount ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (amount === 0) {
      return opt.image;
    }

    for (const frame of image.frames) {
      if (
        opt.mask === undefined &&
        frame.format === Format.uint8 &&
        frame.numChannels >= 3
      ) {
        sobelUint8(frame, amount);
        continue;
      }
      const orig = MemoryImage.from(frame, true);
      const width = frame.width;
      const height = frame.height;
      for (const p of frame) {
        const ny = MathUtils.clamp(p.y - 1, 0, height - 1);
        const py = MathUtils.clamp(p.y + 1, 0, height - 1);
        const nx = MathUtils.clamp(p.x - 1, 0, width - 1);
        const px = MathUtils.clamp(p.x + 1, 0, width - 1);

        const bottomLeft = orig.getPixel(nx, py).luminanceNormalized;
        const topLeft = orig.getPixel(nx, ny).luminanceNormalized;
        const bottomRight = orig.getPixel(px, py).luminanceNormalized;
        const topRight = orig.getPixel(px, ny).luminanceNormalized;
        const left = orig.getPixel(nx, p.y).luminanceNormalized;
        const right = orig.getPixel(px, p.y).luminanceNormalized;
        const bottom = orig.getPixel(p.x, py).luminanceNormalized;
        const top = orig.getPixel(p.x, ny).luminanceNormalized;

        const h =
          -topLeft - 2 * top - topRight + bottomLeft + 2 * bottom + bottomRight;

        const v =
          -bottomLeft - 2 * left - topLeft + bottomRight + 2 * right + topRight;

        const mag = Math.sqrt(h * h + v * v) * p.maxChannelValue;

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;
        const invMx = 1 - mx;

        p.r = mag * mx + p.r * invMx;
        p.g = mag * mx + p.g * invMx;
        p.b = mag * mx + p.b * invMx;
      }
    }

    return image;
  }

  /**
   * Solarize the colors of the image.
   *
   * @param {SolarizeOptions} opt - Options for solarization.
   * @param {MemoryImage} opt.image - The image to be solarized.
   * @param {number} opt.threshold - The threshold value for solarization (1 to 254).
   * @param {SolarizeMode} opt.mode - The mode of solarization (highlights or shadows).
   * @returns {MemoryImage} The solarized image.
   */
  public static solarize(opt: SolarizeOptions): MemoryImage {
    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;
    const mode = opt.mode ?? SolarizeMode.highlights;

    const max = image.maxChannelValue;
    const thresholdRange = Math.trunc(max * (opt.threshold / 255));
    for (const frame of image.frames) {
      if (image.hasPalette) {
        const p = frame.palette!;
        const numColors = p.numColors;
        for (let i = 0; i < numColors; ++i) {
          if (mode === SolarizeMode.highlights) {
            if (p.getGreen(i) > thresholdRange) {
              const r = max - p.getRed(i);
              const g = max - p.getGreen(i);
              const b = max - p.getBlue(i);
              p.setRgb(i, r, g, b);
            } else {
              const r = p.getRed(i);
              const g = p.getGreen(i);
              const b = p.getBlue(i);
              p.setRgb(i, r, g, b);
            }
          } else {
            if (p.getGreen(i) < thresholdRange) {
              const r = max - p.getRed(i);
              const g = max - p.getGreen(i);
              const b = max - p.getBlue(i);
              p.setRgb(i, r, g, b);
            } else {
              const r = p.getRed(i);
              const g = p.getGreen(i);
              const b = p.getBlue(i);
              p.setRgb(i, r, g, b);
            }
          }
        }
      } else {
        if (max !== 0) {
          for (const p of frame) {
            const level = image.numChannels === 1 ? p.r : p.g;
            if (mode === SolarizeMode.highlights) {
              if (level > thresholdRange) {
                p.r = max - p.r;
                p.g = max - p.g;
                p.b = max - p.b;
              }
            } else {
              if (level < thresholdRange) {
                p.r = max - p.r;
                p.g = max - p.g;
                p.b = max - p.b;
              }
            }
          }
        }
      }
    }

    const a = 0;
    const b = max;

    const numColorChannels =
      image.numChannels === 2 ? 1 : Math.min(image.numChannels, 3);
    let mn = Infinity;
    let mx = -Infinity;
    for (const p of image) {
      for (let c = 0; c < numColorChannels; ++c) {
        const v = p.getChannel(c);
        if (v < mn) {
          mn = v;
        }
        if (v > mx) {
          mx = v;
        }
      }
    }

    if (mn === mx) {
      return image;
    }

    const fm = mn;
    const fM = mx;
    if (mn !== a || mx !== b) {
      for (const frame of image.frames) {
        for (const p of frame) {
          p.r = ((p.r - fm) / (fM - fm)) * (b - a) + a;
          p.g = ((p.g - fm) / (fM - fm)) * (b - a) + a;
          p.b = ((p.b - fm) / (fM - fm)) * (b - a) + a;
        }
      }
    }

    return image;
  }

  /**
   * Applies a stretch distortion effect to the given image.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are interpolated as
   * linear light, which is slower but keeps fine bright details from
   * darkening. It has no effect with **Interpolation.nearest**.
   *
   * @param {StretchDistortionOptions} opt - Options for the stretch distortion.
   * @param {MemoryImage} opt.image - The image to be distorted.
   * @param {Interpolation} [opt.interpolation] - The interpolation method to use. Defaults to nearest.
   * @param {Channel} [opt.maskChannel] - The channel of the mask to use. Defaults to luminance.
   * @param {number} [opt.centerX] - The X coordinate of the distortion center. Defaults to the center of the image.
   * @param {number} [opt.centerY] - The Y coordinate of the distortion center. Defaults to the center of the image.
   * @param {MemoryImage} [opt.mask] - An optional mask image to control the distortion effect.
   * @returns {MemoryImage} - The distorted image.
   */
  public static stretchDistortion(opt: StretchDistortionOptions): MemoryImage {
    const interpolation = opt.interpolation ?? Interpolation.nearest;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.linearBlend && interpolation !== Interpolation.nearest) {
      return filterLinear(opt.image, (linear) =>
        Filter.stretchDistortion({
          image: linear,
          centerX: opt.centerX,
          centerY: opt.centerY,
          interpolation: interpolation,
          mask: opt.mask,
          maskChannel: maskChannel,
        })
      );
    }

    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;

    let scratch: MemoryImage | undefined = undefined;
    for (const frame of image.frames) {
      scratch = copyFrameReusing(frame, scratch);
      const orig = scratch;
      const w = Math.max(frame.width - 1, 1);
      const h = Math.max(frame.height - 1, 1);
      const cx = opt.centerX ?? Math.trunc(frame.width / 2);
      const cy = opt.centerY ?? Math.trunc(frame.height / 2);
      const nCntX = 2 * (cx / w) - 1;
      const nCntY = 2 * (cy / h) - 1;
      for (const p of frame) {
        let ncX = (p.x / w) * 2 - 1;
        let ncY = (p.y / h) * 2 - 1;
        ncX -= nCntX;
        ncY -= nCntY;
        const sX = Math.sign(ncX);
        const sY = Math.sign(ncY);
        ncX = Math.abs(ncX);
        ncY = Math.abs(ncY);
        ncX =
          (0.5 * ncX + 0.5 * MathUtils.smoothStep(0.25, 0.5, ncX) * ncX) * sX;
        ncY =
          (0.5 * ncY + 0.5 * MathUtils.smoothStep(0.25, 0.5, ncY) * ncY) * sY;
        ncX += nCntX;
        ncY += nCntY;

        const x = MathUtils.clamp((ncX / 2 + 0.5) * w, 0, w - 1);
        const y = MathUtils.clamp((ncY / 2 + 0.5) * h, 0, h - 1);

        const p2 = orig.getPixelInterpolate(x, y, interpolation);

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);

        if (msk === undefined) {
          p.r = p2.r;
          p.g = p2.g;
          p.b = p2.b;
        } else {
          p.r = MathUtils.mix(p.r, p2.r, msk);
          p.g = MathUtils.mix(p.g, p2.g, msk);
          p.b = MathUtils.mix(p.b, p2.b, msk);
        }
      }
    }

    return image;
  }

  /**
   * Apply a vignette filter to the image.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are blended as
   * linear light, which is slower but darkens the way a lens does.
   *
   * @param {VignetteOptions} opt - The options for the vignette filter.
   * @param {MemoryImage} opt.image - The image to which the vignette filter will be applied.
   * @param {number} [opt.start] - The inner radius from the center of the image where the fade to color starts to be applied.
   * @param {number} [opt.end] - The outer radius of the vignette effect where the color is fully applied.
   * @param {number} [opt.amount] - Controls the blend of the effect with the original image.
   * @param {Color} [opt.color] - The color to be used for the vignette effect.
   * @param {MemoryImage} [opt.mask] - The mask to be used for the vignette effect.
   * @param {Channel} [opt.maskChannel] - The channel of the mask to be used.
   * @returns {MemoryImage} The image with the vignette filter applied.
   */
  public static vignette(opt: VignetteOptions): MemoryImage {
    const start = opt.start ?? 0.3;
    const end = opt.end ?? 0.85;
    const amount = opt.amount ?? 0.9;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.linearBlend) {
      return filterLinear(opt.image, (linear) =>
        Filter.vignette({
          image: linear,
          start: start,
          end: end,
          amount: amount,
          color: linearColor(opt.color),
          mask: opt.mask,
          maskChannel: maskChannel,
        })
      );
    }

    const image = opt.image.hasPalette ? withoutPalette(opt.image) : opt.image;

    const h = Math.max(image.height - 1, 1);
    const w = Math.max(image.width - 1, 1);
    const cr = opt.color?.rNormalized ?? 0;
    const cg = opt.color?.gNormalized ?? 0;
    const cb = opt.color?.bNormalized ?? 0;
    const ca = opt.color?.aNormalized ?? 1;
    const aspect = w / h;
    for (const frame of image.frames) {
      for (const p of frame) {
        const dx = image.width > 1 ? (0.5 - p.x / w) * aspect : 0;
        const dy = image.height > 1 ? 0.5 - p.y / h : 0;

        let d = Math.sqrt(dx * dx + dy * dy);
        d = 1 - MathUtils.smoothStep(end, start, d);

        const r = MathUtils.mix(p.rNormalized, cr, d) * p.maxChannelValue;
        const g = MathUtils.mix(p.gNormalized, cg, d) * p.maxChannelValue;
        const b = MathUtils.mix(p.bNormalized, cb, d) * p.maxChannelValue;
        const a = MathUtils.mix(p.aNormalized, ca, d) * p.maxChannelValue;

        const msk = opt.mask
          ?.getPixel(p.x, p.y)
          .getChannelNormalized(maskChannel);
        const mx = (msk ?? 1) * amount;

        p.r = MathUtils.mix(p.r, r, mx);
        p.g = MathUtils.mix(p.g, g, mx);
        p.b = MathUtils.mix(p.b, b, mx);
        p.a = MathUtils.mix(p.a, a, mx);
      }
    }

    return image;
  }

  /**
   * Spreads the histogram of the input image into a relatively linear cumulative distribution.
   *
   * @param {HistogramEqualizationOptions} opt - Options for histogram equalization.
   * @param {MemoryImage} opt.image - The image to apply the effect to.
   * @param {HistogramEqualizeMode} [opt.mode] - The mode of histogram equalization (grayscale or color).
   * @param {number} [opt.outputRangeMin] - The minimum output range for intensity values.
   * @param {number} [opt.outputRangeMax] - The maximum output range for intensity values.
   * @param {Channel} [opt.maskChannel] - The channel to use for masking.
   * @param {MemoryImage} [opt.mask] - The mask image.
   * @returns {MemoryImage} The image with histogram equalization applied.
   */
  public static histogramEqualization(
    opt: HistogramEqualizationOptions
  ): MemoryImage {
    const mode = opt.mode ?? HistogramEqualizeMode.grayscale;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    let image = opt.image;
    if (image.hasPalette) {
      image = image.convert({
        format: image.palette!.format,
        numChannels: Math.max(image.numChannels, 3),
      });
    }
    if (image.formatType === FormatType.float) {
      image = image.convert({
        format: Format.uint8,
        numChannels: Math.max(image.numChannels, 3),
      });
    }
    if (image.numChannels < 3) {
      image = image.convert({
        numChannels: 3,
      });
    }
    const outputRangeMin = Math.min(
      Math.max(0, opt.outputRangeMin ?? 0),
      image.maxChannelValue
    );
    const outputRangeMax = Math.min(
      Math.max(0, opt.outputRangeMax ?? image.maxChannelValue),
      image.maxChannelValue
    );
    const maxBin = Math.min(Math.ceil(image.maxChannelValue), 0xffff);
    const scale = maxBin / image.maxChannelValue;
    const minOutputBin = outputRangeMin * scale;
    const maxOutputBin = outputRangeMax * scale;
    for (const frame of image.frames) {
      const H = ArrayUtils.generate<number>(maxBin + 1, (_) => 0);
      let validPixelCounts = 0;
      for (const p of frame) {
        if (image.hasAlpha && p.a === 0) {
          continue;
        }
        const l =
          mode === HistogramEqualizeMode.grayscale
            ? p.luminance
            : pixelToHsl(p)[2] * image.maxChannelValue;
        H[MathUtils.clamp(Math.round(l * scale), 0, maxBin)]++;
        validPixelCounts++;
      }
      if (validPixelCounts === 0) continue;
      const numPixelPerBin =
        validPixelCounts / (maxOutputBin - minOutputBin + 1);
      const Hmap = ArrayUtils.generate<number>(maxBin + 1, (x) => x);
      let pCounter = 0;
      for (let l = 0; l < H.length / 2; ++l) {
        Hmap[l] = Math.round(pCounter / numPixelPerBin) + minOutputBin;
        pCounter += H[l];
      }
      pCounter = 0;
      for (let l = H.length - 1; l >= H.length / 2; --l) {
        Hmap[l] = maxOutputBin - Math.trunc(pCounter / numPixelPerBin);
        pCounter += H[l];
      }
      Filter.applyHistogramTransform(
        frame,
        Hmap,
        mode,
        image.maxChannelValue,
        scale,
        maskChannel,
        opt.mask
      );
    }
    return image;
  }

  /**
   * Linearly stretches the histogram of the input image to span the available dynamic range.
   *
   * @param {HistogramStretchOptions} opt - Options for histogram stretching.
   * @param {MemoryImage} opt.image - The image to apply the effect to.
   * @param {HistogramEqualizeMode} [opt.mode] - The mode of histogram stretching (grayscale or color).
   * @param {number} [opt.outputRangeMin] - The minimum output range for intensity values.
   * @param {number} [opt.outputRangeMax] - The maximum output range for intensity values.
   * @param {number} [opt.stretchClipRatio] - The ratio of intensity levels to clip from both ends of the histogram.
   * @param {Channel} [opt.maskChannel] - The channel to use for masking.
   * @param {MemoryImage} [opt.mask] - The mask image.
   * @returns {MemoryImage} The image with histogram stretching applied.
   */
  public static histogramStretch(opt: HistogramStretchOptions): MemoryImage {
    const mode = opt.mode ?? HistogramEqualizeMode.grayscale;
    const stretchClipRatio = opt.stretchClipRatio ?? 0.015;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    let image = opt.image;
    if (image.hasPalette) {
      image = image.convert({
        format: image.palette!.format,
        numChannels: Math.max(image.numChannels, 3),
      });
    }
    if (image.formatType === FormatType.float) {
      image = image.convert({
        format: Format.uint8,
        numChannels: Math.max(image.numChannels, 3),
      });
    }
    if (image.numChannels < 3) {
      image = image.convert({
        numChannels: 3,
      });
    }
    const outputRangeMin = Math.min(
      Math.max(0, opt.outputRangeMin ?? 0),
      image.maxChannelValue
    );
    const outputRangeMax = Math.min(
      Math.max(0, opt.outputRangeMax ?? image.maxChannelValue),
      image.maxChannelValue
    );
    const maxBin = Math.min(Math.ceil(image.maxChannelValue), 0xffff);
    const scale = maxBin / image.maxChannelValue;
    const minOutputBin = outputRangeMin * scale;
    const maxOutputBin = outputRangeMax * scale;
    for (const frame of image.frames) {
      const H = ArrayUtils.generate<number>(maxBin + 1, (_) => 0);
      let validPixelCounts = 0;
      for (const p of frame) {
        if (image.hasAlpha && p.a === 0) {
          continue;
        }
        const l =
          mode === HistogramEqualizeMode.grayscale
            ? p.luminance
            : pixelToHsl(p)[2] * image.maxChannelValue;
        H[MathUtils.clamp(Math.round(l * scale), 0, maxBin)]++;
        validPixelCounts++;
      }
      if (validPixelCounts === 0) continue;
      let lowPercentileBin = 0;
      let highPercentileBin = 0;
      let pCounter = 0;
      for (let l = 0; l < H.length; ++l) {
        pCounter += H[l];
        if (pCounter / validPixelCounts < stretchClipRatio) {
          lowPercentileBin++;
        }
        if (pCounter / validPixelCounts < 1 - stretchClipRatio) {
          highPercentileBin++;
        }
      }
      highPercentileBin = Math.min(
        maxBin,
        Math.max(lowPercentileBin + 1, highPercentileBin)
      );
      lowPercentileBin = Math.max(
        0,
        Math.min(lowPercentileBin, highPercentileBin - 1)
      );
      const Hmap = ArrayUtils.generate<number>(maxBin + 1, (x) => x);
      const inputDynamicRange = highPercentileBin - lowPercentileBin;
      const outputDynamicRange = maxOutputBin - minOutputBin;
      for (let l = 0; l < H.length; ++l) {
        const newIntensityLv =
          ((l - lowPercentileBin) * outputDynamicRange) / inputDynamicRange +
          minOutputBin;
        Hmap[l] = Math.max(
          minOutputBin,
          Math.min(Math.round(newIntensityLv), maxOutputBin)
        );
      }
      Filter.applyHistogramTransform(
        frame,
        Hmap,
        mode,
        image.maxChannelValue,
        scale,
        maskChannel,
        opt.mask
      );
    }
    return image;
  }
}
