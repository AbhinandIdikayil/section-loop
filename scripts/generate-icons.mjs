// Generates public/icons/icon-{16,32,48,128}.png — a rounded dark square with a red loop ring.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(resolve(root, 'public/icons'), { recursive: true });

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function png(size) {
  const px = Buffer.alloc(size * size * 4);
  const set = (x, y, [r, g, b, a]) => {
    const i = (y * size + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  };
  const radius = size * 0.22;
  const cx = size / 2, cy = size / 2;
  const ringR = size * 0.28, ringW = Math.max(1.5, size * 0.075);
  const bg = [18, 18, 18, 255];
  const accent = [255, 62, 48, 255];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // rounded-rect background
      const dx = Math.max(Math.abs(x + 0.5 - cx) - (size / 2 - radius), 0);
      const dy = Math.max(Math.abs(y + 0.5 - cy) - (size / 2 - radius), 0);
      const inRound = Math.hypot(dx, dy) <= radius;
      if (!inRound) { set(x, y, [0, 0, 0, 0]); continue; }
      // ring with a gap at the upper-right (loop arrow feel)
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      let inside = Math.abs(d - ringR) <= ringW;
      if (inside) {
        const ang = Math.atan2(y + 0.5 - cy, x + 0.5 - cx); // -pi..pi
        if (ang > -1.35 && ang < -0.35) inside = false; // gap
      }
      set(x, y, inside ? accent : bg);
    }
  }
  // arrowhead triangle at gap top end
  const tipA = -0.35;
  const tx = cx + Math.cos(tipA) * ringR, ty = cy + Math.sin(tipA) * ringR;
  const s = Math.max(2, size * 0.11);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const inTri =
      x >= tx - s && x <= tx + s * 0.6 &&
      Math.abs(y - ty) <= (s * 0.75) * (1 - (x - (tx - s)) / (s * 1.6));
    if (inTri) set(x, y, accent);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(root, `public/icons/icon-${size}.png`), png(size));
  console.log(`icon-${size}.png written`);
}
