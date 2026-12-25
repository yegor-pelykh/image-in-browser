/** @format */

import { Channel } from '../color/channel.js';
import { FormatType } from '../color/format.js';
import { Color } from '../color/color.js';
import { ColorUtils } from '../color/color-utils.js';
import { ArrayUtils } from '../common/array-utils.js';
import { Line } from '../common/line.js';
import { MathUtils } from '../common/math-utils.js';
import { Point } from '../common/point.js';
import { Rectangle } from '../common/rectangle.js';
import { withoutPalette } from '../common/without-palette.js';
import { LibError } from '../error/lib-error.js';
import { MemoryImage } from '../image/image.js';
import { ImageUtils } from '../image/image-utils.js';
import { Pixel } from '../image/pixel.js';
import { BlendMode } from './blend-mode.js';
import { CircleQuadrant } from './circle-quadrant.js';
import { bytesPerPixel } from '../transform/pixel-bytes.js';

/**
 * Options for drawing a line using Xiaolin Wu's algorithm.
 */
interface DrawLineWuOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The line to draw. */
  line: Line;
  /** The color to use for drawing. */
  color: Color;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for drawing a line.
 */
export interface DrawLineOptions extends DrawLineWuOptions {
  /** Whether to use antialiasing. */
  antialias?: boolean;
  /** The thickness of the line. */
  thickness?: number;
}

/**
 * Options for drawing an antialiased circle.
 */
interface DrawAntialiasCircleOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The x-coordinate of the circle's center. */
  x: number;
  /** The y-coordinate of the circle's center. */
  y: number;
  /** The radius of the circle. */
  radius: number;
  /** The color to use for drawing. */
  color: Color;
  /** The quadrants of the circle to draw. */
  quadrants?: CircleQuadrant;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The mask image. */
  mask?: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
}

/**
 * Options for drawing a circle.
 */
export interface DrawCircleOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The center point of the circle. */
  center: Point;
  /** The radius of the circle. */
  radius: number;
  /** The color to use for drawing. */
  color: Color;
  /** Whether to use antialiasing. */
  antialias?: boolean;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The mask image. */
  mask?: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
}

/**
 * Options for drawing a pixel.
 */
export interface DrawPixelOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The position of the pixel. */
  pos: Point;
  /** The color to use for drawing. */
  color: Color;
  /** The filter color to apply. */
  filter?: Color;
  /** The alpha value to use. */
  alpha?: number;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The mask image. */
  mask?: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
}

/**
 * Options for drawing a polygon.
 */
export interface DrawPolygonOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The vertices of the polygon. */
  vertices: Point[];
  /** The color to use for drawing. */
  color: Color;
  /** Whether to use antialiasing. */
  antialias?: boolean;
  /** The thickness of the polygon's edges. */
  thickness?: number;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for drawing a rectangle.
 */
export interface DrawRectOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The rectangle to draw. */
  rect: Rectangle;
  /** The color to use for drawing. */
  color: Color;
  /** The thickness of the rectangle's edges. */
  thickness?: number;
  /** The radius for rounded corners. */
  radius?: number;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for filling a circle.
 */
export interface FillCircleOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The center point of the circle. */
  center: Point;
  /** The radius of the circle. */
  radius: number;
  /** The color to use for filling. */
  color: Color;
  /** Whether to use antialiasing. */
  antialias?: boolean;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for flood filling an area.
 */
export interface FillFloodOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The starting point for the flood fill. */
  start: Point;
  /** The color to use for filling. */
  color: Color;
  /** The threshold for color comparison. */
  threshold?: number;
  /** Whether to compare alpha values. */
  compareAlpha?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for creating a mask using flood fill.
 */
export interface MaskFloodOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The starting point for the flood fill. */
  start: Point;
  /** The threshold for color comparison. */
  threshold?: number;
  /** Whether to compare alpha values. */
  compareAlpha?: boolean;
  /** The value to fill the mask with. */
  fillValue?: number;
}

/**
 * Options for filling a polygon.
 */
export interface FillPolygonOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The vertices of the polygon. */
  vertices: Point[];
  /** The color to use for filling. */
  color: Color;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** The channel to use for masking. */
  maskChannel?: Channel;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for filling a rectangle.
 */
export interface FillRectOptions {
  /** The image to draw on. */
  image: MemoryImage;
  /** The rectangle to fill. */
  rect: Rectangle;
  /** The color to use for filling. */
  color: Color;
  /** The radius for rounded corners. */
  radius?: number;
  /** Whether to use alpha blending. */
  alphaBlend?: boolean;
  /** The mask image. */
  mask?: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
}

/**
 * Options for filling an image with a linear gradient.
 */
export interface FillLinearGradientOptions {
  /** The image to fill. */
  image: MemoryImage;
  /** The x-coordinate where the gradient starts. */
  x1: number;
  /** The y-coordinate where the gradient starts. */
  y1: number;
  /** The x-coordinate where the gradient ends. */
  x2: number;
  /** The y-coordinate where the gradient ends. */
  y2: number;
  /** The gradient colors in order. */
  colors: Color[];
  /** The position of each color from 0 to 1, in ascending order. */
  stops?: number[];
  /** The mask image. */
  mask?: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
}

/**
 * Options for filling an image with a radial gradient.
 */
export interface FillRadialGradientOptions {
  /** The image to fill. */
  image: MemoryImage;
  /** The x-coordinate of the gradient center. */
  x: number;
  /** The y-coordinate of the gradient center. */
  y: number;
  /** The distance from the center to the last color. */
  radius: number;
  /** The gradient colors in order. */
  colors: Color[];
  /** The position of each color from 0 to 1, in ascending order. */
  stops?: number[];
  /** The mask image. */
  mask?: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
}

/**
 * Options for filling an image.
 */
export interface FillOptions {
  /** The image to fill. */
  image: MemoryImage;
  /** The color to use for filling. */
  color: Color;
  /** The channel to use for masking. */
  maskChannel?: Channel.luminance;
  /** The mask image. */
  mask?: MemoryImage;
}

/**
 * Options for compositing an image.
 */
export interface CompositeImageOptions {
  /** The destination image. */
  dst: MemoryImage;
  /** The source image. */
  src: MemoryImage;
  /** The x-coordinate in the destination image. */
  dstX?: number;
  /** The y-coordinate in the destination image. */
  dstY?: number;
  /** The width of the destination area. */
  dstW?: number;
  /** The height of the destination area. */
  dstH?: number;
  /** The x-coordinate in the source image. */
  srcX?: number;
  /** The y-coordinate in the source image. */
  srcY?: number;
  /** The width of the source area. */
  srcW?: number;
  /** The height of the source area. */
  srcH?: number;
  /** The blend mode to use. */
  blend?: BlendMode;
  /** Whether to use linear blending. */
  linearBlend?: boolean;
  /** Whether to center the source image in the destination image. */
  center?: boolean;
  /** The mask image. */
  mask?: MemoryImage;
  /** The channel to use for masking. */
  maskChannel?: Channel;
}

/**
 * Abstract class for drawing operations.
 */
export abstract class Draw {
  /**
   * Calculates the circumference points of a circle on a given image.
   *
   * @param {MemoryImage} image - The image on which the circle is to be drawn.
   * @param {Point} center - The center point of the circle.
   * @param {number} radius - The radius of the circle.
   * @returns {Point[]} An array of points representing the circumference of the circle.
   *         Returns an empty array if the radius is negative or if the circle
   *         would be completely outside the bounds of the image.
   */
  private static calculateCircumference(
    image: MemoryImage,
    center: Point,
    radius: number
  ): Point[] {
    if (
      radius < 0 ||
      center.x + radius < 0 ||
      center.x - radius >= image.width ||
      center.y + radius < 0 ||
      center.y - radius >= image.height
    ) {
      return [];
    }

    if (radius === 0) {
      return [center];
    }

    const points: Point[] = [
      new Point(center.x - radius, center.y),
      new Point(center.x + radius, center.y),
      new Point(center.x, center.y - radius),
      new Point(center.x, center.y + radius),
    ];

    if (radius === 1) {
      return points;
    }

    for (
      let f = 1 - radius, ddFx = 0, ddFy = -(radius << 1), x = 0, y = radius;
      x < y;
    ) {
      if (f >= 0) {
        ddFy += 2;
        f += ddFy;
        --y;
      }
      ++x;
      ddFx += 2;
      f += ddFx + 1;

      if (x !== y + 1) {
        const x1 = center.x - y;
        const x2 = center.x + y;
        const y1 = center.y - x;
        const y2 = center.y + x;
        const x3 = center.x - x;
        const x4 = center.x + x;
        const y3 = center.y - y;
        const y4 = center.y + y;

        points.push(new Point(x1, y1));
        points.push(new Point(x1, y2));
        points.push(new Point(x2, y1));
        points.push(new Point(x2, y2));

        if (x !== y) {
          points.push(new Point(x3, y3));
          points.push(new Point(x4, y4));
          points.push(new Point(x4, y3));
          points.push(new Point(x3, y4));
        }
      }
    }

    return points;
  }

  /**
   * Draws an anti-aliased circle on the provided image.
   *
   * @param {DrawAntialiasCircleOptions} opt - The options for drawing the circle.
   * @param {MemoryImage} opt.image - The image on which to draw the circle.
   * @param {number} opt.x - The x-coordinate of the circle's center.
   * @param {number} opt.y - The y-coordinate of the circle's center.
   * @param {number} opt.radius - The radius of the circle.
   * @param {Color} opt.color - The color of the circle.
   * @param {CircleQuadrant} [opt.quadrants] - The quadrants of the circle to draw.
   * @param {BlendMode} [opt.blend] - The blend mode to use for drawing the circle. Defaults to BlendMode.alpha.
   * @param {Channel} [opt.maskChannel] - The mask channel to use.
   * @param {MemoryImage} [opt.mask] - The mask to apply.
   * @returns {MemoryImage} The image with the drawn circle.
   */
  private static drawAntialiasCircle(
    opt: DrawAntialiasCircleOptions
  ): MemoryImage {
    const blend = opt.blend ?? BlendMode.alpha;
    /**
     * Draws a pixel in four quadrants of the circle.
     *
     * @param {number} x - The x-coordinate of the circle's center.
     * @param {number} y - The y-coordinate of the circle's center.
     * @param {number} dx - The x offset from the center.
     * @param {number} dy - The y offset from the center.
     * @param {number} alpha - The alpha value for the pixel.
     */
    const drawPixel4 = (
      x: number,
      y: number,
      dx: number,
      dy: number,
      alpha: number
    ): void => {
      // bottom right
      if ((quadrants & CircleQuadrant.bottomRight) !== 0) {
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(x + dx, y + dy),
          color: opt.color,
          alpha: alpha,
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: maskChannel,
          mask: opt.mask,
        });
      }

      // bottom left
      if ((quadrants & CircleQuadrant.bottomLeft) !== 0) {
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(x - dx, y + dy),
          color: opt.color,
          alpha: alpha,
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: maskChannel,
          mask: opt.mask,
        });
      }

      // upper right
      if ((quadrants & CircleQuadrant.topRight) !== 0) {
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(x + dx, y - dy),
          color: opt.color,
          alpha: alpha,
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: maskChannel,
          mask: opt.mask,
        });
      }

      // upper left
      if ((quadrants & CircleQuadrant.topLeft) !== 0) {
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(x - dx, y - dy),
          color: opt.color,
          alpha: alpha,
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: maskChannel,
          mask: opt.mask,
        });
      }
    };

    const quadrants = opt.quadrants ?? CircleQuadrant.all;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const radiusSqr = opt.radius * opt.radius;
    const quarter = Math.round(opt.radius / Math.SQRT2);
    for (let i = 0; i <= quarter; ++i) {
      const j = Math.sqrt(radiusSqr - i * i);
      const frc = MathUtils.fract(j);
      const frc2 = frc * (i === quarter ? 0.25 : 1);
      const flr = Math.floor(j);
      drawPixel4(opt.x, opt.y, i, flr, 1 - frc);
      drawPixel4(opt.x, opt.y, i, flr + 1, frc2);
      drawPixel4(opt.x, opt.y, flr, i, 1 - frc);
      drawPixel4(opt.x, opt.y, flr + 1, i, frc2);
    }

    return opt.image;
  }

  /**
   * Draws a line on an image using Wu's line algorithm, which provides anti-aliased lines.
   *
   * @param {DrawLineWuOptions} opt - The options for drawing the line, including the image, line coordinates, color, and mask options.
   * @returns {MemoryImage} The image with the line drawn on it.
   */

  /**
   * Draws a line on an image using Wu's line algorithm, which provides anti-aliased lines.
   *
   * @param {DrawLineWuOptions} opt - The options for drawing the line, including:
   *   @param {MemoryImage} opt.image - The image on which the line will be drawn.
   *   @param {Line} opt.line - The line coordinates, including start and end points.
   *   @param {Color} opt.color - The color of the line.
   *   @param {BlendMode} [opt.blend] - The blending mode to use when drawing the line.
   *   @param {number} [opt.maskChannel] - The mask channel to use for blending.
   *   @param {Mask} [opt.mask] - The mask to apply when drawing the line.
   * @returns {MemoryImage} The image with the line drawn on it.
   */
  private static drawLineWu(opt: DrawLineWuOptions): MemoryImage {
    const blend = opt.blend ?? BlendMode.alpha;
    const line = opt.line.clone();
    const steep = Math.abs(line.dy) > Math.abs(line.dx);

    if (steep) {
      line.swapXY1();
      line.swapXY2();
    }
    if (line.x1 > line.x2) {
      line.flipX();
      line.flipY();
    }

    const gradient = line.dx === 1 ? 1 : line.dy / line.dx;

    // handle first endpoint
    let xend = Math.floor(line.x1 + 0.5);
    let yend = line.y1 + gradient * (xend - line.x1);
    let xgap = 1 - (line.x1 + 0.5 - Math.floor(line.x1 + 0.5));
    // this will be used in the main loop
    const xpxl1 = xend;
    const ypxl1 = Math.floor(yend);

    if (steep) {
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(ypxl1, xpxl1),
        color: opt.color,
        alpha: (1 - (yend - Math.floor(yend))) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: opt.maskChannel,
        mask: opt.mask,
      });
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(ypxl1 + 1, xpxl1),
        color: opt.color,
        alpha: (yend - Math.floor(yend)) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: opt.maskChannel,
        mask: opt.mask,
      });
    } else {
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(xpxl1, ypxl1),
        color: opt.color,
        alpha: (1 - (yend - Math.floor(yend))) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: opt.maskChannel,
        mask: opt.mask,
      });
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(xpxl1, ypxl1 + 1),
        color: opt.color,
        alpha: (yend - Math.floor(yend)) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: opt.maskChannel,
        mask: opt.mask,
      });
    }

    // first y-intersection for the main loop
    let intery = yend + gradient;

    // handle second endpoint
    xend = Math.floor(line.x2 + 0.5);
    yend = line.y2 + gradient * (xend - line.x2);
    xgap = line.x2 + 0.5 - Math.floor(line.x2 + 0.5);

    // this will be used in the main loop
    const xpxl2 = xend;
    const ypxl2 = Math.floor(yend);

    if (steep) {
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(ypxl2, xpxl2),
        color: opt.color,
        alpha: (1 - (yend - Math.floor(yend))) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: opt.maskChannel,
      });
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(ypxl2 + 1, xpxl2),
        color: opt.color,
        alpha: (yend - Math.floor(yend)) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: opt.maskChannel,
        mask: opt.mask,
      });

      // main loop
      for (let x = xpxl1 + 1; x <= xpxl2 - 1; x++) {
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(Math.floor(intery), x),
          color: opt.color,
          alpha: 1 - (intery - Math.floor(intery)),
          blend: blend,
          linearBlend: opt.linearBlend,
          mask: opt.mask,
          maskChannel: opt.maskChannel,
        });
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(Math.floor(intery) + 1, x),
          color: opt.color,
          alpha: intery - Math.floor(intery),
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: opt.maskChannel,
          mask: opt.mask,
        });

        intery += gradient;
      }
    } else {
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(xpxl2, ypxl2),
        color: opt.color,
        alpha: (1 - (yend - Math.floor(yend))) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: opt.maskChannel,
        mask: opt.mask,
      });
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(xpxl2, ypxl2 + 1),
        color: opt.color,
        alpha: (yend - Math.floor(yend)) * xgap,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: opt.maskChannel,
        mask: opt.mask,
      });

      // main loop
      for (let x = xpxl1 + 1; x <= xpxl2 - 1; x++) {
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(x, Math.floor(intery)),
          color: opt.color,
          alpha: 1 - (intery - Math.floor(intery)),
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: opt.maskChannel,
          mask: opt.mask,
        });
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(x, Math.floor(intery) + 1),
          color: opt.color,
          alpha: intery - Math.floor(intery),
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: opt.maskChannel,
          mask: opt.mask,
        });

        intery += gradient;
      }
    }

    return opt.image;
  }

  /**
   * Returns a test of whether a pixel of **src** matches the color at
   * (x, y) before anything is filled.
   * @param {MemoryImage} src - The source image.
   * @param {number} x - The seed x-coordinate.
   * @param {number} y - The seed y-coordinate.
   * @param {number} threshold - The color distance threshold.
   * @param {boolean} compareAlpha - Whether to compare the alpha channel.
   * @returns {(x: number, y: number) => boolean} The match test.
   */
  private static matcher(
    src: MemoryImage,
    x: number,
    y: number,
    threshold: number,
    compareAlpha: boolean
  ): (x: number, y: number) => boolean {
    const seed = src.getPixel(x, y);
    const r = seed.r;
    const g = seed.g;
    const b = seed.b;
    const a = seed.a;
    if (threshold > 0) {
      const lab = ColorUtils.rgbToLab(r, g, b);
      if (compareAlpha) {
        lab.push(a);
      }
      return (x, y) =>
        !Draw.testPixelLabColorDistance(src, x, y, lab, threshold);
    }
    let p: Pixel | undefined = undefined;
    if (compareAlpha) {
      return (x, y) => {
        p = src.getPixel(x, y, p);
        return p.r === r && p.g === g && p.b === b && p.a === a;
      };
    }
    return (x, y) => {
      p = src.getPixel(x, y, p);
      return p.r === r && p.g === g && p.b === b;
    };
  }

  /**
   * Calculates the distance between two colors.
   *
   * @param {number[]} c1 - The first color represented as an array of numbers [R, G, B, A].
   * @param {number[]} c2 - The second color represented as an array of numbers [R, G, B, A].
   * @param {boolean} compareAlpha - A boolean indicating whether to include the alpha channel in the comparison.
   * @returns {number} The distance between the two colors.
   */
  private static colorDistance(
    c1: number[],
    c2: number[],
    compareAlpha: boolean
  ): number {
    const d1 = c1[0] - c2[0];
    const d2 = c1[1] - c2[1];
    const d3 = c1[2] - c2[2];
    if (compareAlpha) {
      const dA = c1[3] - c2[3];
      return Math.sqrt(
        Math.max(d1 * d1, (d1 - dA) * (d1 - dA)) +
          Math.max(d2 * d2, (d2 - dA) * (d2 - dA)) +
          Math.max(d3 * d3, (d3 - dA) * (d3 - dA))
      );
    } else {
      return Math.sqrt(d1 * d1 + d2 * d2 + d3 * d3);
    }
  }

  /**
   * Tests the color distance between a pixel in an image and a reference color.
   *
   * @param {MemoryImage} src - The source image from which the pixel is taken.
   * @param {number} x - The x-coordinate of the pixel.
   * @param {number} y - The y-coordinate of the pixel.
   * @param {number[]} refColor - The reference color to compare against, in LAB color space.
   *                   If it contains an alpha value, it should be included as the fourth element.
   * @param {number} threshold - The threshold distance to determine if the pixel color is sufficiently different from the reference color.
   * @returns {boolean} `true` if the color distance is greater than the threshold, otherwise `false`.
   */
  private static testPixelLabColorDistance(
    src: MemoryImage,
    x: number,
    y: number,
    refColor: number[],
    threshold: number
  ): boolean {
    const pixel = src.getPixel(x, y);
    const compareAlpha = refColor.length > 3;
    const pixelColor = ColorUtils.rgbToLab(pixel.r, pixel.g, pixel.b);
    if (compareAlpha) {
      pixelColor.push(pixel.a);
    }
    return Draw.colorDistance(pixelColor, refColor, compareAlpha) > threshold;
  }

  /**
   * A scanline fill: each span of a row is filled, and the spans it touches in
   * the rows above and below are added to a stack, so large shapes can't
   * overflow the call stack.
   * @param {number} width - The image width.
   * @param {number} height - The image height.
   * @param {number} x - The start x-coordinate.
   * @param {number} y - The start y-coordinate.
   * @param {(x: number, y: number) => boolean} blocked - Returns true for a pixel that can't be filled.
   * @param {(x: number, y: number) => void} mark - Fills a pixel, which must make it blocked.
   */
  private static fill4(
    width: number,
    height: number,
    x: number,
    y: number,
    blocked: (x: number, y: number) => boolean,
    mark: (x: number, y: number) => void
  ): void {
    const stack = [x, y];
    while (stack.length > 0) {
      const sy = stack.pop()!;
      const sx = stack.pop()!;
      if (blocked(sx, sy)) {
        continue;
      }
      let x1 = sx;
      while (x1 > 0 && !blocked(x1 - 1, sy)) {
        x1--;
      }
      let x2 = sx;
      while (x2 < width - 1 && !blocked(x2 + 1, sy)) {
        x2++;
      }
      for (let i = x1; i <= x2; ++i) {
        mark(i, sy);
      }
      for (const ny of [sy - 1, sy + 1]) {
        if (ny < 0 || ny >= height) {
          continue;
        }
        let inSpan = false;
        for (let i = x1; i <= x2; ++i) {
          if (blocked(i, ny)) {
            inSpan = false;
          } else if (!inSpan) {
            stack.push(i);
            stack.push(ny);
            inSpan = true;
          }
        }
      }
    }
  }

  /**
   * Composites an image directly onto another image with optional masking.
   *
   * @param src - The source image to composite from.
   * @param dst - The destination image to composite to.
   * @param dstX - The x-coordinate in the destination image where compositing starts.
   * @param dstY - The y-coordinate in the destination image where compositing starts.
   * @param dstW - The width of the area to composite.
   * @param dstH - The height of the area to composite.
   * @param xCache - A cache of x-coordinates for the source image.
   * @param yCache - A cache of y-coordinates for the source image.
   * @param maskChannel - The channel of the mask image to use for compositing.
   * @param mask - An optional mask image to control compositing.
   */
  private static imgDirectComposite(
    src: MemoryImage,
    dst: MemoryImage,
    dstX: number,
    dstY: number,
    dstW: number,
    dstH: number,
    xCache: number[],
    yCache: number[],
    maskChannel: Channel,
    mask?: MemoryImage
  ): void {
    let p: Pixel | undefined = undefined;
    const dw = dst.width;
    const dh = dst.height;
    if (mask !== undefined) {
      for (let y = 0; y < dstH; ++y) {
        for (let x = 0; x < dstW; ++x) {
          const dx = dstX + x;
          const dy = dstY + y;
          if (dx >= dw || dy >= dh) {
            continue;
          }
          const sx = xCache[x];
          const sy = yCache[y];
          p = src.getPixel(sx, sy, p);
          const m = mask.getPixel(sx, sy).getChannelNormalized(maskChannel);
          if (m === 1) {
            dst.setPixel(dx, dy, p);
          } else {
            const dp = dst.getPixel(dx, dy);
            dp.r = MathUtils.mix(dp.r, p.r, m);
            dp.g = MathUtils.mix(dp.g, p.g, m);
            dp.b = MathUtils.mix(dp.b, p.b, m);
            dp.a = MathUtils.mix(dp.a, p.a, m);
          }
        }
      }
    } else {
      const k = bytesPerPixel(src);
      if (
        k > 0 &&
        bytesPerPixel(dst) === k &&
        src.format === dst.format &&
        src.hasPalette === dst.hasPalette &&
        dstX >= 0 &&
        dstY >= 0
      ) {
        // Copy the bytes of each pixel.
        const s = src.toUint8Array();
        const d = dst.toUint8Array();
        const srcStride = src.data!.rowStride;
        const dstStride = dst.data!.rowStride;
        const w = Math.min(dstW, dw - dstX);
        for (let y = 0; y < dstH && dstY + y < dh; ++y) {
          const srcRow = yCache[y] * srcStride;
          let di = (dstY + y) * dstStride + dstX * k;
          for (let x = 0; x < w; ++x) {
            const si = srcRow + xCache[x] * k;
            for (let c = 0; c < k; ++c) {
              d[di++] = s[si + c];
            }
          }
        }
        return;
      }
      for (let y = 0; y < dstH; ++y) {
        for (let x = 0; x < dstW; ++x) {
          const dx = dstX + x;
          const dy = dstY + y;
          if (dx >= dw || dy >= dh) {
            continue;
          }
          p = src.getPixel(xCache[x], yCache[y], p);
          dst.setPixel(dx, dy, p);
        }
      }
    }
  }

  /**
   * Composites an image onto another image at a specified position and size.
   *
   * @param src - The source image to composite from.
   * @param dst - The destination image to composite onto.
   * @param dstX - The x-coordinate in the destination image where the composite starts.
   * @param dstY - The y-coordinate in the destination image where the composite starts.
   * @param dstW - The width of the area in the destination image to composite onto.
   * @param dstH - The height of the area in the destination image to composite onto.
   * @param xCache - An array of x-coordinates for caching.
   * @param yCache - An array of y-coordinates for caching.
   * @param blend - The blend mode to use for compositing.
   * @param linearBlend - Whether to use linear blending.
   * @param maskChannel - The channel to use for masking.
   * @param mask - An optional mask image.
   */
  private static imgComposite(
    src: MemoryImage,
    dst: MemoryImage,
    dstX: number,
    dstY: number,
    dstW: number,
    dstH: number,
    xCache: number[],
    yCache: number[],
    blend: BlendMode,
    linearBlend: boolean,
    maskChannel: Channel,
    mask?: MemoryImage
  ): void {
    let p: Pixel | undefined = undefined;
    for (let y = 0; y < dstH; ++y) {
      for (let x = 0; x < dstW; ++x) {
        p = src.getPixel(xCache[x], yCache[y], p);
        Draw.drawPixel({
          image: dst,
          pos: new Point(dstX + x, dstY + y),
          color: p,
          blend: blend,
          linearBlend: linearBlend,
          maskChannel: maskChannel,
          mask: mask,
        });
      }
    }
  }

  /**
   * Draws a circle on the provided image with the specified options.
   *
   * If **linearBlend** is true, partly transparent and antialiased pixels are
   * blended as linear light, the colors taken as sRGB, which is slower but
   * keeps thin and soft edges from looking too dark.
   *
   * @param {DrawCircleOptions} opt - The options for drawing the circle, including:
   * @param {MemoryImage} opt.image - The image on which to draw the circle.
   * @param {Point} opt.center - The center point of the circle.
   * @param {number} opt.radius - The radius of the circle.
   * @param {Color} opt.color - The color of the circle.
   * @param {BlendMode} [opt.blend] - The blending mode to use (default is BlendMode.alpha).
   * @param {MemoryImage} [opt.mask] - An optional mask to apply.
   * @param {Channel} [opt.maskChannel] - The channel of the mask to use (default is luminance).
   * @param {boolean} [opt.antialias] - Whether to apply antialiasing (default is false).
   * @returns {MemoryImage} The image with the drawn circle.
   */
  public static drawCircle(opt: DrawCircleOptions): MemoryImage {
    const antialias = opt.antialias ?? false;
    const blend = opt.blend ?? BlendMode.alpha;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    if (antialias) {
      return Draw.drawAntialiasCircle({
        image: opt.image,
        x: opt.center.x,
        y: opt.center.y,
        radius: opt.radius,
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });
    }

    const points = Draw.calculateCircumference(
      opt.image,
      opt.center,
      opt.radius
    );
    for (const pt of points) {
      Draw.drawPixel({
        image: opt.image,
        pos: new Point(pt.x, pt.y),
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });
    }
    return opt.image;
  }

  /**
   * Fills a circle on the given image with the specified options.
   *
   * If **linearBlend** is true, partly transparent and antialiased pixels are
   * blended as linear light, the colors taken as sRGB, which is slower but
   * keeps thin and soft edges from looking too dark.
   *
   * @param {FillCircleOptions} opt - The options for filling the circle.
   * @param {MemoryImage} opt.image - The image to draw on.
   * @param {Point} opt.center - The center point of the circle.
   * @param {number} opt.radius - The radius of the circle.
   * @param {Color} opt.color - The color to fill the circle with.
   * @param {boolean} [opt.antialias] - Whether to apply antialiasing (optional, default is false).
   * @param {BlendMode} [opt.blend] - The blend mode to use (optional, default is alpha).
   * @param {Channel} [opt.maskChannel] - The channel to use for masking (optional, default is luminance).
   * @param {MemoryImage} [opt.mask] - The mask to apply (optional).
   * @returns {MemoryImage} The image with the filled circle.
   */
  public static fillCircle(opt: FillCircleOptions): MemoryImage {
    const antialias = opt.antialias ?? false;
    const blend = opt.blend ?? BlendMode.alpha;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    const radiusSqr = opt.radius * opt.radius;
    const x1 = Math.max(0, opt.center.x - opt.radius);
    const y1 = Math.max(0, opt.center.y - opt.radius);
    const x2 = Math.min(opt.image.width - 1, opt.center.x + opt.radius);
    const y2 = Math.min(opt.image.height - 1, opt.center.y + opt.radius);
    const range = opt.image.getRange(x1, y1, x2 - x1 + 1, y2 - y1 + 1);

    let it: IteratorResult<Pixel> | undefined = undefined;
    while (((it = range.next()), !it.done)) {
      const p = it.value;
      if (antialias) {
        const a = ImageUtils.circleTest(p, opt.center, radiusSqr, antialias);
        if (a > 0) {
          const alpha = opt.color.aNormalized * a;
          Draw.drawPixel({
            image: opt.image,
            pos: new Point(p.x, p.y),
            color: opt.color,
            alpha: alpha,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });
        }
      } else {
        const dx = p.x - opt.center.x;
        const dy = p.y - opt.center.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < radiusSqr) {
          Draw.drawPixel({
            image: opt.image,
            pos: new Point(p.x, p.y),
            color: opt.color,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });
        }
      }
    }

    return opt.image;
  }

  /**
   * Draws a line on the given image based on the provided options.
   *
   * If **linearBlend** is true, partly transparent and antialiased pixels are
   * blended as linear light, the colors taken as sRGB, which is slower but
   * keeps thin and soft edges from looking too dark.
   *
   * @param {DrawLineOptions} opt The options for drawing the line.
   * @param {MemoryImage} opt.image The image on which the line will be drawn.
   * @param {Line} opt.line The line coordinates.
   * @param {Color} opt.color The color of the line.
   * @param {BlendMode} [opt.blend] - The blending mode to use (default is BlendMode.alpha).
   * @param {number} [opt.thickness] The thickness of the line.
   * @param {boolean} [opt.antialias] Whether to apply antialiasing.
   * @param {Channel} [opt.maskChannel] The mask channel to use.
   * @param {MemoryImage} [opt.mask] The mask to apply.
   * @returns {MemoryImage} The modified image with the drawn line.
   */
  public static drawLine(opt: DrawLineOptions): MemoryImage {
    const blend = opt.blend ?? BlendMode.alpha;
    const line = opt.line.clone();
    const antialias = opt.antialias ?? false;
    const thickness = opt.thickness ?? 1;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const margin = thickness > 1 ? Math.ceil(thickness) : 0;
    if (
      !ImageUtils.clipLine(
        new Rectangle(
          -margin,
          -margin,
          opt.image.width - 1 + margin,
          opt.image.height - 1 + margin
        ),
        line
      )
    ) {
      return opt.image;
    }

    const radius = Math.floor(thickness / 2);

    // Drawing a single point.
    if (line.dx === 0 && line.dy === 0) {
      if (opt.thickness === 1) {
        Draw.drawPixel({
          image: opt.image,
          pos: new Point(line.x1, line.y1),
          color: opt.color,
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: opt.maskChannel,
          mask: opt.mask,
        });
      } else {
        Draw.fillCircle({
          image: opt.image,
          center: new Point(line.x1, line.y1),
          radius: radius,
          color: opt.color,
          blend: blend,
          linearBlend: opt.linearBlend,
          maskChannel: opt.maskChannel,
          mask: opt.mask,
        });
      }
      return opt.image;
    }

    // Axis-aligned lines
    if (line.dx === 0) {
      if (line.dy < 0) {
        for (let y = line.y2; y <= line.y1; ++y) {
          if (thickness <= 1) {
            Draw.drawPixel({
              image: opt.image,
              pos: new Point(line.x1, y),
              color: opt.color,
              blend: blend,
              linearBlend: opt.linearBlend,
              maskChannel: maskChannel,
              mask: opt.mask,
            });
          } else {
            for (let i = 0; i < thickness; i++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(line.x1 - radius + i, y),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        }
      } else {
        for (let y = line.y1; y <= line.y2; ++y) {
          if (thickness <= 1) {
            Draw.drawPixel({
              image: opt.image,
              pos: new Point(line.x1, y),
              color: opt.color,
              blend: blend,
              linearBlend: opt.linearBlend,
              maskChannel: maskChannel,
              mask: opt.mask,
            });
          } else {
            for (let i = 0; i < thickness; i++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(line.x1 - radius + i, y),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        }
      }
      return opt.image;
    } else if (line.dy === 0) {
      if (line.dx < 0) {
        for (let x = line.x2; x <= line.x1; ++x) {
          if (thickness <= 1) {
            Draw.drawPixel({
              image: opt.image,
              pos: new Point(x, line.y1),
              color: opt.color,
              blend: blend,
              linearBlend: opt.linearBlend,
              maskChannel: maskChannel,
              mask: opt.mask,
            });
          } else {
            for (let i = 0; i < thickness; i++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(x, line.y1 - radius + i),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        }
      } else {
        for (let x = line.x1; x <= line.x2; ++x) {
          if (thickness <= 1) {
            Draw.drawPixel({
              image: opt.image,
              pos: new Point(x, line.y1),
              color: opt.color,
              blend: blend,
              linearBlend: opt.linearBlend,
              maskChannel: maskChannel,
              mask: opt.mask,
            });
          } else {
            for (let i = 0; i < thickness; i++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(x, line.y1 - radius + i),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        }
      }
      return opt.image;
    }

    // 16-bit unsigned int xor.
    const xor = (n: number): number => {
      return (~n + 0x10000) & 0xffff;
    };

    if (!antialias) {
      const dx = Math.abs(line.dx);
      const dy = Math.abs(line.dy);
      if (dy <= dx) {
        // More-or-less horizontal. use wid for vertical stroke
        const ac = Math.cos(Math.atan2(dy, dx));
        let wid = 0;
        if (ac !== 0) {
          wid = Math.trunc(thickness / ac);
        } else {
          wid = 1;
        }

        if (wid === 0) {
          wid = 1;
        }

        let d = 2 * dy - dx;
        const incr1 = 2 * dy;
        const incr2 = 2 * (dy - dx);

        let x = 0;
        let y = 0;
        let ydirflag = 0;
        let xend = 0;
        if (line.x1 > line.x2) {
          x = line.x2;
          y = line.y2;
          ydirflag = -1;
          xend = line.x1;
        } else {
          x = line.x1;
          y = line.y1;
          ydirflag = 1;
          xend = line.x2;
        }

        // Set up line thickness
        let wstart = y - Math.trunc(wid / 2);
        for (let w = wstart; w < wstart + wid; w++) {
          Draw.drawPixel({
            image: opt.image,
            pos: new Point(x, w),
            color: opt.color,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });
        }

        if ((line.y2 - line.y1) * ydirflag > 0) {
          while (x < xend) {
            x++;
            if (d < 0) {
              d += incr1;
            } else {
              y++;
              d += incr2;
            }
            wstart = y - Math.trunc(wid / 2);
            for (let w = wstart; w < wstart + wid; w++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(x, w),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        } else {
          while (x < xend) {
            x++;
            if (d < 0) {
              d += incr1;
            } else {
              y--;
              d += incr2;
            }
            wstart = y - Math.trunc(wid / 2);
            for (let w = wstart; w < wstart + wid; w++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(x, w),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        }
      } else {
        // More-or-less vertical. use wid for horizontal stroke
        const as = Math.sin(Math.atan2(dy, dx));
        let wid = 0;
        if (as !== 0) {
          wid = Math.trunc(thickness / as);
        } else {
          wid = 1;
        }
        if (wid === 0) {
          wid = 1;
        }

        let d = 2 * dx - dy;
        const incr1 = 2 * dx;
        const incr2 = 2 * (dx - dy);
        let x = 0;
        let y = 0;
        let yend = 0;
        let xdirflag = 0;
        if (line.y1 > line.y2) {
          y = line.y2;
          x = line.x2;
          yend = line.y1;
          xdirflag = -1;
        } else {
          y = line.y1;
          x = line.x1;
          yend = line.y2;
          xdirflag = 1;
        }

        // Set up line thickness
        let wstart = x - Math.trunc(wid / 2);
        for (let w = wstart; w < wstart + wid; w++) {
          Draw.drawPixel({
            image: opt.image,
            pos: new Point(w, y),
            color: opt.color,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });
        }

        if ((line.x2 - line.x1) * xdirflag > 0) {
          while (y < yend) {
            y++;
            if (d < 0) {
              d += incr1;
            } else {
              x++;
              d += incr2;
            }
            wstart = x - Math.trunc(wid / 2);
            for (let w = wstart; w < wstart + wid; w++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(w, y),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        } else {
          while (y < yend) {
            y++;
            if (d < 0) {
              d += incr1;
            } else {
              x--;
              d += incr2;
            }
            wstart = x - Math.trunc(wid / 2);
            for (let w = wstart; w < wstart + wid; w++) {
              Draw.drawPixel({
                image: opt.image,
                pos: new Point(w, y),
                color: opt.color,
                blend: blend,
                linearBlend: opt.linearBlend,
                maskChannel: maskChannel,
                mask: opt.mask,
              });
            }
          }
        }
      }

      return opt.image;
    }

    // Antialias Line
    if (thickness === 1) {
      return Draw.drawLineWu({
        image: opt.image,
        line: new Line(line.x1, line.y1, line.x2, line.y2),
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });
    }

    const ag =
      Math.abs(line.dy) < Math.abs(line.dx)
        ? Math.cos(Math.atan2(line.dy, line.dx))
        : Math.sin(Math.atan2(line.dy, line.dx));

    let wid = 0;
    if (ag !== 0.0) {
      wid = Math.trunc(Math.abs(thickness / ag));
    } else {
      wid = 1;
    }
    if (wid === 0) {
      wid = 1;
    }

    if (Math.abs(line.dx) > Math.abs(line.dy)) {
      if (line.dx < 0) {
        line.flipX();
        line.flipY();
      }

      let y = line.y1;
      const inc = Math.trunc((line.dy * 65536) / line.dx);
      let frac = 0;

      for (let x = line.x1; x <= line.x2; x++) {
        const wstart = y - Math.trunc(wid / 2);
        for (let w = wstart; w < wstart + wid; w++) {
          Draw.drawPixel({
            image: opt.image,
            pos: new Point(x, w),
            color: opt.color,
            alpha: ((frac >>> 8) & 0xff) / 255,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });

          Draw.drawPixel({
            image: opt.image,
            pos: new Point(x, w + 1),
            color: opt.color,
            alpha: ((xor(frac) >>> 8) & 0xff) / 255,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });
        }

        frac += inc;
        if (frac >= 65536) {
          frac -= 65536;
          y++;
        } else if (frac < 0) {
          frac += 65536;
          y--;
        }
      }
    } else {
      if (line.dy < 0) {
        line.flipX();
        line.flipY();
      }

      let x = line.x1;
      const inc = Math.trunc((line.dx * 65536) / line.dy);
      let frac = 0;

      for (let y = line.y1; y <= line.y2; y++) {
        const wstart = x - Math.trunc(wid / 2);
        for (let w = wstart; w < wstart + wid; w++) {
          Draw.drawPixel({
            image: opt.image,
            pos: new Point(w, y),
            color: opt.color,
            alpha: ((frac >>> 8) & 0xff) / 255,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });

          Draw.drawPixel({
            image: opt.image,
            pos: new Point(w + 1, y),
            color: opt.color,
            alpha: ((xor(frac) >>> 8) & 0xff) / 255,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });
        }

        frac += inc;
        if (frac >= 65536) {
          frac -= 65536;
          x++;
        } else if (frac < 0) {
          frac += 65536;
          x--;
        }
      }
    }

    return opt.image;
  }

  /**
   * Draws a pixel on the given image with various blending modes and options.
   *
   * If **linearBlend** is true, partly transparent pixels are blended as linear
   * light, the colors taken as sRGB, which is slower but keeps thin and soft
   * edges from looking too dark.
   *
   * @param {DrawPixelOptions} opt The options for drawing the pixel, including:
   * @param {MemoryImage} opt.image The image to draw on.
   * @param {Position} opt.pos The position to draw the pixel.
   * @param {Color} opt.color The color of the pixel.
   * @param {BlendMode} [opt.blend] The blending mode to use (default is BlendMode.alpha).
   * @param {boolean} [opt.linearBlend] Whether to use linear blending (default is false).
   * @param {MemoryImage} [opt.mask] An optional mask image.
   * @param {Channel} [opt.maskChannel] The channel of the mask to use (default is Channel.luminance).
   * @param {Color} [opt.filter] An optional color filter.
   * @param {number} [opt.alpha] An optional alpha value.
   * @returns {MemoryImage} The modified image with the pixel drawn.
   */
  public static drawPixel(opt: DrawPixelOptions): MemoryImage {
    const blend = opt.blend ?? BlendMode.alpha;
    const linearBlend = opt.linearBlend ?? false;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (!opt.image.isBoundsSafe(opt.pos.x, opt.pos.y)) {
      return opt.image;
    }

    if (blend === BlendMode.direct || opt.image.hasPalette) {
      if (opt.image.isBoundsSafe(opt.pos.x, opt.pos.y)) {
        opt.image.getPixel(opt.pos.x, opt.pos.y).set(opt.color);
        return opt.image;
      }
    }

    const maskPixel = opt.mask?.getPixelSafe(opt.pos.x, opt.pos.y);
    const msk = maskPixel?.getChannelNormalized(maskChannel) ?? 1;

    let overlayR =
      opt.filter !== undefined
        ? opt.color.rNormalized * opt.filter.rNormalized
        : opt.color.rNormalized;
    let overlayG =
      opt.filter !== undefined
        ? opt.color.gNormalized * opt.filter.gNormalized
        : opt.color.gNormalized;
    let overlayB =
      opt.filter !== undefined
        ? opt.color.bNormalized * opt.filter.bNormalized
        : opt.color.bNormalized;

    const a =
      (opt.color.length < 4 ? 1 : opt.color.aNormalized) *
      (opt.filter === undefined || opt.filter.length < 4
        ? 1
        : opt.filter.aNormalized);

    const overlayA = (opt.alpha ?? a) * msk;

    if (overlayA === 0) {
      return opt.image;
    }

    const dst = opt.image.getPixel(opt.pos.x, opt.pos.y);

    const baseR = dst.rNormalized;
    const baseG = dst.gNormalized;
    const baseB = dst.bNormalized;
    const baseA = dst.aNormalized;

    switch (blend) {
      case BlendMode.direct:
        return opt.image;
      case BlendMode.alpha:
        break;
      case BlendMode.lighten:
        overlayR = Math.max(baseR, overlayR);
        overlayG = Math.max(baseG, overlayG);
        overlayB = Math.max(baseB, overlayB);
        break;
      case BlendMode.screen:
        overlayR = 1 - (1 - overlayR) * (1 - baseR);
        overlayG = 1 - (1 - overlayG) * (1 - baseG);
        overlayB = 1 - (1 - overlayB) * (1 - baseB);
        break;
      case BlendMode.dodge:
        {
          const baseOverlayAlphaProduct = overlayA * baseA;

          const rightHandProductR =
            overlayR * (1 - baseA) + baseR * (1 - overlayA);
          const rightHandProductG =
            overlayG * (1 - baseA) + baseG * (1 - overlayA);
          const rightHandProductB =
            overlayB * (1 - baseA) + baseB * (1 - overlayA);

          const firstBlendColorR = baseOverlayAlphaProduct + rightHandProductR;
          const firstBlendColorG = baseOverlayAlphaProduct + rightHandProductG;
          const firstBlendColorB = baseOverlayAlphaProduct + rightHandProductB;

          const oR = MathUtils.clamp(
            (overlayR / MathUtils.clamp(overlayA, 0.01, 1)) *
              MathUtils.step(0, overlayA),
            0,
            0.99
          );
          const oG = MathUtils.clamp(
            (overlayG / MathUtils.clamp(overlayA, 0.01, 1)) *
              MathUtils.step(0, overlayA),
            0,
            0.99
          );
          const oB = MathUtils.clamp(
            (overlayB / MathUtils.clamp(overlayA, 0.01, 1)) *
              MathUtils.step(0, overlayA),
            0,
            0.99
          );

          const secondBlendColorR =
            (baseR * overlayA) / (1 - oR) + rightHandProductR;
          const secondBlendColorG =
            (baseG * overlayA) / (1 - oG) + rightHandProductG;
          const secondBlendColorB =
            (baseB * overlayA) / (1 - oB) + rightHandProductB;

          const colorChoiceR = MathUtils.step(
            overlayR * baseA + baseR * overlayA,
            baseOverlayAlphaProduct
          );
          const colorChoiceG = MathUtils.step(
            overlayG * baseA + baseG * overlayA,
            baseOverlayAlphaProduct
          );
          const colorChoiceB = MathUtils.step(
            overlayB * baseA + baseB * overlayA,
            baseOverlayAlphaProduct
          );

          overlayR = MathUtils.mix(
            firstBlendColorR,
            secondBlendColorR,
            colorChoiceR
          );
          overlayG = MathUtils.mix(
            firstBlendColorG,
            secondBlendColorG,
            colorChoiceG
          );
          overlayB = MathUtils.mix(
            firstBlendColorB,
            secondBlendColorB,
            colorChoiceB
          );
        }
        break;
      case BlendMode.addition:
        overlayR = baseR + overlayR;
        overlayG = baseG + overlayG;
        overlayB = baseB + overlayB;
        break;
      case BlendMode.darken:
        overlayR = Math.min(baseR, overlayR);
        overlayG = Math.min(baseG, overlayG);
        overlayB = Math.min(baseB, overlayB);
        break;
      case BlendMode.multiply:
        overlayR *= baseR;
        overlayG *= baseG;
        overlayB *= baseB;
        break;
      case BlendMode.burn:
        overlayR = overlayR !== 0 ? 1 - (1 - baseR) / overlayR : 0;
        overlayG = overlayG !== 0 ? 1 - (1 - baseG) / overlayG : 0;
        overlayB = overlayB !== 0 ? 1 - (1 - baseB) / overlayB : 0;
        break;
      case BlendMode.overlay:
        if (2 * baseR < baseA) {
          overlayR =
            2 * overlayR * baseR +
            overlayR * (1 - baseA) +
            baseR * (1 - overlayA);
        } else {
          overlayR =
            overlayA * baseA -
            2 * (baseA - baseR) * (overlayA - overlayR) +
            overlayR * (1 - baseA) +
            baseR * (1 - overlayA);
        }

        if (2 * baseG < baseA) {
          overlayG =
            2 * overlayG * baseG +
            overlayG * (1 - baseA) +
            baseG * (1 - overlayA);
        } else {
          overlayG =
            overlayA * baseA -
            2 * (baseA - baseG) * (overlayA - overlayG) +
            overlayG * (1 - baseA) +
            baseG * (1 - overlayA);
        }

        if (2 * baseB < baseA) {
          overlayB =
            2 * overlayB * baseB +
            overlayB * (1 - baseA) +
            baseB * (1 - overlayA);
        } else {
          overlayB =
            overlayA * baseA -
            2 * (baseA - baseB) * (overlayA - overlayB) +
            overlayB * (1 - baseA) +
            baseB * (1 - overlayA);
        }
        break;
      case BlendMode.softLight:
        overlayR =
          baseA === 0
            ? 0
            : baseR *
                (overlayA * (baseR / baseA) +
                  2 * overlayR * (1 - baseR / baseA)) +
              overlayR * (1 - baseA) +
              baseR * (1 - overlayA);

        overlayG =
          baseA === 0
            ? 0
            : baseG *
                (overlayA * (baseG / baseA) +
                  2 * overlayG * (1 - baseG / baseA)) +
              overlayG * (1 - baseA) +
              baseG * (1 - overlayA);

        overlayB =
          baseA === 0
            ? 0
            : baseB *
                (overlayA * (baseB / baseA) +
                  2 * overlayB * (1 - baseB / baseA)) +
              overlayB * (1 - baseA) +
              baseB * (1 - overlayA);
        break;
      case BlendMode.hardLight:
        if (2 * overlayR < overlayA) {
          overlayR =
            2 * overlayR * baseR +
            overlayR * (1 - baseA) +
            baseR * (1 - overlayA);
        } else {
          overlayR =
            overlayA * baseA -
            2 * (baseA - baseR) * (overlayA - overlayR) +
            overlayR * (1 - baseA) +
            baseR * (1 - overlayA);
        }

        if (2 * overlayG < overlayA) {
          overlayG =
            2 * overlayG * baseG +
            overlayG * (1 - baseA) +
            baseG * (1 - overlayA);
        } else {
          overlayG =
            overlayA * baseA -
            2 * (baseA - baseG) * (overlayA - overlayG) +
            overlayG * (1 - baseA) +
            baseG * (1 - overlayA);
        }

        if (2 * overlayB < overlayA) {
          overlayB =
            2 * overlayB * baseB +
            overlayB * (1 - baseA) +
            baseB * (1 - overlayA);
        } else {
          overlayB =
            overlayA * baseA -
            2 * (baseA - baseB) * (overlayA - overlayB) +
            overlayB * (1 - baseA) +
            baseB * (1 - overlayA);
        }
        break;
      case BlendMode.difference:
        overlayR = Math.abs(overlayR - baseR);
        overlayG = Math.abs(overlayG - baseG);
        overlayB = Math.abs(overlayB - baseB);
        break;
      case BlendMode.subtract:
        overlayR = baseR - overlayR;
        overlayG = baseG - overlayG;
        overlayB = baseB - overlayB;
        break;
      case BlendMode.divide:
        overlayR = overlayR !== 0 ? baseR / overlayR : 0;
        overlayG = overlayG !== 0 ? baseG / overlayG : 0;
        overlayB = overlayB !== 0 ? baseB / overlayB : 0;
        break;
    }

    const invA = 1 - overlayA;

    if (linearBlend) {
      const lbr = ColorUtils.srgbToLinear(baseR);
      const lbg = ColorUtils.srgbToLinear(baseG);
      const lbb = ColorUtils.srgbToLinear(baseB);
      const lor = ColorUtils.srgbToLinear(overlayR);
      const log = ColorUtils.srgbToLinear(overlayG);
      const lob = ColorUtils.srgbToLinear(overlayB);
      const a = overlayA + baseA * invA;
      const s = a > 0 ? 1 / a : 0;
      const r = ColorUtils.linearToSrgb(
        (lor * overlayA + lbr * baseA * invA) * s
      );
      const g = ColorUtils.linearToSrgb(
        (log * overlayA + lbg * baseA * invA) * s
      );
      const b = ColorUtils.linearToSrgb(
        (lob * overlayA + lbb * baseA * invA) * s
      );
      dst.rNormalized = r;
      dst.gNormalized = g;
      dst.bNormalized = b;
      dst.aNormalized = a;
    } else {
      const a = overlayA + baseA * invA;
      const s = a > 0 ? 1 / a : 0;
      const r = (overlayR * overlayA + baseR * baseA * invA) * s;
      const g = (overlayG * overlayA + baseG * baseA * invA) * s;
      const b = (overlayB * overlayA + baseB * baseA * invA) * s;
      dst.rNormalized = r;
      dst.gNormalized = g;
      dst.bNormalized = b;
      dst.aNormalized = a;
    }

    return opt.image;
  }

  /**
   * Draws a polygon on the given image based on the provided options.
   *
   * If **linearBlend** is true, partly transparent and antialiased pixels are
   * blended as linear light, the colors taken as sRGB, which is slower but
   * keeps thin and soft edges from looking too dark.
   *
   * @param {DrawPolygonOptions} opt The options for drawing the polygon.
   * @param {MemoryImage} opt.image The image on which to draw the polygon.
   * @param {Array<Point>} opt.vertices An array of points representing the vertices of the polygon.
   * @param {Color} opt.color The color to use for the polygon.
   * @param {BlendMode} [opt.blend] - The blending mode to use (default is BlendMode.alpha).
   * @param {boolean} [opt.antialias] Optional. Whether to apply antialiasing. Defaults to false.
   * @param {number} [opt.thickness] Optional. The thickness of the polygon lines. Defaults to 1.
   * @param {Channel} [opt.maskChannel] Optional. The channel to use for masking. Defaults to luminance.
   * @param {MemoryImage} [opt.mask] Optional. A mask to apply when drawing.
   * @returns {MemoryImage} The image with the polygon drawn on it.
   */
  public static drawPolygon(opt: DrawPolygonOptions): MemoryImage {
    const antialias = opt.antialias ?? false;
    const thickness = opt.thickness ?? 1;
    const blend = opt.blend ?? BlendMode.alpha;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (blend === BlendMode.alpha && opt.color.a === 0) {
      return opt.image;
    }

    const vertices = opt.vertices;
    const numVertices = vertices.length;

    if (numVertices === 0) {
      return opt.image;
    }

    if (numVertices === 1) {
      return Draw.drawPixel({
        image: opt.image,
        pos: vertices[0],
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        mask: opt.mask,
      });
    }

    if (numVertices === 2) {
      return Draw.drawLine({
        image: opt.image,
        line: new Line(
          vertices[0].x,
          vertices[0].y,
          vertices[1].x,
          vertices[1].y
        ),
        color: opt.color,
        antialias: antialias,
        thickness: thickness,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        mask: opt.mask,
      });
    }

    for (let i = 0; i < numVertices - 1; ++i) {
      Draw.drawLine({
        image: opt.image,
        line: new Line(
          vertices[i].x,
          vertices[i].y,
          vertices[i + 1].x,
          vertices[i + 1].y
        ),
        color: opt.color,
        antialias: antialias,
        thickness: thickness,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        mask: opt.mask,
      });
    }

    Draw.drawLine({
      image: opt.image,
      line: new Line(
        vertices[numVertices - 1].x,
        vertices[numVertices - 1].y,
        vertices[0].x,
        vertices[0].y
      ),
      color: opt.color,
      antialias: antialias,
      thickness: thickness,
      blend: blend,
      linearBlend: opt.linearBlend,
      maskChannel: maskChannel,
      mask: opt.mask,
    });

    return opt.image;
  }

  /**
   * Draw a rectangle in the image with the specified options.
   *
   * If **linearBlend** is true, partly transparent and antialiased pixels are
   * blended as linear light, the colors taken as sRGB, which is slower but
   * keeps thin and soft edges from looking too dark.
   *
   * @param {DrawRectOptions} opt - Options for drawing the rectangle.
   * @param {MemoryImage} opt.image - The image on which to draw the rectangle.
   * @param {Rectangle} opt.rect - The rectangle dimensions and position.
   * @param {Color} opt.color - The color of the rectangle.
   * @param {BlendMode} [opt.blend] - The blending mode to use (default is BlendMode.alpha).
   * @param {number} [opt.thickness=1] - The thickness of the rectangle's border. Defaults to 1.
   * @param {number} [opt.radius=0] - The radius for rounded corners. Defaults to 0.
   * @param {Channel} [opt.maskChannel] - The channel to use for masking. Defaults to Channel.luminance.
   * @param {MemoryImage} [opt.mask] - An optional mask to apply when drawing.
   * @returns {MemoryImage} The modified image with the drawn rectangle.
   */
  public static drawRect(opt: DrawRectOptions): MemoryImage {
    const rect = opt.rect;
    const thickness = opt.thickness ?? 1;
    const radius = opt.radius ?? 0;
    const blend = opt.blend ?? BlendMode.alpha;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    const x0 = rect.left;
    const y0 = rect.top;
    const x1 = rect.right;
    const y1 = rect.bottom;

    // Draw a rounded rectangle
    if (radius > 0) {
      const rad = Math.round(radius);
      Draw.drawLine({
        image: opt.image,
        line: new Line(x0 + rad, y0, x1 - rad, y0),
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });
      Draw.drawLine({
        image: opt.image,
        line: new Line(x1, y0 + rad, x1, y1 - rad),
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });
      Draw.drawLine({
        image: opt.image,
        line: new Line(x0 + rad, y1, x1 - rad, y1),
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });
      Draw.drawLine({
        image: opt.image,
        line: new Line(x0, y0 + rad, x0, y1 - rad),
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });

      const c1x = x0 + rad;
      const c1y = y0 + rad;
      const c2x = x1 - rad;
      const c2y = y0 + rad;
      const c3x = x1 - rad;
      const c3y = y1 - rad;
      const c4x = x0 + rad;
      const c4y = y1 - rad;

      Draw.drawAntialiasCircle({
        image: opt.image,
        x: c1x,
        y: c1y,
        radius: rad,
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        quadrants: CircleQuadrant.topLeft,
        mask: opt.mask,
      });

      Draw.drawAntialiasCircle({
        image: opt.image,
        x: c2x,
        y: c2y,
        radius: rad,
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        quadrants: CircleQuadrant.topRight,
        mask: opt.mask,
      });

      Draw.drawAntialiasCircle({
        image: opt.image,
        x: c3x,
        y: c3y,
        radius: rad,
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        quadrants: CircleQuadrant.bottomRight,
        mask: opt.mask,
      });

      Draw.drawAntialiasCircle({
        image: opt.image,
        x: c4x,
        y: c4y,
        radius: rad,
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        quadrants: CircleQuadrant.bottomLeft,
        mask: opt.mask,
      });

      return opt.image;
    }

    const ht = thickness / 2;

    Draw.drawLine({
      image: opt.image,
      line: new Line(x0, y0, x1, y0),
      color: opt.color,
      thickness: thickness,
      blend: blend,
      linearBlend: opt.linearBlend,
      maskChannel: maskChannel,
      mask: opt.mask,
    });

    Draw.drawLine({
      image: opt.image,
      line: new Line(x0, y1, x1, y1),
      color: opt.color,
      thickness: thickness,
      blend: blend,
      linearBlend: opt.linearBlend,
      maskChannel: maskChannel,
      mask: opt.mask,
    });

    const isEvenThickness = ht - Math.trunc(ht) === 0;
    const dh = isEvenThickness ? 1 : 0;

    const by0 = Math.ceil(y0 + ht);
    const by1 = Math.floor(y1 - ht - dh);
    const bx0 = Math.floor(x0 + ht);
    const bx1 = Math.ceil(x1 - ht + dh);

    Draw.drawLine({
      image: opt.image,
      line: new Line(bx0, by0, bx0, by1),
      color: opt.color,
      thickness: thickness,
      blend: blend,
      linearBlend: opt.linearBlend,
      maskChannel: maskChannel,
      mask: opt.mask,
    });

    Draw.drawLine({
      image: opt.image,
      line: new Line(bx1, by0, bx1, by1),
      color: opt.color,
      thickness: thickness,
      blend: blend,
      linearBlend: opt.linearBlend,
      maskChannel: maskChannel,
      mask: opt.mask,
    });

    return opt.image;
  }

  /**
   * Fills an area of an image with a specified color using the flood fill algorithm.
   *
   * @param {FillFloodOptions} opt - Options for the flood fill operation.
   * @param {MemoryImage} opt.image - The image to be filled.
   * @param {Pixel} opt.start - The starting pixel coordinates for the flood fill.
   * @param {Pixel} opt.color - The color to fill the area with.
   * @param {BlendMode} [opt.blend] - The blending mode to use (default is BlendMode.alpha).
   * @param {number} [opt.threshold= - The color distance threshold for the fill.
   * @param {boolean} [opt.compareAlpha] - Whether to compare the alpha channel.
   * @param {Channel} [opt.maskChannel] - The channel to use for masking.
   * @param {MemoryImage} [opt.mask] - An optional mask image.
   * @returns {MemoryImage} The modified image after the flood fill operation.
   */
  public static fillFlood(opt: FillFloodOptions): MemoryImage {
    const threshold = opt.threshold ?? 0;
    const compareAlpha = opt.compareAlpha ?? false;
    const maskChannel = opt.maskChannel ?? Channel.luminance;
    const x = opt.start.x;
    const y = opt.start.y;

    if (opt.color.a === 0 || !opt.image.isBoundsSafe(x, y)) {
      return opt.image;
    }

    const visited = new Uint8Array(opt.image.width * opt.image.height);
    const matches = Draw.matcher(opt.image, x, y, threshold, compareAlpha);

    let p: Pixel | undefined = undefined;

    const mark = (x: number, y: number): void => {
      if (opt.mask !== undefined) {
        const m = opt.mask.getPixel(x, y).getChannelNormalized(maskChannel);
        if (m > 0) {
          p = opt.image.getPixel(x, y, p);
          p.r = MathUtils.mix(p.r, opt.color.r, m);
          p.g = MathUtils.mix(p.g, opt.color.g, m);
          p.b = MathUtils.mix(p.b, opt.color.b, m);
          p.a = MathUtils.mix(p.a, opt.color.a, m);
        }
      } else {
        opt.image.setPixel(x, y, opt.color);
      }
      visited[y * opt.image.width + x] = 1;
    };

    Draw.fill4(
      opt.image.width,
      opt.image.height,
      x,
      y,
      (x, y) => visited[y * opt.image.width + x] !== 0 || !matches(x, y),
      mark
    );

    return opt.image;
  }

  /**
   * Fills a polygon on the given image with the specified options.
   *
   * If **linearBlend** is true, partly transparent and antialiased pixels are
   * blended as linear light, the colors taken as sRGB, which is slower but
   * keeps thin and soft edges from looking too dark.
   *
   * @param {FillPolygonOptions} opt - The options for filling the polygon.
   * @param {MemoryImage} opt.image - The image to draw on.
   * @param {Array<Point>} opt.vertices - An array of points representing the vertices of the polygon.
   * @param {Color} opt.color - The color to fill the polygon with.
   * @param {BlendMode} [opt.blend] - The blending mode to use (default is BlendMode.alpha).
   * @param {MemoryImage} [opt.mask] - An optional mask to apply.
   * @param {Channel} [opt.maskChannel] - The channel of the mask to use (default is luminance).
   * @returns {MemoryImage} - The modified image with the polygon filled.
   */
  public static fillPolygon(opt: FillPolygonOptions): MemoryImage {
    const blend = opt.blend ?? BlendMode.alpha;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (blend === BlendMode.alpha && opt.color.a === 0) {
      return opt.image;
    }

    const numVertices = opt.vertices.length;

    if (numVertices === 0) {
      return opt.image;
    }

    if (numVertices === 1) {
      return Draw.drawPixel({
        image: opt.image,
        pos: opt.vertices[0],
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        maskChannel: maskChannel,
        mask: opt.mask,
      });
    }

    if (numVertices === 2) {
      return Draw.drawLine({
        image: opt.image,
        line: new Line(
          opt.vertices[0].x,
          opt.vertices[0].y,
          opt.vertices[1].x,
          opt.vertices[1].y
        ),
        color: opt.color,
        blend: blend,
        linearBlend: opt.linearBlend,
        mask: opt.mask,
        maskChannel: maskChannel,
      });
    }

    let xMin = 0;
    let yMin = 0;
    let xMax = 0;
    let yMax = 0;
    let first = true;
    for (const vertex of opt.vertices) {
      if (first) {
        xMin = vertex.x;
        yMin = vertex.y;
        xMax = vertex.x;
        yMax = vertex.y;
        first = false;
      } else {
        xMin = Math.min(xMin, vertex.x);
        yMin = Math.min(yMin, vertex.y);
        xMax = Math.max(xMax, vertex.x);
        yMax = Math.max(yMax, vertex.y);
      }
    }

    xMin = Math.max(xMin, 0);
    yMin = Math.max(yMin, 0);
    xMax = Math.min(xMax, opt.image.width - 1);
    yMax = Math.min(yMax, opt.image.height - 1);

    // Function to fill a complex polygon using the ray casting algorithm
    for (let yi = yMin, y = yMin + 0.5; yi <= yMax; ++yi, y += 1.0) {
      for (let xi = xMin, x = xMin + 0.5; xi <= xMax; ++xi, x += 1.0) {
        let intersections = 0;
        for (let vi = 0; vi < numVertices; ++vi) {
          const v1 = opt.vertices[vi];
          const v2 = opt.vertices[(vi + 1) % numVertices];
          // Ray casting: cast a ray to the right (x increasing)
          if ((v1.y <= y && v2.y > y) || (v2.y <= y && v1.y > y)) {
            // Ray intersects the edge (vertical check)
            const vt = (y - v1.y) / (v2.y - v1.y);
            if (x < v1.x + vt * (v2.x - v1.x)) {
              // Horizontal check
              intersections++;
            }
          }
        }
        // Even number of intersections means inside
        if ((intersections & 0x1) === 1) {
          Draw.drawPixel({
            image: opt.image,
            pos: new Point(xi, yi),
            color: opt.color,
            blend: blend,
            linearBlend: opt.linearBlend,
            maskChannel: maskChannel,
            mask: opt.mask,
          });
        }
      }
    }

    return opt.image;
  }

  /**
   * Fills a rectangular area of an image with a specified color, with options for
   * alpha blending, masking, and rounded corners.
   *
   * @param {FillRectOptions} opt - The options for filling the rectangle.
   * @param {MemoryImage} opt.image - The image to be modified.
   * @param {Rectangle} opt.rect - The rectangle area to fill.
   * @param {Color} opt.color - The color to fill the rectangle with.
   * @param {number} [opt.radius] - The radius for rounded corners (optional).
   * @param {boolean} [opt.alphaBlend] - Whether to use alpha blending (optional).
   * @param {MemoryImage} [opt.mask] - An optional mask image to control blending.
   * @param {Channel} [opt.maskChannel] - The channel of the mask image to use (optional).
   * @returns {MemoryImage} - The modified image.
   */
  public static fillRect(opt: FillRectOptions): MemoryImage {
    const radius = opt.radius ?? 0;
    const alphaBlend = opt.alphaBlend ?? true;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (alphaBlend && opt.color.a === 0) {
      return opt.image;
    }

    const left = opt.rect.left;
    const top = opt.rect.top;
    const right = opt.rect.right;
    const bottom = opt.rect.bottom;
    if (
      right < 0 ||
      bottom < 0 ||
      left >= opt.image.width ||
      top >= opt.image.height
    ) {
      return opt.image;
    }

    const xx0 = Math.max(left, 0);
    const yy0 = Math.max(top, 0);
    const xx1 = Math.min(right, opt.image.width - 1);
    const yy1 = Math.min(bottom, opt.image.height - 1);
    const ww = xx1 - xx0 + 1;
    const hh = yy1 - yy0 + 1;

    if (radius > 0) {
      const rad = Math.round(radius);
      const rad2 = rad * rad;
      const c1x = left + rad;
      const c1y = top + rad;
      const c2x = right - rad + 1;
      const c2y = top + rad;
      const c3x = right - rad + 1;
      const c3y = bottom - rad + 1;
      const c4x = left + rad;
      const c4y = bottom - rad + 1;

      const range = opt.image.getRange(xx0, yy0, ww, hh);
      let it: IteratorResult<Pixel> | undefined = undefined;
      while (((it = range.next()), !it.done)) {
        const p = it.value;
        const px = p.x;
        const py = p.y;

        let a = 1;
        if (px < c1x && py < c1y) {
          a = ImageUtils.circleTest(p, new Point(c1x, c1y), rad2);
          if (a === 0) {
            continue;
          }
        } else if (px > c2x && py < c2y) {
          a = ImageUtils.circleTest(p, new Point(c2x, c2y), rad2);
          if (a === 0) {
            continue;
          }
        } else if (px > c3x && py > c3y) {
          a = ImageUtils.circleTest(p, new Point(c3x, c3y), rad2);
          if (a === 0) {
            continue;
          }
        } else if (px < c4x && py > c4y) {
          a = ImageUtils.circleTest(p, new Point(c4x, c4y), rad2);
          if (a === 0) {
            continue;
          }
        }

        a *= opt.color.aNormalized;

        const m =
          opt.mask?.getPixel(p.x, p.y).getChannelNormalized(maskChannel) ?? 1;
        const am = a * m;

        const pr = MathUtils.mix(p.r, opt.color.r, am);
        const pg = MathUtils.mix(p.g, opt.color.g, am);
        const pb = MathUtils.mix(p.b, opt.color.b, am);
        const pa = p.a + (p.maxChannelValue - p.a) * am;

        p.r = pr;
        p.g = pg;
        p.b = pb;
        p.a = pa;
      }

      return opt.image;
    }

    // If no blending is necessary, use a faster fill method.
    if (
      !alphaBlend ||
      (opt.color.a === opt.color.maxChannelValue && opt.mask === undefined)
    ) {
      const range = opt.image.getRange(xx0, yy0, ww, hh);
      let it: IteratorResult<Pixel> | undefined = undefined;
      while (((it = range.next()), !it.done)) {
        it.value.set(opt.color);
      }
    } else {
      const a = opt.color.aNormalized;
      const range = opt.image.getRange(xx0, yy0, ww, hh);
      let it: IteratorResult<Pixel> | undefined = undefined;
      while (((it = range.next()), !it.done)) {
        const p = it.value;
        const m =
          opt.mask?.getPixel(p.x, p.y).getChannelNormalized(maskChannel) ?? 1;
        const am = a * m;
        p.r = MathUtils.mix(p.r, opt.color.r, am);
        p.g = MathUtils.mix(p.g, opt.color.g, am);
        p.b = MathUtils.mix(p.b, opt.color.b, am);
        p.a += (p.maxChannelValue - p.a) * am;
      }
    }

    return opt.image;
  }

  /**
   * Fills the image with a linear gradient from the first color at
   * (**x1**, **y1**) to the last at (**x2**, **y2**).
   *
   * Colors are evenly spaced unless **stops** gives each position from 0 to 1.
   * Pixels before the start or past the end get the first or last color.
   * Palette images throw a {@link LibError}.
   *
   * @param {FillLinearGradientOptions} opt - The linear gradient options.
   * @returns {MemoryImage} The modified image.
   */
  public static fillLinearGradient(
    opt: FillLinearGradientOptions
  ): MemoryImage {
    const dx = opt.x2 - opt.x1;
    const dy = opt.y2 - opt.y1;
    const length2 = dx * dx + dy * dy;
    return Draw.fillGradient(
      opt.image,
      opt.colors,
      opt.stops,
      opt.mask,
      opt.maskChannel ?? Channel.luminance,
      (x, y) =>
        length2 === 0 ? 1 : ((x - opt.x1) * dx + (y - opt.y1) * dy) / length2
    );
  }

  /**
   * Fills the image with a radial gradient from the first color at
   * (**x**, **y**) to the last at **radius**.
   *
   * Palette images throw a {@link LibError}.
   *
   * @param {FillRadialGradientOptions} opt - The radial gradient options.
   * @returns {MemoryImage} The modified image.
   */
  public static fillRadialGradient(
    opt: FillRadialGradientOptions
  ): MemoryImage {
    return Draw.fillGradient(
      opt.image,
      opt.colors,
      opt.stops,
      opt.mask,
      opt.maskChannel ?? Channel.luminance,
      (px, py) => {
        const dx = px - opt.x;
        const dy = py - opt.y;
        return opt.radius <= 0 ? 1 : Math.sqrt(dx * dx + dy * dy) / opt.radius;
      }
    );
  }

  /**
   * Fills the image with the gradient color at each pixel position.
   * @param {MemoryImage} image - The image to fill.
   * @param {Color[]} colors - The gradient colors in order.
   * @param {number[]} [stops] - The position of each color from 0 to 1.
   * @param {MemoryImage} [mask] - The mask image.
   * @param {Channel} maskChannel - The channel to use for masking.
   * @param {(x: number, y: number) => number} position - The gradient position of a pixel.
   * @returns {MemoryImage} The modified image.
   */
  private static fillGradient(
    image: MemoryImage,
    colors: Color[],
    stops: number[] | undefined,
    mask: MemoryImage | undefined,
    maskChannel: Channel,
    position: (x: number, y: number) => number
  ): MemoryImage {
    if (colors.length === 0) {
      throw new LibError('Must not be empty');
    }
    if (stops !== undefined) {
      if (stops.length !== colors.length) {
        throw new LibError('Must have the same length as colors');
      }
      for (let i = 1; i < stops.length; ++i) {
        if (stops[i] < stops[i - 1]) {
          throw new LibError('Must be in ascending order');
        }
      }
    }
    if (image.hasPalette) {
      throw new LibError('Cannot fill a palette image with a gradient');
    }

    const last = colors.length - 1;
    const offsets =
      stops ??
      Array.from({ length: last + 1 }, (_, i) => (last === 0 ? 0 : i / last));

    const scale = image.maxChannelValue;
    const values = colors.map((c) => [
      c.rNormalized * scale,
      c.gNormalized * scale,
      c.bNormalized * scale,
      c.aNormalized * scale,
    ]);
    const round = image.formatType !== FormatType.float;

    const color = [0, 0, 0, 0];
    for (const p of image) {
      const t = position(p.x, p.y);
      let i = last;
      while (i >= 0 && offsets[i] > t) {
        --i;
      }
      if (i < 0 || i === last) {
        const v = values[Math.max(i, 0)];
        color[0] = v[0];
        color[1] = v[1];
        color[2] = v[2];
        color[3] = v[3];
      } else {
        const a = (t - offsets[i]) / (offsets[i + 1] - offsets[i]);
        for (let c = 0; c < 4; ++c) {
          color[c] = MathUtils.mix(values[i][c], values[i + 1][c], a);
        }
      }

      if (mask !== undefined) {
        const m = mask.getPixel(p.x, p.y).getChannelNormalized(maskChannel);
        color[0] = MathUtils.mix(p.r, color[0], m);
        color[1] = MathUtils.mix(p.g, color[1], m);
        color[2] = MathUtils.mix(p.b, color[2], m);
        color[3] = MathUtils.mix(p.a, color[3], m);
      }

      if (round) {
        for (let c = 0; c < 4; ++c) {
          color[c] = Math.round(color[c]);
        }
      }

      p.r = color[0];
      p.g = color[1];
      p.b = color[2];
      p.a = color[3];
    }

    return image;
  }

  /**
   * Fills the given image with the specified color, optionally using a mask.
   *
   * @param {FillOptions} opt - The options for filling the image.
   * @param {MemoryImage} opt.image - The MemoryImage to be filled.
   * @param {Color} opt.color - The color to fill the image with.
   * @param {MemoryImage} [opt.mask] - (Optional) A mask image to control the fill operation.
   * @param {Channel} [opt.maskChannel] - (Optional) The channel of the mask image to use (default is luminance).
   * @returns {MemoryImage} - The filled MemoryImage.
   */
  public static fill(opt: FillOptions): MemoryImage {
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (opt.mask === undefined) {
      opt.image.clear(opt.color);
      return opt.image;
    }

    for (const p of opt.image) {
      const maskValue = opt.mask
        .getPixel(p.x, p.y)
        .getChannelNormalized(maskChannel);
      p.r = MathUtils.mix(p.r, opt.color.r, maskValue);
      p.g = MathUtils.mix(p.g, opt.color.g, maskValue);
      p.b = MathUtils.mix(p.b, opt.color.b, maskValue);
      p.a = MathUtils.mix(p.a, opt.color.a, maskValue);
    }

    return opt.image;
  }

  /**
   * Create a mask describing the 4-connected shape containing **start** in the **image**.
   *
   * @param {MaskFloodOptions} opt - Options for the maskFlood function.
   * @param {MemoryImage} opt.image - The image in which the mask will be created.
   * @param {Point} opt.start - The starting point for the flood fill.
   * @param {number} [opt.threshold] - The color distance threshold for the flood fill.
   * @param {boolean} [opt.compareAlpha] - Whether to compare the alpha channel in the color distance calculation.
   * @param {number} [opt.fillValue] - The value to fill the mask with.
   * @returns {Uint8Array} A Uint8Array representing the mask.
   */
  public static maskFlood(opt: MaskFloodOptions): Uint8Array {
    const threshold = opt.threshold ?? 0;
    const compareAlpha = opt.compareAlpha ?? false;
    const fillValue = opt.fillValue ?? 255;
    const x = opt.start.x;
    const y = opt.start.y;

    const ret = new Uint8Array(opt.image.width * opt.image.height);
    if (!opt.image.isBoundsSafe(x, y)) {
      return ret;
    }

    const visited = new Uint8Array(opt.image.width * opt.image.height);
    const matches = Draw.matcher(opt.image, x, y, threshold, compareAlpha);

    const mark = (x: number, y: number): void => {
      ret[y * opt.image.width + x] = fillValue;
      visited[y * opt.image.width + x] = 1;
    };

    Draw.fill4(
      opt.image.width,
      opt.image.height,
      x,
      y,
      (x, y) => visited[y * opt.image.width + x] !== 0 || !matches(x, y),
      mark
    );
    return ret;
  }

  /**
   * Overlay the image **src** onto the image **dst**.
   *
   * Specifically, compositeImage will take a rectangular section from **src** with
   * dimensions **srcW** by **srcH** starting at (**srcX**, **srcY**) and place it
   * into a rectangular section of **dst** with dimensions **dstW** by **dstH** starting
   * at (**dstX**, **dstY**).
   *
   * If the source and destination coordinates and dimensions differ, the image fragment
   * will be appropriately stretched or shrunk. The coordinates refer to the upper left corner.
   * This function can also be used to copy regions within the same image (if **dst** is the same as **src**),
   * but overlapping regions may produce unpredictable results.
   *
   * If **center** is true, the **src** will be centered within **dst**.
   *
   * If **linearBlend** is true, partly transparent pixels are blended as linear
   * light, the colors taken as sRGB, which is slower but keeps thin and soft
   * edges from looking too dark.
   *
   * @param {CompositeImageOptions} opt - Options for compositing the image.
   * @param {MemoryImage} opt.dst - The destination image.
   * @param {number} [opt.dstX=0] - The x-coordinate in the destination image.
   * @param {number} [opt.dstY=0] - The y-coordinate in the destination image.
   * @param {number} [opt.srcX=0] - The x-coordinate in the source image.
   * @param {number} [opt.srcY=0] - The y-coordinate in the source image.
   * @param {number} [opt.srcW=opt.src.width] - The width of the source image area.
   * @param {number} [opt.srcH=opt.src.height] - The height of the source image area.
   * @param {number} [opt.dstW] - The width of the destination image area.
   * @param {number} [opt.dstH] - The height of the destination image area.
   * @param {BlendMode} [opt.blend=BlendMode.alpha] - The blending mode to use.
   * @param {boolean} [opt.linearBlend=false] - Whether to use linear blending.
   * @param {boolean} [opt.center=false] - Whether to center the source image in the destination.
   * @param {Channel} [opt.maskChannel=Channel.luminance] - The channel to use for the mask.
   * @param {ImageMask} [opt.mask] - The mask to apply during compositing.
   */
  public static compositeImage(opt: CompositeImageOptions): MemoryImage {
    let dst = opt.dst;
    let dstX = opt.dstX ?? 0;
    let dstY = opt.dstY ?? 0;
    const srcX = opt.srcX ?? 0;
    const srcY = opt.srcY ?? 0;
    const srcW = opt.srcW ?? opt.src.width;
    const srcH = opt.srcH ?? opt.src.height;
    const dstW =
      opt.dstW ?? (dst.width < opt.src.width ? dst.width : opt.src.width);
    const dstH =
      opt.dstH ?? (dst.height < opt.src.height ? dst.height : opt.src.height);
    const blend = opt.blend ?? BlendMode.alpha;
    const linearBlend = opt.linearBlend ?? false;
    const center = opt.center ?? false;
    const maskChannel = opt.maskChannel ?? Channel.luminance;

    if (center) {
      // if [src] is wider than [dst]
      let wdt = dst.width - opt.src.width;
      if (wdt < 0) wdt = 0;
      dstX = Math.trunc(wdt / 2);
      // if [src] is higher than [dst]
      let height = dst.height - opt.src.height;
      if (height < 0) height = 0;
      dstY = Math.trunc(height / 2);
    }

    if (blend !== BlendMode.direct && dst.hasPalette) {
      dst = withoutPalette(dst);
    }

    const dy = srcH / dstH;
    const dx = srcW / dstW;
    const yCache = Array.from(
      { length: dstH },
      (_, y) => srcY + Math.trunc(y * dy)
    );
    const xCache = Array.from(
      { length: dstW },
      (_, x) => srcX + Math.trunc(x * dx)
    );

    if (blend === BlendMode.direct) {
      Draw.imgDirectComposite(
        opt.src,
        dst,
        dstX,
        dstY,
        dstW,
        dstH,
        xCache,
        yCache,
        maskChannel,
        opt.mask
      );
    } else {
      Draw.imgComposite(
        opt.src,
        dst,
        dstX,
        dstY,
        dstW,
        dstH,
        xCache,
        yCache,
        blend,
        linearBlend,
        maskChannel,
        opt.mask
      );
    }

    return dst;
  }
}
