import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { edgeTable, triTable } from 'three/examples/jsm/objects/MarchingCubes.js';

const OUT_DIR = path.resolve('pipeline_out');
const CW = 1200;
const CH = 896;
const VOXEL = 2.5; // ~2.5 px voxels

interface Span {
  left: number;
  right: number;
}

function getBoundsAndSpans(mask: Uint8Array, w: number, h: number) {
  let yMin = h;
  let yMax = -1;
  let xMin = w;
  let xMax = -1;
  const spans: (Span | null)[] = new Array(h).fill(null);

  for (let y = 0; y < h; y++) {
    let l = -1;
    let r = -1;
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
      const idx = Math.min(n - 1, Math.max(0, i + k));
      acc += arr[idx] * kernel[k + radius];
    }
    out[i] = acc;
  }
  return out;
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0.0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function findSideChinAndNose(spans: (Span | null)[], yMin: number, yMax: number) {
  const H = yMax - yMin;
  let minLeft = Infinity;
  let yNose = Math.round(yMin + H * 0.36);
  for (let y = Math.round(yMin + H * 0.24); y <= Math.round(yMin + H * 0.47); y++) {
    const s = spans[y];
    if (s && s.left < minLeft) {
      minLeft = s.left;
      yNose = y;
    }
  }
  let bestJump = -Infinity;
  let yChin = Math.round(yMin + H * 0.59);
  for (let y = Math.round(yMin + H * 0.48); y <= Math.round(yMin + H * 0.65); y++) {
    const sA = spans[y - 6];
    const sB = spans[y + 8];
    if (sA && sB) {
      const jump = sB.left - sA.left;
      if (jump > bestJump) {
        bestJump = jump;
        yChin = y - 2;
      }
    }
  }
  return { yNose, yChin };
}

async function buildMeshAndRender() {
  const frontMask = new Uint8Array(fs.readFileSync(path.join(OUT_DIR, 'mask-clay-front.bin')));
  const sideMask = new Uint8Array(fs.readFileSync(path.join(OUT_DIR, 'mask-clay-side.bin')));

  const frontInfo = getBoundsAndSpans(frontMask, CW, CH);
  const sideInfo = getBoundsAndSpans(sideMask, CW, CH);

  const yF0 = frontInfo.yMin;
  const yF1 = frontInfo.yMax;
  const yS0 = sideInfo.yMin;
  const yS1 = sideInfo.yMax;
  const sideLms = findSideChinAndNose(sideInfo.spans, yS0, yS1);

  let headCxSum = 0;
  let headCxCnt = 0;
  for (let y = yF0 + 80; y <= yF0 + 360; y++) {
    const sf = frontInfo.spans[y];
    if (sf) {
      headCxSum += 0.5 * (sf.left + sf.right);
      headCxCnt++;
    }
  }
  const headCxFront = headCxSum / Math.max(1, headCxCnt);

  let minNeckW = Infinity;
  let yNeckF = Math.round(yF0 + (yF1 - yF0) * 0.55);
  for (let y = Math.round(yF0 + (yF1 - yF0) * 0.45); y <= Math.round(yF0 + (yF1 - yF0) * 0.65); y++) {
    const sf = frontInfo.spans[y];
    if (sf && sf.right - sf.left < minNeckW) {
      minNeckW = sf.right - sf.left;
      yNeckF = y;
    }
  }
  const yChinF = Math.round(yNeckF + (sideLms.yChin - yS0) * 0.085);

  const mapFrontYToSideY = (yf: number): number => {
    if (yf <= yChinF) {
      const t = (yf - yF0) / Math.max(1, yChinF - yF0);
      return yS0 + t * (sideLms.yChin - yS0);
    }
    const t = (yf - yChinF) / Math.max(1, yF1 - yChinF);
    return sideLms.yChin + t * (yS1 - sideLms.yChin);
  };

  const midHeadYS = Math.round(0.5 * (yS0 + sideLms.yChin));
  const midSpanS = sideInfo.spans[midHeadYS]!;
  const sideZPivot = 0.5 * (midSpanS.left + midSpanS.right);

  const rawLeftF = new Float32Array(CH);
  const rawRightF = new Float32Array(CH);
  const rawFrontZ = new Float32Array(CH);
  const rawBackZ = new Float32Array(CH);

  for (let y = 0; y < CH; y++) {
    const yc = Math.min(yF1, Math.max(yF0, y));
    const sf = frontInfo.spans[yc] || frontInfo.spans[yF0]!;
    rawLeftF[y] = sf.left - headCxFront;
    rawRightF[y] = sf.right - headCxFront;

    const ys = Math.min(yS1, Math.max(yS0, Math.round(mapFrontYToSideY(yc))));
    const ss = sideInfo.spans[ys] || sideInfo.spans[yS0]!;
    rawFrontZ[y] = sideZPivot - ss.left;
    rawBackZ[y] = sideZPivot - ss.right;
  }

  // Strip ears smoothly from core cranial width between yEarStart..yEarEnd
  const yEarStart = Math.round(yF0 + (yChinF - yF0) * 0.44);
  const yEarEnd = Math.round(yF0 + (yChinF - yF0) * 0.80);
  const coreLeftF = new Float32Array(rawLeftF);
  const coreRightF = new Float32Array(rawRightF);

  const preLeft = gaussianSmooth1D(rawLeftF, 8);
  const preRight = gaussianSmooth1D(rawRightF, 8);
  const lA = preLeft[yEarStart];
  const lB = preLeft[yEarEnd];
  const rA = preRight[yEarStart];
  const rB = preRight[yEarEnd];

  for (let y = yEarStart; y <= yEarEnd; y++) {
    const t = (y - yEarStart) / Math.max(1, yEarEnd - yEarStart);
    const st = 0.5 - 0.5 * Math.cos(t * Math.PI);
    coreLeftF[y] = lA * (1 - st) + lB * st;
    coreRightF[y] = rA * (1 - st) + rB * st;
  }

  // Wide Gaussian smoothing on silhouette curves so crown -> temple -> cheek -> neck -> shoulder has ZERO horizontal creases
  const smoothCoreLeft = gaussianSmooth1D(coreLeftF, 22);
  const smoothCoreRight = gaussianSmooth1D(coreRightF, 22);
  const fineLeft = gaussianSmooth1D(rawLeftF, 6);
  const fineRight = gaussianSmooth1D(rawRightF, 6);

  const smoothBackZ = gaussianSmooth1D(rawBackZ, 26);
  const preFrontZ = gaussianSmooth1D(rawFrontZ, 14);

  // Smooth the entire facial front curve from upper hair/forehead transition (~0.24) down to chin (~0.96)
  // so there is NO forehead visor ledge and NO nose/lips bump—just a gentle convex cranial-facial arc!
  const yFaceStart = Math.round(yF0 + (yChinF - yF0) * 0.24);
  const yFaceEnd = Math.round(yF0 + (yChinF - yF0) * 0.96);
  const zTop = preFrontZ[yFaceStart];
  const zBot = preFrontZ[yFaceEnd];
  const replacedFrontZ = new Float32Array(preFrontZ);

  for (let y = yFaceStart; y <= yFaceEnd; y++) {
    const t = (y - yFaceStart) / Math.max(1, yFaceEnd - yFaceStart);
    const base = zTop * (1 - t) + zBot * t;
    const arch = Math.sin(t * Math.PI) * 24.0;
    replacedFrontZ[y] = base + arch;
  }
  const smoothFrontZ = gaussianSmooth1D(replacedFrontZ, 26);

  let xMinRel = Infinity;
  let xMaxRel = -Infinity;
  let zMinRel = Infinity;
  let zMaxRel = -Infinity;
  for (let y = yF0; y <= yF1; y++) {
    const lMin = Math.min(smoothCoreLeft[y], fineLeft[y]);
    const rMax = Math.max(smoothCoreRight[y], fineRight[y]);
    if (lMin < xMinRel) xMinRel = lMin;
    if (rMax > xMaxRel) xMaxRel = rMax;
    if (smoothBackZ[y] < zMinRel) zMinRel = smoothBackZ[y];
    if (smoothFrontZ[y] > zMaxRel) zMaxRel = smoothFrontZ[y];
  }

  const padPx = 8 * VOXEL;
  const minX = xMinRel - padPx;
  const maxX = xMaxRel + padPx;
  const minY = yF0 - padPx;
  const maxY = yF1 + padPx;
  const minZ = zMinRel - padPx;
  const maxZ = zMaxRel + padPx;

  const nx = Math.ceil((maxX - minX) / VOXEL) + 1;
  const ny = Math.ceil((maxY - minY) / VOXEL) + 1;
  const nz = Math.ceil((maxZ - minZ) / VOXEL) + 1;
  console.log(`Voxel grid: ${nx} x ${ny} x ${nz} (${(nx * ny * nz / 1e6).toFixed(2)}M voxels)`);

  let field = new Float32Array(nx * ny * nz);
  field.fill(-16.0);

  const yNeckRadius = Math.max(54, minNeckW * 0.48);
  const zNeckFrontRef = smoothFrontZ[Math.min(yF1, yChinF + 40)];
  const zNeckBackRef = smoothBackZ[Math.min(yF1, yChinF + 40)];
  const neckCz = 0.5 * (zNeckFrontRef + zNeckBackRef);
  const neckRz = Math.max(34, 0.5 * (zNeckFrontRef - zNeckBackRef));

  for (let iy = 0; iy < ny; iy++) {
    const py = minY + iy * VOXEL;
    const yf = Math.min(yF1, Math.max(yF0, py));
    const y0 = Math.floor(yf);
    const y1 = Math.min(yF1, y0 + 1);
    const ty = yf - y0;

    const lCore = smoothCoreLeft[y0] * (1 - ty) + smoothCoreLeft[y1] * ty;
    const rCore = smoothCoreRight[y0] * (1 - ty) + smoothCoreRight[y1] * ty;
    const lFine = fineLeft[y0] * (1 - ty) + fineLeft[y1] * ty;
    const rFine = fineRight[y0] * (1 - ty) + fineRight[y1] * ty;

    const zf = smoothFrontZ[y0] * (1 - ty) + smoothFrontZ[y1] * ty;
    const zb = smoothBackZ[y0] * (1 - ty) + smoothBackZ[y1] * ty;

    const cx = 0.5 * (lCore + rCore);
    // Taper crown smoothly to a round cap near top yF0 so there is never a flat sliced top
    const topCapT = Math.min(1, Math.max(0, (py - yF0) / 28.0));
    const capRound = Math.sqrt(Math.max(0.18, topCapT * (2.0 - topCapT)));
    const rxCore = Math.max(6, 0.5 * (rCore - lCore) * (py < yF0 + 28 ? capRound : 1.0));
    const czBase = 0.5 * (zf + zb);
    const rzBase = Math.max(6, 0.5 * (zf - zb) * (py < yF0 + 28 ? capRound : 1.0));

    const shRaw = Math.min(1, Math.max(0, (py - (yChinF + 10)) / 135));
    const shoulderW = shRaw * shRaw * (3 - 2 * shRaw);
    const jRaw = Math.min(1, Math.max(0, (py - (yF0 + (yChinF - yF0) * 0.55)) / Math.max(1, yChinF - (yF0 + (yChinF - yF0) * 0.55))));
    const jawT = jRaw * jRaw * (3 - 2 * jRaw);
    const distTop = py - yF0;
    const distBot = (yF1 - 14) - py;

    const earCenterY = 0.5 * (yEarStart + yEarEnd);
    const earHalfH = Math.max(14, 0.42 * (yEarEnd - yEarStart));
    const earNormY = (py - earCenterY) / earHalfH;
    const earYWeight = Math.exp(-earNormY * earNormY * 1.15);

    for (let iz = 0; iz < nz; iz++) {
      const pz = minZ + iz * VOXEL;
      const rowOffset = (iz * ny + iy) * nx;

      for (let ix = 0; ix < nx; ix++) {
        const px = minX + ix * VOXEL;
        const dxCenter = px - cx;
        const ux = dxCenter / rxCore;

        const shBend = shoulderW * Math.min(1.25, ux * ux);
        const czLocal = czBase - shBend * 45.0;
        const rzLocal = Math.max(10, rzBase * (1.0 - shBend * 0.30));

        const uz = (pz - czLocal) / rzLocal;
        const frontFaceMask = uz > 0 && py < yChinF + 20 ? uz : 0;
        const jawRoundBias = jawT * frontFaceMask * (ux * ux) * 0.16;

        const rEll = Math.hypot(ux, uz) + jawRoundBias;
        const invGrad = 1.0 / (Math.hypot(ux / rxCore, uz / rzLocal) + 1e-6);
        let sdf = (1.0 - rEll) * (rEll > 1e-4 ? rEll * invGrad : Math.min(rxCore, rzLocal));

        // If above crown top yF0, pull negative smoothly so crown dome closes cleanly
        if (distTop < 0) {
          sdf = Math.min(sdf, distTop * 1.2);
        }

        if (earYWeight > 0.01) {
          const earExcessL = Math.max(0, lCore - lFine);
          const earExcessR = Math.max(0, rFine - rCore);
          const earZCenter = czBase - rzBase * 0.16;
          const earDepthR = rzBase * 0.24;
          if (earExcessL > 2 && px < cx) {
            const exX = lCore - earExcessL * 0.32;
            const dEar = Math.hypot((px - exX) / (earExcessL * 0.85 + 8), (pz - earZCenter) / earDepthR, earNormY * 0.85);
            const earSdf = (1.0 - dEar) * 20.0 - (1.0 - earYWeight) * 40.0;
            sdf = -smin(-sdf, -earSdf, 28.0);
          }
          if (earExcessR > 2 && px > cx) {
            const exX = rCore + earExcessR * 0.32;
            const dEar = Math.hypot((px - exX) / (earExcessR * 0.85 + 8), (pz - earZCenter) / earDepthR, earNormY * 0.85);
            const earSdf = (1.0 - dEar) * 20.0 - (1.0 - earYWeight) * 40.0;
            sdf = -smin(-sdf, -earSdf, 28.0);
          }
        }

        sdf = smin(sdf, distBot, 16.0);

        field[rowOffset + ix] = Math.max(-20, Math.min(20, sdf));
      }
    }
  }

  // Apply 8 passes of 3D separable Gaussian smoothing
  let temp = new Float32Array(nx * ny * nz);
  const SMOOTH_PASSES = 8;
  console.log(`Applying ${SMOOTH_PASSES} passes of 3D separable Gaussian smoothing...`);

  for (let p = 0; p < SMOOTH_PASSES; p++) {
    for (let iz = 0; iz < nz; iz++) {
      for (let iy = 0; iy < ny; iy++) {
        const row = (iz * ny + iy) * nx;
        temp[row] = field[row];
        temp[row + nx - 1] = field[row + nx - 1];
        for (let ix = 1; ix < nx - 1; ix++) {
          temp[row + ix] = 0.24 * field[row + ix - 1] + 0.52 * field[row + ix] + 0.24 * field[row + ix + 1];
        }
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      const zOff = iz * ny * nx;
      for (let ix = 0; ix < nx; ix++) {
        field[zOff + ix] = temp[zOff + ix];
        field[zOff + (ny - 1) * nx + ix] = temp[zOff + (ny - 1) * nx + ix];
      }
      for (let iy = 1; iy < ny - 1; iy++) {
        const cur = zOff + iy * nx;
        const prv = cur - nx;
        const nxt = cur + nx;
        for (let ix = 0; ix < nx; ix++) {
          field[cur + ix] = 0.24 * temp[prv + ix] + 0.52 * temp[cur + ix] + 0.24 * temp[nxt + ix];
        }
      }
    }
    const strideZ = ny * nx;
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const i0 = iy * nx + ix;
        temp[i0] = field[i0];
        const iLast = (nz - 1) * strideZ + i0;
        temp[iLast] = field[iLast];
      }
    }
    for (let iz = 1; iz < nz - 1; iz++) {
      const curZ = iz * strideZ;
      const prvZ = curZ - strideZ;
      const nxtZ = curZ + strideZ;
      for (let i = 0; i < strideZ; i++) {
        temp[curZ + i] = 0.24 * field[prvZ + i] + 0.52 * field[curZ + i] + 0.24 * field[nxtZ + i];
      }
    }
    const swap = field;
    field = temp;
    temp = swap;
  }

  console.log('Extracting Marching Cubes iso-surface...');
  const vertPositions: number[] = [];
  const vertMap = new Map<number, number>();
  const triIndices: number[] = [];
  const ISO = 0.0;
  const strideZ = ny * nx;

  const getEdgeVertex = (
    ix1: number,
    iy1: number,
    iz1: number,
    v1: number,
    ix2: number,
    iy2: number,
    iz2: number,
    v2: number,
    axis: number,
  ): number => {
    const bx = Math.min(ix1, ix2);
    const by = Math.min(iy1, iy2);
    const bz = Math.min(iz1, iz2);
    const key = ((bz * ny + by) * nx + bx) * 3 + axis;
    const existing = vertMap.get(key);
    if (existing !== undefined) return existing;

    const denom = v2 - v1;
    const mu = Math.abs(denom) > 1e-6 ? Math.min(1, Math.max(0, (ISO - v1) / denom)) : 0.5;
    const vx = minX + (ix1 + (ix2 - ix1) * mu) * VOXEL;
    const py = minY + (iy1 + (iy2 - iy1) * mu) * VOXEL;
    const vy = -(py - 0.5 * (yF0 + yF1));
    const vz = minZ + (iz1 + (iz2 - iz1) * mu) * VOXEL;

    const idx = vertPositions.length / 3;
    vertPositions.push(vx, vy, vz);
    vertMap.set(key, idx);
    return idx;
  };

  const edgeVerts = new Int32Array(12);
  for (let iz = 0; iz < nz - 1; iz++) {
    for (let iy = 0; iy < ny - 1; iy++) {
      const q = (iz * ny + iy) * nx;
      for (let ix = 0; ix < nx - 1; ix++) {
        const c0 = q + ix;
        const f0 = field[c0];
        const f1 = field[c0 + 1];
        const f2 = field[c0 + nx];
        const f3 = field[c0 + nx + 1];
        const f4 = field[c0 + strideZ];
        const f5 = field[c0 + strideZ + 1];
        const f6 = field[c0 + strideZ + nx];
        const f7 = field[c0 + strideZ + nx + 1];

        let cubeindex = 0;
        if (f0 < ISO) cubeindex |= 1;
        if (f1 < ISO) cubeindex |= 2;
        if (f3 < ISO) cubeindex |= 4;
        if (f2 < ISO) cubeindex |= 8;
        if (f4 < ISO) cubeindex |= 16;
        if (f5 < ISO) cubeindex |= 32;
        if (f7 < ISO) cubeindex |= 64;
        if (f6 < ISO) cubeindex |= 128;

        const bits = edgeTable[cubeindex];
        if (bits === 0) continue;

        if (bits & 1) edgeVerts[0] = getEdgeVertex(ix, iy, iz, f0, ix + 1, iy, iz, f1, 0);
        if (bits & 2) edgeVerts[1] = getEdgeVertex(ix + 1, iy, iz, f1, ix + 1, iy + 1, iz, f3, 1);
        if (bits & 4) edgeVerts[2] = getEdgeVertex(ix, iy + 1, iz, f2, ix + 1, iy + 1, iz, f3, 0);
        if (bits & 8) edgeVerts[3] = getEdgeVertex(ix, iy, iz, f0, ix, iy + 1, iz, f2, 1);
        if (bits & 16) edgeVerts[4] = getEdgeVertex(ix, iy, iz + 1, f4, ix + 1, iy, iz + 1, f5, 0);
        if (bits & 32) edgeVerts[5] = getEdgeVertex(ix + 1, iy, iz + 1, f5, ix + 1, iy + 1, iz + 1, f7, 1);
        if (bits & 64) edgeVerts[6] = getEdgeVertex(ix, iy + 1, iz + 1, f6, ix + 1, iy + 1, iz + 1, f7, 0);
        if (bits & 128) edgeVerts[7] = getEdgeVertex(ix, iy, iz + 1, f4, ix, iy + 1, iz + 1, f6, 1);
        if (bits & 256) edgeVerts[8] = getEdgeVertex(ix, iy, iz, f0, ix, iy, iz + 1, f4, 2);
        if (bits & 512) edgeVerts[9] = getEdgeVertex(ix + 1, iy, iz, f1, ix + 1, iy, iz + 1, f5, 2);
        if (bits & 1024) edgeVerts[10] = getEdgeVertex(ix + 1, iy + 1, iz, f3, ix + 1, iy + 1, iz + 1, f7, 2);
        if (bits & 2048) edgeVerts[11] = getEdgeVertex(ix, iy + 1, iz, f2, ix, iy + 1, iz + 1, f6, 2);

        const rowBase = cubeindex * 16;
        for (let i = 0; triTable[rowBase + i] !== -1; i += 3) {
          const a = edgeVerts[triTable[rowBase + i]];
          const b = edgeVerts[triTable[rowBase + i + 1]];
          const c = edgeVerts[triTable[rowBase + i + 2]];
          if (a !== b && b !== c && a !== c) {
            triIndices.push(a, b, c);
          }
        }
      }
    }
  }

  const nVerts = vertPositions.length / 3;
  const nTris = triIndices.length / 3;
  console.log(`Extracted Marching Cubes mesh: ${nVerts} vertices, ${nTris} triangles`);

  const pos = new Float32Array(vertPositions);
  const idx = new Uint32Array(triIndices);

  const neighbors: number[][] = Array.from({ length: nVerts }, () => []);
  for (let t = 0; t < nTris; t++) {
    const a = idx[t * 3];
    const b = idx[t * 3 + 1];
    const c = idx[t * 3 + 2];
    neighbors[a].push(b, c);
    neighbors[b].push(a, c);
    neighbors[c].push(a, b);
  }
  const uniqNeighbors = neighbors.map((arr) => Array.from(new Set(arr)));

  const taubinStep = (lambda: number) => {
    const nxt = new Float32Array(pos.length);
    for (let v = 0; v < nVerts; v++) {
      const nb = uniqNeighbors[v];
      if (nb.length === 0) {
        nxt[v * 3] = pos[v * 3];
        nxt[v * 3 + 1] = pos[v * 3 + 1];
        nxt[v * 3 + 2] = pos[v * 3 + 2];
        continue;
      }
      let sx = 0,
        sy = 0,
        sz = 0;
      for (const u of nb) {
        sx += pos[u * 3];
        sy += pos[u * 3 + 1];
        sz += pos[u * 3 + 2];
      }
      const inv = 1 / nb.length;
      const vx = pos[v * 3];
      const vy = pos[v * 3 + 1];
      const vz = pos[v * 3 + 2];
      nxt[v * 3] = vx + lambda * (sx * inv - vx);
      nxt[v * 3 + 1] = vy + lambda * (sy * inv - vy);
      nxt[v * 3 + 2] = vz + lambda * (sz * inv - vz);
    }
    pos.set(nxt);
  };

  for (let pass = 0; pass < 5; pass++) {
    taubinStep(0.5);
    taubinStep(-0.52);
  }

  const norm = new Float32Array(nVerts * 3);
  for (let t = 0; t < nTris; t++) {
    const a = idx[t * 3];
    const b = idx[t * 3 + 1];
    const c = idx[t * 3 + 2];
    const ax = pos[a * 3],
      ay = pos[a * 3 + 1],
      az = pos[a * 3 + 2];
    const abx = pos[b * 3] - ax,
      aby = pos[b * 3 + 1] - ay,
      abz = pos[b * 3 + 2] - az;
    const acx = pos[c * 3] - ax,
      acy = pos[c * 3 + 1] - ay,
      acz = pos[c * 3 + 2] - az;
    const nxv = aby * acz - abz * acy;
    const nyv = abz * acx - abx * acz;
    const nzv = abx * acy - aby * acx;
    norm[a * 3] += nxv;
    norm[a * 3 + 1] += nyv;
    norm[a * 3 + 2] += nzv;
    norm[b * 3] += nxv;
    norm[b * 3 + 1] += nyv;
    norm[b * 3 + 2] += nzv;
    norm[c * 3] += nxv;
    norm[c * 3 + 1] += nyv;
    norm[c * 3 + 2] += nzv;
  }

  let dotSum = 0;
  for (let v = 0; v < nVerts; v++) {
    dotSum += pos[v * 3] * norm[v * 3] + pos[v * 3 + 1] * norm[v * 3 + 1] + pos[v * 3 + 2] * norm[v * 3 + 2];
  }
  if (dotSum < 0) {
    for (let t = 0; t < nTris; t++) {
      const tmp = idx[t * 3 + 1];
      idx[t * 3 + 1] = idx[t * 3 + 2];
      idx[t * 3 + 2] = tmp;
    }
    for (let i = 0; i < norm.length; i++) norm[i] = -norm[i];
  }

  for (let v = 0; v < nVerts; v++) {
    const x = norm[v * 3],
      y = norm[v * 3 + 1],
      z = norm[v * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    norm[v * 3] = x / len;
    norm[v * 3 + 1] = y / len;
    norm[v * 3 + 2] = z / len;
  }

  const header = new Uint32Array([nVerts, nTris]);
  const meshBuf = Buffer.concat([
    Buffer.from(header.buffer),
    Buffer.from(pos.buffer),
    Buffer.from(norm.buffer),
    Buffer.from(idx.buffer),
  ]);
  fs.writeFileSync(path.join(OUT_DIR, 'bust-mesh.bin'), meshBuf);
  fs.writeFileSync(
    path.join(OUT_DIR, 'bust-meta.json'),
    JSON.stringify(
      {
        nVerts,
        nTris,
        voxelSize: VOXEL,
        frontCenterY: 0.5 * (yF0 + yF1),
        headCxFront,
        frontBounds: { xMin: frontInfo.xMin, xMax: frontInfo.xMax, yMin: yF0, yMax: yF1 },
        yNeckFront: yNeckF,
        yChinFront: yChinF,
        yFaceStart,
        yFaceEnd,
      },
      null,
      2,
    ),
  );

  const renderAngle = async (yawDeg: number, outFile: string) => {
    const W = 800;
    const H = 800;
    const zbuf = new Float32Array(W * H);
    zbuf.fill(-Infinity);
    const rgb = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      rgb[i * 3] = 18;
      rgb[i * 3 + 1] = 18;
      rgb[i * 3 + 2] = 24;
    }

    const rad = (yawDeg * Math.PI) / 180;
    const cosY = Math.cos(rad);
    const sinY = Math.sin(rad);

    const bustHeight = yF1 - yF0;
    const scale = (H * 0.82) / Math.max(1, bustHeight);
    const cxScreen = W * 0.5;
    const cyScreen = H * 0.5;

    const tx = new Float32Array(nVerts);
    const ty = new Float32Array(nVerts);
    const tz = new Float32Array(nVerts);
    const tnx = new Float32Array(nVerts);
    const tny = new Float32Array(nVerts);
    const tnz = new Float32Array(nVerts);

    for (let v = 0; v < nVerts; v++) {
      const x = pos[v * 3];
      const y = pos[v * 3 + 1];
      const z = pos[v * 3 + 2];
      tx[v] = cxScreen + (x * cosY + z * sinY) * scale;
      ty[v] = cyScreen - y * scale;
      tz[v] = -x * sinY + z * cosY;

      const nxv = norm[v * 3];
      const nyv = norm[v * 3 + 1];
      const nzv = norm[v * 3 + 2];
      tnx[v] = nxv * cosY + nzv * sinY;
      tny[v] = nyv;
      tnz[v] = -nxv * sinY + nzv * cosY;
    }

    const keyL = [0.42, 0.55, 0.72];
    const fillL = [-0.55, 0.15, 0.45];
    const rimL = [-0.25, 0.55, -0.78];

    const edge = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
      (px - ax) * (by - ay) - (py - ay) * (bx - ax);

    for (let t = 0; t < nTris; t++) {
      const ia = idx[t * 3];
      const ib = idx[t * 3 + 1];
      const ic = idx[t * 3 + 2];

      const ax = tx[ia],
        ay = ty[ia],
        az = tz[ia];
      const bx = tx[ib],
        by = ty[ib],
        bz = tz[ib];
      const cxp = tx[ic],
        cyp = ty[ic],
        czp = tz[ic];

      const area = edge(ax, ay, bx, by, cxp, cyp);
      if (Math.abs(area) < 1e-4) continue;
      const invArea = 1 / area;

      const minPx = Math.max(0, Math.floor(Math.min(ax, bx, cxp)));
      const maxPx = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cxp)));
      const minPy = Math.max(0, Math.floor(Math.min(ay, by, cyp)));
      const maxPy = Math.min(H - 1, Math.ceil(Math.max(ay, by, cyp)));

      const sign = area > 0 ? 1 : -1;

      for (let py = minPy; py <= maxPy; py++) {
        const sy = py + 0.5;
        for (let px = minPx; px <= maxPx; px++) {
          const sx = px + 0.5;
          const w0 = edge(bx, by, cxp, cyp, sx, sy) * sign;
          const w1 = edge(cxp, cyp, ax, ay, sx, sy) * sign;
          const w2 = edge(ax, ay, bx, by, sx, sy) * sign;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;

          const b0 = (w0 * sign) * invArea;
          const b1 = (w1 * sign) * invArea;
          const b2 = (w2 * sign) * invArea;

          const z = b0 * az + b1 * bz + b2 * czp;
          const pIdx = py * W + px;
          if (z <= zbuf[pIdx]) continue;
          zbuf[pIdx] = z;

          let nxv = b0 * tnx[ia] + b1 * tnx[ib] + b2 * tnx[ic];
          let nyv = b0 * tny[ia] + b1 * tny[ib] + b2 * tny[ic];
          let nzv = b0 * tnz[ia] + b1 * tnz[ib] + b2 * tnz[ic];
          const nl = Math.hypot(nxv, nyv, nzv) || 1;
          nxv /= nl;
          nyv /= nl;
          nzv /= nl;

          const dKey = Math.max(0, nxv * keyL[0] + nyv * keyL[1] + nzv * keyL[2]);
          const dFill = Math.max(0, nxv * fillL[0] + nyv * fillL[1] + nzv * fillL[2]);
          const rim =
            Math.pow(Math.max(0, 1 - Math.abs(nzv)), 2.4) *
            Math.max(0, nxv * rimL[0] + nyv * rimL[1] + nzv * rimL[2] + 0.4);
          const lit = Math.min(1, 0.16 + dKey * 0.68 + dFill * 0.24 + rim * 0.32);

          rgb[pIdx * 3] = Math.min(255, Math.round(lit * 222));
          rgb[pIdx * 3 + 1] = Math.min(255, Math.round(lit * 214));
          rgb[pIdx * 3 + 2] = Math.min(255, Math.round(lit * 204));
        }
      }
    }

    await sharp(rgb, { raw: { width: W, height: H, channels: 3 } })
      .png()
      .toFile(path.join(OUT_DIR, outFile));
  };

  await renderAngle(0, 'bust-front.png');
  await renderAngle(30, 'bust-30deg.png');
  await renderAngle(90, 'bust-side.png');
  console.log('Saved ultra-smooth bust-front.png, bust-30deg.png, bust-side.png!');
}

buildMeshAndRender().catch((err) => {
  console.error(err);
  process.exit(1);
});
