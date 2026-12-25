/** @format */

import { Interpolation } from '../common/interpolation.js';

function triangle(x: number): number {
  const a = Math.abs(x);
  return a < 1 ? 1 - a : 0;
}

function catmullRom(x: number): number {
  const a = Math.abs(x);
  return a < 1
    ? (1.5 * a - 2.5) * a * a + 1
    : a < 2
      ? ((-0.5 * a + 2.5) * a - 4) * a + 2
      : 0;
}

function sinc(x: number): number {
  return x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
}

function lanczos3(x: number): number {
  return Math.abs(x) < 3 ? sinc(x) * sinc(x / 3) : 0;
}

/**
 * The source pixels that contribute to each destination pixel along an axis,
 * and their weights, which add up to 1.
 */
export class ResizeWeights {
  readonly first: Int32Array;
  readonly count: Int32Array;
  readonly values: Float64Array;
  readonly stride: number;
  private cachedIntValues?: Int32Array;

  static readonly intScale = 1 << 29;

  get intValues(): Int32Array {
    if (this.cachedIntValues === undefined) {
      this.cachedIntValues = Int32Array.from(this.values, (v) =>
        Math.round(v * ResizeWeights.intScale)
      );
    }
    return this.cachedIntValues;
  }

  constructor(
    interpolation: Interpolation,
    srcSize: number,
    size: number,
    offset: number,
    step: number
  ) {
    let filter: (x: number) => number = triangle;
    let radius = 1;
    switch (interpolation) {
      case Interpolation.cubic:
        filter = catmullRom;
        radius = 2;
        break;
      case Interpolation.lanczos:
        filter = lanczos3;
        radius = 3;
        break;
      default:
        break;
    }
    const scale = Math.max(1, step);
    const support = radius * scale;
    const stride = Math.min(srcSize, Math.ceil(support) * 2 + 1);
    const first = new Int32Array(size);
    const count = new Int32Array(size);
    const values = new Float64Array(size * stride);
    for (let i = 0; i < size; ++i) {
      const center = offset + (i + 0.5) * step;
      const start = Math.max(
        0,
        Math.min(srcSize - 1, Math.trunc(center - support + 0.5))
      );
      const end = Math.max(
        start + 1,
        Math.min(srcSize, Math.trunc(center + support + 0.5))
      );
      const n = Math.min(end - start, stride);
      let sum = 0;
      for (let k = 0; k < n; ++k) {
        const v = filter((start + k + 0.5 - center) / scale);
        values[i * stride + k] = v;
        sum += v;
      }
      for (let k = 0; k < n; ++k) {
        values[i * stride + k] /= sum;
      }
      first[i] = start;
      count[i] = n;
    }
    this.first = first;
    this.count = count;
    this.values = values;
    this.stride = stride;
  }
}
