import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.resolve('pipeline_out');

function keepLargestComponent(mask: Uint8Array, w: number, h: number): Uint8Array {
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let bestCount = 0;
  let bestComp: number[] = [];

  for (let i = 0; i < w * h; i++) {
    if (mask[i] === 0 || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    const comp: number[] = [];
    while (head < tail) {
      const idx = queue[head++];
      comp.push(idx);
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0 && mask[idx - 1] && !visited[idx - 1]) {
        visited[idx - 1] = 1;
        queue[tail++] = idx - 1;
      }
      if (x < w - 1 && mask[idx + 1] && !visited[idx + 1]) {
        visited[idx + 1] = 1;
        queue[tail++] = idx + 1;
      }
      if (y > 0 && mask[idx - w] && !visited[idx - w]) {
        visited[idx - w] = 1;
        queue[tail++] = idx - w;
      }
      if (y < h - 1 && mask[idx + w] && !visited[idx + w]) {
        visited[idx + w] = 1;
        queue[tail++] = idx + w;
      }
    }
    if (comp.length > bestCount) {
      bestCount = comp.length;
      bestComp = comp;
    }
  }
  const out = new Uint8Array(w * h);
  for (const idx of bestComp) out[idx] = 1;
  return out;
}

function fillHoles(mask: Uint8Array, w: number, h: number): Uint8Array {
  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfBg = (idx: number) => {
    if (mask[idx] === 0 && bg[idx] === 0) {
      bg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x);
    pushIfBg((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    pushIfBg(y * w);
    pushIfBg(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) pushIfBg(idx - 1);
    if (x < w - 1) pushIfBg(idx + 1);
    if (y > 0) pushIfBg(idx - w);
    if (y < h - 1) pushIfBg(idx + w);
  }

  const out = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    out[i] = bg[i] ? 0 : 1;
  }
  return out;
}

function refineClayMask(rgb: Buffer, w: number, h: number, isSide: boolean): Uint8Array {
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      if (x > w * 0.90 && y > h * 0.80 && gray > 212) continue; // watermark corner only

      // Clay has warm neutral-beige tint; white studio floor & cast shadow are brighter near bottom
      // In bottom floor-shadow zone, require darker threshold so soft cast shadow is ignored
      let thresh = 226;
      if (isSide && y > h * 0.85) {
        // Notice the soft cast shadow tail extends right of x > 0.74*w on the side view
        thresh = x > w * 0.73 ? 196 : 214;
      } else if (!isSide && y > h * 0.90) {
        thresh = 216;
      }
      if (gray < thresh) {
        mask[i] = 1;
      }
    }
  }
  const largest = keepLargestComponent(mask, w, h);
  return fillHoles(largest, w, h);
}

async function main() {
  const frontRaw = await sharp(path.join(OUT_DIR, 'clay-front-1200x896.png')).raw().toBuffer();
  const sideRaw = await sharp(path.join(OUT_DIR, 'clay-side-1200x896.png')).raw().toBuffer();

  const frontMask = refineClayMask(frontRaw, 1200, 896, false);
  const sideMask = refineClayMask(sideRaw, 1200, 896, true);

  fs.writeFileSync(path.join(OUT_DIR, 'mask-clay-front.bin'), Buffer.from(frontMask));
  fs.writeFileSync(path.join(OUT_DIR, 'mask-clay-side.bin'), Buffer.from(sideMask));

  const saveVis = async (rgb: Buffer, mask: Uint8Array, outPath: string) => {
    const rgba = Buffer.alloc(1200 * 896 * 4);
    for (let i = 0; i < 1200 * 896; i++) {
      if (mask[i]) {
        rgba[i * 4] = rgb[i * 3];
        rgba[i * 4 + 1] = rgb[i * 3 + 1];
        rgba[i * 4 + 2] = rgb[i * 3 + 2];
        rgba[i * 4 + 3] = 255;
      } else {
        rgba[i * 4] = 24;
        rgba[i * 4 + 1] = 24;
        rgba[i * 4 + 2] = 32;
        rgba[i * 4 + 3] = 255;
      }
    }
    await sharp(rgba, { raw: { width: 1200, height: 896, channels: 4 } }).png().toFile(outPath);
  };

  await saveVis(frontRaw, frontMask, path.join(OUT_DIR, 'cutout-clay-front.png'));
  await saveVis(sideRaw, sideMask, path.join(OUT_DIR, 'cutout-clay-side.png'));
  console.log('Clay cutouts refined!');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
