/** @format */

import { MemoryImage } from '../image/image.js';
import { MemoryImageDataFloat32 } from '../image/image-data-float32.js';
import { MemoryImageDataUint16 } from '../image/image-data-uint16.js';
import { MemoryImageDataUint8 } from '../image/image-data-uint8.js';
import { Interpolation } from '../common/interpolation.js';
import { ResizeSource } from './resize-source.js';
import { ResizeTarget } from './resize-target.js';
import { ResizeWeights } from './resize-weights.js';

/**
 * Whether resizing with **dx** and **dy** source pixels for each destination
 * pixel uses {@link resizeFiltered}.
 * @param {Interpolation} interpolation - The interpolation method.
 * @param {number} dx - The source pixels per destination pixel horizontally.
 * @param {number} dy - The source pixels per destination pixel vertically.
 * @returns {boolean} True if the filtered path is used.
 */
export function usesFilteredResize(
  interpolation: Interpolation,
  dx: number,
  dy: number
): boolean {
  switch (interpolation) {
    case Interpolation.lanczos:
      return true;
    case Interpolation.linear:
    case Interpolation.cubic:
      return dx > 1 || dy > 1;
    case Interpolation.nearest:
    case Interpolation.average:
      return false;
    default:
      return false;
  }
}

/**
 * Whether {@link resizeFilteredInPlace} supports **frame**.
 * @param {MemoryImage} frame - The frame to check.
 * @returns {boolean} True if the frame can be resized in place.
 */
export function canResizeFilteredInPlace(frame: MemoryImage): boolean {
  const data = frame.data;
  return (
    !frame.hasPalette &&
    (data instanceof MemoryImageDataUint8 ||
      data instanceof MemoryImageDataUint16 ||
      data instanceof MemoryImageDataFloat32)
  );
}

/**
 * Shrinks **frame** to **width** x **height**, neither larger than it is now,
 * reusing its storage.
 * @param {MemoryImage} frame - The frame to resize.
 * @param {number} width - The destination width.
 * @param {number} height - The destination height.
 * @param {Interpolation} interpolation - The interpolation method.
 */
export function resizeFilteredInPlace(
  frame: MemoryImage,
  width: number,
  height: number,
  interpolation: Interpolation
): void {
  resize(
    new ResizeSource(frame, 1),
    new ResizeTarget(frame, width),
    interpolation,
    0,
    0,
    width,
    height,
    0,
    0,
    frame.width / width,
    frame.height / height
  );
  frame.data!.width = width;
  frame.data!.height = height;
}

/**
 * Resizes **frame**, with its EXIF **orientation** applied, to the **w** x
 * **h** region at (**x1**, **y1**) of **dst**, which has the same format and
 * channels. The region covers the source from (**srcX**, **srcY**), with
 * **dx** and **dy** source pixels for each destination pixel.
 *
 * Neither image can have a palette. Only uint8 images support an
 * **orientation** other than 1.
 * @param {MemoryImage} frame - The source frame.
 * @param {MemoryImage} dst - The destination image.
 * @param {Interpolation} interpolation - The interpolation method.
 * @param {number} x1 - The X offset in the destination.
 * @param {number} y1 - The Y offset in the destination.
 * @param {number} w - The width of the destination region.
 * @param {number} h - The height of the destination region.
 * @param {number} dx - The source X step per destination X.
 * @param {number} dy - The source Y step per destination Y.
 * @param {number} [srcX=0] - The source X coordinate.
 * @param {number} [srcY=0] - The source Y coordinate.
 * @param {number} [orientation=1] - The EXIF orientation to apply.
 */
export function resizeFiltered(
  frame: MemoryImage,
  dst: MemoryImage,
  interpolation: Interpolation,
  x1: number,
  y1: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
  srcX = 0,
  srcY = 0,
  orientation = 1
): void {
  resize(
    new ResizeSource(frame, orientation),
    new ResizeTarget(dst, dst.width),
    interpolation,
    x1,
    y1,
    w,
    h,
    srcX,
    srcY,
    dx,
    dy
  );
}

function resize(
  src: ResizeSource,
  dst: ResizeTarget,
  interpolation: Interpolation,
  x1: number,
  y1: number,
  w: number,
  h: number,
  srcX: number,
  srcY: number,
  dx: number,
  dy: number
): void {
  if (w <= 0 || h <= 0) {
    return;
  }
  const nc = src.channels;
  const columns = new ResizeWeights(interpolation, src.width, w, srcX, dx);
  const rows = new ResizeWeights(interpolation, src.height, h, srcY, dy);
  const x0 = columns.first[0];
  const xEnd = columns.first[w - 1] + columns.count[w - 1];

  const isMixed = src.hasMixedAlpha();
  const hasRange = isMixed && interpolation !== Interpolation.linear;
  const colors = nc - 1;
  const sums = isMixed ? nc + colors : nc;
  const planes = hasRange ? sums + 2 * colors : sums;

  const line = new Float64Array(src.width * nc);
  const kept = Array.from(
    { length: rows.stride },
    () => new Float64Array(w * planes)
  );
  const sum = new Float64Array(w * planes);
  const out = isMixed ? new Float64Array(w * nc) : sum;

  const { bytes } = src;
  let next = rows.first[0];
  for (let y = 0; y < h; ++y) {
    const first = rows.first[y];
    const count = rows.count[y];
    for (; next < first + count; ++next) {
      if (next < first) {
        continue;
      }
      const row = kept[next % rows.stride];
      if (bytes !== undefined && !isMixed) {
        filterByteRow(
          bytes.bytes,
          bytes.row(next),
          bytes.colStep,
          columns,
          w,
          nc,
          row
        );
        continue;
      }
      src.read(next, x0, xEnd, line);
      if (isMixed) {
        filterMixedRow(line, columns, w, nc, planes, hasRange, row);
      } else {
        filterRow(line, columns, w, nc, row);
      }
    }

    sum.fill(0);
    if (hasRange) {
      for (let i = sums; i < sum.length; i += planes) {
        for (let c = 0; c < colors; ++c) {
          sum[i + c] = Infinity;
          sum[i + colors + c] = -Infinity;
        }
      }
    }
    for (let k = 0; k < count; ++k) {
      const weight = rows.values[y * rows.stride + k];
      const row = kept[(first + k) % rows.stride];
      if (hasRange) {
        addRangeRow(row, weight, sums, colors, planes, sum);
      } else {
        addRow(row, weight, sum);
      }
    }
    if (isMixed) {
      divideByAlpha(sum, w, nc, sums, planes, hasRange, out);
    }
    dst.write(x1, y1 + y, w, out);
  }
}

function filterRow(
  line: Float64Array,
  columns: ResizeWeights,
  w: number,
  nc: number,
  out: Float64Array
): void {
  const values = columns.values;
  const stride = columns.stride;
  if (nc === 3) {
    for (let x = 0, di = 0; x < w; ++x, di += 3) {
      let si = columns.first[x] * 3;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = x * stride, e = k + columns.count[x]; k < e; ++k, si += 3) {
        const v = values[k];
        r += line[si] * v;
        g += line[si + 1] * v;
        b += line[si + 2] * v;
      }
      out[di] = r;
      out[di + 1] = g;
      out[di + 2] = b;
    }
  } else if (nc === 4) {
    for (let x = 0, di = 0; x < w; ++x, di += 4) {
      let si = columns.first[x] * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = x * stride, e = k + columns.count[x]; k < e; ++k, si += 4) {
        const v = values[k];
        r += line[si] * v;
        g += line[si + 1] * v;
        b += line[si + 2] * v;
        a += line[si + 3] * v;
      }
      out[di] = r;
      out[di + 1] = g;
      out[di + 2] = b;
      out[di + 3] = a;
    }
  } else {
    for (let x = 0, di = 0; x < w; ++x) {
      const start = columns.first[x] * nc;
      for (let c = 0; c < nc; ++c) {
        let sum = 0;
        let si = start + c;
        for (
          let k = x * stride, e = k + columns.count[x];
          k < e;
          ++k, si += nc
        ) {
          sum += line[si] * values[k];
        }
        out[di++] = sum;
      }
    }
  }
}

function filterByteRow(
  src: Uint8Array,
  base: number,
  step: number,
  columns: ResizeWeights,
  w: number,
  nc: number,
  out: Float64Array
): void {
  const values = columns.intValues;
  const stride = columns.stride;
  const scale = 1 / ResizeWeights.intScale;
  if (nc === 3) {
    for (let x = 0, di = 0; x < w; ++x, di += 3) {
      let si = base + columns.first[x] * step;
      let r = 0;
      let g = 0;
      let b = 0;
      for (
        let k = x * stride, e = k + columns.count[x];
        k < e;
        ++k, si += step
      ) {
        const v = values[k];
        r += src[si] * v;
        g += src[si + 1] * v;
        b += src[si + 2] * v;
      }
      out[di] = r * scale;
      out[di + 1] = g * scale;
      out[di + 2] = b * scale;
    }
  } else if (nc === 4) {
    for (let x = 0, di = 0; x < w; ++x, di += 4) {
      let si = base + columns.first[x] * step;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (
        let k = x * stride, e = k + columns.count[x];
        k < e;
        ++k, si += step
      ) {
        const v = values[k];
        r += src[si] * v;
        g += src[si + 1] * v;
        b += src[si + 2] * v;
        a += src[si + 3] * v;
      }
      out[di] = r * scale;
      out[di + 1] = g * scale;
      out[di + 2] = b * scale;
      out[di + 3] = a * scale;
    }
  } else {
    for (let x = 0, di = 0; x < w; ++x) {
      const start = base + columns.first[x] * step;
      for (let c = 0; c < nc; ++c) {
        let sum = 0;
        let si = start + c;
        for (
          let k = x * stride, e = k + columns.count[x];
          k < e;
          ++k, si += step
        ) {
          sum += src[si] * values[k];
        }
        out[di++] = sum * scale;
      }
    }
  }
}

function filterMixedRow(
  line: Float64Array,
  columns: ResizeWeights,
  w: number,
  nc: number,
  planes: number,
  hasRange: boolean,
  out: Float64Array
): void {
  const values = columns.values;
  const colors = nc - 1;
  for (let x = 0, di = 0; x < w; ++x, di += planes) {
    const start = columns.first[x] * nc;
    const k0 = x * columns.stride;
    const n = columns.count[x];
    let alpha = 0;
    for (let k = 0, si = start + colors; k < n; ++k, si += nc) {
      alpha += line[si] * values[k0 + k];
    }
    out[di + colors] = alpha;

    for (let c = 0; c < colors; ++c) {
      let plain = 0;
      let weighted = 0;
      for (let k = 0, si = start; k < n; ++k, si += nc) {
        const v = line[si + c] * values[k0 + k];
        plain += v;
        weighted += v * line[si + colors];
      }
      out[di + c] = plain;
      out[di + nc + c] = weighted;

      if (hasRange) {
        let low = Infinity;
        let high = -Infinity;
        for (let k = 0, si = start; k < n; ++k, si += nc) {
          if (values[k0 + k] > 0 && line[si + colors] > 0) {
            const v = line[si + c];
            low = v < low ? v : low;
            high = v > high ? v : high;
          }
        }
        out[di + nc + colors + c] = low;
        out[di + nc + 2 * colors + c] = high;
      }
    }
  }
}

function addRow(row: Float64Array, weight: number, sum: Float64Array): void {
  for (let i = 0, n = sum.length; i < n; ++i) {
    sum[i] += row[i] * weight;
  }
}

function addRangeRow(
  row: Float64Array,
  weight: number,
  sums: number,
  colors: number,
  planes: number,
  sum: Float64Array
): void {
  for (let start = 0; start < sum.length; start += planes) {
    for (let i = start; i < start + sums; ++i) {
      sum[i] += row[i] * weight;
    }
    if (weight > 0) {
      for (let i = start + sums; i < start + sums + colors; ++i) {
        const low = row[i];
        const high = row[i + colors];
        sum[i] = low < sum[i] ? low : sum[i];
        sum[i + colors] = high > sum[i + colors] ? high : sum[i + colors];
      }
    }
  }
}

function divideByAlpha(
  sum: Float64Array,
  w: number,
  nc: number,
  sums: number,
  planes: number,
  hasRange: boolean,
  out: Float64Array
): void {
  const colors = nc - 1;
  for (let x = 0, si = 0, di = 0; x < w; ++x, si += planes, di += nc) {
    const alpha = sum[si + colors];
    for (let c = 0; c < colors; ++c) {
      let v = sum[si + c];
      if (alpha > 0) {
        v = sum[si + nc + c] / alpha;
        if (hasRange) {
          const low = sum[si + sums + c];
          const high = sum[si + sums + colors + c];
          if (low <= high) {
            v = v < low ? low : v > high ? high : v;
          }
        }
      }
      out[di + c] = v;
    }
    out[di + colors] = alpha;
  }
}
