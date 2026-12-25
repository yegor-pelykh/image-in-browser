/** @format */

import { alphaWeightedLinear } from '../common/alpha-weight.js';
import { LibError } from '../error/lib-error.js';
import { Point } from '../common/point.js';
import { Interpolation } from '../common/interpolation.js';
import { MathUtils } from '../common/math-utils.js';
import { ExifData } from '../exif/exif-data.js';
import { MemoryImage } from '../image/image.js';
import { ImageUtils } from '../image/image-utils.js';
import type { Pixel } from '../image/pixel.js';
import { FlipDirection } from './flip-direction.js';
import { TrimSide } from './trim-side.js';
import { Rectangle } from '../common/rectangle.js';
import { Draw } from '../draw/draw.js';
import { BlendMode } from '../draw/blend-mode.js';
import { TrimMode } from './trim-mode.js';
import { ExpandCanvasPosition } from './expand-canvas-position.js';
import type { Color } from '../color/color.js';
import { Format } from '../color/format.js';
import {
  withoutLaterPalettes,
  withoutPalette,
  withoutPalettes,
} from '../common/without-palette.js';
import { bytesPerPixel, copyPixels, reversePixels } from './pixel-bytes.js';
import {
  canResizeBytes,
  orientedHeight,
  orientedWidth,
  resizeBytes,
  resizeDownAverageAlpha,
} from './resize-bytes.js';
import {
  canResizeFilteredInPlace,
  resizeFiltered,
  resizeFilteredInPlace,
  usesFilteredResize,
} from './resize-filtered.js';
import { hasMixedFrameSizes, largestFrame } from '../common/frame-sizes.js';
import {
  linearColor,
  linearRgbCopy,
  srgbCopy,
  writeSrgbFrame,
} from '../common/linear-rgb.js';

/**
 * Interface for transform options.
 */
export interface TransformOptions {
  /** The image to be transformed. */
  image: MemoryImage;
}

/**
 * Interface for copy crop circle options.
 */
export interface CopyCropCircleOptions extends TransformOptions {
  /** The radius of the circle. */
  radius?: number;
  /** The center point of the circle. */
  center?: Point;
  /** Whether to apply antialiasing. */
  antialias?: boolean;
}

/**
 * Interface for copy crop squircle options.
 */
export interface CopyCropSquircleOptions extends TransformOptions {
  /** The width and height of the squircle. */
  size?: number;
  /** The X coordinate of the center. */
  centerX?: number;
  /** The Y coordinate of the center. */
  centerY?: number;
  /** The corner exponent of the superellipse. */
  exponent?: number;
  /** Whether to apply antialiasing. */
  antialias?: boolean;
}

/**
 * Interface for copy crop options.
 */
export interface CopyCropOptions extends TransformOptions {
  /** The rectangle to crop. */
  rect: Rectangle;
  /** The radius for rounded corners. */
  radius?: number;
  /** Whether to apply antialiasing. */
  antialias?: boolean;
}

/**
 * Interface for copy expand canvas options.
 */
export interface CopyExpandCanvasOptions extends TransformOptions {
  /** The new width of the canvas. */
  newWidth?: number;
  /** The new height of the canvas. */
  newHeight?: number;
  /** The padding around the image. */
  padding?: number;
  /** The position of the image on the new canvas. */
  position?: ExpandCanvasPosition;
  /** The background color of the new canvas. */
  backgroundColor?: Color;
  /** The image to copy to. */
  toImage?: MemoryImage;
}

/**
 * Interface for copy rectify options.
 */
export interface CopyRectifyOptions extends TransformOptions {
  /** The top-left point of the rectangle. */
  topLeft: Point;
  /** The top-right point of the rectangle. */
  topRight: Point;
  /** The bottom-left point of the rectangle. */
  bottomLeft: Point;
  /** The bottom-right point of the rectangle. */
  bottomRight: Point;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** The image to copy to. */
  toImage?: MemoryImage;
  /** Whether to interpolate as linear light. */
  linearBlend?: boolean;
}

/**
 * Interface for copy resize crop square options.
 */
export interface CopyResizeCropSquareOptions extends TransformOptions {
  /** The size of the square. */
  size: number;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** The radius for rounded corners. */
  radius?: number;
  /** Whether to apply antialiasing. */
  antialias?: boolean;
  /** Whether to blend as linear light. */
  linearBlend?: boolean;
}

/**
 * Interface for copy resize options using width.
 */
export interface CopyResizeOptionsUsingWidth extends TransformOptions {
  /** The width to resize to. */
  width: number;
  /** The height to resize to. */
  height?: number;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** Whether to maintain the aspect ratio. */
  maintainAspect?: boolean;
  /** The background color to use. */
  backgroundColor?: Color;
  /** Whether to blend as linear light. */
  linearBlend?: boolean;
  /** Whether to scale other frames proportionally to the largest frame. */
  proportionalResize?: boolean;
}

/**
 * Interface for copy resize options using height.
 */
export interface CopyResizeOptionsUsingHeight extends TransformOptions {
  /** The height to resize to. */
  height: number;
  /** The width to resize to. */
  width?: number;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** Whether to maintain the aspect ratio. */
  maintainAspect?: boolean;
  /** The background color to use. */
  backgroundColor?: Color;
  /** Whether to blend as linear light. */
  linearBlend?: boolean;
  /** Whether to scale other frames proportionally to the largest frame. */
  proportionalResize?: boolean;
}

/**
 * Interface for copy rotate options.
 */
export interface CopyRotateOptions extends TransformOptions {
  /** The angle to rotate by. */
  angle: number;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** Whether to interpolate as linear light. */
  linearBlend?: boolean;
}

/**
 * Interface for flip options.
 */
export interface FlipOptions extends TransformOptions {
  /** The direction to flip. */
  direction: FlipDirection;
}

/**
 * Interface for trim options.
 */
export interface TrimOptions extends TransformOptions {
  /** The trim mode to use. */
  mode?: TrimMode;
  /** The sides to trim. */
  sides?: TrimSide;
  /** The fuzzy tolerance for trim color matching (0..1). */
  fuzzy?: number;
  /** The padding around the trimmed area in pixels. */
  padding?: number;
}

/**
 * Interface for resize options.
 */
export interface ResizeOptions extends TransformOptions {
  /** The width to resize to. */
  width?: number;
  /** The height to resize to. */
  height?: number;
  /** Whether to maintain the aspect ratio. */
  maintainAspect?: boolean;
  /** The background color to use. */
  backgroundColor?: Color;
  /** The interpolation method to use. */
  interpolation?: Interpolation;
  /** Whether to blend as linear light. */
  linearBlend?: boolean;
  /** Whether to scale other frames proportionally to the largest frame. */
  proportionalResize?: boolean;
}

/**
 * Size of **frame** once its EXIF orientation is applied.
 * @param {MemoryImage} frame - The frame to measure.
 * @returns {number[]} The oriented width and height.
 */
function bakedSize(frame: MemoryImage): number[] {
  const orientation = frame.exifData.imageIfd.orientation ?? 1;
  return [
    orientedWidth(frame, orientation),
    orientedHeight(frame, orientation),
  ];
}

/**
 * Resizes each frame of **src** on its own when the frames have different
 * sizes.
 * @param {MemoryImage} src - The image to resize.
 * @param {number} [width] - The destination width.
 * @param {number} [height] - The destination height.
 * @param {boolean} [maintainAspect] - Whether to maintain the aspect ratio.
 * @param {Color} [backgroundColor] - The background color to use.
 * @param {Interpolation} interpolation - The interpolation method.
 * @param {boolean} linearBlend - Whether to blend as linear light.
 * @param {boolean} proportionalResize - Whether to scale frames proportionally.
 * @returns {MemoryImage} The resized image.
 */
function resizeMixedFrames(
  src: MemoryImage,
  width: number | undefined,
  height: number | undefined,
  maintainAspect: boolean | undefined,
  backgroundColor: Color | undefined,
  interpolation: Interpolation,
  linearBlend: boolean,
  proportionalResize: boolean
): MemoryImage {
  const [refWidth, refHeight] = bakedSize(
    proportionalResize ? largestFrame(src) : src
  );
  let outHeight = height;
  let outWidth = width;
  if (outHeight === undefined || outHeight <= 0) {
    outHeight = Math.round(width! * (refHeight / refWidth));
  }
  if (outWidth === undefined || outWidth <= 0) {
    outWidth = Math.round(outHeight * (refWidth / refHeight));
  }

  let firstFrame: MemoryImage | undefined = undefined;
  for (const frame of src.frames) {
    let w = outWidth;
    let h = outHeight;
    if (proportionalResize) {
      const [frameWidth, frameHeight] = bakedSize(frame);
      w = Math.max(1, Math.round((outWidth * frameWidth) / refWidth));
      h = Math.max(1, Math.round((outHeight * frameHeight) / refHeight));
    }
    const dst = Transform.copyResize({
      image: frame.numFrames > 1 ? MemoryImage.from(frame, true) : frame,
      width: w,
      height: h,
      maintainAspect: maintainAspect,
      backgroundColor: backgroundColor,
      interpolation: interpolation,
      linearBlend: linearBlend,
    });
    firstFrame?.addFrame(dst);
    firstFrame ??= dst;
  }
  return firstFrame!;
}

/**
 * Abstract class for image transformations.
 */
export abstract class Transform {
  /**
   * Rotates the image by 90 degrees.
   * @param {MemoryImage} src - The source image.
   * @returns {MemoryImage} The rotated image.
   */
  private static rotate90(src: MemoryImage): MemoryImage {
    let firstFrame: MemoryImage | undefined = undefined;
    for (const frame of src.frames) {
      const dst = MemoryImage.fromResized(
        frame,
        frame.height,
        frame.width,
        true
      );
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;
      const hm1 = frame.height - 1;
      const k = bytesPerPixel(frame);
      if (k > 0 && bytesPerPixel(dst) === k) {
        // dst (x, y) is frame (y, hm1 - x).
        const rowStep = -frame.width * k;
        const srcBytes = frame.toUint8Array();
        const dstBytes = dst.toUint8Array();
        for (let y = 0; y < dst.height; ++y) {
          copyPixels(
            srcBytes,
            (hm1 * frame.width + y) * k,
            rowStep,
            dstBytes,
            y * dst.width * k,
            dst.width,
            k
          );
        }
        continue;
      }
      for (let y = 0; y < dst.height; ++y) {
        for (let x = 0; x < dst.width; ++x) {
          dst.setPixel(x, y, frame.getPixel(y, hm1 - x));
        }
      }
    }
    return firstFrame!;
  }

  /**
   * Rotates the image by 180 degrees.
   * @param {MemoryImage} src - The source image.
   * @returns {MemoryImage} The rotated image.
   */
  private static rotate180(src: MemoryImage): MemoryImage {
    let firstFrame: MemoryImage | undefined = undefined;
    for (const frame of src.frames) {
      const wm1 = frame.width - 1;
      const hm1 = frame.height - 1;
      const dst = MemoryImage.from(frame, true, true);
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;
      const k = bytesPerPixel(frame);
      if (k > 0 && bytesPerPixel(dst) === k) {
        // dst (x, y) is frame (wm1 - x, hm1 - y): the pixels in reverse order.
        const n = frame.width * frame.height;
        copyPixels(
          frame.toUint8Array(),
          (n - 1) * k,
          -k,
          dst.toUint8Array(),
          0,
          n,
          k
        );
        continue;
      }
      for (let y = 0; y < dst.height; ++y) {
        for (let x = 0; x < dst.width; ++x) {
          dst.setPixel(x, y, frame.getPixel(wm1 - x, hm1 - y));
        }
      }
    }
    return firstFrame!;
  }

  /**
   * Rotates the image by 270 degrees.
   * @param {MemoryImage} src - The source image.
   * @returns {MemoryImage} The rotated image.
   */
  private static rotate270(src: MemoryImage): MemoryImage {
    let firstFrame: MemoryImage | undefined = undefined;
    for (const frame of src.frames) {
      const wm1 = frame.width - 1;
      const dst = MemoryImage.fromResized(
        frame,
        frame.height,
        frame.width,
        true
      );
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;
      const k = bytesPerPixel(frame);
      if (k > 0 && bytesPerPixel(dst) === k && frame.width === src.width) {
        // dst (x, y) is frame (wm1 - y, x).
        const rowStep = frame.width * k;
        const srcBytes = frame.toUint8Array();
        const dstBytes = dst.toUint8Array();
        for (let y = 0; y < dst.height; ++y) {
          copyPixels(
            srcBytes,
            (wm1 - y) * k,
            rowStep,
            dstBytes,
            y * dst.width * k,
            dst.width,
            k
          );
        }
        continue;
      }
      for (let y = 0; y < dst.height; ++y) {
        for (let x = 0; x < dst.width; ++x) {
          dst.setPixel(x, y, frame.getPixel(wm1 - y, x));
        }
      }
    }
    return firstFrame!;
  }

  /**
   * Find the crop area to be used by the trim function.
   *
   * @param {TrimOptions} opt - The trim options.
   * @param {TrimMode} opt.mode - The mode of trimming.
   * @param {TrimSide} opt.sides - The sides of the image to trim.
   * @param {number} [opt.fuzzy] - The fuzzy tolerance for trim color matching (0..1).
   * @param {number} [opt.padding] - The padding around the trimmed area in pixels.
   * @param {MemoryImage} opt.image - The image to be trimmed.
   * @returns {Rectangle} The Rectangle. You could pass these constraints to the **copyCrop** function to crop the image.
   */
  private static findTrim(opt: TrimOptions): Rectangle {
    const mode = opt.mode ?? TrimMode.transparent;
    const sides = opt.sides ?? TrimSide.all;
    const fuzzy = opt.fuzzy ?? 0;
    const padding = opt.padding ?? 0;

    let h = opt.image.height;
    let w = opt.image.width;

    const bg =
      mode === TrimMode.topLeftColor
        ? opt.image.getPixel(0, 0)
        : mode === TrimMode.bottomRightColor
          ? opt.image.getPixel(w - 1, h - 1)
          : undefined;

    let xMin = w;
    let xMax = 0;
    let yMin: number | undefined = undefined;
    let yMax = 0;

    for (let y = 0; y < h; ++y) {
      let first = true;
      for (let x = 0; x < w; ++x) {
        const c = opt.image.getPixel(x, y);
        let isContent = false;
        if (mode === TrimMode.transparent) {
          isContent = c.a !== 0;
        } else if (fuzzy > 0 && bg !== undefined) {
          isContent =
            Math.abs(c.rNormalized - bg.rNormalized) > fuzzy ||
            Math.abs(c.gNormalized - bg.gNormalized) > fuzzy ||
            Math.abs(c.bNormalized - bg.bNormalized) > fuzzy ||
            Math.abs(c.aNormalized - bg.aNormalized) > fuzzy;
        } else {
          isContent = bg === undefined || !c.equals(bg);
        }
        if (isContent) {
          if (xMin > x) {
            xMin = x;
          }
          if (xMax < x) {
            xMax = x;
          }
          yMin ??= y;

          yMax = y;

          if (first) {
            x = xMax;
            first = false;
          }
        }
      }
    }

    // A trim wasn't found
    if (yMin === undefined) {
      return new Rectangle(0, 0, w, h);
    }

    if (!(sides & TrimSide.top)) {
      yMin = 0;
    }
    if (!(sides & TrimSide.bottom)) {
      yMax = h - 1;
    }
    if (!(sides & TrimSide.left)) {
      xMin = 0;
    }
    if (!(sides & TrimSide.right)) {
      xMax = w - 1;
    }

    if (padding > 0) {
      xMin = MathUtils.clamp(xMin - padding, 0, w - 1);
      yMin = MathUtils.clamp(yMin - padding, 0, h - 1);
      xMax = MathUtils.clamp(xMax + padding, 0, w - 1);
      yMax = MathUtils.clamp(yMax + padding, 0, h - 1);
    }

    // Image width in pixels
    w = 1 + xMax - xMin;
    // Image height in pixels
    h = 1 + yMax - yMin;

    return Rectangle.fromXYWH(xMin, yMin, w, h);
  }

  /**
   * If **image** has an orientation value in its exif data, this will rotate the
   * image so that it physically matches its orientation. This can be used to
   * bake the orientation of the image for image formats that don't support exif
   * data.
   * @param {TransformOptions} opt - The transform options.
   * @param {MemoryImage} opt.image - The image to be transformed.
   * @returns {MemoryImage} The image with baked orientation.
   */
  public static bakeOrientation(opt: TransformOptions): MemoryImage {
    if (
      !opt.image.exifData.imageIfd.hasOrientation ||
      opt.image.exifData.imageIfd.orientation === 1
    ) {
      return MemoryImage.from(opt.image);
    }

    // Rotations make a new image, so they read straight from opt.image; flips
    // work in place, on a copy.
    const orientation = opt.image.exifData.imageIfd.orientation;
    const baked = ((): MemoryImage => {
      switch (orientation) {
        case 2:
          return Transform.flipHorizontal({
            image: MemoryImage.from(opt.image),
          });
        case 3:
          return Transform.flip({
            image: MemoryImage.from(opt.image),
            direction: FlipDirection.both,
          });
        case 4:
          // Rotating 180 degrees and flipping horizontally is a vertical flip.
          return Transform.flipVertical({
            image: MemoryImage.from(opt.image),
          });
        case 5:
          return Transform.flipHorizontal({
            image: Transform.copyRotate({ image: opt.image, angle: 90 }),
          });
        case 6:
          return Transform.copyRotate({ image: opt.image, angle: 90 });
        case 7:
          return Transform.flipHorizontal({
            image: Transform.copyRotate({ image: opt.image, angle: -90 }),
          });
        case 8:
          return Transform.copyRotate({ image: opt.image, angle: -90 });
        default:
          return MemoryImage.from(opt.image);
      }
    })();

    // Copy all exif data except for orientation
    baked.exifData = ExifData.from(opt.image.exifData);
    baked.exifData.imageIfd.orientation = undefined;
    return baked;
  }

  /**
   * Returns a cropped copy of the image.
   * @param {CopyCropOptions} opt The copy crop options.
   * @param {MemoryImage} opt.image The source image to be cropped.
   * @param {Rectangle} opt.rect The rectangle defining the crop area.
   * @param {number} [opt.radius] The radius for rounded corners (optional).
   * @param {boolean} [opt.antialias] Whether to apply antialiasing (optional).
   * @returns {MemoryImage} The cropped image.
   */
  public static copyCrop(opt: CopyCropOptions): MemoryImage {
    const image = opt.image;
    const radius = opt.radius ?? 0;
    const antialias = opt.antialias ?? true;

    // Make sure crop rectangle is within the range of the src image.
    const x = MathUtils.clampInt(opt.rect.left, 0, image.width - 1);
    const y = MathUtils.clampInt(opt.rect.top, 0, image.height - 1);

    const width =
      x + opt.rect.width > image.width ? image.width - x : opt.rect.width;
    const height =
      y + opt.rect.height > image.height ? image.height - y : opt.rect.height;

    let firstFrame: MemoryImage | undefined = undefined;
    const numFrames = image.numFrames;
    for (let i = 0; i < numFrames; ++i) {
      let frame = image.frames[i];
      if (radius > 0 && frame.hasPalette) {
        frame = frame.convert({
          format: frame.palette!.format,
          numChannels: frame.numChannels,
          skipAnimation: true,
        });
      }

      const dst = MemoryImage.fromResized(frame, width, height, true);
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;

      if (radius > 0) {
        const rad = Math.round(radius);
        const rad2 = rad * rad;
        const x1 = x;
        const y1 = y;
        const x2 = x + width;
        const y2 = y + height;
        const c1x = x1 + rad - 1;
        const c1y = y1 + rad - 1;
        const c2x = x2 - rad + 1;
        const c2y = y1 + rad - 1;
        const c3x = x2 - rad + 1;
        const c3y = y2 - rad + 1;
        const c4x = x1 + rad - 1;
        const c4y = y2 - rad + 1;

        const iter = frame.getRange(x1, y1, width, height);
        let iterRes: IteratorResult<Pixel> | undefined = undefined;
        while (((iterRes = iter.next()), !iterRes.done)) {
          const p = iterRes.value;
          const px = p.x;
          const py = p.y;

          let a = 1;
          if (px < c1x && py < c1y) {
            a = ImageUtils.circleTest(p, new Point(c1x, c1y), rad2, antialias);
            if (a === 0) {
              dst.setPixelRgba(p.x - x1, p.y - y1, 0, 0, 0, 0);
              continue;
            }
          } else if (px > c2x && py < c2y) {
            a = ImageUtils.circleTest(p, new Point(c2x, c2y), rad2, antialias);
            if (a === 0) {
              dst.setPixelRgba(p.x - x1, p.y - y1, 0, 0, 0, 0);
              continue;
            }
          } else if (px > c3x && py > c3y) {
            a = ImageUtils.circleTest(p, new Point(c3x, c3y), rad2, antialias);
            if (a === 0) {
              dst.setPixelRgba(p.x - x1, p.y - y1, 0, 0, 0, 0);
              continue;
            }
          } else if (px < c4x && py > c4y) {
            a = ImageUtils.circleTest(p, new Point(c4x, c4y), rad2, antialias);
            if (a === 0) {
              dst.setPixelRgba(p.x - x1, p.y - y1, 0, 0, 0, 0);
              continue;
            }
          }

          if (a !== 1) {
            dst.getPixel(p.x - x1, p.y - y1).setRgba(p.r, p.g, p.b, p.a * a);
          } else {
            dst.setPixel(p.x - x1, p.y - y1, p);
          }
        }
      } else {
        const k = bytesPerPixel(frame);
        if (k > 0 && bytesPerPixel(dst) === k && dst.format === frame.format) {
          // Copy the bytes of each row of the crop rectangle.
          const src = frame.toUint8Array();
          const out = dst.toUint8Array();
          const srcStride = frame.data!.rowStride;
          const rowBytes = width * k;
          for (let row = 0; row < height; ++row) {
            const s = (y + row) * srcStride + x * k;
            out.set(src.subarray(s, s + rowBytes), row * rowBytes);
          }
        } else {
          for (const p of dst) {
            p.set(frame.getPixel(x + p.x, y + p.y));
          }
        }
      }
    }

    return firstFrame!;
  }

  /**
   * Returns a circle cropped copy of **image**, centered at **centerX** and
   * **centerY** and with the given **radius**. If **radius** is not provided,
   * a radius filling the image will be used. If **centerX** is not provided,
   * the horizontal mid-point of the image will be used. If **centerY** is not
   * provided, the vertical mid-point of the image will be used.
   * @param {CopyCropCircleOptions} opt The copy crop circle options.
   * @param {MemoryImage} opt.image The image to be cropped.
   * @param {Point} [opt.center] The center point of the circle.
   * @param {number} [opt.center.x] The x-coordinate of the center point.
   * @param {number} [opt.center.y] The y-coordinate of the center point.
   * @param {number} [opt.radius] The radius of the circle.
   * @param {boolean} [opt.antialias] Whether to apply antialiasing.
   * @returns {MemoryImage} The circle cropped image.
   */
  public static copyCropCircle(opt: CopyCropCircleOptions): MemoryImage {
    let image = opt.image;
    let centerX = opt.center?.x ?? Math.trunc(image.width / 2);
    let centerY = opt.center?.y ?? Math.trunc(image.height / 2);
    let radius =
      opt.radius ?? Math.trunc(Math.min(image.width, image.height) / 2);
    const antialias = opt.antialias ?? true;

    // Make sure center point is within the range of the src image
    centerX = MathUtils.clamp(centerX, 0, image.width - 1);
    centerY = MathUtils.clamp(centerY, 0, image.height - 1);
    if (radius < 1) {
      radius = Math.trunc(Math.min(image.width, image.height) / 2);
    }

    // topLeft.x
    const tlx = centerX - radius;
    // topLeft.y
    const tly = centerY - radius;

    const wh = radius * 2;
    const radiusSqr = radius * radius;

    image = withoutLaterPalettes(image);
    if (image.hasPalette) {
      image = image.convert({
        format: image.palette!.format,
        numChannels: 4,
      });
    }

    let firstFrame: MemoryImage | undefined = undefined;
    const numFrames = image.numFrames;
    for (let i = 0; i < numFrames; ++i) {
      const frame = image.frames[i];
      const dst = MemoryImage.fromResized(frame, wh, wh, true);
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;

      const bg = frame.backgroundColor ?? image.backgroundColor;
      if (bg !== undefined) {
        dst.clear(bg);
      }

      const dh = dst.height;
      const dw = radius * 2;
      for (let yi = 0, sy = tly; yi < dh; ++yi, ++sy) {
        for (let xi = 0, sx = tlx; xi < dw; ++xi, ++sx) {
          if (sx < 0 || sy < 0 || sx >= frame.width || sy >= frame.height) {
            continue;
          }

          const p = frame.getPixel(sx, sy);
          const a = ImageUtils.circleTest(
            p,
            new Point(centerX, centerY),
            radiusSqr,
            antialias
          );

          if (a !== 1) {
            dst.getPixel(xi, yi).setRgba(p.r, p.g, p.b, p.a * a);
          } else {
            dst.setPixel(xi, yi, p);
          }
        }
      }
    }

    return firstFrame!;
  }

  /**
   * Returns a copy of **image** cropped to a squircle, the rounded square used
   * for app icons.
   *
   * The result is **size** x **size** pixels, centered at **centerX** and
   * **centerY**. Pixels outside the squircle are transparent, which needs an
   * image with an alpha channel. They are black otherwise.
   *
   * @param {CopyCropSquircleOptions} opt - The options for the crop.
   * @returns {MemoryImage} The cropped image.
   * @throws {LibError} If the size or exponent is not positive.
   */
  public static copyCropSquircle(opt: CopyCropSquircleOptions): MemoryImage {
    let src = opt.image;
    const size = opt.size ?? Math.min(src.width, src.height);
    if (size < 1) {
      throw new LibError('Invalid size');
    }
    const exponent = opt.exponent ?? 5;
    if (!(exponent > 0)) {
      throw new LibError('Invalid exponent');
    }
    const antialias = opt.antialias ?? true;

    const centerX = opt.centerX;
    const centerY = opt.centerY;
    const left =
      centerX === undefined
        ? Math.trunc((src.width - size) / 2)
        : centerX - Math.trunc(size / 2);
    const top =
      centerY === undefined
        ? Math.trunc((src.height - size) / 2)
        : centerY - Math.trunc(size / 2);

    src = withoutLaterPalettes(src);
    if (src.hasPalette) {
      src = src.convert({
        format: src.palette!.format,
        numChannels: 4,
      });
    }

    const samples = antialias ? 8 : 1;
    const terms = new Float64Array(size * samples);
    for (let i = 0; i < terms.length; ++i) {
      const v = (2 * i + 1) / terms.length - 1;
      terms[i] = Math.pow(Math.abs(v), exponent);
    }

    const coverage = (x: number, y: number): number => {
      const x1 = x * samples;
      const y1 = y * samples;
      const x2 = x1 + samples - 1;
      const y2 = y1 + samples - 1;
      if (
        Math.max(terms[x1], terms[x2]) + Math.max(terms[y1], terms[y2]) <=
        1
      ) {
        return 1;
      }
      let count = 0;
      for (let sy = y1; sy <= y2; ++sy) {
        for (let sx = x1; sx <= x2; ++sx) {
          if (terms[sx] + terms[sy] <= 1) {
            count++;
          }
        }
      }
      return count / (samples * samples);
    };

    let firstFrame: MemoryImage | undefined = undefined;
    for (const frame of src.frames) {
      const dst = MemoryImage.fromResized(frame, size, size, true);
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;

      for (const p of dst) {
        const x = left + p.x;
        const y = top + p.y;
        if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) {
          continue;
        }
        const a = coverage(p.x, p.y);
        if (a === 0) {
          continue;
        }
        const sp = frame.getPixel(x, y);
        p.set(sp);
        if (a !== 1) {
          p.a = sp.a * a;
        }
      }
    }

    return firstFrame!;
  }

  /**
   * Returns a copy of the **image**, where the original image has been placed
   * on a new canvas of specified size at a specified location, and the rest of
   * the canvas is filled with the specified color or transparent if
   * no color is provided.
   *
   * @param {CopyExpandCanvasOptions} opt - Options for expanding the canvas.
   * @param {MemoryImage} opt.image - The original image to be expanded.
   * @param {number} [opt.newWidth] - The new width of the canvas.
   * @param {number} [opt.newHeight] - The new height of the canvas.
   * @param {number} [opt.padding] - The padding to be added around the original image.
   * @param {ExpandCanvasPosition} [opt.position] - The position where the original image will be placed on the new canvas.
   * @param {Color} [opt.backgroundColor] - The background color to fill the new canvas.
   * @param {MemoryImage} [opt.toImage] - An optional image to use as the new canvas.
   * @returns {MemoryImage} The expanded canvas with the original image placed at the specified position.
   * @throws {LibError} If the new dimensions or padding are not provided, or if both are provided.
   * @throws {LibError} If the new dimensions are smaller than the original image.
   * @throws {LibError} If the provided image does not match the new dimensions.
   * @throws {LibError} If an invalid position is provided.
   */
  public static copyExpandCanvas(opt: CopyExpandCanvasOptions): MemoryImage {
    const position = opt.position ?? ExpandCanvasPosition.center;
    let newWidth = opt.newWidth;
    let newHeight = opt.newHeight;
    const padding = opt.padding;

    // Ensure either newWidth and newHeight or padding are provided
    if (
      (newWidth === undefined || newHeight === undefined) &&
      padding === undefined
    ) {
      throw new LibError('Either new dimensions or padding must be provided.');
    } else if (
      newWidth !== undefined &&
      newHeight !== undefined &&
      padding !== undefined
    ) {
      throw new LibError('Cannot provide both new dimensions and padding.');
    }

    // If padding is provided, calculate the new dimensions
    if (padding !== undefined) {
      newWidth = opt.image.width + padding * 2;
      newHeight = opt.image.height + padding * 2;
    }

    // Convert the image if it has a palette
    const srcConverted: MemoryImage = opt.image.hasPalette
      ? withoutPalette(opt.image)
      : opt.image;

    // Check if new dimensions are larger or equal to the original image
    if (newWidth! < srcConverted.width || newHeight! < srcConverted.height) {
      throw new LibError(
        'New dimensions must be larger or equal to the original image.'
      );
    }

    // Check if the provided image has the correct dimensions
    if (
      opt.toImage !== undefined &&
      (opt.toImage.width !== newWidth || opt.toImage.height !== newHeight)
    ) {
      throw new LibError('Provided image does not match the new dimensions.');
    }

    // Create a new MemoryImage with the specified dimensions or use the provided image
    const expandedCanvas: MemoryImage =
      opt.toImage ??
      new MemoryImage({
        width: newWidth!,
        height: newHeight!,
        format: srcConverted.format,
        numChannels: srcConverted.numChannels,
      });

    // If a background color is provided, set all pixels to that color
    // If not, leave them transparent (default behavior)
    if (opt.backgroundColor !== undefined) {
      expandedCanvas.clear(opt.backgroundColor);
    }

    // Define the position where the original image will be put on the new canvas
    let xPos: number = 0;
    let yPos: number = 0;

    switch (position) {
      case ExpandCanvasPosition.topLeft:
        xPos = 0;
        yPos = 0;
        break;
      case ExpandCanvasPosition.topCenter:
        xPos = Math.trunc((newWidth! - srcConverted.width) / 2);
        yPos = 0;
        break;
      case ExpandCanvasPosition.topRight:
        xPos = newWidth! - srcConverted.width;
        yPos = 0;
        break;
      case ExpandCanvasPosition.centerLeft:
        xPos = 0;
        yPos = Math.trunc((newHeight! - srcConverted.height) / 2);
        break;
      case ExpandCanvasPosition.center:
        xPos = Math.trunc((newWidth! - srcConverted.width) / 2);
        yPos = Math.trunc((newHeight! - srcConverted.height) / 2);
        break;
      case ExpandCanvasPosition.centerRight:
        xPos = newWidth! - srcConverted.width;
        yPos = Math.trunc((newHeight! - srcConverted.height) / 2);
        break;
      case ExpandCanvasPosition.bottomLeft:
        xPos = 0;
        yPos = newHeight! - srcConverted.height;
        break;
      case ExpandCanvasPosition.bottomCenter:
        xPos = Math.trunc((newWidth! - srcConverted.width) / 2);
        yPos = newHeight! - srcConverted.height;
        break;
      case ExpandCanvasPosition.bottomRight:
        xPos = newWidth! - srcConverted.width;
        yPos = newHeight! - srcConverted.height;
        break;
      default:
        throw new LibError('Invalid position provided.');
    }

    // Copy the original image to the new frames/canvas
    for (let i = 0; i < srcConverted.numFrames; ++i) {
      const frame = srcConverted.frames[i];

      // Ensure the frame exists in the expanded canvas
      if (i >= expandedCanvas.numFrames) {
        const added =
          opt.toImage !== undefined
            ? expandedCanvas.addFrame()
            : expandedCanvas.addFrame(
                new MemoryImage({
                  width: newWidth!,
                  height: newHeight!,
                  format: frame.format,
                  numChannels: frame.numChannels,
                })
              );

        if (opt.backgroundColor !== undefined) {
          added.clear(opt.backgroundColor);
        }
      }

      const expandedCanvasFrame = expandedCanvas.frames[i];
      if (opt.toImage === undefined || i > 0) {
        expandedCanvasFrame.frameDuration = frame.frameDuration;
        expandedCanvasFrame.frameType = frame.frameType;
        expandedCanvasFrame.loopCount = frame.loopCount;
      }

      for (const p of frame) {
        // Skip if the pixel position is outside the bounds of the new canvas
        if (xPos + p.x >= newWidth! || yPos + p.y >= newHeight!) {
          continue;
        }
        if (p.a === p.maxChannelValue) {
          expandedCanvasFrame.setPixel(xPos + p.x, yPos + p.y, p);
        } else {
          Draw.drawPixel({
            image: expandedCanvasFrame,
            pos: new Point(xPos + p.x, yPos + p.y),
            color: p,
          });
        }
      }
    }

    // Preserve the source image's EXIF metadata
    if (srcConverted.hasExif) {
      expandedCanvas.exifData = srcConverted.exifData.clone();
    }

    return expandedCanvas;
  }

  /**
   * Returns a copy of the image, flipped by the given direction.
   *
   * @param {FlipOptions} opt - Options for flipping the image.
   * @param {MemoryImage} opt.image - The image to be flipped.
   * @param {string} opt.direction - The direction to flip the image.
   * @returns {MemoryImage} A new MemoryImage that is a flipped copy of the original image.
   */
  public static copyFlip(opt: FlipOptions): MemoryImage {
    return Transform.flip({
      image: opt.image.clone(),
      direction: opt.direction,
    });
  }

  /**
   * Returns a copy of the **image**, where the given rectangle
   * has been mapped to the full image.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are interpolated as
   * linear light, which is slower but keeps fine bright details from
   * darkening. It has no effect with **Interpolation.nearest**.
   *
   * @param {CopyRectifyOptions} opt - The options for rectifying the image.
   * @param {MemoryImage} opt.image - The source image to be rectified.
   * @param {Point} opt.topLeft - The top-left coordinate of the rectangle.
   * @param {Point} opt.topRight - The top-right coordinate of the rectangle.
   * @param {Point} opt.bottomLeft - The bottom-left coordinate of the rectangle.
   * @param {Point} opt.bottomRight - The bottom-right coordinate of the rectangle.
   * @param {MemoryImage} [opt.toImage] - The target image to copy the rectified image into.
   * @param {Interpolation} [opt.interpolation] - The interpolation method to use.
   * @returns {MemoryImage} The rectified image.
   */
  public static copyRectify(opt: CopyRectifyOptions): MemoryImage {
    const interpolation = opt.interpolation ?? Interpolation.nearest;

    const src =
      interpolation === Interpolation.nearest
        ? withoutLaterPalettes(opt.image)
        : withoutPalettes(opt.image);

    if (
      opt.linearBlend &&
      interpolation !== Interpolation.nearest &&
      opt.toImage?.hasPalette !== true
    ) {
      const linear = Transform.copyRectify({
        image: linearRgbCopy(src),
        topLeft: opt.topLeft,
        topRight: opt.topRight,
        bottomLeft: opt.bottomLeft,
        bottomRight: opt.bottomRight,
        interpolation: interpolation,
        toImage:
          opt.toImage !== undefined
            ? linearRgbCopy(opt.toImage, true)
            : undefined,
      });
      if (opt.toImage === undefined) {
        return srgbCopy(linear, src.format);
      }
      for (let i = 0; i < linear.numFrames; ++i) {
        const target = i === 0 ? opt.toImage : opt.toImage.addFrame();
        if (i > 0) {
          target.frameDuration = linear.frames[i].frameDuration;
        }

        writeSrgbFrame(linear.frames[i], target);
      }
      return opt.toImage;
    }

    let firstFrame: MemoryImage | undefined = undefined;
    for (const frame of src.frames) {
      const dst: MemoryImage =
        firstFrame === undefined
          ? (opt.toImage ?? MemoryImage.from(frame, true))
          : opt.toImage !== undefined
            ? MemoryImage.from(opt.toImage, true, true)
            : MemoryImage.from(frame, true);

      if (firstFrame !== undefined) {
        dst.frameDuration = frame.frameDuration;
        firstFrame.addFrame(dst);
      }
      firstFrame ??= dst;
      for (let y = 0; y < dst.height; ++y) {
        const v = dst.height > 1 ? y / (dst.height - 1) : 0.5;
        for (let x = 0; x < dst.width; ++x) {
          const u = dst.width > 1 ? x / (dst.width - 1) : 0.5;
          // bilinear interpolation
          const srcPixelCoord = opt.topLeft
            .mul(1 - u)
            .mul(1 - v)
            .add(opt.topRight.mul(u).mul(1 - v))
            .add(opt.bottomLeft.mul(1 - u).mul(v))
            .add(opt.bottomRight.mul(u).mul(v));

          const srcPixel =
            interpolation === Interpolation.nearest
              ? frame.getPixel(
                  Math.trunc(srcPixelCoord.x),
                  Math.trunc(srcPixelCoord.y)
                )
              : frame.getPixelInterpolate(
                  srcPixelCoord.x,
                  srcPixelCoord.y,
                  interpolation
                );

          dst.setPixel(x, y, srcPixel);
        }
      }
    }

    return firstFrame!;
  }

  /**
   * Returns a resized copy of the **image**.
   *
   * If **height** isn't specified, then it will be determined by the aspect
   * ratio of **image** and **width**.
   *
   * If **width** isn't specified, then it will be determined by the aspect ratio
   * of **image** and **height**.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are blended as linear
   * light, which is slower but keeps fine bright details, such as text or
   * highlights, from darkening as the image shrinks. It has no effect with
   * **Interpolation.nearest**.
   *
   * @param {CopyResizeOptionsUsingWidth | CopyResizeOptionsUsingHeight} opt - The options for resizing the image.
   * @param {MemoryImage} opt.image - The image to be resized.
   * @param {number} [opt.width] - The width to resize the image to.
   * @param {number} [opt.height] - The height to resize the image to.
   * @param {Interpolation} [opt.interpolation] - Optional interpolation method to use.
   * @param {boolean} [opt.maintainAspect] - Optional flag to maintain aspect ratio.
   * @param {Color} [opt.backgroundColor] - Optional background color to use if maintaining aspect ratio.
   * @returns {MemoryImage} A resized copy of the image.
   * @throws {LibError} If both width and height are undefined.
   */
  public static copyResize(
    opt: CopyResizeOptionsUsingWidth | CopyResizeOptionsUsingHeight
  ): MemoryImage {
    let src = opt.image;
    let interpolation = opt.interpolation ?? Interpolation.nearest;
    let maintainAspect = opt.maintainAspect ?? false;

    if (opt.width === undefined && opt.height === undefined) {
      throw new LibError('Invalid size. Please specify the width or height.');
    }

    if (hasMixedFrameSizes(src)) {
      return resizeMixedFrames(
        src,
        opt.width,
        opt.height,
        maintainAspect,
        opt.backgroundColor,
        interpolation,
        opt.linearBlend ?? false,
        opt.proportionalResize ?? true
      );
    }

    if (
      opt.linearBlend &&
      interpolation !== Interpolation.nearest &&
      !src.hasPalette
    ) {
      return srgbCopy(
        Transform.copyResize({
          image: linearRgbCopy(src),
          width: opt.width ?? 0,
          height: opt.height ?? 0,
          maintainAspect: maintainAspect,
          backgroundColor: linearColor(opt.backgroundColor),
          interpolation: interpolation,
        }),
        src.format
      );
    }

    // You can't interpolate index pixels
    if (src.hasPalette) {
      interpolation = Interpolation.nearest;
    }

    // An EXIF orientation is applied while resizing when the byte fast paths
    // support the image, rather than first baking it into a rotated copy.
    let orientation = 1;
    if (
      src.exifData.imageIfd.hasOrientation &&
      src.exifData.imageIfd.orientation !== 1
    ) {
      const o = src.exifData.imageIfd.orientation!;
      if (
        o >= 2 &&
        o <= 8 &&
        src.frames.every((f) => canResizeBytes(f, interpolation))
      ) {
        orientation = o;
      } else {
        src = Transform.bakeOrientation({
          image: src,
        });
      }
    }
    const srcWidth = orientedWidth(src, orientation);
    const srcHeight = orientedHeight(src, orientation);

    const linear = (
      icc: number,
      inc: number,
      icn: number,
      inn: number,
      kx: number,
      ky: number
    ) =>
      icc + kx * (inc - icc + ky * (icc + inn - icn - inc)) + ky * (icn - icc);

    let x1 = 0;
    let y1 = 0;
    let x2 = 0;
    let y2 = 0;

    if (opt.width !== undefined && opt.height !== undefined && maintainAspect) {
      x1 = 0;
      x2 = opt.width;
      const srcAspect = srcHeight / srcWidth;
      const h = Math.trunc(opt.width * srcAspect);
      const dy = Math.trunc((opt.height - h) / 2);
      y1 = dy;
      y2 = y1 + h;
      if (y1 < 0 || y2 > opt.height) {
        y1 = 0;
        y2 = opt.height;
        const srcAspect = srcWidth / srcHeight;
        const w = Math.trunc(opt.height * srcAspect);
        const dx = Math.trunc((opt.width - w) / 2);
        x1 = dx;
        x2 = x1 + w;
      }
    } else {
      maintainAspect = false;
    }

    const height =
      opt.height === undefined || opt.height <= 0
        ? Math.round(opt.width! * (srcHeight / srcWidth))
        : opt.height;

    const width =
      opt.width === undefined || opt.width <= 0
        ? Math.round(opt.height! * (srcWidth / srcHeight))
        : opt.width;

    const w = maintainAspect ? x2 - x1 : width;
    const h = maintainAspect ? y2 - y1 : height;

    if (!maintainAspect) {
      x1 = 0;
      x2 = width;
      y1 = 0;
      y2 = height;
    }

    if (width === srcWidth && height === srcHeight) {
      return orientation === 1
        ? src.clone()
        : Transform.bakeOrientation({ image: src });
    }

    const scaleX = new Int32Array(w);
    for (let x = 0; x < w; ++x) {
      scaleX[x] = Math.trunc((x * srcWidth) / w);
    }
    const scaleY = new Int32Array(h);
    for (let y = 0; y < h; ++y) {
      scaleY[y] = Math.trunc((y * srcHeight) / h);
    }

    let firstFrame: MemoryImage | undefined = undefined;
    const numFrames = src.numFrames;
    const noOffset = x1 === 0 && y1 === 0;
    for (let i = 0; i < numFrames; ++i) {
      const frame = src.frames[i];
      const dst = MemoryImage.fromResized(frame, width, height, true);
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;

      const dy = orientedHeight(frame, orientation) / h;
      const dx = orientedWidth(frame, orientation) / w;

      if (maintainAspect && opt.backgroundColor !== undefined) {
        dst.clear(opt.backgroundColor);
      }

      if (usesFilteredResize(interpolation, dx, dy)) {
        resizeFiltered(
          frame,
          dst,
          interpolation,
          x1,
          y1,
          w,
          h,
          dx,
          dy,
          0,
          0,
          orientation
        );
        continue;
      }

      if (
        resizeBytes(
          frame,
          dst,
          interpolation,
          x1,
          y1,
          w,
          h,
          dx,
          dy,
          scaleX,
          scaleY,
          orientation
        )
      ) {
        continue;
      }
      // Orientation is only folded in when the fast paths support the image.

      if (interpolation === Interpolation.average) {
        const srcPixel = frame.getPixelSafe(0, 0);
        const hasAlpha = frame.hasAlpha;
        for (let y = 0; y < h; ++y) {
          const ay1 = Math.trunc(y * dy);
          let ay2 = Math.trunc((y + 1) * dy);
          if (ay2 === ay1) {
            ay2++;
          }
          const dstY = y1 + y;

          for (let x = 0; x < w; ++x) {
            const ax1 = Math.trunc(x * dx);
            let ax2 = Math.trunc((x + 1) * dx);
            if (ax2 === ax1) {
              ax2++;
            }

            let r = 0;
            let g = 0;
            let b = 0;
            let a = 0;
            let np = 0;
            let weightedRed = 0;
            let weightedGreen = 0;
            let weightedBlue = 0;
            let firstAlpha = 0;
            let isMixed = false;
            let hasNegativeAlpha = false;

            for (let sy = ay1; sy < ay2; ++sy) {
              for (let sx = ax1; sx < ax2; ++sx, ++np) {
                frame.getPixel(sx, sy, srcPixel);
                const pixelRed = srcPixel.r;
                const pixelGreen = srcPixel.g;
                const pixelBlue = srcPixel.b;
                const pixelAlpha = srcPixel.a;

                if (isMixed) {
                  weightedRed += pixelRed * pixelAlpha;
                  weightedGreen += pixelGreen * pixelAlpha;
                  weightedBlue += pixelBlue * pixelAlpha;
                } else if (np === 0) {
                  firstAlpha = pixelAlpha;
                } else if (hasAlpha && pixelAlpha !== firstAlpha) {
                  isMixed = true;
                  weightedRed = r * firstAlpha + pixelRed * pixelAlpha;
                  weightedGreen = g * firstAlpha + pixelGreen * pixelAlpha;
                  weightedBlue = b * firstAlpha + pixelBlue * pixelAlpha;
                }

                hasNegativeAlpha = hasNegativeAlpha || pixelAlpha < 0;
                r += pixelRed;
                g += pixelGreen;
                b += pixelBlue;
                a += pixelAlpha;
              }
            }

            if (isMixed && !hasNegativeAlpha) {
              dst.setPixelRgba(
                x1 + x,
                dstY,
                weightedRed / a,
                weightedGreen / a,
                weightedBlue / a,
                a / np
              );
              continue;
            }

            dst.setPixelRgba(x1 + x, dstY, r / np, g / np, b / np, a / np);
          }
        }
      } else if (interpolation === Interpolation.nearest) {
        if (frame.hasPalette) {
          for (let y = 0; y < h; ++y) {
            const y2 = scaleY[y];
            const dstY = y1 + y;
            for (let x = 0; x < w; ++x) {
              dst.setPixelIndex(
                x1 + x,
                dstY,
                frame.getPixelIndex(scaleX[x], y2)
              );
            }
          }
        } else if (noOffset) {
          const srcPixel = frame.getPixelSafe(0, 0);
          for (let y = 0; y < h; ++y) {
            const sy = scaleY[y];
            for (let x = 0; x < w; ++x) {
              frame.getPixel(scaleX[x], sy, srcPixel);
              dst.setPixelRgba(
                x,
                y,
                srcPixel.r,
                srcPixel.g,
                srcPixel.b,
                srcPixel.a
              );
            }
          }
        } else {
          const srcPixel = frame.getPixelSafe(0, 0);
          for (let y = 0; y < h; ++y) {
            const sy = scaleY[y];
            const dstY = y1 + y;
            for (let x = 0; x < w; ++x) {
              frame.getPixel(scaleX[x], sy, srcPixel);
              dst.setPixelRgba(
                x1 + x,
                dstY,
                srcPixel.r,
                srcPixel.g,
                srcPixel.b,
                srcPixel.a
              );
            }
          }
        }
      } else if (interpolation === Interpolation.linear) {
        const icc = frame.getPixelSafe(0, 0);
        const icn = frame.getPixelSafe(0, 0);
        const inc = frame.getPixelSafe(0, 0);
        const inn = frame.getPixelSafe(0, 0);
        const maxX = frame.width - 1;
        const maxY = frame.height - 1;

        for (let y = 0; y < h; ++y) {
          const fy = y * dy;
          const iy = Math.trunc(fy);
          const ky = fy - iy;
          const ny = MathUtils.clamp(iy + 1, 0, maxY);
          const dstY = y1 + y;
          for (let x = 0; x < w; ++x) {
            const fx = x * dx;
            const ix = Math.trunc(fx);
            const kx = fx - ix;
            const nx = MathUtils.clamp(ix + 1, 0, maxX);

            frame.getPixel(ix, iy, icc);
            frame.getPixel(ix, ny, icn);
            frame.getPixel(nx, iy, inc);
            frame.getPixel(nx, ny, inn);

            const centerAlpha = icc.a;
            const rightAlpha = inc.a;
            const belowAlpha = icn.a;
            const diagonalAlpha = inn.a;
            const alpha = linear(
              centerAlpha,
              rightAlpha,
              belowAlpha,
              diagonalAlpha,
              kx,
              ky
            );
            const isMixed =
              centerAlpha !== rightAlpha ||
              centerAlpha !== belowAlpha ||
              centerAlpha !== diagonalAlpha;

            if (isMixed && alpha > 0) {
              dst.setPixelRgba(
                x1 + x,
                dstY,
                alphaWeightedLinear(
                  icc.r,
                  inc.r,
                  icn.r,
                  inn.r,
                  centerAlpha,
                  rightAlpha,
                  belowAlpha,
                  diagonalAlpha,
                  kx,
                  ky,
                  alpha
                ),
                alphaWeightedLinear(
                  icc.g,
                  inc.g,
                  icn.g,
                  inn.g,
                  centerAlpha,
                  rightAlpha,
                  belowAlpha,
                  diagonalAlpha,
                  kx,
                  ky,
                  alpha
                ),
                alphaWeightedLinear(
                  icc.b,
                  inc.b,
                  icn.b,
                  inn.b,
                  centerAlpha,
                  rightAlpha,
                  belowAlpha,
                  diagonalAlpha,
                  kx,
                  ky,
                  alpha
                ),
                alpha
              );
              continue;
            }

            dst.setPixelRgba(
              x1 + x,
              dstY,
              linear(icc.r, inc.r, icn.r, inn.r, kx, ky),
              linear(icc.g, inc.g, icn.g, inn.g, kx, ky),
              linear(icc.b, inc.b, icn.b, inn.b, kx, ky),
              alpha
            );
          }
        }
      } else {
        for (let y = 0; y < h; ++y) {
          const sy2 = y * dy;
          const dstY = y1 + y;
          for (let x = 0; x < w; ++x) {
            const sx2 = x * dx;
            dst.setPixel(
              x1 + x,
              dstY,
              frame.getPixelInterpolate(sx2, sy2, interpolation)
            );
          }
        }
      }
    }

    if (orientation !== 1) {
      // As bakeOrientation does.
      firstFrame!.exifData.imageIfd.orientation = undefined;
    }

    return firstFrame!;
  }

  /**
   * Returns a resized and square cropped copy of the image of size size.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are blended as linear
   * light, which is slower but keeps fine bright details, such as text or
   * highlights, from darkening as the image shrinks. It has no effect with
   * **Interpolation.nearest**.
   *
   * @param {CopyResizeCropSquareOptions} opt - The options for resizing and cropping.
   * @param {MemoryImage} opt.image - The source image to be resized and cropped.
   * @param {number} opt.size - The size to which the image should be resized and cropped.
   * @param {Interpolation} [opt.interpolation] - The interpolation method to be used.
   * @param {number} [opt.radius] - The radius for rounded corners.
   * @param {boolean} [opt.antialias] - Whether to apply antialiasing.
   * @returns {MemoryImage} The resized and cropped image.
   * @throws {LibError} If the size is less than or equal to 0.
   */
  public static copyResizeCropSquare(
    opt: CopyResizeCropSquareOptions
  ): MemoryImage {
    let interpolation = opt.interpolation ?? Interpolation.nearest;
    const radius = opt.radius ?? 0;
    const antialias = opt.antialias ?? false;

    if (opt.size <= 0) {
      throw new LibError('Invalid size.');
    }

    if (interpolation === Interpolation.average) {
      interpolation = Interpolation.linear;
    }

    const src =
      radius > 0 ? withoutPalettes(opt.image) : withoutLaterPalettes(opt.image);

    if (
      opt.linearBlend &&
      interpolation !== Interpolation.nearest &&
      !src.hasPalette
    ) {
      return srgbCopy(
        Transform.copyResizeCropSquare({
          image: linearRgbCopy(src),
          size: opt.size,
          interpolation: interpolation,
          radius: radius,
          antialias: antialias,
        }),
        src.format
      );
    }

    if (src.hasPalette) {
      interpolation = Interpolation.nearest;
    }

    let firstFrame: MemoryImage | undefined = undefined;
    for (const frame of src.frames) {
      let height = opt.size;
      let width = opt.size;
      if (frame.width < frame.height) {
        height = Math.trunc(opt.size * (frame.height / frame.width));
      } else if (frame.width > frame.height) {
        width = Math.trunc(opt.size * (frame.width / frame.height));
      }

      const dy = frame.height / height;
      const dx = frame.width / width;

      const xOffset = Math.trunc((width - opt.size) / 2);
      const yOffset = Math.trunc((height - opt.size) / 2);

      const scaleX =
        interpolation === Interpolation.nearest
          ? new Int32Array(opt.size)
          : undefined;

      if (scaleX !== undefined) {
        for (let x = 0; x < opt.size; ++x) {
          scaleX[x] = Math.trunc((x + xOffset) * dx);
        }
      }

      const dst = MemoryImage.fromResized(frame, opt.size, opt.size, true);
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;

      const isFiltered = usesFilteredResize(interpolation, dx, dy);
      if (isFiltered) {
        resizeFiltered(
          frame,
          dst,
          interpolation,
          0,
          0,
          opt.size,
          opt.size,
          dx,
          dy,
          xOffset * dx,
          yOffset * dy
        );
      }

      if (radius > 0) {
        const rad = Math.round(radius);
        const rad2 = rad * rad;
        const x1 = 0;
        const y1 = 0;
        const x2 = opt.size - 1;
        const y2 = opt.size - 1;
        const c1x = x1 + rad - 1;
        const c1y = y1 + rad - 1;
        const c2x = x2 - rad + 1;
        const c2y = y1 + rad - 1;
        const c3x = x2 - rad + 1;
        const c3y = y2 - rad + 1;
        const c4x = x1 + rad - 1;
        const c4y = y2 - rad + 1;

        const iter = dst.getRange(x1, y1, opt.size, opt.size);
        let iterRes: IteratorResult<Pixel> | undefined = undefined;
        while (((iterRes = iter.next()), !iterRes.done)) {
          const p = iterRes.value;
          const px = p.x;
          const py = p.y;

          let a = 1;
          if (px < c1x && py < c1y) {
            a = ImageUtils.circleTest(p, new Point(c1x, c1y), rad2, antialias);
            if (a === 0) {
              p.setRgba(0, 0, 0, 0);
              continue;
            }
          } else if (px > c2x && py < c2y) {
            a = ImageUtils.circleTest(p, new Point(c2x, c2y), rad2, antialias);
            if (a === 0) {
              p.setRgba(0, 0, 0, 0);
              continue;
            }
          } else if (px > c3x && py > c3y) {
            a = ImageUtils.circleTest(p, new Point(c3x, c3y), rad2, antialias);
            if (a === 0) {
              p.setRgba(0, 0, 0, 0);
              continue;
            }
          } else if (px < c4x && py > c4y) {
            a = ImageUtils.circleTest(p, new Point(c4x, c4y), rad2, antialias);
            if (a === 0) {
              p.setRgba(0, 0, 0, 0);
              continue;
            }
          }

          if (isFiltered) {
            p.a *= a;
          } else if (interpolation === Interpolation.nearest) {
            const sy = Math.trunc((p.y + yOffset) * dy);
            const sp = frame.getPixel(scaleX![p.x], sy);
            p.setRgba(sp.r, sp.g, sp.b, sp.a * a);
          } else {
            const x = (p.x + xOffset) * dx;
            const y = (p.y + yOffset) * dy;
            const sp = frame.getPixelInterpolate(x, y, interpolation);
            const spa = sp.a * a;
            p.setRgba(sp.r, sp.g, sp.b, spa);
          }
        }

        continue;
      }

      if (isFiltered) {
        continue;
      }

      if (interpolation === Interpolation.nearest) {
        for (let y = 0; y < opt.size; ++y) {
          const y2 = Math.trunc((y + yOffset) * dy);
          for (let x = 0; x < opt.size; ++x) {
            dst.setPixel(x, y, frame.getPixel(scaleX![x], y2));
          }
        }
      } else {
        for (const p of dst) {
          const x = (p.x + xOffset) * dx;
          const y = (p.y + yOffset) * dy;
          p.set(frame.getPixelInterpolate(x, y, interpolation));
        }
      }
    }

    return firstFrame!;
  }

  /**
   * Returns a copy of the image, rotated by the specified angle in degrees.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are interpolated as
   * linear light, which is slower but keeps fine bright details from
   * darkening. It has no effect with **Interpolation.nearest**.
   *
   * @param {CopyRotateOptions} opt - The options for the rotation.
   * @param {MemoryImage} opt.image - The image to be rotated.
   * @param {number} opt.angle - The angle in degrees to rotate the image.
   * @param {Interpolation} [opt.interpolation] - The interpolation method to use for rotation.
   * @returns {MemoryImage} A new MemoryImage instance with the rotated image.
   */
  public static copyRotate(opt: CopyRotateOptions): MemoryImage {
    const src = withoutLaterPalettes(opt.image);
    let interpolation = opt.interpolation ?? Interpolation.nearest;

    const nAngle = ((opt.angle % 360) + 360) % 360;

    // You can't interpolate index pixels
    if (src.hasPalette) {
      interpolation = Interpolation.nearest;
    }

    if (
      opt.linearBlend &&
      interpolation !== Interpolation.nearest &&
      nAngle % 90 !== 0
    ) {
      return srgbCopy(
        Transform.copyRotate({
          image: linearRgbCopy(src),
          angle: opt.angle,
          interpolation: interpolation,
        }),
        src.format
      );
    }

    // Optimized version for orthogonal angles.
    if (nAngle % 90 === 0) {
      const iAngle = Math.trunc(nAngle / 90);
      switch (iAngle) {
        case 1:
          // 90 deg.
          return Transform.rotate90(src);
        case 2:
          // 180 deg.
          return Transform.rotate180(src);
        case 3:
          // 270 deg.
          return Transform.rotate270(src);
        default:
          // 0 deg.
          return MemoryImage.from(src);
      }
    }

    // Generic angle.
    const rad = (nAngle * Math.PI) / 180;
    const ca = Math.cos(rad);
    const sa = Math.sin(rad);
    const ux = Math.abs(src.width * ca);
    const uy = Math.abs(src.width * sa);
    const vx = Math.abs(src.height * sa);
    const vy = Math.abs(src.height * ca);
    const w2 = 0.5 * src.width;
    const h2 = 0.5 * src.height;
    const dw2 = 0.5 * (ux + vx);
    const dh2 = 0.5 * (uy + vy);

    let firstFrame: MemoryImage | undefined = undefined;
    const numFrames = src.numFrames;
    for (let i = 0; i < numFrames; ++i) {
      const frame = src.frames[i];
      const dst = MemoryImage.fromResized(
        frame,
        Math.trunc(ux + vx),
        Math.trunc(uy + vy),
        true
      );
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;
      const bg = frame.backgroundColor ?? src.backgroundColor;
      if (bg !== undefined) {
        dst.clear(bg);
      }

      for (const p of dst) {
        const x = p.x;
        const y = p.y;
        const x2 = w2 + (x - dw2) * ca + (y - dh2) * sa;
        const y2 = h2 - (x - dw2) * sa + (y - dh2) * ca;
        if (frame.isBoundsSafe(x2, y2)) {
          const c = frame.getPixelInterpolate(x2, y2, interpolation);
          dst.setPixel(x, y, c);
        }
      }
    }

    return firstFrame!;
  }

  /**
   * Flips the image using the given direction.
   *
   * @param {FlipOptions} opt - The options for the flip operation.
   * @param {MemoryImage} opt.image - The image to be flipped.
   * @param {FlipDirection} opt.direction - The direction in which to flip the image. Can be one of: FlipDirection.horizontal, FlipDirection.vertical, or FlipDirection.both.
   * @returns {MemoryImage} The flipped image.
   */
  public static flip(opt: FlipOptions): MemoryImage {
    switch (opt.direction) {
      case FlipDirection.horizontal:
        Transform.flipHorizontal(opt);
        break;
      case FlipDirection.vertical:
        Transform.flipVertical(opt);
        break;
      case FlipDirection.both:
        Transform.flipHorizontalVertical(opt);
        break;
    }

    return opt.image;
  }

  /**
   * Flips the image vertically.
   *
   * @param {TransformOptions} opt - The options for transforming the image.
   * @param {MemoryImage} opt.image - The image to be transformed.
   * @returns {MemoryImage} The transformed image.
   */
  public static flipVertical(opt: TransformOptions): MemoryImage {
    const numFrames = opt.image.numFrames;
    for (let i = 0; i < numFrames; ++i) {
      const frame = opt.image.frames[i];
      const w = frame.width;
      const h = frame.height;
      const h2 = Math.trunc(h / 2);
      if (frame.data !== undefined) {
        // Rows are byte aligned, so swapping their bytes works for any format.
        const bytes = frame.toUint8Array();
        const stride = frame.data.rowStride;
        const tmp = new Uint8Array(stride);
        for (let y = 0, y2 = h - 1; y < h2; ++y, --y2) {
          const o1 = y * stride;
          const o2 = y2 * stride;
          tmp.set(bytes.subarray(o1, o1 + stride));
          bytes.set(bytes.subarray(o2, o2 + stride), o1);
          bytes.set(tmp, o2);
        }
        continue;
      }
      if (opt.image.hasPalette) {
        for (let y = 0, y2 = h - 1; y < h2; ++y, --y2) {
          for (let x = 0; x < w; ++x) {
            const p1 = frame.getPixel(x, y);
            const p2 = frame.getPixel(x, y2);
            const t = p1.index;
            p1.index = p2.index;
            p2.index = t;
          }
        }
      } else {
        for (let y = 0, y2 = h - 1; y < h2; ++y, --y2) {
          for (let x = 0; x < w; ++x) {
            const p1 = frame.getPixel(x, y);
            const p2 = frame.getPixel(x, y2);
            let t = p1.r;
            p1.r = p2.r;
            p2.r = t;

            t = p1.g;
            p1.g = p2.g;
            p2.g = t;

            t = p1.b;
            p1.b = p2.b;
            p2.b = t;

            t = p1.a;
            p1.a = p2.a;
            p2.a = t;
          }
        }
      }
    }
    return opt.image;
  }

  /**
   * Flips the image horizontally.
   *
   * @param {TransformOptions} opt - The options for the transformation.
   * @param {MemoryImage} opt.image - The image to be flipped.
   * @returns {MemoryImage} The flipped image.
   */
  public static flipHorizontal(opt: TransformOptions): MemoryImage {
    const numFrames = opt.image.numFrames;
    for (let i = 0; i < numFrames; ++i) {
      const frame = opt.image.frames[i];
      const w = frame.width;
      const h = frame.height;
      const w2 = Math.trunc(w / 2);
      const k = bytesPerPixel(frame);
      if (k > 0) {
        const bytes = frame.toUint8Array();
        const stride = frame.data!.rowStride;
        for (let y = 0; y < h; ++y) {
          reversePixels(bytes, y * stride, w, k);
        }
        continue;
      }
      if (opt.image.hasPalette) {
        for (let y = 0; y < h; ++y) {
          for (let x = 0, x2 = w - 1; x < w2; ++x, --x2) {
            const p1 = frame.getPixel(x, y);
            const p2 = frame.getPixel(x2, y);
            const t = p1.index;
            p1.index = p2.index;
            p2.index = t;
          }
        }
      } else {
        for (let y = 0; y < h; ++y) {
          for (let x = 0, x2 = w - 1; x < w2; ++x, --x2) {
            const p1 = frame.getPixel(x, y);
            const p2 = frame.getPixel(x2, y);
            let t = p1.r;
            p1.r = p2.r;
            p2.r = t;

            t = p1.g;
            p1.g = p2.g;
            p2.g = t;

            t = p1.b;
            p1.b = p2.b;
            p2.b = t;

            t = p1.a;
            p1.a = p2.a;
            p2.a = t;
          }
        }
      }
    }
    return opt.image;
  }

  /**
   * Flip the image horizontally and vertically.
   *
   * @param {TransformOptions} opt - The transformation options.
   * @param {MemoryImage} opt.image - The image to be transformed.
   * @returns {MemoryImage} The transformed image.
   */
  public static flipHorizontalVertical(opt: TransformOptions): MemoryImage {
    const numFrames = opt.image.numFrames;
    for (let i = 0; i < numFrames; ++i) {
      const frame = opt.image.frames[i];
      const w = frame.width;
      const h = frame.height;
      const k = bytesPerPixel(frame);
      if (k > 0) {
        // With tightly packed rows, this reverses the order of all the pixels.
        reversePixels(frame.toUint8Array(), 0, w * h, k);
        continue;
      }

      if (frame.hasPalette) {
        // When the height is odd, the middle row (y == y2) is reversed in
        // place, so only its left half is swapped with its right half.
        for (let y = 0, y2 = h - 1; y <= y2; ++y, --y2) {
          const xEnd = y === y2 ? Math.trunc(w / 2) : w;
          for (let x = 0, x2 = w - 1; x < xEnd; ++x, --x2) {
            const p1 = frame.getPixel(x, y);
            const p2 = frame.getPixel(x2, y2);
            const t = p1.index;
            p1.index = p2.index;
            p2.index = t;
          }
        }
      } else {
        // When the height is odd, the middle row (y == y2) is reversed in
        // place, so only its left half is swapped with its right half.
        for (let y = 0, y2 = h - 1; y <= y2; ++y, --y2) {
          const xEnd = y === y2 ? Math.trunc(w / 2) : w;
          for (let x = 0, x2 = w - 1; x < xEnd; ++x, --x2) {
            const p1 = frame.getPixel(x, y);
            const p2 = frame.getPixel(x2, y2);
            let t = p1.r;
            p1.r = p2.r;
            p2.r = t;

            t = p1.g;
            p1.g = p2.g;
            p2.g = t;

            t = p1.b;
            p1.b = p2.b;
            p2.b = t;

            t = p1.a;
            p1.a = p2.a;
            p2.a = t;
          }
        }
      }
    }
    return opt.image;
  }

  /**
   * Automatically crops the image by finding the corners of the image that
   * meet the **mode** criteria (not transparent or a different color).
   *
   * **mode** can be either _TrimMode.transparent_, _TrimMode.topLeftColor_ or
   * _TrimMode.bottomRightColor_.
   *
   * **sides** can be used to control which sides of the image get trimmed,
   * and can be any combination of _TrimSide.top_, _TrimSide.bottom_, _TrimSide.left_,
   * and _TrimSide.right_.
   *
   * @param {TrimOptions} opt - The options for trimming the image.
   * @param {MemoryImage} opt.image - The image to be trimmed.
   * @param {TrimMode} opt.mode - The mode to use for trimming.
   * @param {TrimSide} opt.sides - The sides of the image to trim.
   * @param {number} [opt.fuzzy] - The fuzzy tolerance for trim color matching (0..1).
   * @param {number} [opt.padding] - The padding around the trimmed area in pixels.
   * @returns {MemoryImage} The trimmed image.
   */
  public static trim(opt: TrimOptions): MemoryImage {
    const mode = opt.mode ?? TrimMode.topLeftColor;
    const sides = opt.sides ?? TrimSide.all;

    if (mode === TrimMode.transparent && opt.image.numChannels === 3) {
      return MemoryImage.from(opt.image);
    }

    const crop = Transform.findTrim({
      image: opt.image,
      mode: mode,
      sides: sides,
      fuzzy: opt.fuzzy,
      padding: opt.padding,
    });

    let firstFrame: MemoryImage | undefined = undefined;
    for (const frame of opt.image.frames) {
      const dst = MemoryImage.fromResized(frame, crop.width, crop.height, true);
      firstFrame?.addFrame(dst);
      firstFrame ??= dst;

      Draw.compositeImage({
        dst: dst,
        src: frame,
        srcX: crop.left,
        srcY: crop.top,
        srcW: crop.width,
        srcH: crop.height,
        blend: BlendMode.direct,
      });
    }

    return firstFrame!;
  }

  /**
   * Resizes the image to the specified width and height, reusing its storage
   * where supported. Always use the returned image: other formats or options
   * may require a separate image. In-place resizing mutates the image and
   * retains the original buffer capacity, so raw getBytes() may include bytes
   * beyond the resized logical pixel range.
   *
   * If **linearBlend** is true, the colors, taken as sRGB, are blended as linear
   * light, which is slower but keeps fine bright details, such as text or
   * highlights, from darkening as the image shrinks. It returns a new
   * image, and has no effect with **Interpolation.nearest**.
   *
   * @param {ResizeOptions} opt - The options for resizing the image.
   * @param {MemoryImage} opt.image - The image to be resized.
   * @param {number} opt.width - The desired width of the resized image.
   * @param {number} opt.height - The desired height of the resized image.
   * @param {boolean} [opt.maintainAspect] - Whether to maintain the aspect ratio.
   * @param {Interpolation} [opt.interpolation] - The interpolation method to use.
   * @param {Color} [opt.backgroundColor] - The background color to use if maintaining aspect ratio.
   * @returns {MemoryImage} The resized image.
   * @throws {LibError} If both width and height are undefined.
   */
  public static resize(opt: ResizeOptions): MemoryImage {
    let src = opt.image;
    let width = opt.width;
    let height = opt.height;
    let maintainAspect = opt.maintainAspect;
    let interpolation = opt.interpolation ?? Interpolation.nearest;

    if (width === undefined && height === undefined) {
      throw new LibError('Invalid size');
    }

    if (hasMixedFrameSizes(src)) {
      return resizeMixedFrames(
        src,
        width,
        height,
        maintainAspect,
        opt.backgroundColor,
        interpolation,
        opt.linearBlend ?? false,
        opt.proportionalResize ?? true
      );
    }

    if (
      opt.linearBlend &&
      interpolation !== Interpolation.nearest &&
      !src.hasPalette
    ) {
      return srgbCopy(
        Transform.resize({
          image: linearRgbCopy(src),
          width: width,
          height: height,
          maintainAspect: maintainAspect,
          backgroundColor: linearColor(opt.backgroundColor),
          interpolation: interpolation,
        }),
        src.format
      );
    }

    // You can't interpolate index pixels
    if (src.hasPalette) {
      interpolation = Interpolation.nearest;
    }

    if (
      src.exifData.imageIfd.hasOrientation &&
      src.exifData.imageIfd.orientation !== 1
    ) {
      src = Transform.bakeOrientation({
        image: src,
      });
    }

    let x1 = 0;
    let y1 = 0;
    let x2 = 0;
    let y2 = 0;

    // this block sets [width] and [height] if undefined or negative.
    if (
      width !== undefined &&
      height !== undefined &&
      maintainAspect === true
    ) {
      x1 = 0;
      x2 = width;
      const srcAspect = src.height / src.width;
      const h = Math.trunc(width * srcAspect);
      const dy = Math.trunc((height - h) / 2);
      y1 = dy;
      y2 = y1 + h;
      if (y1 < 0 || y2 > height) {
        y1 = 0;
        y2 = height;
        const srcAspect = src.width / src.height;
        const w = Math.trunc(height * srcAspect);
        const dx = Math.trunc((width - w) / 2);
        x1 = dx;
        x2 = x1 + w;
      }
    } else {
      maintainAspect = false;
    }

    if (height === undefined || height <= 0) {
      height = Math.round(width! * (src.height / src.width));
    }
    if (width === undefined || width <= 0) {
      width = Math.round(height * (src.width / src.height));
    }

    const w = maintainAspect ? x2 - x1 : width;
    const h = maintainAspect ? y2 - y1 : height;

    if (!maintainAspect) {
      x1 = 0;
      x2 = width;
      y1 = 0;
      y2 = height;
    }

    if (width === src.width && height === src.height) {
      return src;
    }

    const uniqueData =
      src.numFrames === 1 ||
      new Set(src.frames.map((f) => f.data)).size === src.numFrames;
    const uint8Frames =
      uniqueData &&
      src.frames.every(
        (f) =>
          f.format === Format.uint8 &&
          !f.hasPalette &&
          f.width === src.width &&
          f.height === src.height
      );
    const uint8Downscale =
      width > 0 &&
      height > 0 &&
      width <= src.width &&
      height <= src.height &&
      uint8Frames;
    const isFiltered =
      interpolation === Interpolation.linear ||
      interpolation === Interpolation.cubic ||
      interpolation === Interpolation.lanczos;
    const nearestBytes =
      interpolation === Interpolation.nearest &&
      uint8Frames &&
      src.frames.every(
        (f) => f.numChannels === 1 || f.numChannels === 3 || f.numChannels === 4
      );

    if (
      nearestBytes &&
      !maintainAspect &&
      width > 0 &&
      height > 0 &&
      (width > src.width || height > src.height) &&
      width * height <= src.width * src.height
    ) {
      for (const frame of src.frames) {
        Transform.resizeNearestBuffer(
          frame,
          width < frame.width ? width : frame.width,
          height < frame.height ? height : frame.height
        );
        Transform.resizeNearestBuffer(frame, width, height, true);
      }
      return src;
    }

    if (
      nearestBytes &&
      maintainAspect &&
      opt.backgroundColor === undefined &&
      uint8Downscale &&
      w > 0 &&
      h > 0 &&
      (x1 !== 0 || y1 !== 0)
    ) {
      for (const frame of src.frames) {
        Transform.resizeNearestBuffer(frame, w, h);
        const bytes = frame.data!.toUint8Array();
        const channels = frame.numChannels;
        for (let y = h - 1; y >= 0; y--) {
          const to = ((y1 + y) * width + x1) * channels;
          bytes.set(
            bytes.subarray(y * w * channels, (y + 1) * w * channels),
            to
          );
        }
        for (let y = 0; y < height; y++) {
          const row = y * width * channels;
          if (y < y1 || y >= y2) {
            bytes.fill(0, row, row + width * channels);
          } else {
            bytes.fill(0, row, row + x1 * channels);
            bytes.fill(0, row + x2 * channels, row + width * channels);
          }
        }
        frame.data!.width = width;
        frame.data!.height = height;
      }
      return src;
    }

    if (
      width > src.width ||
      height > src.height ||
      (isFiltered &&
        !(
          uniqueData && src.frames.every((f) => canResizeFilteredInPlace(f))
        )) ||
      (maintainAspect && (x1 !== 0 || y1 !== 0 || w !== width || h !== height))
    ) {
      return Transform.copyResize({
        image: src,
        width: width,
        height: height,
        maintainAspect: maintainAspect,
        backgroundColor: opt.backgroundColor,
        interpolation: interpolation,
      });
    }

    if (isFiltered) {
      for (const frame of src.frames) {
        resizeFilteredInPlace(frame, width, height, interpolation);
      }
      return src;
    }

    if (
      uint8Downscale &&
      x1 === 0 &&
      y1 === 0 &&
      w === width &&
      h === height &&
      !(maintainAspect && opt.backgroundColor !== undefined)
    ) {
      for (const frame of src.frames) {
        Transform.resizeDownBytes(frame, width, height, interpolation);
      }
      return src;
    }

    const scaleX = new Int32Array(w);
    for (let x = 0; x < w; ++x) {
      scaleX[x] = Math.floor((x * src.width) / w);
    }

    const origWidth = src.width;
    const origHeight = src.height;

    const numFrames = src.numFrames;
    for (let i = 0; i < numFrames; ++i) {
      const frame = src.frames[i];
      const dst = frame;

      const dy = frame.height / h;
      const dx = frame.width / w;

      if (interpolation === Interpolation.average) {
        const hasAlpha = frame.hasAlpha;
        let sourcePixel: Pixel | undefined = undefined;
        for (let y = 0; y < h; ++y) {
          const ay1 = Math.trunc(y * dy);
          let ay2 = Math.trunc((y + 1) * dy);
          if (ay2 === ay1) {
            ay2++;
          }

          for (let x = 0; x < w; ++x) {
            const ax1 = Math.trunc(x * dx);
            let ax2 = Math.trunc((x + 1) * dx);
            if (ax2 === ax1) {
              ax2++;
            }

            let r: number = 0;
            let g: number = 0;
            let b: number = 0;
            let a: number = 0;
            let np: number = 0;
            let weightedRed: number = 0;
            let weightedGreen: number = 0;
            let weightedBlue: number = 0;
            let firstAlpha = 0;
            let isMixed = false;
            let hasNegativeAlpha = false;

            for (let sy = ay1; sy < ay2; ++sy) {
              for (let sx = ax1; sx < ax2; ++sx, ++np) {
                sourcePixel = frame.getPixel(sx, sy, sourcePixel);
                const s = sourcePixel;
                const pixelAlpha = s.a;

                if (hasAlpha) {
                  if (isMixed) {
                    weightedRed += s.r * pixelAlpha;
                    weightedGreen += s.g * pixelAlpha;
                    weightedBlue += s.b * pixelAlpha;
                  } else if (np === 0) {
                    firstAlpha = pixelAlpha;
                  } else if (pixelAlpha !== firstAlpha) {
                    isMixed = true;
                    weightedRed = r * firstAlpha + s.r * pixelAlpha;
                    weightedGreen = g * firstAlpha + s.g * pixelAlpha;
                    weightedBlue = b * firstAlpha + s.b * pixelAlpha;
                  }

                  hasNegativeAlpha = hasNegativeAlpha || pixelAlpha < 0;
                }

                r += s.r;
                g += s.g;
                b += s.b;
                a += pixelAlpha;
              }
            }

            const c =
              isMixed && !hasNegativeAlpha
                ? dst.getColor(
                    weightedRed / a,
                    weightedGreen / a,
                    weightedBlue / a,
                    a / np
                  )
                : dst.getColor(r / np, g / np, b / np, a / np);

            dst.data!.width = width;
            dst.data!.height = height;
            dst.setPixel(x1 + x, y1 + y, c);
            dst.data!.width = origWidth;
            dst.data!.height = origHeight;
          }
        }
      } else if (interpolation === Interpolation.nearest) {
        if (frame.hasPalette) {
          for (let y = 0; y < h; ++y) {
            const y2 = Math.floor((y * frame.height) / h);
            for (let x = 0; x < w; ++x) {
              const p = frame.getPixelIndex(scaleX[x], y2);
              dst.data!.width = width;
              dst.data!.height = height;
              dst.setPixelIndex(x1 + x, y1 + y, p);
              dst.data!.width = origWidth;
              dst.data!.height = origHeight;
            }
          }
        } else {
          for (let y = 0; y < h; ++y) {
            const y2 = Math.floor((y * frame.height) / h);
            for (let x = 0; x < w; ++x) {
              const p = frame.getPixel(scaleX[x], y2);
              dst.data!.width = width;
              dst.data!.height = height;
              dst.setPixel(x1 + x, y1 + y, p);
              dst.data!.width = origWidth;
              dst.data!.height = origHeight;
            }
          }
        }
      }

      dst.data!.width = width;
      dst.data!.height = height;
    }

    return src;
  }

  /**
   * Downscales a uint8 **frame** in place, computing the same values as the
   * per-pixel paths of {@link resize}. Every source byte read is at or after
   * every destination byte already written, so the source is never overwritten
   * before it's read.
   *
   * @param {MemoryImage} frame - The frame to downscale in place.
   * @param {number} width - The destination width.
   * @param {number} height - The destination height.
   * @param {Interpolation} interpolation - The interpolation method.
   */
  private static resizeDownBytes(
    frame: MemoryImage,
    width: number,
    height: number,
    interpolation: Interpolation
  ): void {
    const bytes = frame.data!.toUint8Array();
    const nc = frame.numChannels;
    const sw = frame.width;
    const sh = frame.height;
    const dy = sh / height;
    const dx = sw / width;
    let di = 0;

    if (nc % 2 === 0 && interpolation === Interpolation.average) {
      resizeDownAverageAlpha(bytes, sw, nc, width, height, dx, dy);
      frame.data!.width = width;
      frame.data!.height = height;
      return;
    }

    switch (interpolation) {
      case Interpolation.nearest: {
        const sxs = new Int32Array(width);
        for (let x = 0; x < width; ++x) {
          sxs[x] = Math.floor((x * sw) / width) * nc;
        }
        for (let y = 0; y < height; ++y) {
          const row = Math.floor((y * sh) / height) * sw * nc;
          for (let x = 0; x < width; ++x) {
            const si = row + sxs[x];
            for (let c = 0; c < nc; ++c) {
              bytes[di++] = bytes[si + c];
            }
          }
        }
        break;
      }
      case Interpolation.average: {
        const sums = new Int32Array(nc);
        for (let y = 0; y < height; ++y) {
          const ay1 = Math.trunc(y * dy);
          let ay2 = Math.trunc((y + 1) * dy);
          if (ay2 === ay1) {
            ay2++;
          }
          for (let x = 0; x < width; ++x) {
            const ax1 = Math.trunc(x * dx);
            let ax2 = Math.trunc((x + 1) * dx);
            if (ax2 === ax1) {
              ax2++;
            }
            for (let c = 0; c < nc; ++c) {
              sums[c] = 0;
            }
            for (let sy = ay1; sy < ay2; ++sy) {
              for (
                let si = (sy * sw + ax1) * nc, se = (sy * sw + ax2) * nc;
                si < se;
                si += nc
              ) {
                for (let c = 0; c < nc; ++c) {
                  sums[c] += bytes[si + c];
                }
              }
            }
            const np = (ay2 - ay1) * (ax2 - ax1);
            for (let c = 0; c < nc; ++c) {
              // In [0, 255], so getColor's clamp does nothing.
              bytes[di++] = Math.trunc(sums[c] / np);
            }
          }
        }
        break;
      }
      case Interpolation.linear:
      case Interpolation.cubic:
      case Interpolation.lanczos:
        throw new LibError(`${Interpolation[interpolation]} is not supported`);
    }
    frame.data!.width = width;
    frame.data!.height = height;
  }

  /**
   * Resamples a frame in place using nearest-neighbor, shrinking both axes
   * forwards or expanding both backwards, with enough existing buffer capacity
   * for the destination.
   *
   * @param {MemoryImage} frame - The frame to resample in place.
   * @param {number} width - The destination width.
   * @param {number} height - The destination height.
   * @param {boolean} [reverse=false] - Whether to sample backwards.
   */
  private static resizeNearestBuffer(
    frame: MemoryImage,
    width: number,
    height: number,
    reverse = false
  ): void {
    const bytes = frame.data!.toUint8Array();
    const channels = frame.numChannels;
    const step = reverse ? -1 : 1;
    for (let y = reverse ? height - 1 : 0; y >= 0 && y < height; y += step) {
      const sy = Math.trunc((y * frame.height) / height);
      for (let x = reverse ? width - 1 : 0; x >= 0 && x < width; x += step) {
        const sx = Math.trunc((x * frame.width) / width);
        const to = (y * width + x) * channels;
        bytes.set(
          bytes.subarray(
            (sy * frame.width + sx) * channels,
            (sy * frame.width + sx + 1) * channels
          ),
          to
        );
      }
    }
    frame.data!.width = width;
    frame.data!.height = height;
  }
}
