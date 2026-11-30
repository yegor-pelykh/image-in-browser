/** @format */

import { InputBuffer } from '../../common/input-buffer.js';
import { LibError } from '../../error/lib-error.js';
import { HuffmanNode } from './huffman-node.js';
import { HuffmanParent } from './huffman-parent.js';
import { HuffmanValue } from './huffman-value.js';
import { huffmanLookupBits } from './huffman-lookup.js';
import { JpegComponent } from './jpeg-component.js';
import { JpegData } from './jpeg-data.js';
import { JpegFrame } from './jpeg-frame.js';
import { JpegMarker } from './jpeg-marker.js';

/**
 * Type definition for the decode function.
 *
 * @param {JpegComponent} component - The JPEG component to decode.
 * @param {Int16Array} coefficients - The flat list of DCT coefficients.
 * @param {number} offset - The offset of the block's coefficients.
 */
export type DecodeFunction = (
  component: JpegComponent,
  coefficients: Int16Array,
  offset: number
) => void;

/**
 * Class representing a JPEG scan.
 */
export class JpegScan {
  private _input: InputBuffer<Uint8Array>;

  /**
   * Gets the input buffer.
   * @returns {InputBuffer<Uint8Array>} The input buffer.
   */
  public get input(): InputBuffer<Uint8Array> {
    return this._input;
  }

  private _frame: JpegFrame;

  /**
   * Gets the JPEG frame.
   * @returns {JpegFrame} The JPEG frame.
   */
  public get frame(): JpegFrame {
    return this._frame;
  }

  private _precision: number;

  /**
   * Gets the precision.
   * @returns {number} The precision.
   */
  public get precision(): number {
    return this._precision;
  }

  private _samplesPerLine: number;

  /**
   * Gets the samples per line.
   * @returns {number} The samples per line.
   */
  public get samplesPerLine(): number {
    return this._samplesPerLine;
  }

  private _scanLines: number;

  /**
   * Gets the scan lines.
   * @returns {number} The scan lines.
   */
  public get scanLines(): number {
    return this._scanLines;
  }

  private _mcusPerLine: number;

  /**
   * Gets the MCUs per line.
   * @returns {number} The MCUs per line.
   */
  public get mcusPerLine(): number {
    return this._mcusPerLine;
  }

  private _progressive: boolean;

  /**
   * Gets whether the scan is progressive.
   * @returns {boolean} True if the scan is progressive, false otherwise.
   */
  public get progressive(): boolean {
    return this._progressive;
  }

  private _maxH: number;

  /**
   * Gets the maximum horizontal samples.
   * @returns {number} The maximum horizontal samples.
   */
  public get maxH(): number {
    return this._maxH;
  }

  private _maxV: number;

  /**
   * Gets the maximum vertical samples.
   * @returns {number} The maximum vertical samples.
   */
  public get maxV(): number {
    return this._maxV;
  }

  private _components: Array<JpegComponent>;

  /**
   * Gets the components.
   * @returns {Array<JpegComponent>} The components.
   */
  public get components(): Array<JpegComponent> {
    return this._components;
  }

  private _resetInterval?: number;

  /**
   * Gets the reset interval.
   * @returns {number | undefined} The reset interval.
   */
  public get resetInterval(): number | undefined {
    return this._resetInterval;
  }

  private _spectralStart: number;

  /**
   * Gets the spectral start.
   * @returns {number} The spectral start.
   */
  public get spectralStart(): number {
    return this._spectralStart;
  }

  private _spectralEnd: number;

  /**
   * Gets the spectral end.
   * @returns {number} The spectral end.
   */
  public get spectralEnd(): number {
    return this._spectralEnd;
  }

  private _successivePrev: number;

  /**
   * Gets the successive previous value.
   * @returns {number} The successive previous value.
   */
  public get successivePrev(): number {
    return this._successivePrev;
  }

  private _successive: number;

  /**
   * Gets the successive value.
   * @returns {number} The successive value.
   */
  public get successive(): number {
    return this._successive;
  }

  private _bitsData = 0;

  /**
   * Gets the bits data.
   * @returns {number} The bits data.
   */
  public get bitsData(): number {
    return this._bitsData;
  }

  private _bitsCount = 0;

  /**
   * Gets the bits count.
   * @returns {number} The bits count.
   */
  public get bitsCount(): number {
    return this._bitsCount;
  }

  /**
   * Set when a marker or the end of the input is reached while filling bits.
   * Markers are not consumed. The next bits of the entropy-coded data are the
   * low {@link bitsCount} bits of {@link bitsData}, most significant first.
   */
  private _atMarker = false;

  /**
   * Called when each row of MCUs (or of blocks, for a scan of one component)
   * has been decoded, for decoding a band at a time.
   */
  private _onRow?: (row: number) => void;

  /**
   * Gets the callback called when each row of MCUs has been decoded.
   */
  public get onRow(): ((row: number) => void) | undefined {
    return this._onRow;
  }

  /**
   * Sets the callback called when each row of MCUs has been decoded.
   */
  public set onRow(v: ((row: number) => void) | undefined) {
    this._onRow = v;
  }

  /**
   * The number of rows that have been reported to {@link onRow}.
   */
  private _rowsDone = 0;

  /**
   * A scratch block for decoding a component that only keeps DC coefficients.
   */
  private readonly _scratchBlock = new Int16Array(64);

  private _eobrun = 0;

  /**
   * Gets the EOB run.
   * @returns {number} The EOB run.
   */
  public get eobrun(): number {
    return this._eobrun;
  }

  private _successiveACState = 0;

  /**
   * Gets the successive AC state.
   * @returns {number} The successive AC state.
   */
  public get successiveACState(): number {
    return this._successiveACState;
  }

  private _successiveACNextValue = 0;

  /**
   * Gets the successive AC next value.
   * @returns {number} The successive AC next value.
   */
  public get successiveACNextValue(): number {
    return this._successiveACNextValue;
  }

  /**
   * Initializes a new instance of the JpegScan class.
   * @param {InputBuffer<Uint8Array>} input - The input buffer.
   * @param {JpegFrame} frame - The JPEG frame.
   * @param {Array<JpegComponent>} components - The components.
   * @param {number} spectralStart - The spectral start.
   * @param {number} spectralEnd - The spectral end.
   * @param {number} successivePrev - The successive previous value.
   * @param {number} successive - The successive value.
   * @param {number} [resetInterval] - The reset interval.
   */
  constructor(
    input: InputBuffer<Uint8Array>,
    frame: JpegFrame,
    components: Array<JpegComponent>,
    spectralStart: number,
    spectralEnd: number,
    successivePrev: number,
    successive: number,
    resetInterval?: number
  ) {
    this._input = input;
    this._frame = frame;
    this._precision = frame.precision;
    this._samplesPerLine = frame.samplesPerLine;
    this._scanLines = frame.scanLines;
    this._mcusPerLine = frame.mcusPerLine;
    this._progressive = frame.progressive;
    this._maxH = frame.maxHSamples;
    this._maxV = frame.maxVSamples;
    this._components = components;
    this._resetInterval = resetInterval;
    this._spectralStart = spectralStart;
    this._spectralEnd = spectralEnd;
    this._successivePrev = successivePrev;
    this._successive = successive;
  }

  /**
   * Reads bytes into {@link bitsData} until it holds more than 24 bits, or a
   * marker or the end of the input is reached. At most 32 bits are held, so
   * this is safe with 32-bit bitwise operations.
   */
  private fillBits(): void {
    while (this._bitsCount <= 24 && !this._atMarker) {
      if (this._input.isEOS) {
        this._atMarker = true;
        break;
      }
      const b = this._input.get(0);
      if (b === 0xff) {
        if (this._input.length < 2 || this._input.get(1) !== 0) {
          this._atMarker = true;
          break;
        }
        this._input.offset += 2;
      } else {
        this._input.offset++;
      }
      this._bitsData = ((this._bitsData << 8) | b) & 0xffffffff;
      this._bitsCount += 8;
    }
  }

  /**
   * Reads a single bit from the input buffer.
   * @returns {number | undefined} The bit read or undefined if end of stream.
   */
  private readBit(): number | undefined {
    if (this._bitsCount === 0) {
      this.fillBits();
      if (this._bitsCount === 0) {
        return undefined;
      }
    }
    this._bitsCount--;
    return (this._bitsData >>> this._bitsCount) & 1;
  }

  /**
   * Decodes a Huffman encoded value.
   * @param {Array<HuffmanNode | undefined>} tree - The Huffman tree.
   * @param {Uint16Array} lookup - The lookahead table for the tree.
   * @returns {number | undefined} The decoded value or undefined if end of stream.
   */
  private decodeHuffman(
    tree: Array<HuffmanNode | undefined>,
    lookup: Uint16Array
  ): number | undefined {
    if (this._bitsCount < huffmanLookupBits) {
      this.fillBits();
    }
    if (this._bitsCount >= huffmanLookupBits) {
      const entry =
        lookup[
          (this._bitsData >>> (this._bitsCount - huffmanLookupBits)) &
            ((1 << huffmanLookupBits) - 1)
        ];
      if (entry !== 0) {
        this._bitsCount -= entry >> 8;
        return entry & 0xff;
      }
    }
    let children = tree;
    while (true) {
      const bit = this.readBit();
      if (bit === undefined) {
        return undefined;
      }
      const node = children[bit];
      if (node instanceof HuffmanValue) {
        return node.value;
      }
      if (!(node instanceof HuffmanParent)) {
        return undefined;
      }
      children = node.children;
    }
  }

  /**
   * Receives a specified number of bits from the input buffer.
   * @param {number} length - The number of bits to receive.
   * @returns {number | undefined} The received bits or undefined if end of stream.
   */
  private receive(length: number): number | undefined {
    if (this._bitsCount < length) {
      this.fillBits();
      if (this._bitsCount < length) {
        this._bitsCount = 0;
        return undefined;
      }
    }
    this._bitsCount -= length;
    return (this._bitsData >>> this._bitsCount) & ((1 << length) - 1);
  }

  /**
   * Receives and extends a specified number of bits from the input buffer.
   * @param {number | undefined} length - The number of bits to receive and extend.
   * @returns {number} The received and extended bits.
   */
  private receiveAndExtend(length: number | undefined): number {
    if (length === undefined) {
      return 0;
    }
    if (length === 1) {
      return this.readBit() === 1 ? 1 : -1;
    }
    const n = this.receive(length);
    if (n === undefined) {
      return 0;
    }
    if (n >= 1 << (length - 1)) {
      return n;
    }
    return n + (-1 << length) + 1;
  }

  /**
   * Decodes a baseline JPEG component.
   * @param {JpegComponent} component - The JPEG component.
   * @param {Int16Array} zz - The DCT coefficients.
   * @param {number} o - The offset of the block's coefficients.
   */
  private decodeBaseline(
    component: JpegComponent,
    zz: Int16Array,
    o: number
  ): void {
    const t = this.decodeHuffman(
      component.huffmanTableDC,
      component.huffmanLookupDC
    );
    const diff = t === 0 ? 0 : this.receiveAndExtend(t);
    component.pred += diff;
    zz[o] = component.pred;

    let k = 1;
    while (k < 64) {
      const rs = this.decodeHuffman(
        component.huffmanTableAC,
        component.huffmanLookupAC
      );
      if (rs === undefined) {
        break;
      }
      let s = rs & 15;
      const r = rs >>> 4;
      if (s === 0) {
        if (r < 15) {
          break;
        }
        k += 16;
        continue;
      }

      k += r;

      s = this.receiveAndExtend(s);

      const z = JpegData.dctZigZag[k];
      zz[o + z] = s;
      k++;
    }
  }

  /**
   * Decodes the first DC coefficient of a progressive JPEG component.
   * @param {JpegComponent} component - The JPEG component.
   * @param {Int16Array} zz - The DCT coefficients.
   * @param {number} o - The offset of the block's coefficients.
   */
  private decodeDCFirst(
    component: JpegComponent,
    zz: Int16Array,
    o: number
  ): void {
    const t = this.decodeHuffman(
      component.huffmanTableDC,
      component.huffmanLookupDC
    );
    const diff = t === 0 ? 0 : this.receiveAndExtend(t) << this._successive;
    component.pred += diff;
    zz[o] = component.pred;
  }

  /**
   * Decodes the successive DC coefficients of a progressive JPEG component.
   * @param {JpegComponent} _ - The JPEG component (unused).
   * @param {Int16Array} zz - The DCT coefficients.
   * @param {number} o - The offset of the block's coefficients.
   */
  private decodeDCSuccessive(
    _: JpegComponent,
    zz: Int16Array,
    o: number
  ): void {
    zz[o] |= this.readBit()! << this._successive;
  }

  /**
   * Decodes the first AC coefficients of a progressive JPEG component.
   * @param {JpegComponent} component - The JPEG component.
   * @param {Int16Array} zz - The DCT coefficients.
   * @param {number} o - The offset of the block's coefficients.
   */
  private decodeACFirst(
    component: JpegComponent,
    zz: Int16Array,
    o: number
  ): void {
    if (this._eobrun > 0) {
      this._eobrun--;
      return;
    }
    let k = this._spectralStart;
    const e = this._spectralEnd;
    while (k <= e) {
      const rs = this.decodeHuffman(
        component.huffmanTableAC,
        component.huffmanLookupAC
      )!;
      const s = rs & 15;
      const r = rs >>> 4;
      if (s === 0) {
        if (r < 15) {
          this._eobrun = this.receive(r)! + (1 << r) - 1;
          break;
        }
        k += 16;
        continue;
      }
      k += r;
      const z = JpegData.dctZigZag[k];
      zz[o + z] = this.receiveAndExtend(s) * (1 << this._successive);
      k++;
    }
  }

  /**
   * Reads the correction bit of a nonzero AC coefficient and, when it is set,
   * adds it to the magnitude, away from zero, so a negative coefficient
   * becomes more negative (ITU T.81 G.1.2.3, libjpeg's decode_mcu_AC_refine).
   * @param {Int16Array} zz - The DCT coefficients.
   * @param {number} z - The coefficient index.
   */
  private refineAC(zz: Int16Array, z: number): void {
    const p1 = 1 << this._successive;
    if (this.readBit()! !== 0 && (zz[z] & p1) === 0) {
      zz[z] += zz[z] >= 0 ? p1 : -p1;
    }
  }

  /**
   * Decodes the successive AC coefficients of a progressive JPEG component.
   * @param {JpegComponent} component - The JPEG component.
   * @param {Int16Array} zz - The DCT coefficients.
   * @param {number} o - The offset of the block's coefficients.
   * @throws {LibError} If there is an invalid progressive encoding.
   */
  private decodeACSuccessive(
    component: JpegComponent,
    zz: Int16Array,
    o: number
  ): void {
    let k = this._spectralStart;
    const e = this._spectralEnd;
    let s = 0;
    let r = 0;
    while (k <= e) {
      const z = o + JpegData.dctZigZag[k];
      switch (this._successiveACState) {
        case 0: {
          // Initial state
          const rs = this.decodeHuffman(
            component.huffmanTableAC,
            component.huffmanLookupAC
          );
          if (rs === undefined) {
            throw new LibError('Invalid progressive encoding');
          }
          s = rs & 15;
          r = rs >>> 4;
          if (s === 0) {
            if (r < 15) {
              this._eobrun = this.receive(r)! + (1 << r);
              this._successiveACState = 4;
            } else {
              r = 16;
              this._successiveACState = 1;
            }
          } else {
            if (s !== 1) {
              throw new LibError('invalid ACn encoding');
            }
            this._successiveACNextValue = this.receiveAndExtend(s);
            this._successiveACState = r !== 0 ? 2 : 3;
          }
          continue;
        }
        case 1:
        case 2: {
          // Skipping r zero items
          if (zz[z] !== 0) {
            this.refineAC(zz, z);
          } else {
            r--;
            if (r === 0) {
              this._successiveACState = this._successiveACState === 2 ? 3 : 0;
            }
          }
          break;
        }
        case 3: {
          // Set value for a zero item
          if (zz[z] !== 0) {
            this.refineAC(zz, z);
          } else {
            zz[z] = this._successiveACNextValue << this._successive;
            this._successiveACState = 0;
          }
          break;
        }
        case 4: {
          // Eob
          if (zz[z] !== 0) {
            this.refineAC(zz, z);
          }
          break;
        }
      }
      k++;
    }
    if (this._successiveACState === 4) {
      this._eobrun--;
      if (this._eobrun === 0) {
        this._successiveACState = 0;
      }
    }
  }

  /**
   * Decodes a MCU (Minimum Coded Unit) of a JPEG component.
   * @param {JpegComponent} component - The JPEG component.
   * @param {DecodeFunction} decodeFn - The decode function.
   * @param {number} mcu - The MCU index.
   * @param {number} row - The row index.
   * @param {number} col - The column index.
   */
  private decodeMcu(
    component: JpegComponent,
    decodeFn: DecodeFunction,
    mcu: number,
    row: number,
    col: number
  ): void {
    const mcuRow = Math.floor(mcu / this._mcusPerLine);
    const mcuCol = mcu % this._mcusPerLine;
    const blockRow = mcuRow * component.vSamples + row;
    const blockCol = mcuCol * component.hSamples + col;
    if (
      blockRow >= component.blocksPerColumnForMcu ||
      blockCol >= component.blocksPerLineForMcu
    ) {
      return;
    }
    this.decodeInto(
      component,
      decodeFn,
      JpegScan.bandRow(component, blockRow) * component.blocksPerLineForMcu +
        blockCol
    );
  }

  /**
   * Decodes a block of a JPEG component.
   * @param {JpegComponent} component - The JPEG component.
   * @param {DecodeFunction} decodeFn - The decode function.
   * @param {number} mcu - The MCU index.
   */
  private decodeBlock(
    component: JpegComponent,
    decodeFn: DecodeFunction,
    mcu: number
  ): void {
    const blockRow = Math.floor(mcu / component.blocksPerLine);
    const blockCol = mcu % component.blocksPerLine;
    this.decodeInto(
      component,
      decodeFn,
      JpegScan.bandRow(component, blockRow) * component.blocksPerLineForMcu +
        blockCol
    );
  }

  /**
   * The row of {@link JpegComponent.coefficients} holding block row
   * {@link blockRow}.
   * @param {JpegComponent} component - The component.
   * @param {number} blockRow - The block row.
   * @returns {number} The coefficient row.
   */
  private static bandRow(component: JpegComponent, blockRow: number): number {
    return component.bandBlockRows > 0
      ? blockRow % component.bandBlockRows
      : blockRow;
  }

  /**
   * Decodes the coefficients of a block. When the component only keeps DC
   * coefficients, the block is decoded in a scratch block, and only its DC
   * coefficient is kept; the scratch block's AC coefficients are left over
   * from other blocks, but are never used.
   * @param {JpegComponent} component - The component.
   * @param {DecodeFunction} decodeFn - The decode function.
   * @param {number} block - The index of the block.
   */
  private decodeInto(
    component: JpegComponent,
    decodeFn: DecodeFunction,
    block: number
  ): void {
    const coefficients = component.coefficients;
    if (!component.dcOnly) {
      decodeFn.call(this, component, coefficients, block << 6);
      return;
    }
    const scratch = this._scratchBlock;
    scratch[0] = coefficients[block];
    decodeFn.call(this, component, scratch, 0);
    coefficients[block] = scratch[0];
  }

  /**
   * Decodes the JPEG scan.
   */
  public decode(): void {
    const componentsLength = this._components.length;
    let component: JpegComponent | undefined = undefined;
    let decodeFn: DecodeFunction | undefined = undefined;
    if (this._progressive) {
      if (this._spectralStart === 0) {
        decodeFn =
          this._successivePrev === 0
            ? this.decodeDCFirst.bind(this)
            : this.decodeDCSuccessive.bind(this);
      } else {
        decodeFn =
          this._successivePrev === 0
            ? this.decodeACFirst.bind(this)
            : this.decodeACSuccessive.bind(this);
      }
    } else {
      decodeFn = this.decodeBaseline.bind(this);
    }

    let mcu = 0;

    let mcuExpected: number | undefined = undefined;
    if (componentsLength === 1) {
      mcuExpected =
        this._components[0].blocksPerLine * this._components[0].blocksPerColumn;
    } else {
      mcuExpected = this._mcusPerLine * this._frame.mcusPerColumn;
    }

    if (this._resetInterval === undefined || this._resetInterval === 0) {
      this._resetInterval = mcuExpected;
    }

    let h: number | undefined = undefined;
    let v: number | undefined = undefined;
    while (mcu < mcuExpected) {
      // Reset interval stuff
      for (let i = 0; i < componentsLength; i++) {
        this._components[i].pred = 0;
      }
      this._eobrun = 0;

      if (componentsLength === 1) {
        component = this._components[0];
        for (let n = 0; n < this._resetInterval; n++) {
          this.decodeBlock(component, decodeFn, mcu);
          mcu++;
          if (
            this._onRow !== undefined &&
            mcu % component.blocksPerLine === 0
          ) {
            this.rowDone(Math.trunc(mcu / component.blocksPerLine));
          }
        }
      } else {
        for (let n = 0; n < this._resetInterval; n++) {
          for (let i = 0; i < componentsLength; i++) {
            component = this.components[i];
            h = component.hSamples;
            v = component.vSamples;
            for (let j = 0; j < v; j++) {
              for (let k = 0; k < h; k++) {
                this.decodeMcu(component, decodeFn, mcu, j, k);
              }
            }
          }
          mcu++;
          if (this._onRow !== undefined && mcu % this._mcusPerLine === 0) {
            this.rowDone(Math.trunc(mcu / this._mcusPerLine));
          }
        }
      }

      if (mcu >= mcuExpected) break;

      // Find marker
      this._bitsData = 0;
      this._bitsCount = 0;
      this._atMarker = false;
      const m1 = this._input.get(0);
      const m2 = this._input.get(1);
      if (m1 === 0xff) {
        const rst0: number = JpegMarker.rst0;
        const rst7: number = JpegMarker.rst7;
        if (m2 >= rst0 && m2 <= rst7) {
          this._input.skip(2);
        } else {
          break;
        }
      }
    }

    // Finish the rows, also when the data ended early: blocks that weren't
    // decoded keep zero coefficients, as they do when decoding fully.
    if (this._onRow !== undefined) {
      this.rowDone(
        componentsLength === 1
          ? this._components[0].blocksPerColumn
          : this._frame.mcusPerColumn
      );
    }
  }

  /**
   * Reports the rows before {@link rows} that haven't been reported yet.
   * @param {number} rows - The number of rows.
   */
  private rowDone(rows: number): void {
    while (this._rowsDone < rows) {
      this._onRow!(this._rowsDone++);
    }
  }
}
