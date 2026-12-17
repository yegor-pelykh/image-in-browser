/** @format */

import { Color } from '../color/color.js';
import { Palette } from './palette.js';

/**
 * Returns the index to store in an image with palette **to** for the color
 * **c**.
 *
 * A color with no palette, or a pixel of an image that uses **to** itself,
 * gives its index unchanged: on a palette image a plain color's first
 * channel is the index. A pixel of an image with a different palette is
 * matched by color instead, since its index refers to that other palette:
 * the same index if **to** has the same color there, which is the case for a
 * copy of the palette, and otherwise the index of the nearest color in
 * **to**.
 * @param {Palette} to - The destination palette.
 * @param {Color} c - The color to match.
 * @returns {number} The palette index for **c** in **to**.
 */
export function paletteIndexFor(to: Palette, c: Color): number {
  const from = c.palette;
  if (from === undefined || from === to) {
    return c.index;
  }
  const i = Math.trunc(c.index);
  const fm = from.maxChannelValue;
  const r = from.getRed(i) / fm;
  const g = from.numChannels >= 3 ? from.getGreen(i) / fm : r;
  const b = from.numChannels >= 3 ? from.getBlue(i) / fm : r;
  const a = from.numChannels >= 4 ? from.getAlpha(i) / fm : 1.0;

  const tm = to.maxChannelValue;
  const tc = to.numChannels;
  const dist = (j: number): number => {
    const tr = to.getRed(j) / tm;
    const dr = tr - r;
    const dg = (tc >= 3 ? to.getGreen(j) / tm : tr) - g;
    const db = (tc >= 3 ? to.getBlue(j) / tm : tr) - b;
    const da = (tc >= 4 ? to.getAlpha(j) / tm : 1.0) - a;
    return dr * dr + dg * dg + db * db + da * da;
  };

  if (i < to.numColors && dist(i) === 0) {
    return i;
  }
  let best = 0;
  let bestDist = Infinity;
  for (let j = 0; j < to.numColors; ++j) {
    const d = dist(j);
    if (d < bestDist) {
      best = j;
      bestDist = d;
      if (d === 0) {
        break;
      }
    }
  }
  return best;
}
