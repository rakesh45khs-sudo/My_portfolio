import fs from 'node:fs';
import path from 'node:path';
import { pipeline, RawImage } from '@huggingface/transformers';
import sharp from 'sharp';

const OUT_DIR = path.resolve('pipeline_out');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PHOTO_SRC = 'public/assets/aistudio/Gemini_Generated_Image_iu584wiu584wiu58_d7928217.png';
const CLAY_FRONT_SRC = 'public/assets/aistudio/Gemini_Generated_Image_kpmqg7kpmqg7kpmq_40d53c5b.png';
const CLAY_SIDE_SRC = 'public/assets/aistudio/Gemini_Generated_Image_h5s438h5s438h5s4_145ba008.png';

async function runDepth(
  depthEstimator: (img: RawImage) => Promise<{ depth: RawImage }>,
  imgPath: string,
  outPngPath: string,
  outBinPath: string,
) {
  const image = await RawImage.read(imgPath);
  const result = await depthEstimator(image);
  const depthImg = result.depth;
  // Normalize to 0..1 float32 and save grayscale PNG + Float32 bin
  const { width, height, data, channels } = depthImg;
  const floats = new Float32Array(width * height);
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < width * height; i++) {
    const v = data[i * channels];
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const range = maxV - minV || 1;
  const gray = Buffer.alloc(width * height);
  for (let i = 0; i < width * height; i++) {
    const norm = (data[i * channels] - minV) / range;
    floats[i] = norm;
    gray[i] = Math.round(norm * 255);
  }
  fs.writeFileSync(outBinPath, Buffer.from(floats.buffer));
  await sharp(gray, { raw: { width, height, channels: 1 } }).png().toFile(outPngPath);
  return { width, height, floats };
}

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

function morphClose(mask: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const dil = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let found = 0;
      for (let dy = -radius; dy <= radius && !found; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          if (dx * dx + dy * dy <= radius * radius && mask[ny * w + nx]) {
            found = 1;
            break;
          }
        }
      }
      dil[y * w + x] = found;
    }
  }
  const er = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let all = 1;
      for (let dy = -radius; dy <= radius && all; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) {
          all = 0;
          break;
        }
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) {
            all = 0;
            break;
          }
          if (dx * dx + dy * dy <= radius * radius && !dil[ny * w + nx]) {
            all = 0;
            break;
          }
        }
      }
      er[y * w + x] = all;
    }
  }
  return er;
}

function cutoutClayBust(rgb: Buffer, depth: Float32Array, w: number, h: number): Uint8Array {
  const mask = new Uint8Array(w * h);
  // Step 2 rule: grey below 226, ignore soft floor shadow, keep largest shape, fill holes.
  // Also exclude the bottom-right corner watermark region (>88% x, >85% y) and soft floor shadow via depth + luminance.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const d = depth[i];
      // Floor shadows near bottom tend to be very light (gray > 210) and low depth gradient.
      // Use gray < 226 overall, and require stronger foreground (gray < 216 or depth > 0.22) in bottom 15% floor band.
      const inWatermarkCorner = x > w * 0.87 && y > h * 0.82;
      if (inWatermarkCorner) continue;

      if (gray < 226) {
        if (y > h * 0.88 && gray > 206 && d < 0.35) {
          continue; // soft floor shadow
        }
        if (d < 0.14 && gray > 210) {
          continue; // background vignette / shadow
        }
        mask[i] = 1;
      }
    }
  }
  const largest = keepLargestComponent(mask, w, h);
  const filled = fillHoles(largest, w, h);
  return filled;
}

async function main() {
  const photoMeta = await sharp(PHOTO_SRC).metadata();
  const frontMeta = await sharp(CLAY_FRONT_SRC).metadata();
  const sideMeta = await sharp(CLAY_SIDE_SRC).metadata();
  console.log('Input dimensions:', {
    photo: `${photoMeta.width}x${photoMeta.height}`,
    clayFront: `${frontMeta.width}x${frontMeta.height}`,
    claySide: `${sideMeta.width}x${sideMeta.height}`,
  });

  // Step 1: Scale both clay images to 1200x896
  const clayFront1200 = path.join(OUT_DIR, 'clay-front-1200x896.png');
  const claySide1200 = path.join(OUT_DIR, 'clay-side-1200x896.png');
  const photoPrep = path.join(OUT_DIR, 'photo-prep.png');

  await sharp(CLAY_FRONT_SRC)
    .resize(1200, 896, { fit: 'cover', position: 'center' })
    .removeAlpha()
    .png()
    .toFile(clayFront1200);

  await sharp(CLAY_SIDE_SRC)
    .resize(1200, 896, { fit: 'cover', position: 'center' })
    .removeAlpha()
    .png()
    .toFile(claySide1200);

  // Normalize photo to 1280x720 (exact 16:9) for clean fast processing & WebGL texture
  await sharp(PHOTO_SRC)
    .resize(1280, 720, { fit: 'cover', position: 'center' })
    .removeAlpha()
    .png()
    .toFile(photoPrep);

  console.log('Loading Depth Anything V2 Small ONNX...');
  const depthEstimator = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small');

  console.log('Running Depth Anything V2 Small on all 3 images...');
  const dFront = await runDepth(
    depthEstimator as never,
    clayFront1200,
    path.join(OUT_DIR, 'depth-clay-front.png'),
    path.join(OUT_DIR, 'depth-clay-front.bin'),
  );
  const dSide = await runDepth(
    depthEstimator as never,
    claySide1200,
    path.join(OUT_DIR, 'depth-clay-side.png'),
    path.join(OUT_DIR, 'depth-clay-side.bin'),
  );
  const dPhoto = await runDepth(
    depthEstimator as never,
    photoPrep,
    path.join(OUT_DIR, 'depth-photo.png'),
    path.join(OUT_DIR, 'depth-photo.bin'),
  );
  console.log('Depth maps complete:', {
    front: `${dFront.width}x${dFront.height}`,
    side: `${dSide.width}x${dSide.height}`,
    photo: `${dPhoto.width}x${dPhoto.height}`,
  });

  // Step 2: Cut-outs
  const frontRaw = await sharp(clayFront1200).raw().toBuffer();
  const sideRaw = await sharp(claySide1200).raw().toBuffer();

  const frontMask = cutoutClayBust(frontRaw, dFront.floats, 1200, 896);
  const sideMask = cutoutClayBust(sideRaw, dSide.floats, 1200, 896);

  fs.writeFileSync(path.join(OUT_DIR, 'mask-clay-front.bin'), Buffer.from(frontMask));
  fs.writeFileSync(path.join(OUT_DIR, 'mask-clay-side.bin'), Buffer.from(sideMask));

  // Save visual mask overlays on dark purple/slate background to inspect cutouts clearly
  const saveClayCutoutVis = async (rgb: Buffer, mask: Uint8Array, outPath: string) => {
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
  await saveClayCutoutVis(frontRaw, frontMask, path.join(OUT_DIR, 'cutout-clay-front.png'));
  await saveClayCutoutVis(sideRaw, sideMask, path.join(OUT_DIR, 'cutout-clay-side.png'));

  // Photo cutout with soft alpha edge preserving flyaway hair & closed neck-collar gaps
  const PW = 1280;
  const PH = 720;
  const photoRaw = await sharp(photoPrep).raw().toBuffer();

  // Sample average studio backdrop color from top-left and top-right corners
  let bgR = 0,
    bgG = 0,
    bgB = 0,
    bgN = 0;
  for (let y = 10; y < 70; y++) {
    for (let x = 10; x < 70; x++) {
      const i = (y * PW + x) * 3;
      bgR += photoRaw[i];
      bgG += photoRaw[i + 1];
      bgB += photoRaw[i + 2];
      bgN++;
    }
  }
  bgR /= bgN;
  bgG /= bgN;
  bgB /= bgN;

  // Build core foreground mask using Depth Anything V2 + color distance
  const coreMask = new Uint8Array(PW * PH);
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const i = y * PW + x;
      if (x > PW * 0.85 && y > PH * 0.78) continue; // exclude corner Gemini watermark
      const r = photoRaw[i * 3];
      const g = photoRaw[i * 3 + 1];
      const b = photoRaw[i * 3 + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      const d = dPhoto.floats[i];
      // Foreground if depth is clearly closer than studio wall OR bright/skin/shirt pixels
      if (d > 0.24 || (d > 0.14 && dist > 18) || dist > 34) {
        coreMask[i] = 1;
      }
    }
  }

  const largestPhoto = keepLargestComponent(coreMask, PW, PH);
  // Close small neck-collar dark shadow gaps & interior holes
  const closedPhoto = fillHoles(morphClose(largestPhoto, PW, PH, 5), PW, PH);

  // Compute distance from coreMask boundary for soft hair alpha feathering
  const alpha = new Uint8Array(PW * PH);
  const softRadius = 10;
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const i = y * PW + x;
      if (closedPhoto[i]) {
        // Check if near outer edge for slight 1.5px anti-alias, otherwise opaque
        let nearBg = 0;
        for (let dy = -2; dy <= 2 && !nearBg; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= PH) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= PW) continue;
            if (!closedPhoto[ny * PW + nx]) {
              nearBg = 1;
              break;
            }
          }
        }
        if (!nearBg) {
          alpha[i] = 255;
        } else {
          // Soft edge on boundary pixels
          const r = photoRaw[i * 3];
          const g = photoRaw[i * 3 + 1];
          const b = photoRaw[i * 3 + 2];
          const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
          const d = dPhoto.floats[i];
          const a = Math.min(255, Math.max(110, Math.round((dist * 4.5 + d * 200))));
          alpha[i] = a;
        }
      } else {
        // Outside core: keep soft flyaway hair strands within softRadius of head/hair
        let nearCore = false;
        for (let dy = -softRadius; dy <= softRadius && !nearCore; dy += 2) {
          const ny = y + dy;
          if (ny < 0 || ny >= PH) continue;
          for (let dx = -softRadius; dx <= softRadius; dx += 2) {
            const nx = x + dx;
            if (nx < 0 || nx >= PW) continue;
            if (closedPhoto[ny * PW + nx]) {
              nearCore = true;
              break;
            }
          }
        }
        if (nearCore && x > PW * 0.25 && x < PW * 0.75 && y < PH * 0.68) {
          const r = photoRaw[i * 3];
          const g = photoRaw[i * 3 + 1];
          const b = photoRaw[i * 3 + 2];
          const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
          const d = dPhoto.floats[i];
          if (dist > 7 || d > 0.18) {
            alpha[i] = Math.min(220, Math.max(0, Math.round((dist - 5) * 9 + Math.max(0, d - 0.14) * 400)));
          }
        }
      }
    }
  }

  // Write transparent cutout PNG to public/photo-cutout.png
  const photoRgba = Buffer.alloc(PW * PH * 4);
  const photoChecker = Buffer.alloc(PW * PH * 4);
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const i = y * PW + x;
      const a = alpha[i];
      // Slight color decontamination on semi-transparent dark hair edges
      photoRgba[i * 4] = photoRaw[i * 3];
      photoRgba[i * 4 + 1] = photoRaw[i * 3 + 1];
      photoRgba[i * 4 + 2] = photoRaw[i * 3 + 2];
      photoRgba[i * 4 + 3] = a;

      // Checkerboard diagnostic preview
      const chk = ((Math.floor(x / 16) + Math.floor(y / 16)) % 2 === 0) ? 45 : 68;
      const af = a / 255;
      photoChecker[i * 4] = Math.round(photoRaw[i * 3] * af + chk * (1 - af));
      photoChecker[i * 4 + 1] = Math.round(photoRaw[i * 3 + 1] * af + chk * (1 - af));
      photoChecker[i * 4 + 2] = Math.round(photoRaw[i * 3 + 2] * af + chk * (1 - af));
      photoChecker[i * 4 + 3] = 255;
    }
  }
  await sharp(photoRgba, { raw: { width: PW, height: PH, channels: 4 } })
    .png()
    .toFile(path.resolve('public/photo-cutout.png'));
  await sharp(photoChecker, { raw: { width: PW, height: PH, channels: 4 } })
    .png()
    .toFile(path.join(OUT_DIR, 'cutout-photo-preview.png'));

  console.log('Step 1 & 2 complete!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
