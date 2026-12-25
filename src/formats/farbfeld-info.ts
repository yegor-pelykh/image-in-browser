/** @format */

import { Color } from '../color/color.js';
import { DecodeInfo } from './decode-info.js';

/**
 * Information about a farbfeld image.
 */
export class FarbfeldInfo implements DecodeInfo {
  /** The width of the image canvas. */
  public width: number;

  /** The height of the image canvas. */
  public height: number;

  /** Gets the suggested background color of the canvas. */
  public get backgroundColor(): Color | undefined {
    return undefined;
  }

  /** Gets the number of frames that can be decoded. */
  public get numFrames(): number {
    return 1;
  }

  /**
   * Creates an instance of FarbfeldInfo.
   * @param {number} width - The width of the image.
   * @param {number} height - The height of the image.
   */
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
}
