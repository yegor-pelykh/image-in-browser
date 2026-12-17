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
 * Returns the number of components of a color mode.
 * @param {JpegColorMode} mode - The color mode.
 * @returns {number} The number of components.
 */
function numComponents(mode: JpegColorMode): number {
  switch (mode) {
    case JpegColorMode.grayscale:
      return 1;
    case JpegColorMode.grayscaleAlpha:
      return 2;
    case JpegColorMode.rgb:
    case JpegColorMode.yCbCr:
      return 3;
    case JpegColorMode.rgba:
    case JpegColorMode.cmyk:
    case JpegColorMode.adobeCmyk:
    case JpegColorMode.adobeYcck:
      return 4;
    default:
      return 0;
  }
}

/**
 * Determines the color mode of a JPEG frame from its component identifiers
 * and optional Adobe marker.
 *
 * A container such as TIFF can give the color space of the samples as
 * **declared** in **opts**, as libtiff does, which is then used instead of
 * guessing from the component identifiers. Declared `JpegColorMode.rgb`
 * samples are still converted from YCbCr if the stream says they are, with a
 * JFIF marker (**jfif**) or an Adobe transform of 1, and declared
 * `JpegColorMode.cmyk` samples with an Adobe transform of 2 are YCCK. A
 * **declared** mode with a different number of components than the frame is
 * ignored.
 *
 * Without a declared mode, a 4 component frame with no Adobe marker is only
 * supported with the 'C', 'M', 'Y', 'K' component identifiers.
 * @param {Array<number> | undefined} componentsOrder - Component identifiers in frame order.
 * @param {JpegAdobe | undefined} adobe - The Adobe marker, if present.
 * @param {Object} [opts] - The optional color mode options.
 * @param {JpegColorMode} [opts.declared] - The color space declared by the container.
 * @param {boolean} [opts.jfif] - Whether the stream has a JFIF marker.
 * @returns {JpegColorMode | undefined} The color mode, or undefined if unsupported.
 */
export function getJpegColorMode(
  componentsOrder: Array<number> | undefined,
  adobe: JpegAdobe | undefined,
  opts: { declared?: JpegColorMode; jfif?: boolean } = {}
): JpegColorMode | undefined {
  if (componentsOrder === undefined) {
    return undefined;
  }
  const declared = opts.declared;
  const jfif = opts.jfif ?? false;
  if (
    declared !== undefined &&
    numComponents(declared) === componentsOrder.length
  ) {
    switch (declared) {
      case JpegColorMode.rgb:
        return jfif || adobe?.transformCode === 1
          ? JpegColorMode.yCbCr
          : JpegColorMode.rgb;
      case JpegColorMode.cmyk:
        return adobe !== undefined && adobe.transformCode === 2
          ? JpegColorMode.adobeYcck
          : JpegColorMode.cmyk;
      default:
        return declared;
    }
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
      return undefined;
    default:
      return undefined;
  }
}
