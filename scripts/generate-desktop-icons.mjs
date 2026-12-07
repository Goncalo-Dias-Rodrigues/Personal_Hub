import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 256;
const outDir = path.resolve(process.cwd(), 'electron', 'assets');
fs.mkdirSync(outDir, { recursive: true });

// CRC32 helper for PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundedRectSDF(x, y, cx, cy, hw, hh, r) {
  const dx = Math.abs(x - cx) - hw + r;
  const dy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));

for (let y = 0; y < SIZE; y++) {
  const rowOffset = y * (SIZE * 4 + 1);
  raw[rowOffset] = 0; // filter none

  for (let x = 0; x < SIZE; x++) {
    const px = rowOffset + 1 + x * 4;
    const outerDist = roundedRectSDF(x + 0.5, y + 0.5, 128, 128, 112, 112, 52);

    if (outerDist > 1) {
      raw[px] = 0;
      raw[px + 1] = 0;
      raw[px + 2] = 0;
      raw[px + 3] = 0;
      continue;
    }

    const alpha = clamp(1 - outerDist, 0, 1);

    // Metallic bezel ring (outerDist between -8 and 0)
    let r = 12;
    let g = 18;
    let b = 32;

    const grad = (x + y) / (SIZE * 2);
    if (outerDist > -7.5) {
      const sheen = 100 + Math.round(90 * (1 - Math.abs(grad - 0.45) * 1.4));
      r = clamp(sheen - 10, 70, 210);
      g = clamp(sheen, 80, 220);
      b = clamp(sheen + 15, 95, 235);
    } else {
      // Deep obsidian gradient background
      r = Math.round(17 - grad * 8);
      g = Math.round(24 - grad * 11);
      b = Math.round(39 - grad * 17);

      // Cobalt inner grid frame
      const frameDist = Math.abs(roundedRectSDF(x + 0.5, y + 0.5, 128, 128, 84, 84, 28));
      const inGrid =
        x >= 44 && x <= 212 && y >= 44 && y <= 212 && roundedRectSDF(x + 0.5, y + 0.5, 128, 128, 84, 84, 28) <= 0;

      const isGridLine =
        inGrid &&
        (Math.abs(x - 86) <= 1.2 ||
          Math.abs(x - 128) <= 1.2 ||
          Math.abs(x - 170) <= 1.2 ||
          Math.abs(y - 86) <= 1.2 ||
          Math.abs(y - 128) <= 1.2 ||
          Math.abs(y - 170) <= 1.2);

      if (frameDist <= 1.6) {
        r = 37;
        g = 99;
        b = 235;
      } else if (isGridLine) {
        r = 30;
        g = 64;
        b = 155;
      }

      // Warm amber center time block
      const blockDist = roundedRectSDF(x + 0.5, y + 0.5, 128, 128, 32, 14, 6);
      if (blockDist <= 0.5) {
        const blockAlpha = clamp(1 - blockDist, 0, 1);
        r = Math.round(r * (1 - blockAlpha) + 245 * blockAlpha);
        g = Math.round(g * (1 - blockAlpha) + 158 * blockAlpha);
        b = Math.round(b * (1 - blockAlpha) + 11 * blockAlpha);
      }
    }

    raw[px] = r;
    raw[px + 1] = g;
    raw[px + 2] = b;
    raw[px + 3] = Math.round(alpha * 255);
  }
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const idat = zlib.deflateSync(raw, { level: 9 });
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  makeChunk('IHDR', ihdr),
  makeChunk('IDAT', idat),
  makeChunk('IEND', Buffer.alloc(0)),
]);

fs.writeFileSync(path.join(outDir, 'icon.png'), png);

// Wrap 256x256 PNG inside a valid Windows .ICO container (Vista+ PNG-in-ICO format)
const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0); // reserved
icoHeader.writeUInt16LE(1, 2); // icon type
icoHeader.writeUInt16LE(1, 4); // image count

const icoEntry = Buffer.alloc(16);
icoEntry[0] = 0; // 0 = 256px width
icoEntry[1] = 0; // 0 = 256px height
icoEntry[2] = 0; // color palette
icoEntry[3] = 0; // reserved
icoEntry.writeUInt16LE(1, 4); // color planes
icoEntry.writeUInt16LE(32, 6); // bpp
icoEntry.writeUInt32LE(png.length, 8);
icoEntry.writeUInt32LE(22, 12); // image data offset

fs.writeFileSync(path.join(outDir, 'icon.ico'), Buffer.concat([icoHeader, icoEntry, png]));
console.log('Generated electron/assets/icon.png and electron/assets/icon.ico');
