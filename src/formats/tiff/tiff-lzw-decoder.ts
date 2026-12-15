/** @format */

import { InputBuffer } from '../../common/input-buffer.js';

/**
 * Class representing an LZW Decoder.
 */
export class LzwDecoder {
  /**
   * Maximum LZW code value.
   */
  private static readonly _lzMaxCode = 4095;

  /**
   * Value representing no such code.
   */
  private static readonly _noSuchCode = 4098;

  /**
   * Table for AND operations based on bits to get.
   */
  private static readonly _andTable: number[] = [511, 1023, 2047, 4095];

  /**
   * Buffer for storing decoded strings.
   */
  private readonly _buffer = new Uint8Array(4096);

  /**
   * Number of bits to get for the next code.
   */
  private _bitsToGet = 9;

  /**
   * Whether codes are packed LSB-first using the pre-libtiff-5 layout.
   */
  private compat = false;

  /**
   * Pointer to the current byte in the data.
   */
  private _bytePointer = 0;

  /**
   * Data for the next code.
   */
  private _nextData = 0;

  /**
   * Number of bits available in the next data.
   */
  private _nextBits = 0;

  /**
   * Input data to be decoded.
   */
  private _data!: Uint8Array;

  /**
   * Length of the input data.
   */
  private _dataLength!: number;

  /**
   * Output buffer for the decoded data.
   */
  private _out!: Uint8Array;

  /**
   * Pointer to the current position in the output buffer.
   */
  private _outPointer!: number;

  /**
   * Table for storing decoded strings.
   */
  private _table!: Uint8Array;

  /**
   * Prefix table for the LZW algorithm.
   */
  private _prefix!: Uint32Array;

  /**
   * Current index in the table.
   */
  private _tableIndex?: number;

  /**
   * Length of the buffer.
   */
  private _bufferLength!: number;

  /**
   * Adds a new string to the string table.
   * @param {number} string - The existing string code.
   * @param {number} newString - The new string code to add.
   */
  private addString(string: number, newString: number): void {
    if (this._tableIndex! > LzwDecoder._lzMaxCode) {
      return;
    }
    this._table[this._tableIndex!] = newString;
    this._prefix[this._tableIndex!] = string;
    this._tableIndex = this._tableIndex! + 1;

    const next = this.compat ? this._tableIndex : this._tableIndex + 1;
    if (next === 512) {
      this._bitsToGet = 10;
    } else if (next === 1024) {
      this._bitsToGet = 11;
    } else if (next === 2048) {
      this._bitsToGet = 12;
    }
  }

  /**
   * Retrieves a string from the string table.
   * @param {number} code - The code of the string to retrieve.
   */
  private getString(code: number): void {
    this._bufferLength = 0;
    let c = code;
    this._buffer[this._bufferLength++] = this._table[c];
    c = this._prefix[c];
    while (c !== LzwDecoder._noSuchCode) {
      this._buffer[this._bufferLength++] = this._table[c];
      c = this._prefix[c];
    }
  }

  /**
   * Returns the next 9, 10, 11 or 12 bits.
   * @returns {number} The next code.
   */
  private getNextCode(): number {
    if (this._bytePointer >= this._dataLength) {
      return 257;
    }

    if (this.compat) {
      while (this._nextBits < this._bitsToGet) {
        if (this._bytePointer >= this._dataLength) {
          return 257;
        }
        this._nextData |= this._data[this._bytePointer++] << this._nextBits;
        this._nextBits += 8;
      }
      const code = this._nextData & LzwDecoder._andTable[this._bitsToGet - 9];
      this._nextData >>= this._bitsToGet;
      this._nextBits -= this._bitsToGet;
      return code;
    }

    while (this._nextBits < this._bitsToGet) {
      if (this._bytePointer >= this._dataLength) {
        return 257;
      }
      this._nextData =
        ((this._nextData << 8) + this._data[this._bytePointer++]) & 0xffffffff;
      this._nextBits += 8;
    }

    this._nextBits -= this._bitsToGet;
    const code =
      (this._nextData >>> this._nextBits) &
      LzwDecoder._andTable[this._bitsToGet - 9];

    return code;
  }

  /**
   * Initialize the string table.
   */
  private initializeStringTable(): void {
    this._table = new Uint8Array(LzwDecoder._lzMaxCode + 1);
    this._prefix = new Uint32Array(LzwDecoder._lzMaxCode + 1);
    this._prefix.fill(LzwDecoder._noSuchCode, 0, this._prefix.length);

    for (let i = 0; i < 256; i++) {
      this._table[i] = i;
    }

    this._bitsToGet = 9;

    this._tableIndex = 258;
  }

  /**
   * Decodes the input buffer and writes the result to the output buffer.
   * @param {InputBuffer<Uint8Array>} p - The input buffer containing the data to decode.
   * @param {Uint8Array} out - The output buffer to write the decoded data to.
   * @throws {LibError} Throws an error if the input data is invalid.
   */
  public decode(p: InputBuffer<Uint8Array>, out: Uint8Array): void {
    this._out = out;
    const outLen = out.length;
    this._outPointer = 0;
    this._data = p.buffer;
    this._dataLength = p.end;
    this._bytePointer = p.offset;

    this.compat =
      p.length >= 2 &&
      this._data[this._bytePointer] === 0 &&
      (this._data[this._bytePointer + 1] & 0x01) !== 0;

    this.initializeStringTable();

    this._nextData = 0;
    this._nextBits = 0;

    let oldCode = 0;

    let code = this.getNextCode();
    while (code !== 257 && this._outPointer < outLen) {
      if (code === 256) {
        this.initializeStringTable();
        code = this.getNextCode();
        this._bufferLength = 0;
        if (code === 257) {
          break;
        }

        this._out[this._outPointer++] = code;
        oldCode = code;
      } else {
        if (code < this._tableIndex!) {
          this.getString(code);
          for (let i = this._bufferLength - 1; i >= 0; --i) {
            this._out[this._outPointer++] = this._buffer[i];
          }
          this.addString(oldCode, this._buffer[this._bufferLength - 1]);
          oldCode = code;
        } else {
          this.getString(oldCode);
          for (let i = this._bufferLength - 1; i >= 0; --i) {
            this._out[this._outPointer++] = this._buffer[i];
          }
          this._out[this._outPointer++] = this._buffer[this._bufferLength - 1];
          this.addString(oldCode, this._buffer[this._bufferLength - 1]);

          oldCode = code;
        }
      }

      code = this.getNextCode();
    }
  }
}
