// Builds the Chrome extension into dist/: background.js (service worker), content.js (every frame), manifest and icons.
// The server zips dist/ for GET /api/extension/download (adding site.json with the site's address).
import { build } from 'esbuild';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { deflateSync, crc32 } from 'node:zlib';

const dist = new URL('./dist/', import.meta.url);
await rm(dist, { recursive: true, force: true });
await mkdir(new URL('icons/', dist), { recursive: true });

const common = { bundle: true, target: 'chrome120', minify: true, legalComments: 'none', logLevel: 'warning' };
await build({ ...common, entryPoints: [new URL('./src/background.ts', import.meta.url).pathname], outfile: new URL('background.js', dist).pathname, format: 'iife' });
await build({ ...common, entryPoints: [new URL('./src/content.ts', import.meta.url).pathname], outfile: new URL('content.js', dist).pathname, format: 'iife' });
await copyFile(new URL('./manifest.json', import.meta.url), new URL('manifest.json', dist));

// Icon: a rounded square in the brand colour with a white "G" ring (drawn pixel by pixel, no image tools needed).
function png(size) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const r = size * 0.22;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      const cx = Math.min(Math.max(x + 0.5, r), size - r);
      const cy = Math.min(Math.max(y + 0.5, r), size - r);
      const inside = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r;
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      const d = Math.hypot(dx, dy) / size;
      const angle = Math.atan2(dy, dx);
      const ring = d > 0.2 && d < 0.32 && !(angle > -0.9 && angle < 0.1);
      const bar = dy > -size * 0.03 && dy < size * 0.06 && dx > 0 && dx < size * 0.32 && d < 0.32;
      const white = ring || bar;
      raw[i] = white ? 255 : 0x6d;
      raw[i + 1] = white ? 255 : 0x5d;
      raw[i + 2] = white ? 255 : 0xfc;
      raw[i + 3] = inside ? 255 : 0;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const size of [16, 48, 128]) await writeFile(new URL(`icons/${size}.png`, dist), png(size));
console.log('extension built: extension/dist');
