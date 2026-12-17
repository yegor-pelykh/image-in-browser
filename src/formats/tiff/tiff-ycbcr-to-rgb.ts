/** @format */

/**
 * The YCbCr to RGB conversion of a TIFF. ReferenceBlackWhite **ref** maps the
 * stored codes to Y in [0, 255] and Cb, Cr in [-127, 127]; the **luma**
 * coefficients give the RGB weights.
 */
export class YCbCrToRgb {
  /** The luma black level. */
  public readonly yBlack: number;

  /** The Cb black level. */
  public readonly cbBlack: number;

  /** The Cr black level. */
  public readonly crBlack: number;

  /** The luma scale. */
  public readonly yScale: number;

  /** The Cb scale. */
  public readonly cbScale: number;

  /** The Cr scale. */
  public readonly crScale: number;

  /** The Cr to red weight. */
  public readonly crToR: number;

  /** The Cb to blue weight. */
  public readonly cbToB: number;

  /** The Cb to green weight. */
  public readonly cbToG: number;

  /** The Cr to green weight. */
  public readonly crToG: number;

  /**
   * Creates a YCbCr to RGB conversion from the reference levels and luma
   * coefficients.
   * @param {Array<number>} ref - The ReferenceBlackWhite values.
   * @param {Array<number>} luma - The YCbCrCoefficients values.
   */
  constructor(ref: number[], luma: number[]) {
    const yRange = ref[1] - ref[0];
    const cbRange = ref[3] - ref[2];
    const crRange = ref[5] - ref[4];
    const crToR = 2 - 2 * luma[0];
    const cbToB = 2 - 2 * luma[2];
    this.yBlack = ref[0];
    this.cbBlack = ref[2];
    this.crBlack = ref[4];
    this.yScale = 255 / (yRange !== 0 ? yRange : 1);
    this.cbScale = 127 / (cbRange !== 0 ? cbRange : 1);
    this.crScale = 127 / (crRange !== 0 ? crRange : 1);
    this.crToR = crToR;
    this.cbToB = cbToB;
    this.cbToG = (luma[2] * cbToB) / luma[1];
    this.crToG = (luma[0] * crToR) / luma[1];
  }
}
