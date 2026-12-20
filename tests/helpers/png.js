import zlib from 'node:zlib';

/** @type {Buffer} The 8-byte PNG signature. */
const PNG_SIGNATURE = Buffer.from([
   137,
   80,
   78,
   71,
   13,
   10,
   26,
   10,
]);

/**
 * The CRC-32 lookup table: entry n is the remainder of the byte n divided by the polynomial 0xEDB88320 (the reversed
 * form of x^32 + x^26 + x^23 + x^22 + x^16 + x^12 + x^11 + x^10 + x^8 + x^7 + x^5 + x^4 + x^2 + x + 1). Algorithm:
 * the PNG specification, ISO/IEC 15948:2004, Annex D, "Sample cyclic redundancy code implementation".
 * @type {Uint32Array}
 */
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
   /** @type {number} The running remainder of byte n. */
   let remainder = n;
   for (let bit = 0; bit < 8; bit++) {
      remainder = remainder & 1 ? 0xedb88320 ^ (remainder >>> 1) : remainder >>> 1;
   }
   CRC_TABLE[n] = remainder >>> 0;
}

/**
 * The CRC-32 of some bytes (ISO/IEC 15948:2004, Annex D): start from all ones, fold each byte through the table and
 * invert the result.
 * @param {Buffer} bytes - The bytes to check.
 * @returns {number} The unsigned 32-bit CRC.
 */
export function crc32(bytes) {
   /** @type {number} The running CRC. */
   let crc = 0xffffffff;
   for (const byte of bytes) {
      crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
   }
   return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Build one PNG chunk: the data length, the type, the data and the CRC of the type and data.
 * @param {string} type - The 4-letter chunk type.
 * @param {Buffer} data - The bytes the chunk carries.
 * @returns {Buffer} The chunk bytes.
 */
function chunk(type, data) {
   /** @type {Buffer} The type and data, the bytes the CRC covers. */
   const body = Buffer.concat([
      Buffer.from(type, 'latin1'),
      data,
   ]);
   /** @type {Buffer} The 4-byte length. */
   const length = Buffer.alloc(4);
   length.writeUInt32BE(data.length);
   /** @type {Buffer} The 4-byte CRC. */
   const crc = Buffer.alloc(4);
   crc.writeUInt32BE(crc32(body));
   return Buffer.concat([
      length,
      body,
      crc,
   ]);
}

/**
 * Encode an image as an 8-bit RGBA PNG: the signature, an IHDR chunk, one IDAT chunk of the zlib-deflated scanlines
 * (each scanline starts with filter byte 0, no filtering) and an IEND chunk.
 * @param {import('./syntheticImage.js').RgbaImage} image - The image to encode.
 * @returns {Buffer} The PNG file bytes.
 */
export function encodePng(image) {
   /** @type {Buffer} The IHDR data: width, height, bit depth 8, colour type 6, and the default methods. */
   const header = Buffer.alloc(13);
   header.writeUInt32BE(image.width, 0);
   header.writeUInt32BE(image.height, 4);
   header[8] = 8;
   header[9] = 6;
   /** @type {number} The bytes of one scanline: the filter byte and the pixels. */
   const stride = 1 + image.width * 4;
   /** @type {Buffer} The scanlines. */
   const raw = Buffer.alloc(stride * image.height);
   for (let y = 0; y < image.height; y++) {
      Buffer.from(image.data.buffer, image.data.byteOffset + y * image.width * 4, image.width * 4)
         .copy(raw, y * stride + 1);
   }
   return Buffer.concat([
      PNG_SIGNATURE,
      chunk('IHDR', header),
      chunk('IDAT', zlib.deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
   ]);
}
