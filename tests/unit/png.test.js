import { describe, it, expect } from 'vitest';
import zlib from 'node:zlib';
import { pngSize } from '../e2e/mcp.js';
import { crc32, encodePng } from '../helpers/png.js';
import { addNoise, blankImage } from '../helpers/syntheticImage.js';

/**
 * Split a PNG into its chunks.
 * @param {Buffer} png - The PNG bytes.
 * @returns {{ type: string, data: Buffer, crc: number }[]} The chunks in file order.
 */
function readChunks(png) {
   /** @type {{ type: string, data: Buffer, crc: number }[]} The chunks read so far. */
   const chunks = [];
   /** @type {number} The offset of the next chunk, after the 8-byte signature. */
   let offset = 8;
   while (offset < png.length) {
      /** @type {number} The data length of this chunk. */
      const length = png.readUInt32BE(offset);
      chunks.push({
         type: png.toString('latin1', offset + 4, offset + 8),
         data: png.subarray(offset + 8, offset + 8 + length),
         crc: png.readUInt32BE(offset + 8 + length),
      });
      offset += 12 + length;
   }
   return chunks;
}

describe('encodePng', () => {
   it('writes a PNG whose IHDR holds the size', () => {
      /** @type {Buffer} The encoded image. */
      const png = encodePng(blankImage(3, 2));
      expect(png.subarray(0, 8)).toEqual(Buffer.from([
         137,
         80,
         78,
         71,
         13,
         10,
         26,
         10,
      ]));
      expect([
         png.readUInt32BE(16),
         png.readUInt32BE(20),
      ]).toEqual([
         3,
         2,
      ]);
      expect([
         png[24],
         png[25],
      ]).toEqual([
         8,
         6,
      ]);
   });

   it('round-trips through zlib inflate to the same pixels', () => {
      /** @type {import('../helpers/syntheticImage.js').RgbaImage} A noisy image. */
      const image = blankImage(5, 4);
      addNoise(image, 20, 7);
      /** @type {{ type: string, data: Buffer, crc: number }[]} The chunks of the encoded image. */
      const chunks = readChunks(encodePng(image));
      expect(chunks.map((chunk) => chunk.type)).toEqual([
        'IHDR',
        'IDAT',
        'IEND',
      ]);
      /** @type {Buffer} The inflated scanlines. */
      const raw = zlib.inflateSync(chunks[1].data);
      /** @type {number} The bytes of one scanline: the filter byte and 5 RGBA pixels. */
      const stride = 1 + 5 * 4;
      expect(raw.length).toBe(stride * 4);
      for (let y = 0; y < 4; y++) {
         expect(raw[y * stride]).toBe(0);
         expect([...raw.subarray(y * stride + 1, (y + 1) * stride)]).toEqual(
            [...image.data.subarray(y * 5 * 4, (y + 1) * 5 * 4)],
         );
      }
   });

   it('stores the CRC-32 of each chunk type and data', () => {
      /** @type {{ type: string, data: Buffer, crc: number }[]} The chunks of an encoded image. */
      const chunks = readChunks(encodePng(blankImage(2, 2)));
      // The CRC-32 of the empty IEND chunk is the well-known constant 0xAE426082.
      expect(chunks[2].crc).toBe(0xae426082);
      expect(zlib.crc32(Buffer.concat([
         Buffer.from('IHDR'),
         chunks[0].data,
      ]))).toBe(chunks[0].crc);
      expect(zlib.crc32(Buffer.concat([
         Buffer.from('IDAT'),
         chunks[1].data,
      ]))).toBe(chunks[1].crc);
   });

   it('the helper CRC-32 gives the standard check value and 0 for no bytes', () => {
      expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
      expect(crc32(Buffer.alloc(0))).toBe(0);
   });

   it('pngSize reads the width and height of a base64 PNG', () => {
      expect(pngSize(encodePng(blankImage(7, 3)).toString('base64'))).toEqual({
         width: 7,
         height: 3,
      });
   });
});
