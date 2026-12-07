/**
 * Draws the toolbar icons (no image tools needed): a blue rounded square with three meter bars, the last one
 * nearly full in orange. Run: node tools/make-icons.mjs
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "icons");

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y);
      const i = y * (size * 4 + 1) + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

/** How much of a pixel lies inside a rounded rectangle (4x4 samples, for smooth edges). */
function cover(x, y, rx, ry, rw, rh, rad) {
  let n = 0;
  for (let sy = 0; sy < 4; sy++)
    for (let sx = 0; sx < 4; sx++) {
      const px = x + (sx + 0.5) / 4;
      const py = y + (sy + 0.5) / 4;
      if (px < rx || py < ry || px > rx + rw || py > ry + rh) continue;
      const cx = Math.min(Math.max(px, rx + rad), rx + rw - rad);
      const cy = Math.min(Math.max(py, ry + rad), ry + rh - rad);
      if ((px - cx) ** 2 + (py - cy) ** 2 <= rad * rad) n++;
    }
  return n / 16;
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));

function icon(size) {
  const s = size;
  const bars = [
    [0.55, [255, 255, 255]],
    [0.75, [255, 255, 255]],
    [0.9, [254, 147, 57]]
  ];
  const pad = s * 0.2;
  const barH = s * 0.13;
  const gap = (s - 2 * pad - 3 * barH) / 2;
  return png(s, (x, y) => {
    const bg = cover(x, y, 0, 0, s, s, s * 0.22);
    if (!bg) return [0, 0, 0, 0];
    const t = (x + y) / (2 * s);
    let c = mix([3, 45, 96], [11, 92, 171], t);
    bars.forEach(([fill, col], i) => {
      const by = pad + i * (barH + gap);
      const track = cover(x, y, pad, by, s - 2 * pad, barH, barH / 2);
      if (track) c = mix(c, [255, 255, 255], track * 0.28);
      const f = cover(x, y, pad, by, (s - 2 * pad) * fill, barH, barH / 2);
      if (f) c = mix(c, col, f);
    });
    return [...c, Math.round(bg * 255)];
  });
}

fs.mkdirSync(OUT, { recursive: true });
for (const s of [16, 32, 48, 128]) fs.writeFileSync(path.join(OUT, `icon${s}.png`), icon(s));
console.log("icons written to", OUT);
