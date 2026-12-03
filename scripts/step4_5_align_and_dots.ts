import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.resolve('pipeline_out');
const CW = 1200;
const CH = 896;
const PW = 1280;
const PH = 720;
const ASPECT = PW / PH; // 16/9 = 1.7777778
const TARGET_DOTS = 78000;

interface Span {
  left: number;
  right: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getSpans(mask: Uint8Array, w: number, h: number) {
  let yMin = h,
    yMax = -1,
    xMin = w,
    xMax = -1;
  const spans: (Span | null)[] = new Array(h).fill(null);
  for (let y = 0; y < h; y++) {
    let l = -1,
      r = -1;
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) {
        if (l === -1) l = x;
        r = x;
      }
    }
    if (l !== -1) {
      spans[y] = { left: l, right: r };
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
      if (l < xMin) xMin = l;
      if (r > xMax) xMax = r;
    }
  }
  return { xMin, xMax, yMin, yMax, spans };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function gaussianSmooth1D(arr: Float32Array, sigma: number): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const w = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = w;
    sum += w;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;

  const out = new Float32Array(arr.length);
  const n = arr.length;
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let k = -radius; k <= radius; k++) {
      acc += arr[Math.min(n - 1, Math.max(0, i + k))] * kernel[k + radius];
    }
    out[i] = acc;
  }
  return out;
}

// Compute separable 2D masked Gaussian blur (only spreads foreground pixels, prevents bright white bg bleed!)
function maskedGaussian2D(src: Float32Array, mask: Uint8Array, w: number, h: number, sigma: number): Float32Array {
  const rad = Math.max(1, Math.ceil(sigma * 2.5));
  const ker = new Float32Array(rad * 2 + 1);
  for (let i = -rad; i <= rad; i++) ker[i + rad] = Math.exp(-(i * i) / (2 * sigma * sigma));

  const tmpVal = new Float32Array(w * h);
  const tmpW = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let s = 0,
        wt = 0;
      for (let k = -rad; k <= rad; k++) {
        const nx = Math.min(w - 1, Math.max(0, x + k));
        const idx = row + nx;
        if (mask[idx]) {
          const kw = ker[k + rad];
          s += src[idx] * kw;
          wt += kw;
        }
      }
      tmpVal[row + x] = wt > 0 ? s : 0;
      tmpW[row + x] = wt;
    }
  }

  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;
      let s = 0,
        wt = 0;
      for (let k = -rad; k <= rad; k++) {
        const ny = Math.min(h - 1, Math.max(0, y + k));
        const nIdx = ny * w + x;
        const kw = ker[k + rad];
        s += tmpVal[nIdx] * kw;
        wt += tmpW[nIdx] * kw;
      }
      out[idx] = wt > 1e-5 ? s / wt : src[idx];
    }
  }
  return out;
}

// Build rich clay detail brightness map (local contrast + Sobel edges) strictly inside mask
function buildClayBrightnessMap(rgb: Buffer, mask: Uint8Array, w: number, h: number): Float32Array {
  const lum = new Float32Array(w * h);
  // Measure mean & std of clay inside mask for adaptive normalization
  let sum = 0,
    cnt = 0;
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    const g = (0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]) / 255;
    lum[i] = g;
    sum += g;
    cnt++;
  }
  const mean = sum / Math.max(1, cnt);
  const normLum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (mask[i]) {
      normLum[i] = Math.min(1, Math.max(0, 0.5 + (lum[i] - mean) * 3.4));
    }
  }

  const blurWide = maskedGaussian2D(normLum, mask, w, h, 8.0);
  const blurFine = maskedGaussian2D(normLum, mask, w, h, 2.5);

  const out = new Float32Array(w * h);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;

      // Check 4px inner mask boundary so silhouette edge doesn't trigger false white outline
      const interior =
        mask[i - 4] && mask[i + 4] && mask[i - 4 * w] && mask[i + 4 * w] && mask[i - 2 - 2 * w] && mask[i + 2 + 2 * w];

      let sobel = 0;
      if (interior) {
        const gx =
          -normLum[i - w - 1] +
          normLum[i - w + 1] -
          2 * normLum[i - 1] +
          2 * normLum[i + 1] -
          normLum[i + w - 1] +
          normLum[i + w + 1];
        const gy =
          -normLum[i - w - 1] -
          2 * normLum[i - w] -
          normLum[i - w + 1] +
          normLum[i + w - 1] +
          2 * normLum[i + w] +
          normLum[i + w + 1];
        sobel = Math.min(1, Math.hypot(gx, gy) * 1.15);
      }

      const dogCoarse = normLum[i] - blurWide[i];
      const dogFine = normLum[i] - blurFine[i];
      const localContrast = dogCoarse * 1.3 + dogFine * 1.6;

      // Highlight ridges & folds strongly, keep crevices darker so hair strands, collar & folds read clearly
      const b = 0.24 + 0.28 * normLum[i] + 1.15 * localContrast + 0.52 * sobel;
      out[i] = Math.min(1.0, Math.max(0.05, b));
    }
  }
  return out;
}

async function main() {
  // Load mesh + meta from Step 3
  const meta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'bust-meta.json'), 'utf8'));
  const meshBuf = fs.readFileSync(path.join(OUT_DIR, 'bust-mesh.bin'));
  const nVerts = meshBuf.readUInt32LE(0);
  const nTris = meshBuf.readUInt32LE(4);
  const posOffset = 8;
  const normOffset = posOffset + nVerts * 12;
  const idxOffset = normOffset + nVerts * 12;

  const origPos = new Float32Array(nVerts * 3);
  origPos.set(new Float32Array(meshBuf.buffer, meshBuf.byteOffset + posOffset, nVerts * 3));
  const origIdx = new Uint32Array(nTris * 3);
  origIdx.set(new Uint32Array(meshBuf.buffer, meshBuf.byteOffset + idxOffset, nTris * 3));

  // Load cutout photo & clay masks/images
  const photoCutoutRaw = await sharp(path.resolve('public/photo-cutout.png')).ensureAlpha().raw().toBuffer();
  const photoMask = new Uint8Array(PW * PH);
  for (let i = 0; i < PW * PH; i++) {
    photoMask[i] = photoCutoutRaw[i * 4 + 3] > 110 ? 1 : 0;
  }
  const photoInfo = getSpans(photoMask, PW, PH);

  // Locate neck waist & center X on photo
  let pMinNeckW = Infinity;
  let pYNeck = Math.round(PH * 0.56);
  let pHeadCxSum = 0,
    pHeadCxCnt = 0;
  for (let y = Math.round(photoInfo.yMin + 60); y <= Math.round(PH * 0.52); y++) {
    const s = photoInfo.spans[y];
    if (s) {
      pHeadCxSum += 0.5 * (s.left + s.right);
      pHeadCxCnt++;
    }
  }
  const pHeadCx = pHeadCxSum / Math.max(1, pHeadCxCnt);

  for (let y = Math.round(PH * 0.44); y <= Math.round(PH * 0.72); y++) {
    const s = photoInfo.spans[y];
    if (s && s.right - s.left < pMinNeckW) {
      pMinNeckW = s.right - s.left;
      pYNeck = y;
    }
  }
  // Photo chin sits slightly above neck waist overlap (~pYNeck - 8) -> look at clay vs photo head height
  const clayFrontMask = new Uint8Array(fs.readFileSync(path.join(OUT_DIR, 'mask-clay-front.bin')));
  const claySideMask = new Uint8Array(fs.readFileSync(path.join(OUT_DIR, 'mask-clay-side.bin')));
  const clayInfo = getSpans(clayFrontMask, CW, CH);

  const clayHeadH = meta.yNeckFront - meta.frontBounds.yMin;
  const photoHeadH = pYNeck - photoInfo.yMin;
  const initScale = photoHeadH / Math.max(1, clayHeadH);
  const initDx = pHeadCx - meta.headCxFront * initScale; // Wait: we track in photo pixel coordinates directly!

  console.log('Photo landmarks:', {
    yMin: photoInfo.yMin,
    yMax: photoInfo.yMax,
    pYNeck,
    pHeadCx: pHeadCx.toFixed(1),
    initScale: initScale.toFixed(4),
  });

  // Step 4: Exhaustive coarse-to-fine IoU optimization matching Clay Front Head Outline (y <= yNeckFront) to Photo Head Outline (y <= pYNeck)
  // Using actual rasterized projection of our 3D mesh front vertices or clayFrontMask (both match 1:1 on front head!)
  // Let's build a fast foreground projection mask of the 3D mesh itself in clay-front pixel space so IoU matches the 3D bust directly!
  const meshHeadProj = new Uint8Array(CW * CH);
  for (let t = 0; t < nTris; t++) {
    const ia = origIdx[t * 3];
    const ib = origIdx[t * 3 + 1];
    const ic = origIdx[t * 3 + 2];
    const ax = Math.round(origPos[ia * 3] + meta.headCxFront);
    const ay = Math.round(meta.frontCenterY - origPos[ia * 3 + 1]);
    const bx = Math.round(origPos[ib * 3] + meta.headCxFront);
    const by = Math.round(meta.frontCenterY - origPos[ib * 3 + 1]);
    const cx = Math.round(origPos[ic * 3] + meta.headCxFront);
    const cy = Math.round(meta.frontCenterY - origPos[ic * 3 + 1]);
    const minX = Math.max(0, Math.min(ax, bx, cx));
    const maxX = Math.min(CW - 1, Math.max(ax, bx, cx));
    const minY = Math.max(0, Math.min(ay, by, cy));
    const maxY = Math.min(CH - 1, Math.max(ay, by, cy));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        meshHeadProj[y * CW + x] = 1;
      }
    }
  }
  const meshProjInfo = getSpans(meshHeadProj, CW, CH);

  // Measure IoU of head silhouettes (above pYNeck) for candidate (scale, dxPx, dyPx)
  // Mapping from clay-front centered pixel (mx = origX, my = meta.frontCenterY - origY) -> photo pixel:
  // px = pHeadCx + dx + mx * scale
  // py = py0 + dy + (my - meta.frontBounds.yMin) * scale
  const evalHeadIoU = (scale: number, dx: number, dy: number): number => {
    let inter = 0;
    let union = 0;
    const headEndPy = pYNeck + 10;
    const invS = 1 / scale;
    for (let py = Math.max(0, photoInfo.yMin - 30); py <= headEndPy; py += 2) {
      const cy = Math.round(meta.frontBounds.yMin + (py - (photoInfo.yMin + dy)) * invS);
      const bustSpan = cy >= 0 && cy < CH ? meshProjInfo.spans[cy] : null;
      const pSpan = photoInfo.spans[py];
      if (!bustSpan && !pSpan) continue;

      const bL = bustSpan ? pHeadCx + dx + (bustSpan.left - meta.headCxFront) * scale : Infinity;
      const bR = bustSpan ? pHeadCx + dx + (bustSpan.right - meta.headCxFront) * scale : -Infinity;
      const pL = pSpan ? pSpan.left : Infinity;
      const pR = pSpan ? pSpan.right : -Infinity;

      const bW = bR > bL ? bR - bL : 0;
      const pW = pR > pL ? pR - pL : 0;
      const iL = Math.max(bL, pL);
      const iR = Math.min(bR, pR);
      const iW = iR > iL ? iR - iL : 0;

      inter += iW;
      union += bW + pW - iW;
    }
    return union > 0 ? inter / union : 0;
  };

  let bestScale = initScale;
  let bestDx = 0;
  let bestDy = 0;
  let bestIoU = -1;

  for (let s = initScale * 0.86; s <= initScale * 1.14; s += initScale * 0.015) {
    for (let dx = -24; dx <= 24; dx += 3) {
      for (let dy = -24; dy <= 24; dy += 3) {
        const iou = evalHeadIoU(s, dx, dy);
        if (iou > bestIoU) {
          bestIoU = iou;
          bestScale = s;
          bestDx = dx;
          bestDy = dy;
        }
      }
    }
  }
  // Fine search around best
  const cS = bestScale,
    cX = bestDx,
    cY = bestDy;
  for (let s = cS * 0.96; s <= cS * 1.04; s += cS * 0.004) {
    for (let dx = cX - 6; dx <= cX + 6; dx += 1) {
      for (let dy = cY - 6; dy <= cY + 6; dy += 1) {
        const iou = evalHeadIoU(s, dx, dy);
        if (iou > bestIoU) {
          bestIoU = iou;
          bestScale = s;
          bestDx = dx;
          bestDy = dy;
        }
      }
    }
  }
  void initDx;
  console.log(`Optimal Head Alignment: IoU=${(bestIoU * 100).toFixed(2)}%, scale=${bestScale.toFixed(4)}, dx=${bestDx.toFixed(1)}px, dy=${bestDy.toFixed(1)}px`);

  // Compute smooth horizontal shoulder stretch ratio and vertical bottom reach from aligned bust vs photo.png
  // Map each photo pixel row py in [0..PH-1] -> horizontal left/right stretch so shoulders match photo's width!
  const xStretchLeft = new Float32Array(PH).fill(1.0);
  const xStretchRight = new Float32Array(PH).fill(1.0);
  const xCenterShift = new Float32Array(PH).fill(0.0);

  // Measure bottom of aligned torso in photo pixels and map cleanly down past y=720 bottom frame edge
  const bustBotPyAligned = photoInfo.yMin + bestDy + (meta.frontBounds.yMax - meta.frontBounds.yMin) * bestScale - 14 * bestScale;
  const torsoStretchY = (PH + 6 - (pYNeck + 10)) / Math.max(1, bustBotPyAligned - (pYNeck + 10));
  console.log(`Bust bottom before torso Y-fit: ${bustBotPyAligned.toFixed(1)}px (target ${PH - 1}px, torsoStretchY=${torsoStretchY.toFixed(3)})`);

  for (let py = 0; py < PH; py++) {
    // Map photo row back to clay front row accounting for torso Y-fit below neck
    const wTorso = smoothstep(pYNeck - 10, pYNeck + 45, py);
    const pyForClay = py <= pYNeck - 10 ? py : pYNeck + (py - pYNeck) / Math.max(0.5, 1 + (torsoStretchY - 1) * wTorso);
    const cy = Math.round(meta.frontBounds.yMin + (pyForClay - (photoInfo.yMin + bestDy)) / bestScale);
    const bSpan = cy >= 0 && cy < CH ? meshProjInfo.spans[cy] : null;
    const pSpan = photoInfo.spans[py];
    if (bSpan && pSpan && wTorso > 0.001) {
      const bCenterAligned = pHeadCx + bestDx;
      const bHalfL = Math.max(20, bCenterAligned - (bCenterAligned + (bSpan.left - meta.headCxFront) * bestScale));
      const bHalfR = Math.max(20, bCenterAligned + (bSpan.right - meta.headCxFront) * bestScale - bCenterAligned);
      const pHalfL = Math.max(20, bCenterAligned - pSpan.left);
      const pHalfR = Math.max(20, pSpan.right - bCenterAligned);

      const ratioL = Math.min(2.2, Math.max(0.6, pHalfL / bHalfL));
      const ratioR = Math.min(2.2, Math.max(0.6, pHalfR / bHalfR));
      xStretchLeft[py] = 1.0 + (ratioL - 1.0) * wTorso;
      xStretchRight[py] = 1.0 + (ratioR - 1.0) * wTorso;
      xCenterShift[py] = ((pSpan.left + pSpan.right) * 0.5 - bCenterAligned) * wTorso * 0.15;
    }
  }

  const smoothStretchL = gaussianSmooth1D(xStretchLeft, 12);
  const smoothStretchR = gaussianSmooth1D(xStretchRight, 12);
  const smoothShiftX = gaussianSmooth1D(xCenterShift, 12);

  // Transform ALL 3D mesh vertices into Normalized Photo World Coordinates:
  // Height of photo (720px) = 1.0 world unit (y in [-0.5, +0.5], +Y UP)
  // Width of photo (1280px) = 16/9 = 1.77778 world units (x in [-8/9, +8/9], +X RIGHT)
  const worldPos = new Float32Array(nVerts * 3);
  const vertClayPx = new Float32Array(nVerts * 2); // store original clay-front (px, py) per vertex for texture/shading lookup!

  const toPhotoPx = (vx: number, vy: number, vz: number) => {
    const clayPxX = vx + meta.headCxFront;
    const clayPxY = meta.frontCenterY - vy;
    // Aligned photo px before shoulder stretch
    let px = pHeadCx + bestDx + vx * bestScale;
    let py = photoInfo.yMin + bestDy + (clayPxY - meta.frontBounds.yMin) * bestScale;

    // Smoothly fit lower torso down to bottom of photo frame if needed
    const wTorso = smoothstep(pYNeck - 10, pYNeck + 45, py);
    if (wTorso > 0) {
      py = pYNeck + (py - pYNeck) * (1 + (torsoStretchY - 1) * wTorso);
    }

    const pyClamped = Math.min(PH - 1, Math.max(0, Math.round(py)));
    const bCenterAligned = pHeadCx + bestDx;
    const dxCenter = px - bCenterAligned;
    const sFac = dxCenter < 0 ? smoothStretchL[pyClamped] : smoothStretchR[pyClamped];
    px = bCenterAligned + dxCenter * sFac + smoothShiftX[pyClamped];

    // Normalized Three.js coordinates matching photo plane (height = 1.0, aspect = 16/9)
    const wx = (px / PW - 0.5) * ASPECT;
    const wy = 0.5 - py / PH;
    const wz = (vz * bestScale) / PH;
    return { wx, wy, wz, clayPxX, clayPxY, px, py };
  };

  for (let v = 0; v < nVerts; v++) {
    const vx = origPos[v * 3];
    const vy = origPos[v * 3 + 1];
    const vz = origPos[v * 3 + 2];
    const m = toPhotoPx(vx, vy, vz);
    worldPos[v * 3] = m.wx;
    worldPos[v * 3 + 1] = m.wy;
    worldPos[v * 3 + 2] = m.wz;
    vertClayPx[v * 2] = m.clayPxX;
    vertClayPx[v * 2 + 1] = m.clayPxY;
  }

  // Recompute unit vertex normals after shoulder stretching
  const worldNorm = new Float32Array(nVerts * 3);
  for (let t = 0; t < nTris; t++) {
    const a = origIdx[t * 3];
    const b = origIdx[t * 3 + 1];
    const c = origIdx[t * 3 + 2];
    const ax = worldPos[a * 3],
      ay = worldPos[a * 3 + 1],
      az = worldPos[a * 3 + 2];
    const abx = worldPos[b * 3] - ax,
      aby = worldPos[b * 3 + 1] - ay,
      abz = worldPos[b * 3 + 2] - az;
    const acx = worldPos[c * 3] - ax,
      acy = worldPos[c * 3 + 1] - ay,
      acz = worldPos[c * 3 + 2] - az;
    const nxv = aby * acz - abz * acy;
    const nyv = abz * acx - abx * acz;
    const nzv = abx * acy - aby * acx;
    worldNorm[a * 3] += nxv;
    worldNorm[a * 3 + 1] += nyv;
    worldNorm[a * 3 + 2] += nzv;
    worldNorm[b * 3] += nxv;
    worldNorm[b * 3 + 1] += nyv;
    worldNorm[b * 3 + 2] += nzv;
    worldNorm[c * 3] += nxv;
    worldNorm[c * 3 + 1] += nyv;
    worldNorm[c * 3 + 2] += nzv;
  }
  for (let v = 0; v < nVerts; v++) {
    const x = worldNorm[v * 3],
      y = worldNorm[v * 3 + 1],
      z = worldNorm[v * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    worldNorm[v * 3] = x / len;
    worldNorm[v * 3 + 1] = y / len;
    worldNorm[v * 3 + 2] = z / len;
  }

  // Render alignment verification overlay (photo-cutout + aligned front bust outline in glowing crimson)
  const alignVis = Buffer.alloc(PW * PH * 3);
  const bustOutlineMask = new Uint8Array(PW * PH);
  for (let t = 0; t < nTris; t++) {
    const ia = origIdx[t * 3];
    const ib = origIdx[t * 3 + 1];
    const ic = origIdx[t * 3 + 2];
    const toPx = (v: number) => ({
      x: Math.round((worldPos[v * 3] / ASPECT + 0.5) * PW),
      y: Math.round((0.5 - worldPos[v * 3 + 1]) * PH),
    });
    const pa = toPx(ia),
      pb = toPx(ib),
      pc = toPx(ic);
    const minX = Math.max(0, Math.min(pa.x, pb.x, pc.x));
    const maxX = Math.min(PW - 1, Math.max(pa.x, pb.x, pc.x));
    const minY = Math.max(0, Math.min(pa.y, pb.y, pc.y));
    const maxY = Math.min(PH - 1, Math.max(pa.y, pb.y, pc.y));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        bustOutlineMask[y * PW + x] = 1;
      }
    }
  }

  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const i = y * PW + x;
      const a = photoCutoutRaw[i * 4 + 3] / 255;
      const r = Math.round(photoCutoutRaw[i * 4] * a + 12 * (1 - a));
      const g = Math.round(photoCutoutRaw[i * 4 + 1] * a + 12 * (1 - a));
      const b = Math.round(photoCutoutRaw[i * 4 + 2] * a + 16 * (1 - a));

      const inBust = bustOutlineMask[i];
      const isEdge =
        inBust &&
        (x < 2 ||
          x >= PW - 2 ||
          y < 2 ||
          y >= PH - 2 ||
          !bustOutlineMask[i - 2] ||
          !bustOutlineMask[i + 2] ||
          !bustOutlineMask[i - 2 * PW] ||
          !bustOutlineMask[i + 2 * PW]);

      if (isEdge) {
        alignVis[i * 3] = 255;
        alignVis[i * 3 + 1] = 60;
        alignVis[i * 3 + 2] = 85;
      } else if (inBust) {
        alignVis[i * 3] = Math.min(255, Math.round(r * 0.78 + 48));
        alignVis[i * 3 + 1] = Math.round(g * 0.74);
        alignVis[i * 3 + 2] = Math.round(b * 0.76);
      } else {
        alignVis[i * 3] = r;
        alignVis[i * 3 + 1] = g;
        alignVis[i * 3 + 2] = b;
      }
    }
  }
  await sharp(alignVis, { raw: { width: PW, height: PH, channels: 3 } })
    .png()
    .toFile(path.join(OUT_DIR, 'alignment-overlay.png'));
  console.log('Saved Step 4 diagnostic: pipeline_out/alignment-overlay.png');

  // --- STEP 5: Brightness Map + Face Oval Smoothing + Dim Flat Upward Ledges + Blue-Noise ~78,000 Dots ---
  const clayFrontRgb = await sharp(path.join(OUT_DIR, 'clay-front-1200x896.png')).raw().toBuffer();
  const claySideRgb = await sharp(path.join(OUT_DIR, 'clay-side-1200x896.png')).raw().toBuffer();

  console.log('Computing clay detail brightness maps (local contrast + edges)...');
  const brightFront = buildClayBrightnessMap(clayFrontRgb, clayFrontMask, CW, CH);
  const brightSide = buildClayBrightnessMap(claySideRgb, claySideMask, CW, CH);

  // Measure side bounding box for side-view UV mapping
  const sideSpans = getSpans(claySideMask, CW, CH);
  let sideZCenter = 0,
    sideZHalf = 190;
  {
    const midY = Math.round(0.5 * (sideSpans.yMin + sideSpans.yMax));
    const s = sideSpans.spans[midY]!;
    sideZCenter = 0.5 * (s.left + s.right);
    sideZHalf = Math.max(120, 0.5 * (s.right - s.left));
  }

  // Locate face oval in photo pixel coordinates so skin surface (forehead center down to chin, inside cheeks)
  // is smoothed to a plain featureless clay oval while hairline, ears, neck & collar remain razor crisp!
  // Estimate eye/face center from photoInfo.yMin -> pYNeck:
  const faceHeadH = pYNeck - photoInfo.yMin;
  const faceOvalCx = pHeadCx + bestDx;
  const faceOvalCy = photoInfo.yMin + faceHeadH * 0.56;
  const faceOvalRx = pMinNeckW * 0.62;
  const faceOvalRy = faceHeadH * 0.34;

  // Build candidate points weighted strictly by 3D triangle area
  const triAreas = new Float64Array(nTris);
  let totalArea = 0;
  for (let t = 0; t < nTris; t++) {
    const a = origIdx[t * 3];
    const b = origIdx[t * 3 + 1];
    const c = origIdx[t * 3 + 2];
    const abx = worldPos[b * 3] - worldPos[a * 3];
    const aby = worldPos[b * 3 + 1] - worldPos[a * 3 + 1];
    const abz = worldPos[b * 3 + 2] - worldPos[a * 3 + 2];
    const acx = worldPos[c * 3] - worldPos[a * 3];
    const acy = worldPos[c * 3 + 1] - worldPos[a * 3 + 1];
    const acz = worldPos[c * 3 + 2] - worldPos[a * 3 + 2];
    const cx = aby * acz - abz * acy;
    const cy = abz * acx - abx * acz;
    const cz = abx * acy - aby * acx;
    const area = 0.5 * Math.hypot(cx, cy, cz);
    totalArea += area;
    triAreas[t] = totalArea;
  }

  const rng = mulberry32(20261202);
  const NUM_CANDIDATES = 950000;
  console.log(`Generating ${NUM_CANDIDATES.toLocaleString()} area-weighted surface candidates (totalArea=${totalArea.toFixed(3)})...`);

  const cXPos = new Float32Array(NUM_CANDIDATES);
  const cYPos = new Float32Array(NUM_CANDIDATES);
  const cZPos = new Float32Array(NUM_CANDIDATES);
  const cNX = new Float32Array(NUM_CANDIDATES);
  const cNY = new Float32Array(NUM_CANDIDATES);
  const cNZ = new Float32Array(NUM_CANDIDATES);
  const cBright = new Float32Array(NUM_CANDIDATES);
  const cRand = new Float32Array(NUM_CANDIDATES);

  const sampleFrontBright = (fx: number, fy: number): number => {
    const x = Math.min(CW - 1, Math.max(0, Math.round(fx)));
    const y = Math.min(CH - 1, Math.max(0, Math.round(fy)));
    if (clayFrontMask[y * CW + x]) return brightFront[y * CW + x];
    // Nearest inside fallback within small window
    for (let r = 2; r <= 12; r += 3) {
      for (const dx of [-r, 0, r]) {
        for (const dy of [-r, 0, r]) {
          const nx = Math.min(CW - 1, Math.max(0, x + dx));
          const ny = Math.min(CH - 1, Math.max(0, y + dy));
          if (clayFrontMask[ny * CW + nx]) return brightFront[ny * CW + nx];
        }
      }
    }
    return 0.25;
  };

  const sampleSideBright = (fzPx: number, clayPy: number): number => {
    // Map normalized py -> side mask row & z -> side x
    const tY = (clayPy - meta.frontBounds.yMin) / Math.max(1, meta.frontBounds.yMax - meta.frontBounds.yMin);
    const sy = Math.min(CH - 1, Math.max(0, Math.round(sideSpans.yMin + tY * (sideSpans.yMax - sideSpans.yMin))));
    const sx = Math.min(CW - 1, Math.max(0, Math.round(sideZCenter - fzPx)));
    if (claySideMask[sy * CW + sx]) return brightSide[sy * CW + sx];
    const span = sideSpans.spans[sy];
    if (span) {
      const clampedX = Math.min(span.right, Math.max(span.left, sx));
      return brightSide[sy * CW + clampedX];
    }
    return 0.25;
  };
  void sideZHalf;

  for (let i = 0; i < NUM_CANDIDATES; i++) {
    // Binary search cumulative area array
    const target = rng() * totalArea;
    let lo = 0,
      hi = nTris - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (triAreas[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const t = lo;
    const ia = origIdx[t * 3];
    const ib = origIdx[t * 3 + 1];
    const ic = origIdx[t * 3 + 2];

    const r1 = Math.sqrt(rng());
    const r2 = rng();
    const w0 = 1 - r1;
    const w1 = r1 * (1 - r2);
    const w2 = r1 * r2;

    const x = w0 * worldPos[ia * 3] + w1 * worldPos[ib * 3] + w2 * worldPos[ic * 3];
    const y = w0 * worldPos[ia * 3 + 1] + w1 * worldPos[ib * 3 + 1] + w2 * worldPos[ic * 3 + 1];
    const z = w0 * worldPos[ia * 3 + 2] + w1 * worldPos[ib * 3 + 2] + w2 * worldPos[ic * 3 + 2];

    let nxv = w0 * worldNorm[ia * 3] + w1 * worldNorm[ib * 3] + w2 * worldNorm[ic * 3];
    let nyv = w0 * worldNorm[ia * 3 + 1] + w1 * worldNorm[ib * 3 + 1] + w2 * worldNorm[ic * 3 + 1];
    let nzv = w0 * worldNorm[ia * 3 + 2] + w1 * worldNorm[ib * 3 + 2] + w2 * worldNorm[ic * 3 + 2];
    const nlen = Math.hypot(nxv, nyv, nzv) || 1;
    nxv /= nlen;
    nyv /= nlen;
    nzv /= nlen;

    const clayFx = w0 * vertClayPx[ia * 2] + w1 * vertClayPx[ib * 2] + w2 * vertClayPx[ic * 2];
    const clayFy = w0 * vertClayPx[ia * 2 + 1] + w1 * vertClayPx[ib * 2 + 1] + w2 * vertClayPx[ic * 2 + 1];
    const clayFz = w0 * origPos[ia * 3 + 2] + w1 * origPos[ib * 3 + 2] + w2 * origPos[ic * 3 + 2];

    const bF = sampleFrontBright(clayFx, clayFy);
    const bS = sampleSideBright(clayFz, clayFy);
    // Blend front & side clay detail seamlessly based on lateral normal |nx|
    const sideMix = Math.min(1, Math.pow(Math.abs(nxv), 1.3) * 0.95);
    let b = bF * (1 - sideMix) + bS * sideMix;

    // Smooth face oval (brow/forehead below hairline down to mouth/chin, inside cheekbones) to plain featureless surface
    const pxPhoto = (x / ASPECT + 0.5) * PW;
    const pyPhoto = (0.5 - y) * PH;
    const faceOvalDist = Math.hypot((pxPhoto - faceOvalCx) / faceOvalRx, (pyPhoto - faceOvalCy) / faceOvalRy);
    if (faceOvalDist < 1.15 && nzv > -0.1) {
      const ovalMask = (1 - smoothstep(0.62, 1.12, faceOvalDist)) * smoothstep(-0.1, 0.28, nzv);
      // Plain soft featureless face brightness (subtle gentle cheekbone tone, zero eye/nose/lip texture!)
      const plainFace = 0.28 + 0.04 * Math.max(0, nzv);
      b = b * (1 - ovalMask) + plainFace * ovalMask;
    }

    // Dim flat upward-facing ledges (ny > 0.50) AND bottom underside cap / frame edge
    if (nyv > 0.50) {
      const ledgeDim = 1.0 - 0.72 * smoothstep(0.50, 0.86, nyv);
      b *= ledgeDim;
    }
    if (nyv < -0.32) {
      b *= 1.0 - 0.85 * smoothstep(-0.32, -0.78, nyv);
    }
    if (y < -0.46) {
      b *= smoothstep(-0.505, -0.46, y);
    }

    cXPos[i] = x;
    cYPos[i] = y;
    cZPos[i] = z;
    cNX[i] = nxv;
    cNY[i] = nyv;
    cNZ[i] = nzv;
    cBright[i] = Math.min(1, Math.max(0.04, b));
    cRand[i] = rng();
  }

  // Binary search Poisson-disk base radius to land cleanly on ~78,000 dots!
  // Slightly tighter spacing in bright areas: r(b) = rBase * (1 - 0.30 * b)
  const runPoisson = (rBase: number): number[] => {
    const cellSize = rBase * 1.02;
    const invCell = 1 / cellSize;
    const grid = new Map<number, number[]>();
    const accepted: number[] = [];

    const hashCell = (gx: number, gy: number, gz: number) =>
      ((gx + 512) * 2048 + (gy + 512)) * 2048 + (gz + 512);

    for (let i = 0; i < NUM_CANDIDATES; i++) {
      const x = cXPos[i],
        y = cYPos[i],
        z = cZPos[i];
      const ri = rBase * (1.0 - 0.30 * cBright[i]);
      const gx = Math.floor(x * invCell);
      const gy = Math.floor(y * invCell);
      const gz = Math.floor(z * invCell);

      let ok = true;
      for (let dz = -1; dz <= 1 && ok; dz++) {
        for (let dy = -1; dy <= 1 && ok; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const bucket = grid.get(hashCell(gx + dx, gy + dy, gz + dz));
            if (!bucket) continue;
            for (let k = 0; k < bucket.length; k++) {
              const j = bucket[k];
              const ddx = x - cXPos[j];
              const ddy = y - cYPos[j];
              const ddz = z - cZPos[j];
              const rj = rBase * (1.0 - 0.30 * cBright[j]);
              const minD = 0.5 * (ri + rj);
              if (ddx * ddx + ddy * ddy + ddz * ddz < minD * minD) {
                ok = false;
                break;
              }
            }
            if (!ok) break;
          }
        }
      }
      if (ok) {
        accepted.push(i);
        const h = hashCell(gx, gy, gz);
        let arr = grid.get(h);
        if (!arr) {
          arr = [];
          grid.set(h, arr);
        }
        arr.push(i);
      }
    }
    return accepted;
  };

  let rLo = Math.sqrt(totalArea / (TARGET_DOTS * 1.4)) * 0.65;
  let rHi = rLo * 2.4;
  let bestAccepted: number[] = [];

  for (let iter = 0; iter < 9; iter++) {
    const rMid = 0.5 * (rLo + rHi);
    const acc = runPoisson(rMid);
    console.log(`Poisson iter ${iter + 1}: rBase=${rMid.toFixed(5)} -> ${acc.length} dots`);
    if (
      bestAccepted.length === 0 ||
      Math.abs(acc.length - TARGET_DOTS) < Math.abs(bestAccepted.length - TARGET_DOTS)
    ) {
      bestAccepted = acc;
    }
    if (Math.abs(acc.length - TARGET_DOTS) <= 450) break;
    if (acc.length > TARGET_DOTS) rLo = rMid;
    else rHi = rMid;
  }

  const N = bestAccepted.length;
  console.log(`Final Blue-Noise Dots count: ${N.toLocaleString()}`);

  // Compute tight bounding box of accepted dots for compact Int16 binary encoding
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (const idx of bestAccepted) {
    if (cXPos[idx] < minX) minX = cXPos[idx];
    if (cXPos[idx] > maxX) maxX = cXPos[idx];
    if (cYPos[idx] < minY) minY = cYPos[idx];
    if (cYPos[idx] > maxY) maxY = cYPos[idx];
    if (cZPos[idx] < minZ) minZ = cZPos[idx];
    if (cZPos[idx] > maxZ) maxZ = cZPos[idx];
  }

  // Binary format (version 1, super compact ~1.25 MB!):
  // Header (44 bytes):
  //   [0..3]   uint32 magic 'DOTS' (0x53544F44)
  //   [4..7]   uint32 version = 1
  //   [8..11]  uint32 count N
  //   [12..15] float32 neckPivotY (in world Y units, so head turns cleanly around neck pivot!)
  //   [16..39] float32[6] bounds: minX, minY, minZ, spanX, spanY, spanZ
  //   [40..43] uint32 reserved (0)
  // Per dot (16 bytes * N):
  //   Uint16[3] qx, qy, qz (0..65535 -> min + q/65535 * span)
  //   Int8[3]   nx, ny, nz (-127..127 -> normal unit vec)
  //   Uint8     rand (0..255 -> 0..1)
  //   Uint8     brightness (0..255 -> 0..1)
  //   Uint8     headWeight (0..255 -> 0..1, 1 above neck/chin, blending down across shoulders!)
  //   Uint8[5]  padding / reserved (Wait: 6 + 3 + 1 + 1 + 1 = 12 bytes/dot!! 78,000 * 12 = 936 KB!)
  // Let's use 12 bytes/dot -> < 1 MB! Check alignment: 12 bytes/dot -> Uint16, Int8, Uint8 views work on byte buffer directly!
  const HEADER_BYTES = 44;
  const STRIDE = 12;
  const outBuf = Buffer.alloc(HEADER_BYTES + N * STRIDE);

  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const spanZ = maxZ - minZ || 1;
  const neckPivotY = 0.5 - pYNeck / PH;

  outBuf.writeUInt32LE(0x53544f44, 0);
  outBuf.writeUInt32LE(1, 4);
  outBuf.writeUInt32LE(N, 8);
  outBuf.writeFloatLE(neckPivotY, 12);
  outBuf.writeFloatLE(minX, 16);
  outBuf.writeFloatLE(minY, 20);
  outBuf.writeFloatLE(minZ, 24);
  outBuf.writeFloatLE(spanX, 28);
  outBuf.writeFloatLE(spanY, 32);
  outBuf.writeFloatLE(spanZ, 36);
  outBuf.writeUInt32LE(0, 40);

  for (let k = 0; k < N; k++) {
    const idx = bestAccepted[k];
    const off = HEADER_BYTES + k * STRIDE;
    const qx = Math.min(65535, Math.max(0, Math.round(((cXPos[idx] - minX) / spanX) * 65535)));
    const qy = Math.min(65535, Math.max(0, Math.round(((cYPos[idx] - minY) / spanY) * 65535)));
    const qz = Math.min(65535, Math.max(0, Math.round(((cZPos[idx] - minZ) / spanZ) * 65535)));

    outBuf.writeUInt16LE(qx, off);
    outBuf.writeUInt16LE(qy, off + 2);
    outBuf.writeUInt16LE(qz, off + 4);

    outBuf.writeInt8(Math.max(-127, Math.min(127, Math.round(cNX[idx] * 127))), off + 6);
    outBuf.writeInt8(Math.max(-127, Math.min(127, Math.round(cNY[idx] * 127))), off + 7);
    outBuf.writeInt8(Math.max(-127, Math.min(127, Math.round(cNZ[idx] * 127))), off + 8);

    outBuf.writeUInt8(Math.min(255, Math.max(0, Math.round(cRand[idx] * 255))), off + 9);
    outBuf.writeUInt8(Math.min(255, Math.max(0, Math.round(cBright[idx] * 255))), off + 10);

    // Smooth headWeight: 1.0 across head/jaw, smoothly blending down to ~0.15 across neck & shoulders
    const hw = 0.14 + 0.86 * smoothstep(neckPivotY - 0.16, neckPivotY + 0.06, cYPos[idx]);
    outBuf.writeUInt8(Math.min(255, Math.max(0, Math.round(hw * 255))), off + 11);
  }

  const dotsBinPath = path.resolve('public/dots.bin');
  fs.writeFileSync(dotsBinPath, outBuf);
  console.log(`Saved ${dotsBinPath} (${(outBuf.length / (1024 * 1024)).toFixed(2)} MB)`);

  // Render diagnostic dots-preview.png by unpacking public/dots.bin (verifies binary file + brightness + spacing + framing!)
  const dotImg = new Float32Array(PW * PH * 3);
  // Dark background #050507
  for (let i = 0; i < PW * PH; i++) {
    dotImg[i * 3] = 5;
    dotImg[i * 3 + 1] = 5;
    dotImg[i * 3 + 2] = 7;
  }

  const readBuf = fs.readFileSync(dotsBinPath);
  const rCount = readBuf.readUInt32LE(8);
  const rMinX = readBuf.readFloatLE(16);
  const rMinY = readBuf.readFloatLE(20);
  const rSpanX = readBuf.readFloatLE(28);
  const rSpanY = readBuf.readFloatLE(32);

  // Depth sort or additive blend front-facing dots cleanly just like WebGL shader preview!
  for (let k = 0; k < rCount; k++) {
    const off = HEADER_BYTES + k * STRIDE;
    const x = rMinX + (readBuf.readUInt16LE(off) / 65535) * rSpanX;
    const y = rMinY + (readBuf.readUInt16LE(off + 2) / 65535) * rSpanY;
    const nz = readBuf.readInt8(off + 8) / 127;
    const nx = readBuf.readInt8(off + 6) / 127;
    const ny = readBuf.readInt8(off + 7) / 127;
    if (nz < -0.15) continue;

    const b = readBuf.readUInt8(off + 10) / 255;
    const rnd = readBuf.readUInt8(off + 9) / 255;
    const px = Math.round((x / ASPECT + 0.5) * PW);
    const py = Math.round((0.5 - y) * PH);

    const key = Math.max(0, nx * 0.4 + ny * 0.45 + nz * 0.78);
    const rim = Math.pow(Math.max(0, 1 - Math.abs(nz)), 2.2) * 0.4;
    const shade = (0.45 + key * 0.55 + rim) * (0.25 + 1.35 * b);
    const rad = 0.8 + rnd * 1.1 + b * 0.9;

    // Crimson additive tint (rgb 0.64, 0.035, 0.055 * intensity)
    const cr = 185 * shade;
    const cg = 14 * shade;
    const cb = 24 * shade;

    const ri = Math.ceil(rad);
    for (let dy = -ri; dy <= ri; dy++) {
      const yy = py + dy;
      if (yy < 0 || yy >= PH) continue;
      for (let dx = -ri; dx <= ri; dx++) {
        const xx = px + dx;
        if (xx < 0 || xx >= PW) continue;
        const d2 = (dx * dx + dy * dy) / (rad * rad);
        if (d2 >= 1) continue;
        const falloff = (1 - d2) * (1 - d2);
        const pIdx = (yy * PW + xx) * 3;
        dotImg[pIdx] += cr * falloff;
        dotImg[pIdx + 1] += cg * falloff;
        dotImg[pIdx + 2] += cb * falloff;
      }
    }
  }

  const outPng = Buffer.alloc(PW * PH * 3);
  for (let i = 0; i < dotImg.length; i++) {
    outPng[i] = Math.min(255, Math.round(dotImg[i]));
  }
  await sharp(outPng, { raw: { width: PW, height: PH, channels: 3 } })
    .png()
    .toFile(path.join(OUT_DIR, 'dots-preview.png'));
  console.log('Saved Step 5 diagnostic: pipeline_out/dots-preview.png');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
