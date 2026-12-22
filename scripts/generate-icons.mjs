// Draws the extension icon (a flat ink tile with a search bar and two result
// rows) and writes it as PNGs. No dependencies: `npm run icons`.

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 48, 128];
const SUPERSAMPLE = 4;
const OUT_DIR = new URL('../extension/icons/', import.meta.url);

const INK = [16, 22, 23];
const WHITE = [255, 255, 255];

// Shapes in unit coordinates: [x0, y0, x1, y1, radius, colour, alpha].
const SHAPES = [
  [0.18, 0.25, 0.82, 0.41, 0.08, WHITE, 255],
  [0.18, 0.51, 0.82, 0.6, 0.045, WHITE, 140],
  [0.18, 0.68, 0.6, 0.77, 0.045, WHITE, 80],
];
const TILE = [0.04, 0.04, 0.96, 0.96, 0.22];

function insideRoundedRect(x, y, [x0, y0, x1, y1, r]) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function sample(x, y) {
  if (!insideRoundedRect(x, y, TILE)) return [0, 0, 0, 0];
  for (const shape of SHAPES) {
    if (!insideRoundedRect(x, y, shape)) continue;
    const [colour, alpha] = [shape[5], shape[6] / 255];
    return [...colour.map((c, i) => Math.round(c * alpha + INK[i] * (1 - alpha))), 255];
  }
  return [...INK, 255];
}

function crc32(buffer) {
  let crc = ~0;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function renderPng(size) {
  const grid = size * SUPERSAMPLE;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < SUPERSAMPLE; sy++) {
        for (let sx = 0; sx < SUPERSAMPLE; sx++) {
          const [r, g, b, a] = sample((x * SUPERSAMPLE + sx + 0.5) / grid, (y * SUPERSAMPLE + sy + 0.5) / grid);
          sum[0] += r * a;
          sum[1] += g * a;
          sum[2] += b * a;
          sum[3] += a;
        }
      }
      const offset = y * (size * 4 + 1) + 1 + x * 4;
      if (sum[3]) {
        raw[offset] = sum[0] / sum[3];
        raw[offset + 1] = sum[1] / sum[3];
        raw[offset + 2] = sum[2] / sum[3];
        raw[offset + 3] = sum[3] / SUPERSAMPLE ** 2;
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  writeFileSync(new URL(`${size}.png`, OUT_DIR), renderPng(size));
  console.log(`extension/icons/${size}.png`);
}
