/** @format */

import type { JpegAdobe } from './jpeg-adobe.js';

/**
 * Color mode of the components in a JPEG frame.
 */
export enum JpegColorMode {
  /** Single grayscale component. */
  grayscale,
  /** Grayscale and alpha components. */
  grayscaleAlpha,
  /** RGB components stored directly. */
  rgb,
  /** YCbCr components converted to RGB. */
  yCbCr,
  /** RGBA components stored directly. */
  rgba,
  /** CMYK components stored directly without an Adobe marker. */
  cmyk,
  /** Adobe CMYK components with transform code 0. */
  adobeCmyk,
  /** Adobe YCCK components with a non-zero transform code. */
  adobeYcck,
}

/**
 * Checks for the 'R', 'G', 'B' component identifiers.
 * @param {Array<number>} order - Component identifiers in frame order.
 * @returns {boolean} True for RGB components.
 */
function isRgbComponents(order: Array<number>): boolean {
  return (
    order.length === 3 &&
    order[0] === 0x52 &&
    order[1] === 0x47 &&
    order[2] === 0x42
  );
}

/**
 * Checks for the 'C', 'M', 'Y', 'K' component identifiers.
 * @param {Array<number>} order - Component identifiers in frame order.
 * @returns {boolean} True for CMYK components.
 */
function isCmykComponents(order: Array<number>): boolean {
  return (
    order.length === 4 &&
    order[0] === 0x43 &&
    order[1] === 0x4d &&
    order[2] === 0x59 &&
    order[3] === 0x4b
  );
}

/**
 * Checks for the 0, 1, 2, 3 component identifiers.
 * @param {Array<number>} order - Component identifiers in frame order.
 * @returns {boolean} True for RGBA components.
 */
function isRgbaComponents(order: Array<number>): boolean {
  return (
    order.length === 4 &&
    order[0] === 0 &&
    order[1] === 1 &&
    order[2] === 2 &&
    order[3] === 3
  );
}

/**
 * Determines the color mode of a JPEG frame from its component identifiers and
 * optional Adobe marker.
 * @param {Array<number> | undefined} componentsOrder - Component identifiers in frame order.
 * @param {JpegAdobe | undefined} adobe - The Adobe marker, if present.
 * @returns {JpegColorMode | undefined} The color mode, or undefined if unsupported.
 */
export function getJpegColorMode(
  componentsOrder: Array<number> | undefined,
  adobe: JpegAdobe | undefined
): JpegColorMode | undefined {
  if (componentsOrder === undefined) {
    return undefined;
  }
  switch (componentsOrder.length) {
    case 1:
      return JpegColorMode.grayscale;
    case 2:
      return JpegColorMode.grayscaleAlpha;
    case 3:
      if (adobe !== undefined) {
        return adobe.transformCode === 1
          ? JpegColorMode.yCbCr
          : JpegColorMode.rgb;
      }
      return isRgbComponents(componentsOrder)
        ? JpegColorMode.rgb
        : JpegColorMode.yCbCr;
    case 4:
      if (adobe !== undefined) {
        return adobe.transformCode !== 0
          ? JpegColorMode.adobeYcck
          : JpegColorMode.adobeCmyk;
      }
      if (isCmykComponents(componentsOrder)) {
        return JpegColorMode.cmyk;
      }
      if (isRgbaComponents(componentsOrder)) {
        return JpegColorMode.rgba;
      }
      return undefined;
    default:
      return undefined;
  }
}
