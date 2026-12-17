/** @format */

import { LibError } from '../../error/lib-error.js';
import { ExifData } from '../../exif/exif-data.js';
import { MemoryImage } from '../../image/image.js';
import { JpegColorMode } from './jpeg-color-mode.js';
import type { JpegData } from './jpeg-data.js';

/**
 * The bias added to a fixed point (x.8) color value before shifting it, so
 * that the shift is non-negative.
 */
const clipBias = 256 << 8;

/**
 * The fixed point (x.8) color clip table. A value v is clamped to [0, 255] as
 * `clip[(v + clipBias) >> 8]`.
 */
const clip = new Uint8Array(768);
for (let i = 0; i < 256; ++i) {
  clip[256 + i] = i;
}
clip.fill(255, 512, 768);

/**
 * Converts the decoded component lines of a JPEG to an RGB or RGBA
 * {@link MemoryImage}, baking in the EXIF orientation. The rows can be
 * converted in bands, as they're decoded.
 */
export class JpegImageWriter {
  /**
   * The JPEG data being converted.
   */
  private readonly _jpeg: JpegData;

  /**
   * Color mode of the JPEG components.
   */
  private readonly _colorMode: JpegColorMode;

  /**
   * Whether chroma components are upsampled with libjpeg's triangle filter.
   * At 1/8 scale box upsampling is used instead. (When scaling, libjpeg 7+
   * and libjpeg-turbo scale chroma up in the inverse DCT, which the triangle
   * filter at 1/2 and 1/4 scale and box upsampling at 1/8 only approximate.)
   */
  private readonly _fancyUpsampling: boolean;

  /**
   * The width of the decoded image.
   */
  private readonly _w: number;

  /**
   * The height of the decoded image.
   */
  private readonly _h: number;

  /**
   * The decoded image.
   */
  private readonly _image: MemoryImage;

  /**
   * The bytes of {@link image}.
   */
  private readonly _data: Uint8Array;

  /**
   * The byte offset of source pixel (0, 0) in the oriented image.
   */
  private readonly _start: number;

  /**
   * The byte step in x of the source pixels in the oriented image.
   */
  private readonly _xStep: number;

  /**
   * The byte step in y of the source pixels in the oriented image.
   */
  private readonly _yStep: number;

  /**
   * Reusable upsampled row buffers, one per component.
   */
  private readonly _rowBuffers: Array<Uint8Array | undefined> = [];

  /**
   * Current upsampled rows, one per component.
   */
  private readonly _currentRows: Array<Uint8Array | undefined> = [];

  /**
   * Last component lines from the previous band, for vertical upsampling.
   */
  private readonly _previousLines: Array<Uint8Array | undefined> = [];

  /**
   * Current lines of a row deferred until the next band is decoded.
   */
  private readonly _pendingLines: Array<Uint8Array | undefined> = [];

  /**
   * The deferred row, or -1 if none.
   */
  private _pendingRow = -1;

  /**
   * Gets the decoded image.
   */
  public get image(): MemoryImage {
    return this._image;
  }

  /**
   * Creates a writer for the decoded component lines of a JPEG.
   * @param {JpegData} jpeg - The JPEG data to convert.
   */
  constructor(jpeg: JpegData) {
    this._jpeg = jpeg;
    this._w = jpeg.scaledWidth;
    this._h = jpeg.scaledHeight;

    const orientation = jpeg.exifData.imageIfd.hasOrientation
      ? jpeg.exifData.imageIfd.orientation!
      : 0;

    const flipWidthHeight = orientation >= 5 && orientation <= 8;
    const width = flipWidthHeight ? this._h : this._w;
    const height = flipWidthHeight ? this._w : this._h;

    const colorMode = jpeg.colorMode;
    if (colorMode === undefined) {
      throw new LibError('Unsupported color mode');
    }
    this._colorMode = colorMode;
    this._fancyUpsampling = jpeg.fancyUpsampling && jpeg.scale !== 8;
    const channels =
      colorMode === JpegColorMode.grayscaleAlpha ||
      colorMode === JpegColorMode.rgba
        ? 4
        : 3;

    const image = new MemoryImage({
      width: width,
      height: height,
      numChannels: channels,
    });

    image.exifData = ExifData.from(jpeg.exifData);
    image.exifData.imageIfd.orientation = undefined;
    image.iccProfile = jpeg.iccProfile;
    this._image = image;

    this._data = image.data!.toUint8Array();
    const stride = image.data!.rowStride;
    const w1 = this._w - 1;
    const h1 = this._h - 1;

    switch (orientation) {
      case 2:
        this._start = w1 * channels;
        this._xStep = -channels;
        this._yStep = stride;
        break;
      case 3:
        this._start = h1 * stride + w1 * channels;
        this._xStep = -channels;
        this._yStep = -stride;
        break;
      case 4:
        this._start = h1 * stride;
        this._xStep = channels;
        this._yStep = -stride;
        break;
      case 5:
        this._start = 0;
        this._xStep = stride;
        this._yStep = channels;
        break;
      case 6:
        this._start = h1 * channels;
        this._xStep = stride;
        this._yStep = -channels;
        break;
      case 7:
        this._start = w1 * stride + h1 * channels;
        this._xStep = -stride;
        this._yStep = -channels;
        break;
      case 8:
        this._start = w1 * stride;
        this._xStep = -stride;
        this._yStep = channels;
        break;
      default:
        this._start = 0;
        this._xStep = channels;
        this._yStep = stride;
        break;
    }
  }

  /**
   * Gets a reusable full-width row buffer for a component.
   * @param {number} index - The component index.
   * @returns {Uint8Array} The row buffer.
   */
  private getRowBuffer(index: number): Uint8Array {
    let buffer = this._rowBuffers[index];
    if (buffer === undefined || buffer.length !== this._w) {
      buffer = new Uint8Array(this._w);
      this._rowBuffers[index] = buffer;
    }
    return buffer;
  }

  /**
   * Upsamples the component lines for output row **y**. Returns false when a
   * vertical neighbor row isn't decoded yet, so the caller can defer the row
   * until the next band.
   * @param {number} y - The output row.
   * @param {Array<Uint8Array | undefined>} [pendingLines] - Saved lines of a
   * deferred row.
   * @returns {boolean} True if all component rows are ready.
   */
  private buildComponentRows(
    y: number,
    pendingLines?: Array<Uint8Array | undefined>
  ): boolean {
    const components = this._jpeg.components;
    for (let ci = 0; ci < components.length; ++ci) {
      const c = components[ci];
      const hShift = c.hScaleShift;
      const vShift = c.vScaleShift;
      const lines = c.lines;
      const currentRowIndex = y >> vShift;
      const currentLine =
        pendingLines !== undefined && pendingLines[ci] !== undefined
          ? pendingLines[ci]
          : lines[currentRowIndex];
      if (currentLine === undefined) {
        return false;
      }

      if (vShift === 0 && hShift === 0) {
        this._currentRows[ci] = currentLine;
        continue;
      }

      const out = this.getRowBuffer(ci);
      const width = this._w;
      const dw =
        hShift === 1 ? Math.min(currentLine.length, Math.ceil(width / 2)) : 0;
      const fancyH = this._fancyUpsampling && hShift === 1 && dw > 2;
      const fancyV =
        this._fancyUpsampling && vShift === 1 && (hShift === 0 || fancyH);

      if (vShift === 0) {
        if (fancyH) {
          for (let col = 0; col < dw; ++col) {
            const x = col << 1;
            const cur = currentLine[col] * 3;
            if (x < width) {
              const left = col > 0 ? currentLine[col - 1] : currentLine[col];
              out[x] = (cur + left + 1) >> 2;
            }
            if (x + 1 < width) {
              const right =
                col + 1 < dw ? currentLine[col + 1] : currentLine[col];
              out[x + 1] = (cur + right + 2) >> 2;
            }
          }
        } else {
          for (let x = 0; x < width; ++x) {
            out[x] = currentLine[x >> hShift];
          }
        }
      } else if (fancyV) {
        const compHeight = Math.ceil(this._h / 2);
        const odd = (y & 1) === 1;
        const neighborIndex = odd ? currentRowIndex + 1 : currentRowIndex - 1;
        let neighborLine: Uint8Array | undefined =
          neighborIndex < 0 || neighborIndex >= compHeight
            ? currentLine
            : lines[neighborIndex];
        if (neighborLine === undefined && !odd) {
          neighborLine = this._previousLines[ci];
        }
        if (neighborLine === undefined) {
          if (pendingLines !== undefined) {
            neighborLine = currentLine;
          } else {
            return false;
          }
        }

        if (hShift === 0) {
          const bias = odd ? 2 : 1;
          for (let x = 0; x < width; ++x) {
            out[x] = (currentLine[x] * 3 + neighborLine[x] + bias) >> 2;
          }
        } else {
          for (let col = 0; col < dw; ++col) {
            const x = col << 1;
            const cur = currentLine[col] * 3 + neighborLine[col];
            if (x < width) {
              const left =
                col > 0
                  ? currentLine[col - 1] * 3 + neighborLine[col - 1]
                  : cur;
              out[x] = (cur * 3 + left + 8) >> 4;
            }
            if (x + 1 < width) {
              const right =
                col + 1 < dw
                  ? currentLine[col + 1] * 3 + neighborLine[col + 1]
                  : cur;
              out[x + 1] = (cur * 3 + right + 7) >> 4;
            }
          }
        }
      } else {
        for (let x = 0; x < width; ++x) {
          out[x] = currentLine[x >> hShift];
        }
      }

      this._currentRows[ci] = out;
    }
    return true;
  }

  /**
   * Saves the component lines needed to finish drawing a deferred row.
   * @param {number} y - The deferred row.
   */
  private savePendingRow(y: number): void {
    const components = this._jpeg.components;
    for (let ci = 0; ci < components.length; ++ci) {
      const c = components[ci];
      const line = c.lines[y >> c.vScaleShift];
      this._pendingLines[ci] =
        line === undefined ? undefined : Uint8Array.from(line);
    }
    this._pendingRow = y;
  }

  /**
   * Converts and writes the current upsampled rows to output row **y**.
   * @param {number} y - The output row.
   */
  private writeCurrentRow(y: number): void {
    const rowStart = this._start + y * this._yStep;
    switch (this._colorMode) {
      case JpegColorMode.grayscale:
        {
          const line1 = this._currentRows[0]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            const cy = line1[x];
            this._data[di] = cy;
            this._data[di + 1] = cy;
            this._data[di + 2] = cy;
          }
        }
        break;
      case JpegColorMode.grayscaleAlpha:
        {
          const line1 = this._currentRows[0]!;
          const line2 = this._currentRows[1]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            const cy = line1[x];
            this._data[di] = cy;
            this._data[di + 1] = cy;
            this._data[di + 2] = cy;
            this._data[di + 3] = line2[x];
          }
        }
        break;
      case JpegColorMode.rgb:
        {
          const line1 = this._currentRows[0]!;
          const line2 = this._currentRows[1]!;
          const line3 = this._currentRows[2]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            this._data[di] = line1[x];
            this._data[di + 1] = line2[x];
            this._data[di + 2] = line3[x];
          }
        }
        break;
      case JpegColorMode.yCbCr:
        {
          const line1 = this._currentRows[0]!;
          const line2 = this._currentRows[1]!;
          const line3 = this._currentRows[2]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            const cy = (line1[x] << 8) + clipBias;
            const cb = line2[x] - 128;
            const cr = line3[x] - 128;
            this._data[di] = clip[(cy + 359 * cr) >> 8];
            this._data[di + 1] = clip[(cy - 88 * cb - 183 * cr) >> 8];
            this._data[di + 2] = clip[(cy + 454 * cb) >> 8];
          }
        }
        break;
      case JpegColorMode.rgba:
        {
          const line1 = this._currentRows[0]!;
          const line2 = this._currentRows[1]!;
          const line3 = this._currentRows[2]!;
          const line4 = this._currentRows[3]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            this._data[di] = line1[x];
            this._data[di + 1] = line2[x];
            this._data[di + 2] = line3[x];
            this._data[di + 3] = line4[x];
          }
        }
        break;
      case JpegColorMode.cmyk:
        {
          const line1 = this._currentRows[0]!;
          const line2 = this._currentRows[1]!;
          const line3 = this._currentRows[2]!;
          const line4 = this._currentRows[3]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            const c = line1[x];
            const m = line2[x];
            const y = line3[x];
            const k = line4[x];
            const kInv = 255 - k;
            this._data[di] = Math.round(((255 - c) * kInv) / 255);
            this._data[di + 1] = Math.round(((255 - m) * kInv) / 255);
            this._data[di + 2] = Math.round(((255 - y) * kInv) / 255);
          }
        }
        break;
      case JpegColorMode.adobeCmyk:
        {
          const line1 = this._currentRows[0]!;
          const line2 = this._currentRows[1]!;
          const line3 = this._currentRows[2]!;
          const line4 = this._currentRows[3]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            const ck = line4[x];
            this._data[di] = (line1[x] * ck) >> 8;
            this._data[di + 1] = (line2[x] * ck) >> 8;
            this._data[di + 2] = (line3[x] * ck) >> 8;
          }
        }
        break;
      case JpegColorMode.adobeYcck:
        {
          const line1 = this._currentRows[0]!;
          const line2 = this._currentRows[1]!;
          const line3 = this._currentRows[2]!;
          const line4 = this._currentRows[3]!;
          let di = rowStart;
          for (let x = 0; x < this._w; x++, di += this._xStep) {
            const cyScaled = (line1[x] << 8) + clipBias;
            const cb = line2[x] - 128;
            const cr = line3[x] - 128;
            const cc = 255 - clip[(cyScaled + 359 * cr) >> 8];
            const cm = 255 - clip[(cyScaled - 88 * cb - 183 * cr) >> 8];
            const cy = 255 - clip[(cyScaled + 454 * cb) >> 8];
            const ck = line4[x];
            this._data[di] = (cc * ck) >> 8;
            this._data[di + 1] = (cm * ck) >> 8;
            this._data[di + 2] = (cy * ck) >> 8;
          }
        }
        break;
    }
  }

  /**
   * Converts the source rows [y0, y1).
   * @param {number} y0 - The first source row to convert.
   * @param {number} y1 - The source row to stop before.
   */
  public writeRows(y0: number, y1: number): void {
    if (this._pendingRow >= 0) {
      const pendingRow = this._pendingRow;
      this._pendingRow = -1;
      if (this.buildComponentRows(pendingRow, this._pendingLines)) {
        this.writeCurrentRow(pendingRow);
      }
      this._pendingLines.fill(undefined);
    }

    for (let y = y0; y < y1; ++y) {
      if (!this.buildComponentRows(y)) {
        this.savePendingRow(y);
        break;
      }
      this.writeCurrentRow(y);
    }

    // Keep the last row of each vertically subsampled component for the next
    // band, since streaming clears the band's line buffers.
    if (this._fancyUpsampling && y1 < this._h) {
      const components = this._jpeg.components;
      const lastY = y1 - 1;
      for (let ci = 0; ci < components.length; ++ci) {
        const c = components[ci];
        if (c.vScaleShift === 1) {
          const line = c.lines[lastY >> 1];
          this._previousLines[ci] =
            line === undefined ? undefined : Uint8Array.from(line);
        }
      }
    }
  }
}
