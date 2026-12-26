<!-- @format -->

# 📋 Table of Contents

- [**Introduction**](#introduction)
- [**Supported Image Formats**](#supported-image-formats)
- [**Usage Examples**](#usage-examples)
- [**Documentation**](#documentation)
- [**Performance Considerations**](#performance-considerations)
- [**Testing**](#testing)
- [**Contributing**](#contributing)
- [**Support the Project**](#support-the-project)
- [**License**](#license)
- [**Useful Links**](#useful-links)

<h1 id="introduction">🌟 Introduction</h1>

Welcome to **image-in-browser**! This powerful NPM package allows you to effortlessly load, manipulate, and save images in a variety of formats, all within your browser or Node.js environment - no server-side setup required!

Key Features:

- Fully compatible with both Node.js and browser environments
- Developed entirely in TypeScript, compiled to JavaScript
- No external dependencies - lightweight and efficient
- A modern ES (ECMAScript) module for seamless integration
- Reads and writes a wide range of image formats, including animated GIF, APNG and WebP, multi-page TIFF and Farbfeld
- WebP encoding in both lossless and lossy modes
- Unified `MemoryImage` model with 12 pixel formats (uint1–uint32, int8–int32, float16–float64), grayscale+alpha support, palettes and multi-frame animation
- 40+ filters and 16 transforms for resizing with Lanczos or filtered downscaling, cropping (including circles and squircles), rotating, blurring, white balance, barrel distortion, gradient fills, dithering, quantization and tone mapping
- Drawing and compositing with blend modes, linear/radial gradients and optional linear-light (`linearBlend`) blending
- EXIF metadata for JPEG, PNG, TIFF and WebP, ICC profiles for JPEG, PNG and WebP, and PNG cICP/physical-size chunks
- Automatic format detection, plus decode/encode helpers by MIME type or file name
- Guards against oversized or malformed images, and decodes JPEG at 1/2, 1/4 or 1/8 scale for fast thumbnails

Whether you're working with static images or animated graphics, this library is perfect for projects where you want to keep your code isolated from the underlying system.

> 💖 **If image-in-browser saves you time, you can chip in with crypto.** [Ways to donate →](https://github.com/yegor-pelykh/image-in-browser/blob/main/DONATE.md)

<h1 id="supported-image-formats">🖼️ Supported Image Formats</h1>

**image-in-browser** provides extensive support for various image formats, allowing for both reading and writing capabilities. Below is a detailed overview of each supported format, including specific nuances and additional information.

| Format                   | Read Support | Write Support | Notes                                                                                                                                                                                                                                                                 |
| :----------------------- | :----------- | :------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **BMP**                  | ✅ Yes       | ✅ Yes        | Bitmap Image File, a common raster image format often used in Windows environments. Supports uncompressed, bitfield and RLE4/RLE8 decoding.                                                                                                                           |
| **Farbfeld**             | ✅ Yes       | ✅ Yes        | Simple lossless 16-bit RGBA raw image format (`.ff`). Always read and written as four 16-bit channels.                                                                                                                                                                |
| **GIF** / animated GIF   | ✅ Yes       | ✅ Yes        | Graphics Interchange Format, widely known for supporting animation and transparency. It uses a palette of up to 256 colors.                                                                                                                                           |
| **ICO**                  | ✅ Yes       | ✅ Yes        | Microsoft Icon format, primarily used for favicons, application icons, and cursors within Windows operating systems. It can store multiple images of different sizes and color depths.                                                                                |
| **JPG** / JPEG           | ✅ Yes       | ✅ Yes        | Joint Photographic Experts Group, a widely used lossy compression format, ideal for photographs and complex images where file size is a primary concern. It achieves small file sizes by selectively discarding visual information.                                   |
| **PNG** / animated APNG  | ✅ Yes       | ✅ Yes        | Portable Network Graphics, a lossless compression format that supports transparency (alpha channel), EXIF metadata and animation (APNG). Excellent for web graphics, logos, and images requiring sharp edges.                                                         |
| **TGA**                  | ✅ Yes       | ✅ Yes        | Truevision Targa (TGA), an older raster graphics file format often used in 3D animation, video games, and professional image editing for storing raw image data.                                                                                                      |
| **PVR**                  | ✅ Yes       | ✅ Yes        | PowerVR Texture, a texture compression format specifically designed for PowerVR graphics processors. It's commonly used in mobile and embedded graphics applications for efficient texture rendering.                                                                 |
| **TIFF**                 | ✅ Yes       | ✅ Yes        | Tagged Image File Format, a highly flexible and versatile format for storing raster images, often used in professional photography, scanning, and printing. Supports multi-page files, low-bit data, predictors and JPEG, CCITT, LZW, Deflate and PackBits compression. |
| **WEBP** / animated WEBP | ✅ Yes       | ✅ Yes        | A modern image format developed by Google, offering superior compression for both lossy and lossless images, often resulting in smaller file sizes compared to JPEG and PNG. It also supports animation and alpha transparency.                                       |
| **PNM** / PBM, PGM, PPM  | ✅ Yes       | ❌ No         | Portable Anymap format family, which includes Portable Bitmap (PBM), Portable Graymap (PGM), and Portable Pixmap (PPM). These are simple, uncompressed image formats often used for basic image manipulation and conversions.                                         |
| **PSD**                  | ✅ Yes       | ❌ No         | Adobe Photoshop Document, the native file format for Adobe Photoshop. It can store image layers, adjustments, masks, and other Photoshop-specific features. This package supports reading the flattened image data.                                                   |
| **CUR**                  | ❌ No        | ✅ Yes        | Microsoft Cursor format, used for custom static or animated mouse cursors within Windows. Unlike ICO, CUR files are specifically designed for cursor usage and include a "hot spot" (the pixel that defines the exact click point).                                   |

<h1 id="usage-examples">💡 Usage Examples</h1>

Want to see **image-in-browser** in action? Check out our dedicated repository for practical examples and code snippets:

[**image-in-browser.examples**](https://github.com/yegor-pelykh/image-in-browser.examples/tree/main/examples) (_GitHub_)

This repository will continue to grow, providing you with more examples over time.

<h1 id="documentation">📚 Documentation</h1>

For comprehensive documentation on how to use the package, please visit our [**Wiki**](https://github.com/yegor-pelykh/image-in-browser/wiki).

<h1 id="performance-considerations">⚙️ Performance Considerations</h1>

Please note that while **image-in-browser** is a versatile library, its performance may not match that of native libraries, as it is entirely written in TypeScript. Keep this in mind when planning your projects.

<h1 id="testing">🧪 Testing</h1>

The project includes a comprehensive suite of tests to ensure functionality and reliability. To run the tests, use the following command:

```bash
npm run test:all
```

This will execute all test cases defined in the project.

<h1 id="contributing">🤝 Contributing</h1>

We believe that contributions are the heart of the open-source community! Your input can help make **image-in-browser** even better.

Please read [**CONTRIBUTING.md**](https://github.com/yegor-pelykh/image-in-browser/blob/main/CONTRIBUTING.md) for the full guide (development setup, project layout, coding rules, tests and pull request process). All participants are expected to follow our [**Code of Conduct**](https://github.com/yegor-pelykh/image-in-browser/blob/main/CODE_OF_CONDUCT.md).

Your support is greatly appreciated!

<h1 id="support-the-project">💖 Support the Project</h1>

**image-in-browser** is free, MIT-licensed, and has no ads, telemetry, or paid tier. I maintain it in my spare time.

If it saved you an afternoon, you can support it with crypto. Donations are optional and don't buy features or priority - the library stays free for everyone.

[**Ways to donate, QR codes, and a few honest answers →**](https://github.com/yegor-pelykh/image-in-browser/blob/main/DONATE.md)

💵 Least hassle: **USDT (TRC-20)** `TPTdByy4nWFB9zRxQEqyfQHZFdpX23qjW9`

Not planning to donate? A ⭐, a bug report, or sharing the project helps too.

<h1 id="license">📜 License</h1>

This project is licensed under the MIT License. See the [**LICENSE.md**](https://github.com/yegor-pelykh/image-in-browser/blob/main/LICENSE.md) file for details.

<h1 id="useful-links">🔗 Useful Links</h1>

Check out our NPM repository for more information:

<a href="https://www.npmjs.com/package/image-in-browser"><img src="https://nodei.co/npm/image-in-browser.svg?color=brightgreen"></a>
