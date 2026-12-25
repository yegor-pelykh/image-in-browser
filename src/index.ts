/** @format */

import { CompressionLevel, TypedArray } from './common/typings.js';
import { BmpDecoder } from './formats/bmp-decoder.js';
import { BmpEncoder } from './formats/bmp-encoder.js';
import { Encoder } from './formats/encoder.js';
import { Decoder } from './formats/decoder.js';
import { FarbfeldDecoder } from './formats/farbfeld-decoder.js';
import { FarbfeldEncoder } from './formats/farbfeld-encoder.js';
import { GifDecoder } from './formats/gif-decoder.js';
import { GifEncoder } from './formats/gif-encoder.js';
import { IcoDecoder } from './formats/ico-decoder.js';
import { IcoEncoder } from './formats/ico-encoder.js';
import { CurEncoder } from './formats/cur-encoder.js';
import { JpegDecoder } from './formats/jpeg-decoder.js';
import { JpegChroma, JpegEncoder } from './formats/jpeg-encoder.js';
import { PngDecoder } from './formats/png-decoder.js';
import { PngEncoder } from './formats/png-encoder.js';
import { TgaDecoder } from './formats/tga-decoder.js';
import { TgaEncoder } from './formats/tga-encoder.js';
import { TiffDecoder } from './formats/tiff-decoder.js';
import { TiffEncoder } from './formats/tiff-encoder.js';
import { MemoryImage } from './image/image.js';
import { PngFilterType } from './formats/png/png-filter-type.js';
import { DitherKernel } from './filter/dither-kernel.js';
import { ExifData } from './exif/exif-data.js';
import { JpegUtils } from './formats/jpeg/jpeg-utils.js';
import { WebPDecoder } from './formats/webp-decoder.js';
import { PnmDecoder } from './formats/pnm-decoder.js';
import { ImageFormat } from './formats/image-format.js';
import { PsdDecoder } from './formats/psd-decoder.js';
import { PvrEncoder } from './formats/pvr-encoder.js';
import { PvrDecoder } from './formats/pvr-decoder.js';
import { WebPEncoder } from './formats/webp-encoder.js';
import { PngCicpData } from './formats/png/png-cicp-data.js';

// Export types from 'color' directory
export { ChannelOrder, ChannelOrderLength } from './color/channel-order.js';
export { Channel } from './color/channel.js';
export { ColorFloat16 } from './color/color-float16.js';
export { ColorFloat32 } from './color/color-float32.js';
export { ColorFloat64 } from './color/color-float64.js';
export { ColorInt8 } from './color/color-int8.js';
export { ColorInt16 } from './color/color-int16.js';
export { ColorInt32 } from './color/color-int32.js';
export { ColorRgb8 } from './color/color-rgb8.js';
export { ColorRgba8 } from './color/color-rgba8.js';
export { ColorUint1 } from './color/color-uint1.js';
export { ColorUint2 } from './color/color-uint2.js';
export { ColorUint4 } from './color/color-uint4.js';
export { ColorUint8 } from './color/color-uint8.js';
export { ColorUint16 } from './color/color-uint16.js';
export { ColorUint32 } from './color/color-uint32.js';
export { Color, ColorConvertOptions } from './color/color.js';
export {
  Format,
  FormatType,
  FormatMaxValue,
  FormatSize,
  FormatToFormatType,
  getRowStride,
  convertFormatValue,
} from './color/format.js';
export { ColorUtils, ConvertColorOptions } from './color/color-utils.js';

// Export types from 'common' directory
export { ArrayUtils } from './common/array-utils.js';
export { BitUtils } from './common/bit-utils.js';
export { Crc32, Crc32Options } from './common/crc32.js';
export { Float16 } from './common/float16.js';
export { inflate } from './common/inflate.js';
export { InputBuffer, InputBufferInitOptions } from './common/input-buffer.js';
export { Interpolation } from './common/interpolation.js';
export { Line } from './common/line.js';
export { MapUtils } from './common/map-utils.js';
export { MathUtils } from './common/math-utils.js';
export {
  OutputBuffer,
  OutputBufferInitOptions,
} from './common/output-buffer.js';
export { Point } from './common/point.js';
export { RandomUtils } from './common/random-utils.js';
export { Rational } from './common/rational.js';
export { Rectangle } from './common/rectangle.js';
export { StringUtils } from './common/string-utils.js';
export {
  BufferEncoding,
  CompressionLevel,
  TypedArray,
} from './common/typings.js';
export {
  deflate as deflateZlib,
  inflate as inflateZlib,
} from './packer/packer.js';

// Export types from 'draw' directory
export { BlendMode } from './draw/blend-mode.js';
export { CircleQuadrant } from './draw/circle-quadrant.js';
export {
  Draw,
  CompositeImageOptions,
  DrawCircleOptions,
  DrawLineOptions,
  DrawPixelOptions,
  DrawPolygonOptions,
  DrawRectOptions,
  FillCircleOptions,
  FillFloodOptions,
  FillLinearGradientOptions,
  FillOptions,
  FillPolygonOptions,
  FillRadialGradientOptions,
  FillRectOptions,
  MaskFloodOptions,
} from './draw/draw.js';

// Export types from 'error' directory
export { LibError } from './error/lib-error.js';

// Export types from 'exif' directory
export { IfdAsciiValue } from './exif/ifd-value/ifd-ascii-value.js';
export { IfdByteValue } from './exif/ifd-value/ifd-byte-value.js';
export { IfdDoubleValue } from './exif/ifd-value/ifd-double-value.js';
export { IfdIfdValue } from './exif/ifd-value/ifd-ifd-value.js';
export { IfdLongValue } from './exif/ifd-value/ifd-long-value.js';
export { IfdRationalValue } from './exif/ifd-value/ifd-rational-value.js';
export { IfdSByteValue } from './exif/ifd-value/ifd-sbyte-value.js';
export { IfdShortValue } from './exif/ifd-value/ifd-short-value.js';
export { IfdSingleValue } from './exif/ifd-value/ifd-single-value.js';
export { IfdSLongValue } from './exif/ifd-value/ifd-slong-value.js';
export { IfdSRationalValue } from './exif/ifd-value/ifd-srational-value.js';
export { IfdSShortValue } from './exif/ifd-value/ifd-sshort-value.js';
export { IfdUndefinedValue } from './exif/ifd-value/ifd-undefined-value.js';
export { IfdValue } from './exif/ifd-value/ifd-value.js';
export { ExifData } from './exif/exif-data.js';
export { ExifEntry } from './exif/exif-entry.js';
export {
  ExifTag,
  ExifTagInitOptions,
  ExifGpsTags,
  ExifImageTags,
  ExifInteropTags,
  ExifTagNameToID,
} from './exif/exif-tag.js';
export { IfdContainer } from './exif/ifd-container.js';
export { IfdDirectory } from './exif/ifd-directory.js';
export {
  IfdValueType,
  IfdValueTypeSize,
  getIfdValueTypeSize,
  getIfdValueTypeString,
} from './exif/ifd-value-type.js';

// Export types from 'filter' directory
export { ContrastMode } from './filter/contrast-mode.js';
export {
  DitherKernel,
  bayerMatrices,
  errorDiffusionKernels,
} from './filter/dither-kernel.js';
export { DitherScanOrder } from './filter/dither-scan-order.js';
export {
  Filter,
  AdjustColorOptions,
  BarrelDistortionOptions,
  BillboardOptions,
  BleachBypassOptions,
  BulgeDistortionOptions,
  BumpToNormalOptions,
  ChromaticAberrationOptions,
  ColorHalftone,
  ColorOffsetOptions,
  ContrastOptions,
  ConvolutionOptions,
  CopyImageChannelsOptions,
  DitherImageBayerOptions,
  DitherImageOptions,
  DotScreenOptions,
  DropShadowOptions,
  EdgeGlowOptions,
  EmbossOptions,
  GammaOptions,
  GaussianBlurOptions,
  GrayscaleOptions,
  HdrToLdrOptions,
  HexagonPixelateOptions,
  InvertOptions,
  LuminanceThresholdOptions,
  MonochromeOptions,
  NoiseOptions,
  NormalizeOptions,
  PixelateOptions,
  QuantizeOptions,
  ReinhardToneMapOptions,
  RemapColorsOptions,
  ScaleRgbaOptions,
  SeparableConvolutionOptions,
  SepiaOptions,
  SketchOptions,
  SmoothOptions,
  SobelOptions,
  SolarizeOptions,
  StretchDistortionOptions,
  VignetteOptions,
  HistogramEqualizationOptions,
  HistogramStretchOptions,
} from './filter/filter.js';
export { HistogramEqualizeMode } from './filter/histogram-equalize-mode.js';
export { NoiseType } from './filter/noise-type.js';
export { PixelateMode } from './filter/pixelate-mode.js';
export { QuantizeMethod } from './filter/quantize-method.js';
export {
  SeparableKernel,
  SeparableKernelApplyOptions,
} from './filter/separable-kernel.js';
export { SolarizeMode } from './filter/solarize-mode.js';

// Export types from 'formats' directory
export { BmpCompressionMode } from './formats/bmp/bmp-compression-mode.js';
export { BmpFileHeader } from './formats/bmp/bmp-file-header.js';
export { BmpInfo } from './formats/bmp/bmp-info.js';

export { GifColorMap } from './formats/gif/gif-color-map.js';
export { GifImageDesc } from './formats/gif/gif-image-desc.js';
export { GifInfo, GifInfoInitOptions } from './formats/gif/gif-info.js';

export { IcoBmpInfo } from './formats/ico/ico-bmp-info.js';
export {
  IcoInfoImage,
  IcoInfoImageInitOptions,
} from './formats/ico/ico-info-image.js';
export { IcoInfo } from './formats/ico/ico-info.js';
export { IcoType, IcoTypeLength } from './formats/ico/ico-type.js';

export { HuffmanNode } from './formats/jpeg/huffman-node.js';
export { HuffmanParent } from './formats/jpeg/huffman-parent.js';
export { HuffmanTable } from './formats/jpeg/huffman-table.js';
export { HuffmanValue } from './formats/jpeg/huffman-value.js';
export { JpegAdobe } from './formats/jpeg/jpeg-adobe.js';
export {
  JpegColorMode,
  getJpegColorMode,
} from './formats/jpeg/jpeg-color-mode.js';
export { JpegComponentData } from './formats/jpeg/jpeg-component-data.js';
export { JpegComponent } from './formats/jpeg/jpeg-component.js';
export { JpegData } from './formats/jpeg/jpeg-data.js';
export { JpegFrame } from './formats/jpeg/jpeg-frame.js';
export { JpegHuffman } from './formats/jpeg/jpeg-huffman.js';
export { JpegIccProfileReader } from './formats/jpeg/jpeg-icc.js';
export { JpegImageWriter } from './formats/jpeg/jpeg-image-writer.js';
export { JpegInfo } from './formats/jpeg/jpeg-info.js';
export { JpegJfif } from './formats/jpeg/jpeg-jfif.js';
export { JpegMarker } from './formats/jpeg/jpeg-marker.js';
export { JpegQuantize } from './formats/jpeg/jpeg-quantize.js';
export { JpegScan } from './formats/jpeg/jpeg-scan.js';
export { JpegUtils } from './formats/jpeg/jpeg-utils.js';
export { RestartDecode } from './formats/jpeg/restart-decode.js';

export { InvalidPngData } from './formats/png/invalid-png-data.js';
export { PngBlendMode } from './formats/png/png-blend-mode.js';
export { PngCicpData } from './formats/png/png-cicp-data.js';
export { PngColorType } from './formats/png/png-color-type.js';
export { PngDisposeMode } from './formats/png/png-dispose-mode.js';
export { PngFilterType } from './formats/png/png-filter-type.js';
export { PngFrame, PngFrameInitOptions } from './formats/png/png-frame.js';
export { PngInfo, PngInfoInitOptions } from './formats/png/png-info.js';
export { PngPhysicalPixelDimensions } from './formats/png/png-physical-pixel-dimensions.js';

export { PnmFormat } from './formats/pnm/pnm-format.js';
export { PnmInfo } from './formats/pnm/pnm-info.js';

export {
  PsdBevelEffect,
  PsdBevelEffectOptions,
} from './formats/psd/effect/psd-bevel-effect.js';
export {
  PsdDropShadowEffect,
  PsdDropShadowEffectOptions,
} from './formats/psd/effect/psd-drop-shadow-effect.js';
export {
  PsdEffect,
  PsdEffectOptions,
} from './formats/psd/effect/psd-effect.js';
export {
  PsdInnerGlowEffect,
  PsdInnerGlowEffectOptions,
} from './formats/psd/effect/psd-inner-glow-effect.js';
export {
  PsdInnerShadowEffect,
  PsdInnerShadowEffectOptions,
} from './formats/psd/effect/psd-inner-shadow-effect.js';
export {
  PsdOuterGlowEffect,
  PsdOuterGlowEffectOptions,
} from './formats/psd/effect/psd-outer-glow-effect.js';
export {
  PsdSolidFillEffect,
  PsdSolidFillEffectOptions,
} from './formats/psd/effect/psd-solid-fill-effect.js';
export { PsdLayerDataFactory } from './formats/psd/layer-data/psd-layer-data-factory.js';
export { PsdLayerData } from './formats/psd/layer-data/psd-layer-data.js';
export { PsdLayerAdditionalData } from './formats/psd/layer-data/psd-layer-additional-data.js';
export { PsdLayerSectionDivider } from './formats/psd/layer-data/psd-layer-section-divider.js';
export { PsdBlendMode } from './formats/psd/psd-blend-mode.js';
export { PsdBlendingRanges } from './formats/psd/psd-blending-ranges.js';
export {
  PsdChannel,
  ReadOptions,
  ReadPlaneOptions,
} from './formats/psd/psd-channel.js';
export { PsdColorMode } from './formats/psd/psd-color-mode.js';
export { PsdFlag } from './formats/psd/psd-flag.js';
export { PsdImage } from './formats/psd/psd-image.js';
export { PsdImageResource } from './formats/psd/psd-image-resource.js';
export { PsdLayer } from './formats/psd/psd-layer.js';
export { PsdMask } from './formats/psd/psd-mask.js';

export {
  PvrAppleInfo,
  PvrAppleInfoOptions,
} from './formats/pvr/pvr-apple-info.js';
export { PvrBitUtility } from './formats/pvr/pvr-bit-utility.js';
export {
  PvrColor,
  PvrColorBoundingBox,
} from './formats/pvr/pvr-color-bounding-box.js';
export { PvrColorRgb } from './formats/pvr/pvr-color-rgb.js';
export { PvrColorRgbCore } from './formats/pvr/pvr-color-rgb-core.js';
export { PvrColorRgba } from './formats/pvr/pvr-color-rgba.js';
export { PvrFormat } from './formats/pvr/pvr-format.js';
export { PvrPacket } from './formats/pvr/pvr-packet.js';
export { Pvr2Info, Pvr2InfoOptions } from './formats/pvr/pvr2-info.js';
export { Pvr3Info, Pvr3InfoOptions } from './formats/pvr/pvr3-info.js';

export {
  TgaImageType,
  TgaImageTypeLength,
} from './formats/tga/tga-image-type.js';
export { TgaInfo, TgaInfoInitOptions } from './formats/tga/tga-info.js';

export { TiffCompression } from './formats/tiff/tiff-compression.js';
export { TiffEntry, TiffEntryInitOptions } from './formats/tiff/tiff-entry.js';
export {
  TiffFaxDecoder,
  TiffFaxDecoderInitOptions,
} from './formats/tiff/tiff-fax-decoder.js';
export { TiffFormat } from './formats/tiff/tiff-format.js';
export { TiffImageType } from './formats/tiff/tiff-image-type.js';
export { TiffImage } from './formats/tiff/tiff-image.js';
export { TiffInfo, TiffInfoInitOptions } from './formats/tiff/tiff-info.js';
export { LzwDecoder } from './formats/tiff/tiff-lzw-decoder.js';
export {
  TiffPhotometricType,
  TiffPhotometricTypeLength,
} from './formats/tiff/tiff-photometric-type.js';
export { YCbCrToRgb } from './formats/tiff/tiff-ycbcr-to-rgb.js';

export { VP8BandProbas } from './formats/webp/vp8-band-probas.js';
export { VP8BitReader } from './formats/webp/vp8-bit-reader.js';
export { VP8BoolEncoder } from './formats/webp/vp8-bool-encoder.js';
export { VP8Config, VP8ConfigOptions } from './formats/webp/vp8-config.js';
export { VP8EncProba } from './formats/webp/vp8-enc-proba.js';
export { VP8Encoder, encodeVP8 } from './formats/webp/vp8-encoder.js';
export { VP8EncIterator } from './formats/webp/vp8-iterator.js';
export { VP8FInfo } from './formats/webp/vp8-f-info.js';
export { VP8FilterHeader } from './formats/webp/vp8-filter-header.js';
export { VP8Filter } from './formats/webp/vp8-filter.js';
export { VP8FrameHeader } from './formats/webp/vp8-frame-header.js';
export { VP8Lossy } from './formats/webp/vp8-lossy.js';
export { VP8Matrix } from './formats/webp/vp8-matrix.js';
export { VP8MBData } from './formats/webp/vp8-mb-data.js';
export { VP8MB } from './formats/webp/vp8-mb.js';
export { VP8ModeScore } from './formats/webp/vp8-mode-score.js';
export { VP8PictureHeader } from './formats/webp/vp8-picture-header.js';
export { VP8Proba } from './formats/webp/vp8-proba.js';
export { VP8QuantMatrix } from './formats/webp/vp8-quant-matrix.js';
export { VP8Quantizers } from './formats/webp/vp8-quant.js';
export { VP8Random } from './formats/webp/vp8-random.js';
export { VP8Decimate, maxCost } from './formats/webp/vp8-rd.js';
export { VP8Residual } from './formats/webp/vp8-residual.js';
export {
  absBranchless,
  min2,
  nonZero,
  sar,
  signOf,
} from './formats/webp/vp8-sar.js';
export { VP8SegmentHeader } from './formats/webp/vp8-segment-header.js';
export { VP8SegmentInfo } from './formats/webp/vp8-segment-info.js';
export { MBAnalyzer } from './formats/webp/vp8-segments.js';
export { VP8EncState } from './formats/webp/vp8-state.js';
export { VP8TokenBuffer } from './formats/webp/vp8-tokens.js';
export { VP8TopSamples } from './formats/webp/vp8-top-samples.js';
export { VP8Yuv, importYuv } from './formats/webp/vp8-yuv.js';
export { VP8 } from './formats/webp/vp8.js';
export {
  VP8LAnalysis,
  VP8LAnalysisOptions,
} from './formats/webp/vp8l-analysis.js';
export {
  VP8LBackwardRefs,
  computeMatches,
} from './formats/webp/vp8l-backward-refs.js';
export { VP8LBitReader } from './formats/webp/vp8l-bit-reader.js';
export { VP8LBitWriter } from './formats/webp/vp8l-bit-writer.js';
export { VP8LClustering } from './formats/webp/vp8l-clustering.js';
export { VP8LColorCache } from './formats/webp/vp8l-color-cache.js';
export { colorCacheKey, mul32 } from './formats/webp/vp8l-color-hash.js';
export { VP8LCostModel } from './formats/webp/vp8l-cost-model.js';
export { VP8LCover } from './formats/webp/vp8l-cover.js';
export { VP8LColorMultipliers } from './formats/webp/vp8l-cross-color.js';
export { VP8LEncoder, maxDimension } from './formats/webp/vp8l-encoder.js';
export { VP8LHistogram } from './formats/webp/vp8l-histogram.js';
export { VP8LHuffmanCodes } from './formats/webp/vp8l-huffman-codes.js';
export { writeHuffmanCode } from './formats/webp/vp8l-huffman-encoder.js';
export { VP8LImageTransformType } from './formats/webp/vp8l-image-transform-type.js';
export { VP8LInternal } from './formats/webp/vp8l-internal.js';
export { Lz77 } from './formats/webp/vp8l-lz77.js';
export {
  VP8LMatches,
  matchLengthBits,
  maxMatchDistance,
  maxMatchLength,
} from './formats/webp/vp8l-matches.js';
export { VP8LMetaHuffman } from './formats/webp/vp8l-meta-huffman.js';
export { VP8LMultipliers } from './formats/webp/vp8l-multipliers.js';
export { optimalCover } from './formats/webp/vp8l-optimal-parse.js';
export { VP8LTransform } from './formats/webp/vp8l-transform.js';
export { VP8L } from './formats/webp/vp8l.js';
export { WebPAlpha } from './formats/webp/webp-alpha.js';
export { WebPBitWriter } from './formats/webp/webp-bit-writer.js';
export { WebPClSymbol } from './formats/webp/webp-cl-symbol.js';
export { WebPFilters } from './formats/webp/webp-filters.js';
export { WebPFormat } from './formats/webp/webp-format.js';
export { WebPFrame } from './formats/webp/webp-frame.js';
export { HuffmanCode32 } from './formats/webp/webp-huffman-code-32.js';
export { HuffmanCodeList } from './formats/webp/webp-huffman-code-list.js';
export { HuffmanCode } from './formats/webp/webp-huffman-code.js';
export { HuffmanTablesSegment } from './formats/webp/webp-huffman-table-segment.js';
export { HuffmanTables } from './formats/webp/webp-huffman-tables.js';
export { HuffmanTreeGroup } from './formats/webp/webp-huffman-tree-group.js';
export { WebPInfoInternal } from './formats/webp/webp-info-internal.js';
export { WebPInfo } from './formats/webp/webp-info.js';
export {
  WebPChunk,
  animChunkData,
  anmfChunkData,
  buildRiff,
  vp8xChunkData,
  vp8xFlags,
  webPTag,
} from './formats/webp/webp-chunk.js';

export { BmpDecoder } from './formats/bmp-decoder.js';
export { BmpEncoder } from './formats/bmp-encoder.js';
export { DecodeInfo } from './formats/decode-info.js';
export { FarbfeldDecoder } from './formats/farbfeld-decoder.js';
export { FarbfeldEncoder } from './formats/farbfeld-encoder.js';
export { FarbfeldInfo } from './formats/farbfeld-info.js';
export {
  Decoder,
  DecoderDecodeOptions,
  defaultMaxPixels,
  setDefaultMaxPixels,
} from './formats/decoder.js';
export { DibDecoder } from './formats/dib-decoder.js';
export { Encoder, EncoderEncodeOptions } from './formats/encoder.js';
export { PixelBudget } from './formats/max-pixels.js';
export { GifDecoder } from './formats/gif-decoder.js';
export { GifEncoder, GifEncoderInitOptions } from './formats/gif-encoder.js';
export { IcoDecoder } from './formats/ico-decoder.js';
export { IcoEncoder } from './formats/ico-encoder.js';
export { CurEncoder } from './formats/cur-encoder.js';
export { ImageFormat } from './formats/image-format.js';
export { JpegDecoder } from './formats/jpeg-decoder.js';
export {
  JpegChroma,
  JpegEncoder,
  JpegEncoderEncodeOptions,
} from './formats/jpeg-encoder.js';
export { PngDecoder } from './formats/png-decoder.js';
export { PngEncoder, PngEncoderInitOptions } from './formats/png-encoder.js';
export { PnmDecoder } from './formats/pnm-decoder.js';
export { PsdDecoder } from './formats/psd-decoder.js';
export { PvrDecoder } from './formats/pvr-decoder.js';
export { PvrEncoder } from './formats/pvr-encoder.js';
export { TgaDecoder } from './formats/tga-decoder.js';
export { TgaEncoder } from './formats/tga-encoder.js';
export { TiffDecoder } from './formats/tiff-decoder.js';
export { TiffEncoder } from './formats/tiff-encoder.js';
export { WebPDecoder } from './formats/webp-decoder.js';
export { WebPEncoder } from './formats/webp-encoder.js';
export { WinEncoder } from './formats/win-encoder.js';

// Export types from 'image' directory
export { BinaryQuantizer } from './image/binary-quantizer.js';
export { FrameType } from './image/frame-type.js';
export { HeapNode } from './image/heap-node.js';
export { IccProfile } from './image/icc-profile.js';
export { IccProfileCompression } from './image/icc-profile-compression.js';
export { MemoryImageDataFloat16 } from './image/image-data-float16.js';
export { MemoryImageDataFloat32 } from './image/image-data-float32.js';
export { MemoryImageDataFloat64 } from './image/image-data-float64.js';
export { MemoryImageDataInt8 } from './image/image-data-int8.js';
export { MemoryImageDataInt16 } from './image/image-data-int16.js';
export { MemoryImageDataInt32 } from './image/image-data-int32.js';
export { MemoryImageDataUint1 } from './image/image-data-uint1.js';
export { MemoryImageDataUint2 } from './image/image-data-uint2.js';
export { MemoryImageDataUint4 } from './image/image-data-uint4.js';
export { MemoryImageDataUint8 } from './image/image-data-uint8.js';
export { MemoryImageDataUint16 } from './image/image-data-uint16.js';
export { MemoryImageDataUint32 } from './image/image-data-uint32.js';
export {
  MemoryImageData,
  MemoryImageDataGetBytesOptions,
} from './image/image-data.js';
export { ImageUtils } from './image/image-utils.js';
export {
  MemoryImage,
  MemoryImageCloneOptions,
  MemoryImageColorExtremes,
  MemoryImageConvertOptions,
  MemoryImageCreateOptions,
  MemoryImageFromBytesOptions,
  MemoryImageGetBytesOptions,
} from './image/image.js';
export { NeuralQuantizer } from './image/neural-quantizer.js';
export { OctreeNode } from './image/octree-node.js';
export { OctreeQuantizer } from './image/octree-quantizer.js';
export { PaletteFloat16 } from './image/palette-float16.js';
export { PaletteFloat32 } from './image/palette-float32.js';
export { PaletteFloat64 } from './image/palette-float64.js';
export { PaletteInt8 } from './image/palette-int8.js';
export { PaletteInt16 } from './image/palette-int16.js';
export { PaletteInt32 } from './image/palette-int32.js';
export { PaletteUint8 } from './image/palette-uint8.js';
export { PaletteUint16 } from './image/palette-uint16.js';
export { PaletteUint32 } from './image/palette-uint32.js';
export { Palette } from './image/palette.js';
export { paletteIndexFor } from './image/palette-index.js';
export { PixelFloat16 } from './image/pixel-float16.js';
export { PixelFloat32 } from './image/pixel-float32.js';
export { PixelFloat64 } from './image/pixel-float64.js';
export { PixelInt8 } from './image/pixel-int8.js';
export { PixelInt16 } from './image/pixel-int16.js';
export { PixelInt32 } from './image/pixel-int32.js';
export { PixelUint1 } from './image/pixel-uint1.js';
export { PixelUint2 } from './image/pixel-uint2.js';
export { PixelUint4 } from './image/pixel-uint4.js';
export { PixelUint8 } from './image/pixel-uint8.js';
export { PixelUint16 } from './image/pixel-uint16.js';
export { PixelUint32 } from './image/pixel-uint32.js';
export { PixelUndefined } from './image/pixel-undefined.js';
export { PixelRangeIterator } from './image/pixel-range-iterator.js';
export { Pixel, UndefinedPixel } from './image/pixel.js';
export { QuantizerType } from './image/quantizer-type.js';
export { Quantizer } from './image/quantizer.js';

// Export types from 'transform' directory
export { AlphaBlockSums } from './transform/alpha-block-sums.js';
export { CubicRows } from './transform/cubic-rows.js';
export { ExpandCanvasPosition } from './transform/expand-canvas-position.js';
export { FlipDirection } from './transform/flip-direction.js';
export { OrientedSource } from './transform/resize-bytes.js';
export {
  Transform,
  CopyCropCircleOptions,
  CopyCropSquircleOptions,
  CopyCropOptions,
  CopyExpandCanvasOptions,
  CopyRectifyOptions,
  CopyResizeCropSquareOptions,
  CopyResizeOptionsUsingHeight,
  CopyResizeOptionsUsingWidth,
  CopyRotateOptions,
  FlipOptions,
  TransformOptions,
  TrimOptions,
  ResizeOptions,
} from './transform/transform.js';
export { TrimMode } from './transform/trim-mode.js';
export { TrimSide } from './transform/trim-side.js';

// In-place exports

/**
 * Interface representing options for decoding.
 */
export interface DecodeOptions {
  /**
   * The data to be decoded.
   */
  data: TypedArray;
}

/**
 * Interface representing options for decoding multiple frames.
 */
export interface DecodeMultiframeOptions extends DecodeOptions {
  /**
   * The index of the frame to decode.
   */
  frameIndex?: number;
}

/**
 * Interface representing options for decoding the largest image.
 */
export interface DecodeImageLargestOptions extends DecodeMultiframeOptions {
  /**
   * Whether to decode the largest image.
   */
  largest?: boolean;
}

/**
 * Interface representing options for decoding an image by MIME type.
 */
export interface DecodeImageByMimeTypeOptions extends DecodeImageLargestOptions {
  /**
   * The MIME type of the image to decode.
   */
  mimeType: string;
}

/**
 * Interface representing options for decoding a named image.
 */
export interface DecodeNamedImageOptions extends DecodeImageLargestOptions {
  /**
   * The name of the image to decode.
   */
  name: string;
}

/**
 * Interface representing options for decoding a JPEG image.
 */
export interface DecodeJpgOptions extends DecodeOptions {
  /**
   * The maximum number of pixels (width * height) to decode; images with more
   * throw a {@link LibError}. If not given, {@link defaultMaxPixels} is used.
   */
  maxPixels?: number;

  /**
   * The factor to scale the image down by while decoding: 1, 2, 4 or 8.
   * Decoding at a reduced scale is much faster and uses less memory, so it's
   * a good way to decode a thumbnail. The decoded image is the size of the
   * JPEG divided by this value, rounded up.
   */
  scale?: number;
}

/**
 * Interface representing options for encoding.
 */
export interface EncodeOptions {
  /**
   * The image to be encoded.
   */
  image: MemoryImage;

  /**
   * Determines if EXIF metadata should be skipped during encoding.
   * - true: EXIF metadata will be skipped.
   * - false or undefined: EXIF metadata will be included in the encoded image.
   */
  skipExif?: boolean;
}

/**
 * Interface representing options for encoding an image by MIME type.
 */
export interface EncodeImageByMimeTypeOptions extends EncodeOptions {
  /**
   * The MIME type of the image to encode.
   */
  mimeType: string;
}

/**
 * Interface representing options for encoding a named image.
 */
export interface EncodeNamedImageOptions extends EncodeOptions {
  /**
   * The name of the image to encode.
   */
  name: string;
}

/**
 * Interface representing options for encoding a JPG image.
 */
export interface EncodeJpgOptions extends EncodeOptions {
  /**
   * The quality of the JPG image.
   */
  quality?: number;
  /**
   * The chroma subsampling of the JPG image.
   */
  chroma?: JpegChroma;
}

/**
 * Interface representing options for injecting EXIF data into a JPG image.
 */
export interface InjectJpgExifOptions extends DecodeOptions {
  /**
   * The EXIF data to inject.
   */
  exifData: ExifData;
}

/**
 * Interface representing options for encoding an animated image.
 */
export interface EncodeAnimatedOptions extends EncodeOptions {
  /**
   * Whether to encode a single frame.
   */
  singleFrame?: boolean;
}

/**
 * Interface representing options for encoding a PNG image.
 */
export interface EncodePngOptions extends EncodeAnimatedOptions {
  /**
   * The compression level of the PNG image.
   */
  level?: CompressionLevel;
  /**
   * The filter type of the PNG image.
   */
  filter?: PngFilterType;
  /**
   * CICP (Coding-independent code points) data to embed in the PNG file.
   */
  cicpData?: PngCicpData;
}

/**
 * Interface representing options for encoding a GIF image.
 */
export interface EncodeGifOptions extends EncodeAnimatedOptions {
  /**
   * The number of times the GIF should repeat.
   */
  repeat?: number;
  /**
   * The number of colors in the generated palette.
   */
  numColors?: number;
  /**
   * The sampling factor for the GIF image.
   */
  samplingFactor?: number;
  /**
   * The dither kernel for the GIF image.
   */
  dither?: DitherKernel;
  /**
   * Whether to use serpentine dithering for the GIF image.
   */
  ditherSerpentine?: boolean;
}

/**
 * Interface representing options for encoding ICO images.
 */
export interface EncodeIcoImagesOptions {
  /**
   * The images to be encoded into the ICO file.
   */
  images: MemoryImage[];
}

/**
 * Return the Decoder that can decode image of the given **mimeType**.
 * @param {string} mimeType - The MIME type of the image.
 * @returns {Decoder | undefined} The corresponding Decoder or undefined if not found.
 */
export function findDecoderForMimeType(mimeType: string): Decoder | undefined {
  const type = mimeType.toLowerCase();
  switch (type) {
    case 'image/jpeg':
      return new JpegDecoder();
    case 'image/png':
      return new PngDecoder();
    case 'image/x-targa':
    case 'image/x-tga':
      return new TgaDecoder();
    case 'image/webp':
      return new WebPDecoder();
    case 'image/gif':
      return new GifDecoder();
    case 'image/tiff':
    case 'image/tiff-fx':
      return new TiffDecoder();
    case 'application/photoshop':
    case 'application/psd':
    case 'application/x-photoshop':
    case 'image/psd':
    case 'image/vnd.adobe.photoshop':
      return new PsdDecoder();
    case 'image/bmp':
    case 'image/x-bmp':
      return new BmpDecoder();
    case 'image/x-icon':
    case 'image/vnd.microsoft.icon':
      return new IcoDecoder();
    case 'image/x-portable-bitmap':
    case 'image/x-portable-pixmap':
    case 'image/x-portable-anymap':
      return new PnmDecoder();
    case 'image/x-pvr':
      return new PvrDecoder();
    default:
      return undefined;
  }
}

/**
 * Return the Decoder that can decode image with the given **name**,
 * by looking at the file extension.
 * @param {string} name - The name of the image file.
 * @returns {Decoder | undefined} The corresponding Decoder or undefined if not found.
 */
export function findDecoderForNamedImage(name: string): Decoder | undefined {
  const n = name.toLowerCase();
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) {
    return new JpegDecoder();
  }
  if (n.endsWith('.png')) {
    return new PngDecoder();
  }
  if (n.endsWith('.tga')) {
    return new TgaDecoder();
  }
  if (n.endsWith('.webp')) {
    return new WebPDecoder();
  }
  if (n.endsWith('.gif')) {
    return new GifDecoder();
  }
  if (n.endsWith('.tif') || n.endsWith('.tiff')) {
    return new TiffDecoder();
  }
  if (n.endsWith('.psd')) {
    return new PsdDecoder();
  }
  if (n.endsWith('.bmp')) {
    return new BmpDecoder();
  }
  if (n.endsWith('.ico')) {
    return new IcoDecoder();
  }
  if (
    n.endsWith('.pnm') ||
    n.endsWith('.pbm') ||
    n.endsWith('.pgm') ||
    n.endsWith('.ppm')
  ) {
    return new PnmDecoder();
  }
  if (n.endsWith('.pvr')) {
    return new PvrDecoder();
  }
  if (n.endsWith('.ff')) {
    return new FarbfeldDecoder();
  }
  return undefined;
}

/**
 * Return the Encoder that can encode image with the given **mimeType**.
 * @param {string} mimeType - The MIME type of the image.
 * @returns {Encoder | undefined} The corresponding Encoder or undefined if not found.
 */
export function findEncoderForMimeType(mimeType: string): Encoder | undefined {
  const type = mimeType.toLowerCase();
  switch (type) {
    case 'image/jpeg':
      return new JpegEncoder();
    case 'image/png':
      return new PngEncoder();
    case 'image/x-targa':
    case 'image/x-tga':
      return new TgaEncoder();
    case 'image/gif':
      return new GifEncoder();
    case 'image/tiff':
    case 'image/tiff-fx':
      return new TiffEncoder();
    case 'image/bmp':
    case 'image/x-bmp':
      return new BmpEncoder();
    case 'image/x-icon':
    case 'image/vnd.microsoft.icon':
      return new IcoEncoder();
    case 'image/x-pvr':
      return new PvrEncoder();
    case 'image/webp':
      return new WebPEncoder();
    default:
      return undefined;
  }
}

/**
 * Return the Encoder that can encode image with the given **name**,
 * by looking at the file extension.
 * @param {string} name - The name of the image file.
 * @returns {Encoder | undefined} The corresponding Encoder or undefined if not found.
 */
export function findEncoderForNamedImage(name: string): Encoder | undefined {
  const n = name.toLowerCase();
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) {
    return new JpegEncoder();
  }
  if (n.endsWith('.png')) {
    return new PngEncoder();
  }
  if (n.endsWith('.tga')) {
    return new TgaEncoder();
  }
  if (n.endsWith('.gif')) {
    return new GifEncoder();
  }
  if (n.endsWith('.tif') || n.endsWith('.tiff')) {
    return new TiffEncoder();
  }
  if (n.endsWith('.bmp')) {
    return new BmpEncoder();
  }
  if (n.endsWith('.ico')) {
    return new IcoEncoder();
  }
  if (n.endsWith('.cur')) {
    return new CurEncoder();
  }
  if (n.endsWith('.pvr')) {
    return new PvrEncoder();
  }
  if (n.endsWith('.webp')) {
    return new WebPEncoder();
  }
  if (n.endsWith('.ff')) {
    return new FarbfeldEncoder();
  }
  return undefined;
}

/**
 * Find the ImageFormat for the given file data.
 * @param {TypedArray} data - The image data as a TypedArray.
 * @returns {ImageFormat} The corresponding ImageFormat.
 */
export function findFormatForData(data: TypedArray): ImageFormat {
  const decoder = findDecoderForData(data);
  if (decoder === undefined) {
    return ImageFormat.invalid;
  }
  return decoder.format;
}

/**
 * Find a Decoder for the given **format** type.
 * @param {ImageFormat} format - The ImageFormat type.
 * @returns {Decoder | undefined} The corresponding Decoder or undefined if not found.
 */
export function findDecoderForFormat(format: ImageFormat): Decoder | undefined {
  switch (format) {
    case ImageFormat.bmp:
      return new BmpDecoder();
    case ImageFormat.farbfeld:
      return new FarbfeldDecoder();
    case ImageFormat.gif:
      return new GifDecoder();
    case ImageFormat.ico:
      return new IcoDecoder();
    case ImageFormat.jpg:
      return new JpegDecoder();
    case ImageFormat.png:
      return new PngDecoder();
    case ImageFormat.pnm:
      return new PnmDecoder();
    case ImageFormat.psd:
      return new PsdDecoder();
    case ImageFormat.pvr:
      return new PvrDecoder();
    case ImageFormat.tga:
      return new TgaDecoder();
    case ImageFormat.tiff:
      return new TiffDecoder();
    case ImageFormat.webp:
      return new WebPDecoder();
    default:
      return undefined;
  }
}

/**
 * Find a Decoder that is able to decode the given image **data**.
 * Use this if you don't know the type of image it is.
 *
 * **WARNING:** Since this will check the image data against all known decoders,
 * it is much slower than using an explicit decoder.
 *
 * @param {TypedArray} data - The image data as a TypedArray.
 * @returns {Decoder | undefined} The corresponding Decoder or undefined if not found.
 */
export function findDecoderForData(data: TypedArray): Decoder | undefined {
  // The various decoders will be creating a Uint8List for their InputStream
  // if the data isn't already that type, so do it once here to avoid having to
  // do it multiple times.
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);

  const jpg = new JpegDecoder();
  if (jpg.isValidFile(bytes)) {
    return jpg;
  }

  const png = new PngDecoder();
  if (png.isValidFile(bytes)) {
    return png;
  }

  const gif = new GifDecoder();
  if (gif.isValidFile(bytes)) {
    return gif;
  }

  const webp = new WebPDecoder();
  if (webp.isValidFile(bytes)) {
    return webp;
  }

  const tiff = new TiffDecoder();
  if (tiff.isValidFile(bytes)) {
    return tiff;
  }

  const psd = new PsdDecoder();
  if (psd.isValidFile(bytes)) {
    return psd;
  }

  const bmp = new BmpDecoder();
  if (bmp.isValidFile(bytes)) {
    return bmp;
  }

  const farbfeld = new FarbfeldDecoder();
  if (farbfeld.isValidFile(bytes)) {
    return farbfeld;
  }

  const pnm = new PnmDecoder();
  if (pnm.isValidFile(bytes)) {
    return pnm;
  }

  const tga = new TgaDecoder();
  if (tga.isValidFile(bytes)) {
    return tga;
  }

  const ico = new IcoDecoder();
  if (ico.isValidFile(bytes)) {
    return ico;
  }

  const pvr = new PvrDecoder();
  if (pvr.isValidFile(bytes)) {
    return pvr;
  }

  return undefined;
}

/**
 * Return an Encoder that can encode an image to the same format as the
 * given data. Returns undefined if the data isn't a recognized image
 * format, or if that format does not have an encoder.
 */
export function findEncoderForData(data: TypedArray): Encoder | undefined {
  switch (findFormatForData(data)) {
    case ImageFormat.bmp:
      return new BmpEncoder();
    case ImageFormat.farbfeld:
      return new FarbfeldEncoder();
    case ImageFormat.gif:
      return new GifEncoder();
    case ImageFormat.ico:
      return new IcoEncoder();
    case ImageFormat.jpg:
      return new JpegEncoder();
    case ImageFormat.png:
      return new PngEncoder();
    case ImageFormat.pvr:
      return new PvrEncoder();
    case ImageFormat.tga:
      return new TgaEncoder();
    case ImageFormat.tiff:
      return new TiffEncoder();
    case ImageFormat.webp:
      return new WebPEncoder();
    default:
      return undefined;
  }
}

/**
 * Decode the given image file bytes by first identifying the format of the
 * file and using that decoder to decode the file into a MemoryImage.
 *
 * All of the frames of an animated image are decoded, each the size of the
 * whole image. To save memory and time when only one frame is needed, pass
 * its index as **frameIndex**.
 *
 * **WARNING:** Since this will check the image data against all known decoders,
 * it is much slower than using an explicit decoder.
 *
 * @param {DecodeImageLargestOptions} opt - Options for decoding the image.
 * @param {TypedArray} opt.data - The image file bytes.
 * @param {boolean} opt.largest - Whether to decode the largest image in the file.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if no decoder is found.
 */
export function decodeImage(
  opt: DecodeImageLargestOptions
): MemoryImage | undefined {
  const decoder = findDecoderForData(opt.data);
  if (decoder === undefined) {
    return undefined;
  }
  const dataUint8 = new Uint8Array(opt.data);
  if (opt.largest === true && decoder instanceof IcoDecoder) {
    return decoder.decodeImageLargest(dataUint8);
  }
  return decoder.decode({
    bytes: dataUint8,
    frameIndex: opt.frameIndex,
  });
}

/**
 * Decodes the given image file bytes, using the MIME type to
 * determine the decoder.
 *
 * @param {DecodeImageByMimeTypeOptions} opt - Options for decoding the image.
 * @param {TypedArray} opt.data - The image file bytes.
 * @param {string} opt.mimeType - The MIME type of the image.
 * @param {boolean} opt.largest - Whether to decode the largest image in the file.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if no decoder is found.
 */
export function decodeImageByMimeType(
  opt: DecodeImageByMimeTypeOptions
): MemoryImage | undefined {
  const decoder = findDecoderForMimeType(opt.mimeType);
  if (decoder !== undefined) {
    const dataUint8 = new Uint8Array(opt.data);
    if (opt.largest === true && decoder instanceof IcoDecoder) {
      return decoder.decodeImageLargest(dataUint8);
    }
    return decoder.decode({
      bytes: dataUint8,
      frameIndex: opt.frameIndex,
    });
  }
  return decodeImage(opt);
}

/**
 * Decodes the given image file bytes, using the filename extension to
 * determine the decoder.
 *
 * All of the frames of an animated image are decoded unless **frameIndex**
 * is given.
 *
 * @param {DecodeNamedImageOptions} opt - Options for decoding the image.
 * @param {TypedArray} opt.data - The image file bytes.
 * @param {string} opt.name - The filename of the image.
 * @param {boolean} opt.largest - Whether to decode the largest image in the file.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if no decoder is found.
 */
export function decodeNamedImage(
  opt: DecodeNamedImageOptions
): MemoryImage | undefined {
  const decoder = findDecoderForNamedImage(opt.name);
  if (decoder !== undefined) {
    const dataUint8 = new Uint8Array(opt.data);
    if (opt.largest === true && decoder instanceof IcoDecoder) {
      return decoder.decodeImageLargest(dataUint8);
    }
    return decoder.decode({
      bytes: dataUint8,
      frameIndex: opt.frameIndex,
    });
  }
  return decodeImage(opt);
}

/**
 * Encode the MemoryImage to the format determined by the MIME type.
 * If a format wasn't able to be identified, undefined will be returned.
 * Otherwise the encoded format bytes of the image will be returned.
 *
 * @param {EncodeImageByMimeTypeOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {string} opt.mimeType - The MIME type to encode the image to.
 * @param {boolean} [opt.skipExif=false] - Whether to skip embedding EXIF metadata (default is false).
 * @returns {Uint8Array | undefined} The encoded image bytes or undefined if no encoder is found.
 */
export function encodeImageByMimeType(
  opt: EncodeImageByMimeTypeOptions
): Uint8Array | undefined {
  const skipExif = opt.skipExif ?? false;
  const encoder = findEncoderForMimeType(opt.mimeType);
  if (encoder === undefined) {
    return undefined;
  }
  return encoder.encode({
    image: opt.image,
    skipExif: skipExif,
  });
}

/**
 * Encode the MemoryImage to the format determined by the file extension of **name**.
 * If a format wasn't able to be identified, undefined will be returned.
 * Otherwise the encoded format bytes of the image will be returned.
 *
 * @param {EncodeNamedImageOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {string} opt.name - The filename extension to determine the format.
 * @param {boolean} [opt.skipExif=false] - Whether to skip embedding EXIF metadata (default is false).
 * @returns {Uint8Array | undefined} The encoded image bytes or undefined if no encoder is found.
 */
export function encodeNamedImage(
  opt: EncodeNamedImageOptions
): Uint8Array | undefined {
  const skipExif = opt.skipExif ?? false;
  const encoder = findEncoderForNamedImage(opt.name);
  if (encoder === undefined) {
    return undefined;
  }
  return encoder.encode({
    image: opt.image,
    skipExif: skipExif,
  });
}

/**
 * Decode a JPG formatted image.
 *
 * Images with more than {@link DecodeJpgOptions.maxPixels} pixels
 * (width * height) throw a {@link LibError}; if not given,
 * {@link defaultMaxPixels} is used.
 *
 * @param {DecodeJpgOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {number} [opt.maxPixels] - The maximum number of pixels to decode.
 * @param {number} [opt.scale=1] - The factor to scale the image down by (1, 2, 4 or 8).
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeJpg(opt: DecodeJpgOptions): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new JpegDecoder(opt.maxPixels, opt.scale).decode({
    bytes: dataUint8,
  });
}

/**
 * Encode an image to the JPEG format.
 *
 * @param {EncodeJpgOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {boolean} [opt.skipExif=false] - Whether to skip embedding EXIF metadata (default is false).
 * @param {number} [opt.quality] - The quality of the JPEG encoding (default is 100).
 * @param {JpegChroma} [opt.chroma] - The chroma subsampling (default is yuv444).
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeJpg(opt: EncodeJpgOptions): Uint8Array {
  const skipExif = opt.skipExif ?? false;
  const quality = opt.quality ?? 100;
  const chroma = opt.chroma ?? JpegChroma.yuv444;
  return new JpegEncoder(quality).encode({
    image: opt.image,
    chroma: chroma,
    skipExif: skipExif,
  });
}

/**
 * Decode only the ExifData from a JPEG file, returning undefined if it was
 * unable to.
 *
 * @param {DecodeOptions} opt - Options for decoding the ExifData.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @returns {ExifData | undefined} The decoded ExifData or undefined if decoding fails.
 */
export function decodeJpgExif(opt: DecodeOptions): ExifData | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  try {
    return new JpegUtils().decodeExif(dataUint8);
  } catch (_) {
    return undefined;
  }
}

/**
 * Inject ExifData into a JPEG file, replacing any existing EXIF data.
 * The new JPEG file bytes will be returned, otherwise undefined if there was an
 * issue.
 *
 * @param {InjectJpgExifOptions} opt - Options for injecting the ExifData.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {ExifData} opt.exifData - The ExifData to inject.
 * @returns {Uint8Array | undefined} The new JPEG file bytes or undefined if injection fails.
 */
export function injectJpgExif(
  opt: InjectJpgExifOptions
): Uint8Array | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  try {
    return new JpegUtils().injectExif(opt.exifData, dataUint8);
  } catch (_) {
    return undefined;
  }
}

/**
 * Decode a PNG formatted image.
 *
 * @param {DecodeMultiframeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodePng(
  opt: DecodeMultiframeOptions
): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new PngDecoder().decode({
    bytes: dataUint8,
    frameIndex: opt.frameIndex,
  });
}

/**
 * Encode an image to the PNG format.
 *
 * @param {EncodePngOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {boolean} [opt.singleFrame] - Whether to encode a single frame (default is false).
 * @param {number} [opt.level] - The compression level to use (default is 6).
 * @param {PngFilterType} [opt.filter] - The PNG filter type to use (default is paeth).
 * @param {PngCicpData} [opt.cicpData] - CICP (Coding-independent code points) data to embed in the PNG file.
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodePng(opt: EncodePngOptions): Uint8Array {
  const singleFrame = opt.singleFrame ?? false;
  const level = opt.level ?? 6;
  const filter = opt.filter ?? PngFilterType.paeth;
  return new PngEncoder({
    filter: filter,
    level: level,
    cicpData: opt.cicpData,
  }).encode({
    image: opt.image,
    singleFrame: singleFrame,
  });
}

/**
 * Decode a PNM formatted image.
 *
 * @param {DecodeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodePnm(opt: DecodeOptions): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new PnmDecoder().decode({
    bytes: dataUint8,
  });
}

/**
 * Decode a Targa formatted image.
 *
 * @param {DecodeMultiframeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeTga(
  opt: DecodeMultiframeOptions
): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new TgaDecoder().decode({
    bytes: dataUint8,
    frameIndex: opt.frameIndex,
  });
}

/**
 * Encode an image to the Targa format.
 *
 * @param {EncodeOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeTga(opt: EncodeOptions): Uint8Array {
  return new TgaEncoder().encode({
    image: opt.image,
  });
}

/**
 * Decode a WebP formatted image.
 *
 * @param {DecodeMultiframeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeWebP(
  opt: DecodeMultiframeOptions
): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new WebPDecoder().decode({
    bytes: dataUint8,
    frameIndex: opt.frameIndex,
  });
}

/**
 * Encode an image to the WebP format.
 *
 * **Lossless by default**, which reproduces the image exactly. Everything
 * below except `singleFrame` applies only to the lossy coding, so
 * `encodeWebP({ image, quality: 40 })` on its own does nothing at all: pass
 * `lossless: false` first.
 *
 * ```js
 * // Photographs and screenshots, where WebP replaces JPEG.
 * encodeWebP({ image, lossless: false, quality: 75, method: 6 });
 * ```
 *
 * `quality` is 0 to 100 and says how much may be discarded. The scale is the
 * encoder's own and does not line up with JPEG's, so a JPEG at 75 and a WebP
 * at 75 are not the same request; compare them by the size and fidelity they
 * actually produce. 75 is the usual choice, and above about 90 the file grows
 * very steeply for very little: on one corpus of screenshots, 90 was twice
 * the bytes of 75 and 100 was four times, for 3 and 4.5 dB.
 *
 * `method` is 0 to 6 and says how hard to look for a good coding. It trades
 * encoding time against size at a fixed quality, and the two settings are
 * independent: measured across qualities 40, 60 and 75 the effect was the
 * same at each, roughly
 *
 * - 0 to 1: about 20% larger, four times faster. For encoding on demand.
 * - 4 (the default): a reasonable middle.
 * - 6: about 5% smaller, twice the time. Worth it for a batch job, where the
 *   difference is seconds over a whole run.
 *
 * `alphaQuality` and `exact` only do anything when the image has
 * transparency; see {@link WebPEncoder} for what they mean. Clearing `exact`
 * drops the color under fully transparent pixels, worth 15-20% on an image
 * with large transparent areas.
 *
 * An image with more than one frame is written as an animation unless
 * `singleFrame` asks for just the first, and a frame larger than the canvas
 * is refused.
 *
 * @param {EncodeWebPOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {boolean} [opt.singleFrame=false] - Whether to encode a single frame (default is false).
 * @param {boolean} [opt.exact=true] - Whether to preserve color under fully transparent pixels (default is true).
 * @param {boolean} [opt.lossless=true] - Whether to encode losslessly (default is true).
 * @param {number} [opt.quality=75] - Quality for lossy encoding, 0 to 100 (default is 75).
 * @param {number} [opt.method=4] - Effort level for lossy encoding, 0 to 6 (default is 4).
 * @param {number} [opt.alphaQuality=100] - Alpha plane quality for lossy encoding, 0 to 100 (default is 100).
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeWebP(opt: EncodeWebPOptions): Uint8Array {
  const singleFrame = opt.singleFrame ?? false;
  const exact = opt.exact ?? true;
  const lossless = opt.lossless ?? true;
  const quality = opt.quality ?? 75;
  const method = opt.method ?? 4;
  const alphaQuality = opt.alphaQuality ?? 100;
  return new WebPEncoder(exact, lossless, quality, method, alphaQuality).encode(
    {
      image: opt.image,
      singleFrame: singleFrame,
    }
  );
}

/**
 * Interface representing options for encoding a WebP image.
 */
export interface EncodeWebPOptions extends EncodeOptions {
  /**
   * Whether to encode a single frame of an animation.
   */
  singleFrame?: boolean;

  /**
   * Whether to preserve the color under fully transparent pixels.
   */
  exact?: boolean;

  /**
   * Whether to encode losslessly.
   */
  lossless?: boolean;

  /**
   * Quality for lossy encoding, 0 to 100.
   */
  quality?: number;

  /**
   * Effort level for lossy encoding, 0 to 6.
   */
  method?: number;

  /**
   * Alpha plane quality for lossy encoding, 0 to 100.
   */
  alphaQuality?: number;
}

/**
 * Decode a GIF formatted image (first frame for animations).
 *
 * @param {DecodeMultiframeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeGif(
  opt: DecodeMultiframeOptions
): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new GifDecoder().decode({
    bytes: dataUint8,
    frameIndex: opt.frameIndex,
  });
}

/**
 * Encode an image to the GIF format.
 *
 * The **samplingFactor** specifies the sampling factor for
 * image quantization. It is responsible for reducing
 * the amount of unique colors in your images to 256.
 * According to https://scientificgems.wordpress.com/stuff/neuquant-fast-high-quality-image-quantization/,
 * a sampling factor of 10 gives you a reasonable trade-off between
 * image quality and quantization speed.
 * If you know that you have less than 256 colors in your frames
 * anyway, you should supply a very large **samplingFactor** for maximum performance.
 *
 * @param {EncodeGifOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {boolean} [opt.singleFrame=false] - Whether to encode a single frame (default is false).
 * @param {number} [opt.repeat=0] - The number of times the animation should repeat (default is 0).
 * @param {number} [opt.numColors=256] - The number of colors in the generated palette (default is 256).
 * @param {number} [opt.samplingFactor=10] - The sampling factor for quantization (default is 10).
 * @param {DitherKernel} [opt.dither=DitherKernel.floydSteinberg] - The dither kernel to use (default is floydSteinberg).
 * @param {boolean} [opt.ditherSerpentine=false] - Whether to use serpentine dithering (default is false).
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeGif(opt: EncodeGifOptions): Uint8Array {
  const singleFrame = opt.singleFrame ?? false;
  const repeat = opt.repeat ?? 0;
  const numColors = opt.numColors ?? 256;
  const samplingFactor = opt.samplingFactor ?? 10;
  const dither = opt.dither ?? DitherKernel.floydSteinberg;
  const ditherSerpentine = opt.ditherSerpentine ?? false;
  return new GifEncoder({
    repeat: repeat,
    numColors: numColors,
    samplingFactor: samplingFactor,
    dither: dither,
    ditherSerpentine: ditherSerpentine,
  }).encode({
    image: opt.image,
    singleFrame: singleFrame,
  });
}

/**
 * Decode a TIFF formatted image.
 *
 * @param {DecodeMultiframeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeTiff(
  opt: DecodeMultiframeOptions
): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new TiffDecoder().decode({
    bytes: dataUint8,
    frameIndex: opt.frameIndex,
  });
}

/**
 * Encode an image to the TIFF format.
 *
 * @param {EncodeAnimatedOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {boolean} [opt.singleFrame=false] - Whether to encode a single frame (default is false).
 * @param {boolean} [opt.skipExif=false] - Whether to skip embedding EXIF metadata (default is false).
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeTiff(opt: EncodeAnimatedOptions): Uint8Array {
  const singleFrame = opt.singleFrame ?? false;
  const skipExif = opt.skipExif ?? false;
  return new TiffEncoder().encode({
    image: opt.image,
    singleFrame: singleFrame,
    skipExif: skipExif,
  });
}

/**
 * Decode a Photoshop PSD formatted image.
 *
 * @param {DecodeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodePsd(opt: DecodeOptions): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new PsdDecoder().decode({
    bytes: dataUint8,
  });
}

/**
 * Decode a BMP formatted image.
 *
 * @param {DecodeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeBmp(opt: DecodeOptions): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new BmpDecoder().decode({
    bytes: dataUint8,
  });
}
/**
 * Encode an image to the BMP format.
 *
 * @param {EncodeOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeBmp(opt: EncodeOptions): Uint8Array {
  return new BmpEncoder().encode({
    image: opt.image,
  });
}

/**
 * Decode an ICO image.
 *
 * @param {DecodeImageLargestOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @param {boolean} opt.largest - Whether to decode the largest image in the file.
 * @param {number} opt.frameIndex - The index of the frame to decode.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeIco(
  opt: DecodeImageLargestOptions
): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  const decoder = new IcoDecoder();
  if (opt.largest === true) {
    return decoder.decodeImageLargest(dataUint8);
  }
  return decoder.decode({
    bytes: dataUint8,
    frameIndex: opt.frameIndex,
  });
}

/**
 * Encode an image to the ICO format.
 *
 * @param {EncodeAnimatedOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @param {boolean} opt.singleFrame - Whether to encode a single frame (default is false).
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeIco(opt: EncodeAnimatedOptions): Uint8Array {
  const singleFrame = opt.singleFrame ?? false;
  return new IcoEncoder().encode({
    image: opt.image,
    singleFrame: singleFrame,
  });
}

/**
 * Encode a list of images to the ICO format.
 *
 * @param {EncodeIcoImagesOptions} opt - Options for encoding the images.
 * @param {MemoryImage[]} opt.images - The list of MemoryImages to encode.
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeIcoImages(opt: EncodeIcoImagesOptions): Uint8Array {
  return new IcoEncoder().encodeImages(opt.images);
}

/**
 * Decode an PVR image.
 *
 * @param {DecodeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodePvr(opt: DecodeOptions): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new PvrDecoder().decode({
    bytes: dataUint8,
  });
}

/**
 * Encode an image to the PVR format.
 *
 * @param {EncodeOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodePvr(opt: EncodeOptions): Uint8Array {
  return new PvrEncoder().encode({
    image: opt.image,
  });
}

/**
 * Decode a farbfeld formatted image.
 *
 * @param {DecodeOptions} opt - Options for decoding the image.
 * @param {Uint8Array} opt.data - The image file bytes.
 * @returns {MemoryImage | undefined} The decoded MemoryImage or undefined if decoding fails.
 */
export function decodeFarbfeld(opt: DecodeOptions): MemoryImage | undefined {
  const dataUint8 = new Uint8Array(opt.data);
  return new FarbfeldDecoder().decode({
    bytes: dataUint8,
  });
}

/**
 * Encode an image to the farbfeld format, storing 16 bits per RGBA channel.
 *
 * @param {EncodeOptions} opt - Options for encoding the image.
 * @param {MemoryImage} opt.image - The MemoryImage to encode.
 * @returns {Uint8Array} The encoded image bytes.
 */
export function encodeFarbfeld(opt: EncodeOptions): Uint8Array {
  return new FarbfeldEncoder().encode({
    image: opt.image,
  });
}
