/** @format */

import { describe, expect, test } from 'vitest';
import { convertFormatValue, Format, FormatMaxValue } from '../../src';

const intFormats = [
  Format.uint1,
  Format.uint2,
  Format.uint4,
  Format.uint8,
  Format.uint16,
  Format.uint32,
  Format.int8,
  Format.int16,
  Format.int32,
];

const floatFormats = [Format.float16, Format.float32, Format.float64];

/**
 * Returns whether **format** is a signed integer format.
 * @param {Format} format - The format to check.
 * @returns {boolean} True if the format is signed.
 */
function isSigned(format: Format): boolean {
  return (
    format === Format.int8 || format === Format.int16 || format === Format.int32
  );
}

/**
 * Returns the minimum value of **format**.
 * @param {Format} format - The format.
 * @returns {number} The minimum value.
 */
function minValue(format: Format): number {
  return isSigned(format) ? -FormatMaxValue.get(format)! - 1 : 0;
}

/**
 * Returns sample values including 0, the extremes, and values around the
 * middle and ends of the range.
 * @param {Format} format - The format to get samples for.
 * @returns {number[]} The sorted sample values.
 */
function samples(format: Format): number[] {
  const max = FormatMaxValue.get(format)!;
  const min = minValue(format);
  const values = new Set<number>([
    min,
    min + 1,
    Math.floor(min / 2),
    -1,
    0,
    1,
    Math.trunc(max / 3),
    Math.floor(max / 2),
    Math.floor(max / 2) + 1,
    max - 1,
    max,
  ]);
  return [...values].filter((v) => v >= min && v <= max).sort((a, b) => a - b);
}

/**
 * Format conversion tests.
 */
describe('convertFormatValue', () => {
  for (const from of intFormats) {
    for (const to of [...intFormats, ...floatFormats]) {
      if (from === to) {
        continue;
      }
      test(`${Format[from]} to ${Format[to]}`, () => {
        const isFloat = floatFormats.includes(to);
        const toMax = isFloat ? 1 : FormatMaxValue.get(to)!;
        const toMin = isFloat ? -1 : minValue(to);

        expect(convertFormatValue(0, from, to)).toBe(0);
        expect(convertFormatValue(FormatMaxValue.get(from)!, from, to)).toBe(
          toMax
        );
        if (isSigned(from)) {
          expect(convertFormatValue(minValue(from), from, to)).toBe(
            isSigned(to) || isFloat ? toMin : 0
          );
        }

        let previous: number | undefined = undefined;
        for (const v of samples(from)) {
          const r = convertFormatValue(v, from, to);
          expect(r, `${v}`).toBeGreaterThanOrEqual(toMin);
          expect(r, `${v}`).toBeLessThanOrEqual(toMax);
          if (previous !== undefined) {
            expect(r, `${v}`).toBeGreaterThanOrEqual(previous);
          }
          previous = r;
        }
      });
    }

    test(`${Format[from]} round trips through float`, () => {
      for (const v of samples(from)) {
        const f = convertFormatValue(v, from, Format.float32);
        expect(convertFormatValue(f, Format.float32, from), `${v}`).toBe(v);
      }
    });
  }

  for (const to of intFormats) {
    test(`float to ${Format[to]}`, () => {
      expect(convertFormatValue(0.0, Format.float32, to)).toBe(0);
      expect(convertFormatValue(1.0, Format.float32, to)).toBe(
        FormatMaxValue.get(to)!
      );
      expect(convertFormatValue(-1.0, Format.float32, to)).toBe(minValue(to));
    });
  }
});
