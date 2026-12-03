import * as THREE from 'three';

export type EnginePhase =
  | 'loading'
  | 'assembling'
  | 'dots'
  | 'centering'
  | 'revealing'
  | 'revealed'
  | 'reversing';

export interface PortraitDotsOptions {
  dotsUrl?: string;
  photoUrl?: string;
  dotsBase64?: string;
  photoBase64?: string;
  bannerText?: string;
  onProgress?: (percent: number) => void;
  onPhaseChange?: (phase: EnginePhase) => void;
  onReady?: () => void;
  onError?: (err: Error) => void;
}

export interface PortraitDotsController {
  triggerReveal: () => void;
  triggerBackToDots: () => void;
  toggleReveal: () => void;
  getPhase: () => EnginePhase;
  dispose: () => void;
}

const HEADER_BYTES = 44;
const STRIDE = 12;
const PHOTO_ASPECT = 16 / 9;

interface ParsedDots {
  count: number;
  neckPivotY: number;
  positions: Float32Array;
  normals: Float32Array;
  rands: Float32Array;
  brights: Float32Array;
  headWeights: Float32Array;
  ringStarts: Float32Array;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function parseDotsBuffer(buf: ArrayBuffer): ParsedDots {
  const view = new DataView(buf);
  const magic = view.getUint32(0, true);
  if (magic !== 0x53544f44) {
    throw new Error('Invalid dots.bin header');
  }
  const count = view.getUint32(8, true);
  const neckPivotY = view.getFloat32(12, true);
  const minX = view.getFloat32(16, true);
  const minY = view.getFloat32(20, true);
  const minZ = view.getFloat32(24, true);
  const spanX = view.getFloat32(28, true);
  const spanY = view.getFloat32(32, true);
  const spanZ = view.getFloat32(36, true);

  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const rands = new Float32Array(count);
  const brights = new Float32Array(count);
  const headWeights = new Float32Array(count);
  const ringStarts = new Float32Array(count * 3);

  const ringRadius = 0.145;
  for (let i = 0; i < count; i++) {
    const off = HEADER_BYTES + i * STRIDE;
    const x = minX + (view.getUint16(off, true) / 65535) * spanX;
    const y = minY + (view.getUint16(off + 2, true) / 65535) * spanY;
    const z = minZ + (view.getUint16(off + 4, true) / 65535) * spanZ;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    normals[i * 3] = view.getInt8(off + 6) / 127;
    normals[i * 3 + 1] = view.getInt8(off + 7) / 127;
    normals[i * 3 + 2] = view.getInt8(off + 8) / 127;

    const rnd = view.getUint8(off + 9) / 255;
    rands[i] = rnd;
    brights[i] = view.getUint8(off + 10) / 255;
    headWeights[i] = view.getUint8(off + 11) / 255;

    // Initial preloader ring origin (matches centered dark crimson ring)
    const theta = (i / count) * Math.PI * 2 + rnd * 0.45;
    const radialJitter = (rnd - 0.5) * 0.016;
    ringStarts[i * 3] = Math.cos(theta) * (ringRadius + radialJitter);
    ringStarts[i * 3 + 1] = Math.sin(theta) * (ringRadius + radialJitter) + 0.03;
    ringStarts[i * 3 + 2] = (rnd - 0.5) * 0.08 + 0.15;
  }

  return { count, neckPivotY, positions, normals, rands, brights, headWeights, ringStarts };
}

async function decodeBase64Async(base64: string, onChunkProgress: (f: number) => void): Promise<ArrayBuffer> {
  const binStr = atob(base64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  const CHUNK = 96 * 1024;
  for (let i = 0; i < len; i += CHUNK) {
    const end = Math.min(len, i + CHUNK);
    for (let j = i; j < end; j++) {
      bytes[j] = binStr.charCodeAt(j);
    }
    onChunkProgress(end / len);
    await new Promise((r) => setTimeout(r, 0));
  }
  return bytes.buffer;
}

async function fetchBinaryWithProgress(
  url: string,
  onFraction: (loaded: number, total: number | null) => void,
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const lenHeader = res.headers.get('Content-Length');
  const total = lenHeader ? parseInt(lenHeader, 10) : null;
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onFraction(buf.byteLength, buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onFraction(loaded, total);
    }
  }
  const out = new Uint8Array(loaded);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out.buffer;
}

async function createAntonBannerTexture(text: string): Promise<THREE.CanvasTexture> {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.load('400 180px Anton'),
        new Promise((r) => setTimeout(r, 1200)),
      ]);
      await document.fonts.ready;
    }
  } catch {
    // fallback safely
  }
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Measure and fit text across full canvas width edge-to-edge cleanly
  let fontSize = 360;
  ctx.font = `400 ${fontSize}px 'Anton', Impact, 'Arial Black', sans-serif`;
  const measured = ctx.measureText(text).width;
  if (measured > 0) {
    fontSize = Math.floor((fontSize * (canvas.width * 0.96)) / measured);
  }
  ctx.font = `400 ${fontSize}px 'Anton', Impact, 'Arial Black', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, canvas.width * 0.5, canvas.height * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function createPortraitDotsExperience(
  container: HTMLElement,
  options: PortraitDotsOptions = {},
): PortraitDotsController {
  const {
    dotsUrl = '/dots.bin',
    photoUrl = '/photo-cutout.png',
    dotsBase64,
    photoBase64,
    bannerText = 'DEVELOPER',
    onProgress,
    onPhaseChange,
    onReady,
    onError,
  } = options;

  let disposed = false;
  let phase: EnginePhase = 'loading';
  const setPhase = (next: EnginePhase) => {
    phase = next;
    onPhaseChange?.(next);
  };

  const isSoftwareGl = detectSoftwareGl();
  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x050507, 1);
  const getDpr = () => (isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setPixelRatio(getDpr());

  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.appendChild(canvas);

  const scene = new THREE.Scene();

  // OrthographicCamera calibrated so 1.0-tall photo/bust renders ~12% larger than fit-to-height
  // (camCenterY = +0.030 preserves crown top hair inside frame while shoulders fill lower frame)
  const CAM_CENTER_Y = 0.03;
  const FIT_SCALE = 1.12;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -5, 5);
  camera.position.set(0, 0, 2);

  // Uniforms shared across shaders
  const shared = {
    uTime: { value: 0 },
    uAssemble: { value: 0 },
    uIntroSweepY: { value: 0.72 },
    uIntroSweepActive: { value: 0 },
    uNeckPivotY: { value: -0.07 },
    uHeadYaw: { value: 0 },
    uHeadPitch: { value: 0 },
    uShoulderYaw: { value: 0 },
    uShoulderPitch: { value: 0 },
    uMouseWorld: { value: new THREE.Vector3(0, 0.15, 0.35) },
    uMouseLightPower: { value: 0 },
    uRevealBandY: { value: 0.68 },
    uRevealActive: { value: 0 },
    uPointScale: { value: (Math.max(540, container.clientHeight) / 800) * getDpr() },
    uResolution: { value: new THREE.Vector2(container.clientWidth * getDpr(), container.clientHeight * getDpr()) },
  };

  let bannerMesh: THREE.Mesh | null = null;
  let photoMesh: THREE.Mesh | null = null;
  let dotsPoints: THREE.Points | null = null;
  let dustPoints: THREE.Points | null = null;
  let grainMesh: THREE.Mesh | null = null;
  let photoTexture: THREE.Texture | null = null;
  let bannerTexture: THREE.CanvasTexture | null = null;

  const updateCameraBounds = () => {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(getDpr());
    renderer.setSize(w, h, false);

    const viewAspect = w / h;
    let halfH = 0.5 / FIT_SCALE;
    // On narrow portrait mobile viewports, widen slightly so bust head+neck stay comfortably framed
    if (viewAspect < 1.1) {
      halfH = Math.max(halfH, 0.44 / viewAspect);
    }
    const halfW = halfH * viewAspect;
    camera.left = -halfW;
    camera.right = halfW;
    camera.top = CAM_CENTER_Y + halfH;
    camera.bottom = CAM_CENTER_Y - halfH;
    camera.updateProjectionMatrix();

    shared.uPointScale.value = (Math.max(520, h) / 800) * getDpr();
    shared.uResolution.value.set(w * getDpr(), h * getDpr());
    if (bannerMesh) {
      const targetBannerW = Math.min(2.15, halfW * 1.94);
      bannerMesh.scale.set(targetBannerW / 1.56, Math.min(1.15, targetBannerW / 1.56), 1);
    }
  };
  updateCameraBounds();

  // Reusable animation state (zero per-frame heap allocations)
  let pointerMoved = false;
  let targetNormX = 0;
  let targetNormY = 0;
  let curYaw = 0;
  let curPitch = 0;
  let curMouseWorldX = 0;
  let curMouseWorldY = 0.15;
  let assembleElapsed = 0;
  let introSweepElapsed = 0;
  let revealProgress = 0; // 0 = full dots, 1 = full photo
  let frameId = 0;
  let lastNow = performance.now();

  const onPointerMove = (e: PointerEvent) => {
    if (phase === 'revealed' || phase === 'revealing' || phase === 'centering') return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    targetNormX = Math.max(-1, Math.min(1, nx));
    targetNormY = Math.max(-1, Math.min(1, ny));
    pointerMoved = true;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('resize', updateCameraBounds);

  const handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
  };
  canvas.addEventListener('webglcontextlost', handleContextLost);

  // Subtle full-screen film grain overlay inside WebGL (light film grain requested)
  const grainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTime: shared.uTime,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      void main() {
        float n = hash(vUv * vec2(1400.0, 820.0) + fract(uTime * 19.37));
        float grain = (n - 0.5) * 0.055;
        gl_FragColor = vec4(vec3(grain + 0.015), 0.065);
      }
    `,
    blending: THREE.AdditiveBlending,
  });
  grainMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), grainMat);
  grainMesh.renderOrder = 20;
  grainMesh.frustumCulled = false;
  scene.add(grainMesh);

  // Faint drifting dust motes across subtle depth
  {
    const DUST_COUNT = 220;
    const dPos = new Float32Array(DUST_COUNT * 3);
    const dSeed = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      dPos[i * 3] = (Math.random() - 0.5) * 1.9;
      dPos[i * 3 + 1] = (Math.random() - 0.5) * 1.15;
      dPos[i * 3 + 2] = (Math.random() - 0.5) * 0.4 + 0.05;
      dSeed[i * 3] = Math.random();
      dSeed[i * 3 + 1] = Math.random();
      dSeed[i * 3 + 2] = Math.random();
    }
    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dGeo.setAttribute('aSeed', new THREE.BufferAttribute(dSeed, 3));
    const dMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: shared.uTime,
        uDpr: { value: getDpr() },
        uRevealAlpha: { value: 1.0 },
      },
      vertexShader: `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uDpr;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * (0.14 + aSeed.x * 0.16) + aSeed.y * 6.283) * 0.065;
          p.y += mod(uTime * (0.012 + aSeed.y * 0.016) + aSeed.z, 1.15) - 0.575;
          vAlpha = 0.09 + 0.12 * sin(uTime * 0.7 + aSeed.x * 12.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (1.4 + aSeed.z * 2.2) * uDpr;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float s = smoothstep(1.0, 0.1, d);
          gl_FragColor = vec4(0.58, 0.12, 0.16, s * max(0.0, vAlpha));
        }
      `,
    });
    dustPoints = new THREE.Points(dGeo, dMat);
    dustPoints.renderOrder = 2;
    dustPoints.frustumCulled = false;
    scene.add(dustPoints);
  }

  // Real byte/chunk download & asset initialization
  (async () => {
    try {
      let dotsLoaded = 0;
      let dotsTotal = 935000;
      let photoLoaded = 0;
      let photoTotal = 550000;

      const emitProgress = () => {
        const pct = Math.min(99, Math.max(0, Math.round(((dotsLoaded + photoLoaded) / (dotsTotal + photoTotal)) * 100)));
        onProgress?.(pct);
      };
      onProgress?.(0);

      let dotsBuf: ArrayBuffer;
      let photoObjUrl: string;

      if (dotsBase64 && photoBase64) {
        dotsBuf = await decodeBase64Async(dotsBase64, (f) => {
          dotsLoaded = f * dotsTotal;
          emitProgress();
        });
        const photoBuf = await decodeBase64Async(photoBase64, (f) => {
          photoLoaded = f * photoTotal;
          emitProgress();
        });
        const blob = new Blob([photoBuf], { type: 'image/png' });
        photoObjUrl = URL.createObjectURL(blob);
      } else {
        const [dBuf, pBuf] = await Promise.all([
          fetchBinaryWithProgress(dotsUrl, (l, t) => {
            dotsLoaded = l;
            if (t) dotsTotal = t;
            emitProgress();
          }),
          fetchBinaryWithProgress(photoUrl, (l, t) => {
            photoLoaded = l;
            if (t) photoTotal = t;
            emitProgress();
          }),
        ]);
        dotsBuf = dBuf;
        const blob = new Blob([pBuf], { type: 'image/png' });
        photoObjUrl = URL.createObjectURL(blob);
      }

      if (disposed) {
        URL.revokeObjectURL(photoObjUrl);
        return;
      }

      const parsed = parseDotsBuffer(dotsBuf);
      shared.uNeckPivotY.value = parsed.neckPivotY;

      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to decode photo cutout image'));
        img.src = photoObjUrl;
      });
      URL.revokeObjectURL(photoObjUrl);

      if (disposed) return;

      photoTexture = new THREE.Texture(img);
      photoTexture.colorSpace = THREE.SRGBColorSpace;
      photoTexture.minFilter = THREE.LinearFilter;
      photoTexture.magFilter = THREE.LinearFilter;
      photoTexture.needsUpdate = true;

      bannerTexture = await createAntonBannerTexture(bannerText);
      if (disposed) return;

      // 1) Behind-the-bust DEVELOPER Banner Plane
      // Grey fading downward into #050507, dimmed behind the bust silhouette,
      // turning crimson fading to near-black in step with the Reveal sweep band!
      const bannerGeo = new THREE.PlaneGeometry(1.56, 0.38);
      const bannerMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uBannerTex: { value: bannerTexture },
          uPhotoTex: { value: photoTexture },
          uRevealBandY: shared.uRevealBandY,
          uRevealActive: shared.uRevealActive,
          uAssemble: shared.uAssemble,
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec2 vPhotoUv;
          varying float vWorldY;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldY = wp.y;
            vPhotoUv = vec2(wp.x / ${PHOTO_ASPECT.toFixed(6)} + 0.5, wp.y + 0.5);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform sampler2D uBannerTex;
          uniform sampler2D uPhotoTex;
          uniform float uRevealBandY;
          uniform float uRevealActive;
          uniform float uAssemble;
          varying vec2 vUv;
          varying vec2 vPhotoUv;
          varying float vWorldY;

          void main() {
            float textAlpha = texture2D(uBannerTex, vUv).a;
            if (textAlpha < 0.01) discard;

            // Vertical fade into dark background going down
            float vertFade = smoothstep(0.02, 0.92, vUv.y);
            // Soft top vignette fade too so edges feel atmospheric
            vertFade *= 0.92;

            // Dim where text sits behind the bust silhouette (sampled smoothly from aligned photo mask)
            float bustMask = 0.0;
            if (vPhotoUv.x >= 0.0 && vPhotoUv.x <= 1.0 && vPhotoUv.y >= 0.0 && vPhotoUv.y <= 1.0) {
              bustMask = texture2D(uPhotoTex, vPhotoUv).a;
            }
            float occlusion = 1.0 - 0.72 * bustMask;

            // Above the reveal sweep band: turn crimson fading to near-black
            float revealFactor = uRevealActive * smoothstep(uRevealBandY - 0.05, uRevealBandY + 0.05, vWorldY);

            vec3 greyTop = vec3(0.56, 0.58, 0.62);
            vec3 bgDark = vec3(0.02, 0.02, 0.028);
            vec3 baseGrey = mix(bgDark, greyTop, vertFade);

            vec3 crimsonTop = vec3(0.68, 0.05, 0.08);
            vec3 nearBlack = vec3(0.025, 0.012, 0.016);
            vec3 crimsonGrad = mix(nearBlack, crimsonTop, pow(vertFade, 0.9));

            vec3 col = mix(baseGrey, crimsonGrad, revealFactor);
            float appear = smoothstep(0.15, 0.95, uAssemble);
            gl_FragColor = vec4(col, textAlpha * vertFade * occlusion * appear);
          }
        `,
      });
      bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
      // Center vertically behind neck/upper shoulders so Anton letters frame the bust full-width
      bannerMesh.position.set(0, -0.02, -0.42);
      bannerMesh.renderOrder = 1;
      {
        const halfW = (camera.right - camera.left) * 0.5;
        const targetBannerW = Math.min(2.15, halfW * 1.94);
        bannerMesh.scale.set(targetBannerW / 1.56, Math.min(1.15, targetBannerW / 1.56), 1);
      }
      scene.add(bannerMesh);

      // 2) Photo Cutout Reveal Plane (opens through grid of growing tiny circles until they join)
      const photoGeo = new THREE.PlaneGeometry(PHOTO_ASPECT, 1.0);
      const photoMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uPhotoTex: { value: photoTexture },
          uRevealBandY: shared.uRevealBandY,
          uRevealActive: shared.uRevealActive,
        },
        vertexShader: `
          varying vec2 vUv;
          varying float vWorldY;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldY = wp.y;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform sampler2D uPhotoTex;
          uniform float uRevealBandY;
          uniform float uRevealActive;
          varying vec2 vUv;
          varying float vWorldY;

          float hash21(vec2 p) {
            p = fract(p * vec2(234.34, 435.345));
            p += dot(p, p + 34.23);
            return fract(p.x * p.y);
          }

          void main() {
            if (uRevealActive <= 0.001) discard;
            vec4 tex = texture2D(uPhotoTex, vUv);
            if (tex.a < 0.01) discard;

            // Fine isotropic 16:9 grid of tiny circles
            vec2 grid = vec2(96.0, 54.0);
            vec2 gv = fract(vUv * grid) - 0.5;
            vec2 id = floor(vUv * grid);
            float jitter = hash21(id) * 0.10;

            float bandDist = smoothstep(uRevealBandY - 0.02, uRevealBandY + 0.16 + jitter, vWorldY);
            // Grow radius from 0 -> 0.74 so adjacent square-grid circles completely merge/join (sqrt(0.5^2+0.5^2) = 0.7071)
            float rad = bandDist * 0.75;
            if (rad <= 0.001) discard;

            float dist = length(gv);
            float circleMask = 1.0 - smoothstep(rad - 0.035, rad + 0.015, dist);
            float finalAlpha = tex.a * circleMask * uRevealActive;
            if (finalAlpha < 0.005) discard;

            gl_FragColor = vec4(tex.rgb, finalAlpha);
          }
        `,
      });
      photoMesh = new THREE.Mesh(photoGeo, photoMat);
      photoMesh.position.set(0, 0, -0.02);
      photoMesh.renderOrder = 3;
      scene.add(photoMesh);

      // 3) 78,000 Bust Dots Points System
      const dotsGeo = new THREE.BufferGeometry();
      dotsGeo.setAttribute('position', new THREE.BufferAttribute(parsed.positions, 3));
      dotsGeo.setAttribute('aNormal', new THREE.BufferAttribute(parsed.normals, 3));
      dotsGeo.setAttribute('aRand', new THREE.BufferAttribute(parsed.rands, 1));
      dotsGeo.setAttribute('aBright', new THREE.BufferAttribute(parsed.brights, 1));
      dotsGeo.setAttribute('aHeadWeight', new THREE.BufferAttribute(parsed.headWeights, 1));
      dotsGeo.setAttribute('aRingPos', new THREE.BufferAttribute(parsed.ringStarts, 3));

      const dotsMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAssemble: shared.uAssemble,
          uIntroSweepY: shared.uIntroSweepY,
          uIntroSweepActive: shared.uIntroSweepActive,
          uNeckPivotY: shared.uNeckPivotY,
          uHeadYaw: shared.uHeadYaw,
          uHeadPitch: shared.uHeadPitch,
          uShoulderYaw: shared.uShoulderYaw,
          uShoulderPitch: shared.uShoulderPitch,
          uMouseWorld: shared.uMouseWorld,
          uMouseLightPower: shared.uMouseLightPower,
          uRevealBandY: shared.uRevealBandY,
          uRevealActive: shared.uRevealActive,
          uPhotoTex: { value: photoTexture },
          uDpr: shared.uPointScale,
        },
        vertexShader: `
          attribute vec3 aNormal;
          attribute float aRand;
          attribute float aBright;
          attribute float aHeadWeight;
          attribute vec3 aRingPos;

          uniform float uAssemble;
          uniform float uIntroSweepY;
          uniform float uIntroSweepActive;
          uniform float uNeckPivotY;
          uniform float uHeadYaw;
          uniform float uHeadPitch;
          uniform float uShoulderYaw;
          uniform float uShoulderPitch;
          uniform vec3 uMouseWorld;
          uniform float uMouseLightPower;
          uniform float uRevealBandY;
          uniform float uRevealActive;
          uniform float uDpr;

          varying float vShade;
          varying float vRand;
          varying float vRevealP;
          varying float vFadeOut;
          varying vec2 vPhotoUv;

          mat3 rotY(float a) {
            float c = cos(a), s = sin(a);
            return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
          }
          mat3 rotX(float a) {
            float c = cos(a), s = sin(a);
            return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
          }

          void main() {
            // Head turns up to ~30 deg toward cursor; shoulders follow slightly via aHeadWeight
            float yaw = mix(uShoulderYaw, uHeadYaw, aHeadWeight);
            float pitch = mix(uShoulderPitch, uHeadPitch, aHeadWeight);
            mat3 R = rotY(yaw) * rotX(pitch);

            vec3 pivot = vec3(0.0, uNeckPivotY, 0.0);
            vec3 rotPos = pivot + R * (position - pivot);
            vec3 rotNorm = normalize(R * aNormal);

            // Staggered ring-to-bust flight at 100% preload
            float stagger = aRand * 0.28;
            float tFly = clamp((uAssemble - stagger) / max(0.001, 1.0 - stagger), 0.0, 1.0);
            float easeFly = 1.0 - pow(1.0 - tFly, 3.0);

            // Subtle swirl arc in mid-flight from ring
            vec3 midArc = vec3(
              sin(tFly * 3.14159) * (aRand - 0.5) * 0.14,
              sin(tFly * 3.14159) * 0.05,
              sin(tFly * 3.14159) * 0.12
            );
            vec3 p = mix(aRingPos, rotPos, easeFly) + midArc * (1.0 - easeFly);

            // Reveal transition: above bandY, dots press flat onto photo (z -> 0), take its color, and fade
            float revP = uRevealActive * smoothstep(uRevealBandY - 0.01, uRevealBandY + 0.13, rotPos.y);
            p.z = mix(p.z, 0.0, revP);
            vRevealP = revP;
            vFadeOut = 1.0 - smoothstep(0.32, 1.0, revP);
            vPhotoUv = vec2(rotPos.x / ${PHOTO_ASPECT.toFixed(6)} + 0.5, rotPos.y + 0.5);

            // Lighting: mostly even + key directional + rim + cursor proximity light + intro light band sweep
            vec3 keyDir = normalize(vec3(0.42, 0.52, 0.74));
            float keyLight = max(0.0, dot(rotNorm, keyDir));
            float rimLight = pow(1.0 - max(0.0, abs(rotNorm.z)), 2.25) * 0.44;
            float evenBase = 0.56;

            float cursorDist = length(rotPos.xy - uMouseWorld.xy);
            float cursorProximity = exp(-(cursorDist * cursorDist) / 0.085);
            vec3 cursorDir = normalize(uMouseWorld - rotPos);
            float cursorFacing = 0.35 + 0.65 * max(0.0, dot(rotNorm, cursorDir));
            float cursorGlow = cursorProximity * cursorFacing * uMouseLightPower * 0.95;

            float sweepBand = uIntroSweepActive * exp(-pow((rotPos.y - uIntroSweepY) / 0.085, 2.0)) * 0.92;
            float revealBandGlow = uRevealActive * exp(-pow((rotPos.y - uRevealBandY) / 0.045, 2.0)) * 0.85;

            float detail = 0.30 + 1.32 * aBright;
            vShade = (evenBase + keyLight * 0.52 + rimLight + cursorGlow + sweepBand + revealBandGlow) * detail;
            // Gentle attenuation on deep far back facing normals so front silhouette stays crisp
            vShade *= mix(0.35, 1.0, smoothstep(-0.65, 0.15, rotNorm.z));
            vRand = aRand;

            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            float sizeBase = 2.0 + aRand * 2.4 + aBright * 2.3;
            float sizeSweepBoost = 1.0 + sweepBand * 0.55 + revealBandGlow * 0.45;
            gl_PointSize = sizeBase * sizeSweepBoost * uDpr * mix(1.0, 0.6, revP);
          }
        `,
        fragmentShader: `
          uniform sampler2D uPhotoTex;
          varying float vShade;
          varying float vRand;
          varying float vRevealP;
          varying float vFadeOut;
          varying vec2 vPhotoUv;

          void main() {
            if (vFadeOut <= 0.005) discard;
            vec2 c = gl_PointCoord - 0.5;
            float d = length(c) * 2.0;
            if (d > 1.0) discard;

            float soft = smoothstep(1.0, 0.12, d);
            soft = soft * soft;

            // Dark crimson (about rgb 0.64, 0.035, 0.055) with additive shading lift
            vec3 crimson = vec3(0.64, 0.035, 0.055) * (0.48 + vShade * 0.82);
            // Warm highlight core in brightest dots & sweep bands
            crimson += vec3(0.28, 0.03, 0.04) * max(0.0, vShade - 1.05);

            vec3 photoCol = texture2D(uPhotoTex, clamp(vPhotoUv, 0.001, 0.999)).rgb * 0.85;
            vec3 finalCol = mix(crimson, photoCol, smoothstep(0.08, 0.55, vRevealP));

            float alpha = soft * vFadeOut * (0.36 + 0.55 * min(1.3, vShade)) * mix(1.0, 0.85, vRevealP);
            gl_FragColor = vec4(finalCol, alpha);
          }
        `,
      });

      dotsPoints = new THREE.Points(dotsGeo, dotsMat);
      dotsPoints.renderOrder = 6;
      dotsPoints.frustumCulled = false;
      scene.add(dotsPoints);

      onProgress?.(100);
      setPhase('assembling');
      onReady?.();

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    } catch (err) {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  const MAX_HEAD_YAW = (30 * Math.PI) / 180;
  const MAX_HEAD_PITCH = (12 * Math.PI) / 180;

  function stepScene(dt: number, elapsedSec: number) {
    shared.uTime.value = elapsedSec;

    if (phase === 'assembling') {
      assembleElapsed += dt;
      const t = Math.min(1, assembleElapsed / 1.38);
      shared.uAssemble.value = t;
      if (t >= 1) {
        introSweepElapsed += dt;
        shared.uIntroSweepActive.value = 1;
        // One band of light sweeps downward once across the bust
        const st = Math.min(1, introSweepElapsed / 1.15);
        shared.uIntroSweepY.value = 0.62 - st * 1.24;
        if (st >= 1) {
          shared.uIntroSweepActive.value = 0;
          setPhase('dots');
        }
      }
    }

    // Kinematics & cursor tracking
    if (phase === 'dots' || phase === 'assembling') {
      let desiredYaw = 0;
      let desiredPitch = 0;
      let desiredLightPower = 0;
      let mxWorld = 0;
      let myWorld = 0.15;

      if (pointerMoved) {
        desiredYaw = targetNormX * MAX_HEAD_YAW;
        desiredPitch = -targetNormY * MAX_HEAD_PITCH;
        desiredLightPower = 1.0;
        const halfH = (camera.top - camera.bottom) * 0.5;
        const halfW = (camera.right - camera.left) * 0.5;
        mxWorld = targetNormX * halfW;
        myWorld = CAM_CENTER_Y + targetNormY * halfH;
      } else {
        // Gentle idle drift before first cursor move
        desiredYaw = Math.sin(elapsedSec * 0.65) * 0.14;
        desiredPitch = Math.cos(elapsedSec * 0.45) * 0.045;
        desiredLightPower = 0.25;
        mxWorld = Math.sin(elapsedSec * 0.65) * 0.35;
        myWorld = 0.16 + Math.cos(elapsedSec * 0.45) * 0.12;
      }

      const k = 1 - Math.exp(-5.2 * dt);
      curYaw += (desiredYaw - curYaw) * k;
      curPitch += (desiredPitch - curPitch) * k;
      curMouseWorldX += (mxWorld - curMouseWorldX) * k;
      curMouseWorldY += (myWorld - curMouseWorldY) * k;
      shared.uMouseLightPower.value += (desiredLightPower - shared.uMouseLightPower.value) * k;
      shared.uMouseWorld.value.set(curMouseWorldX, curMouseWorldY, 0.36);

      shared.uHeadYaw.value = curYaw;
      shared.uHeadPitch.value = curPitch;
      shared.uShoulderYaw.value = curYaw * 0.19;
      shared.uShoulderPitch.value = curPitch * 0.14;
    } else if (phase === 'centering') {
      // Ease head back to face forward before sweeping reveal band
      const k = 1 - Math.exp(-9.0 * dt);
      curYaw += (0 - curYaw) * k;
      curPitch += (0 - curPitch) * k;
      shared.uMouseLightPower.value += (0 - shared.uMouseLightPower.value) * k;

      shared.uHeadYaw.value = curYaw;
      shared.uHeadPitch.value = curPitch;
      shared.uShoulderYaw.value = curYaw * 0.19;
      shared.uShoulderPitch.value = curPitch * 0.14;

      if (Math.abs(curYaw) < 0.004 && Math.abs(curPitch) < 0.004) {
        curYaw = 0;
        curPitch = 0;
        shared.uHeadYaw.value = 0;
        shared.uHeadPitch.value = 0;
        shared.uShoulderYaw.value = 0;
        shared.uShoulderPitch.value = 0;
        shared.uMouseLightPower.value = 0;
        revealProgress = 0;
        setPhase('revealing');
      }
    } else if (phase === 'revealing') {
      // Sweep top-to-bottom over ~3.6 seconds
      revealProgress = Math.min(1, revealProgress + dt / 3.6);
      const eased =
        revealProgress < 0.5
          ? 2 * revealProgress * revealProgress
          : 1 - Math.pow(-2 * revealProgress + 2, 2) / 2;
      shared.uRevealActive.value = 1;
      shared.uRevealBandY.value = 0.56 - eased * 1.38;
      if (revealProgress >= 1) {
        shared.uRevealBandY.value = -0.82;
        setPhase('revealed');
      }
    } else if (phase === 'revealed') {
      // Completely still after reveal (no tracking, no cursor light)
      shared.uHeadYaw.value = 0;
      shared.uHeadPitch.value = 0;
      shared.uShoulderYaw.value = 0;
      shared.uShoulderPitch.value = 0;
      shared.uMouseLightPower.value = 0;
      shared.uRevealActive.value = 1;
      shared.uRevealBandY.value = -0.82;
    } else if (phase === 'reversing') {
      // Smoothly sweep bottom-to-top back to interactive dots
      revealProgress = Math.max(0, revealProgress - dt / 2.2);
      const eased =
        revealProgress < 0.5
          ? 2 * revealProgress * revealProgress
          : 1 - Math.pow(-2 * revealProgress + 2, 2) / 2;
      shared.uRevealBandY.value = 0.56 - eased * 1.38;
      shared.uRevealActive.value = revealProgress > 0.002 ? 1 : 0;
      if (revealProgress <= 0) {
        shared.uRevealActive.value = 0;
        shared.uRevealBandY.value = 0.68;
        setPhase('dots');
      }
    }
  }

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;

    stepScene(dt, now * 0.001);
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  frameId = requestAnimationFrame(tick);

  const triggerReveal = () => {
    if (phase === 'dots' || phase === 'assembling' || phase === 'reversing') {
      if (phase === 'assembling') {
        shared.uAssemble.value = 1;
        shared.uIntroSweepActive.value = 0;
      }
      setPhase('centering');
    }
  };

  const triggerBackToDots = () => {
    if (phase === 'revealed' || phase === 'revealing' || phase === 'centering') {
      setPhase('reversing');
    }
  };

  const toggleReveal = () => {
    if (phase === 'revealed' || phase === 'revealing' || phase === 'centering') {
      triggerBackToDots();
    } else if (phase !== 'loading') {
      triggerReveal();
    }
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('resize', updateCameraBounds);
    canvas.removeEventListener('webglcontextlost', handleContextLost);

    if (bannerMesh) {
      bannerMesh.geometry.dispose();
      (bannerMesh.material as THREE.Material).dispose();
    }
    if (photoMesh) {
      photoMesh.geometry.dispose();
      (photoMesh.material as THREE.Material).dispose();
    }
    if (dotsPoints) {
      dotsPoints.geometry.dispose();
      (dotsPoints.material as THREE.Material).dispose();
    }
    if (dustPoints) {
      dustPoints.geometry.dispose();
      (dustPoints.material as THREE.Material).dispose();
    }
    if (grainMesh) {
      grainMesh.geometry.dispose();
      (grainMesh.material as THREE.Material).dispose();
    }
    photoTexture?.dispose();
    bannerTexture?.dispose();
    renderer.dispose();
    if (canvas.parentElement === container) {
      container.removeChild(canvas);
    }
  };

  return {
    triggerReveal,
    triggerBackToDots,
    toggleReveal,
    getPhase: () => phase,
    dispose,
  };
}
