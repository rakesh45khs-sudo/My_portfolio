import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface Hero3DSceneProps {
  primaryColor: string;
  secondaryColor: string;
}

const _dummy = new THREE.Object3D();

export const Hero3DScene: React.FC<Hero3DSceneProps> = ({ primaryColor, secondaryColor }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const colorsRef = useRef({ primaryColor, secondaryColor });
  const materialRefs = useRef<{
    primaryMat?: THREE.MeshPhysicalMaterial;
    secondaryMat?: THREE.MeshStandardMaterial;
    wireMat?: THREE.LineBasicMaterial;
    instancedMat?: THREE.MeshStandardMaterial;
  }>({});
  const [fallbackActive, setFallbackActive] = useState(false);

  colorsRef.current = { primaryColor, secondaryColor };

  // Update Three.js colors dynamically when theme palette changes
  useEffect(() => {
    const mats = materialRefs.current;
    if (mats.primaryMat) mats.primaryMat.color.set(primaryColor);
    if (mats.secondaryMat) mats.secondaryMat.color.set(secondaryColor);
    if (mats.wireMat) mats.wireMat.color.set(primaryColor);
    if (mats.instancedMat) mats.instancedMat.color.set(secondaryColor);
  }, [primaryColor, secondaryColor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setFallbackActive(true);
      return;
    }

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackActive(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 680;
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 8.8);

    // Procedural Studio Environment Map
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-Point Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xfff1f2, 0x064e3b, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
    keyLight.position.set(5, 6, 7);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xfb7185, 2.2, 24);
    rimLight.position.set(-5, -3, 4);
    scene.add(rimLight);

    // Composite 3D Sculpture Group positioned subtly on right/center-right
    const sculpture = new THREE.Group();
    sculpture.position.set(2.1, 0.15, -0.5);
    scene.add(sculpture);

    // 1. Primary Crystal Core
    const coreGeo = new THREE.IcosahedronGeometry(1.18, 1);
    const primaryMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorsRef.current.primaryColor),
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      iridescence: 0.75,
      iridescenceIOR: 1.35,
      transparent: true,
      opacity: 0.9,
    });
    const coreMesh = new THREE.Mesh(coreGeo, primaryMat);
    sculpture.add(coreMesh);

    // 2. Outer Geometric Wireframe Cage
    const cageGeo = new THREE.IcosahedronGeometry(1.52, 0);
    const edgesGeo = new THREE.EdgesGeometry(cageGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(colorsRef.current.primaryColor),
      transparent: true,
      opacity: 0.45,
    });
    const wireCage = new THREE.LineSegments(edgesGeo, wireMat);
    sculpture.add(wireCage);

    // 3. Interlocking Gyro Rings
    const secondaryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorsRef.current.secondaryColor),
      metalness: 0.85,
      roughness: 0.2,
    });

    const ringMatAccent = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fda4af'),
      metalness: 0.75,
      roughness: 0.28,
    });

    const ring1Geo = new THREE.TorusGeometry(2.05, 0.035, 16, 80);
    const ring1 = new THREE.Mesh(ring1Geo, secondaryMat);
    ring1.rotation.x = Math.PI / 3;
    sculpture.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(2.45, 0.025, 16, 84);
    const ring2 = new THREE.Mesh(ring2Geo, ringMatAccent);
    ring2.rotation.y = Math.PI / 4;
    sculpture.add(ring2);

    const ring3Geo = new THREE.TorusGeometry(2.8, 0.02, 16, 90);
    const ring3 = new THREE.Mesh(ring3Geo, secondaryMat);
    ring3.rotation.x = -Math.PI / 4;
    ring3.rotation.z = Math.PI / 5;
    sculpture.add(ring3);

    // 4. Orbiting Tech Satellite Nodes (6 parts)
    const satGeo = new THREE.OctahedronGeometry(0.16, 0);
    const satellites: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const sat = new THREE.Mesh(satGeo, i % 2 === 0 ? primaryMat : secondaryMat);
      const angle = (i / 6) * Math.PI * 2;
      sat.position.set(Math.cos(angle) * 2.25, Math.sin(angle) * 1.1, Math.sin(angle * 2) * 0.9);
      satellites.push(sat);
      sculpture.add(sat);
    }

    // 5. Instanced Constellation of Floating Crystals (40 instances)
    const count = 40;
    const shardGeo = new THREE.OctahedronGeometry(0.085, 0);
    const instancedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorsRef.current.secondaryColor),
      metalness: 0.6,
      roughness: 0.25,
    });
    const instancedMesh = new THREE.InstancedMesh(shardGeo, instancedMat, count);
    const shardSeeds: Array<{ x: number; y: number; z: number; speed: number; scale: number; phase: number }> = [];

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 14;
      const y = (Math.random() - 0.5) * 7.5;
      const z = (Math.random() - 0.5) * 5 - 1.5;
      const scale = 0.65 + Math.random() * 0.9;
      shardSeeds.push({ x, y, z, speed: 0.4 + Math.random() * 0.8, scale, phase: Math.random() * Math.PI * 2 });
      _dummy.position.set(x, y, z);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      instancedMesh.setMatrixAt(i, _dummy.matrix);
    }
    instancedMesh.instanceMatrix.needsUpdate = true;
    instancedMesh.computeBoundingSphere();
    instancedMesh.frustumCulled = false;
    scene.add(instancedMesh);

    materialRefs.current = { primaryMat, secondaryMat, wireMat, instancedMat };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer parallax state
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    const onPointerMove = (e: PointerEvent) => {
      pointerTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerTarget.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 680;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      // Center sculpture on mobile screens
      sculpture.position.x = w < 900 ? 0 : 2.1;
      sculpture.scale.setScalar(w < 640 ? 0.78 : 1);
    };
    onResize();
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallbackActive(true);
    };
    const onContextRestored = () => {
      setFallbackActive(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Smooth pointer damping
      pointerCurrent.x = THREE.MathUtils.damp(pointerCurrent.x, pointerTarget.x, 4.5, delta);
      pointerCurrent.y = THREE.MathUtils.damp(pointerCurrent.y, pointerTarget.y, 4.5, delta);

      sculpture.rotation.y = elapsed * 0.22 + pointerCurrent.x * 0.45;
      sculpture.rotation.x = Math.sin(elapsed * 0.4) * 0.12 - pointerCurrent.y * 0.3;

      coreMesh.rotation.y -= delta * 0.35;
      coreMesh.rotation.z += delta * 0.2;
      wireCage.rotation.y += delta * 0.25;
      ring1.rotation.z += delta * 0.45;
      ring2.rotation.x -= delta * 0.35;
      ring3.rotation.y += delta * 0.3;

      for (let i = 0; i < satellites.length; i++) {
        const angle = elapsed * 0.6 + (i / satellites.length) * Math.PI * 2;
        satellites[i].position.set(
          Math.cos(angle) * 2.25,
          Math.sin(angle * 1.3) * 1.15,
          Math.sin(angle) * 1.5,
        );
        satellites[i].rotation.x += delta * 1.4;
        satellites[i].rotation.y += delta * 1.1;
      }

      for (let i = 0; i < count; i++) {
        const s = shardSeeds[i];
        _dummy.position.set(
          s.x + Math.sin(elapsed * s.speed + s.phase) * 0.25,
          s.y + Math.cos(elapsed * s.speed + s.phase) * 0.3,
          s.z,
        );
        _dummy.rotation.set(elapsed * s.speed, elapsed * 0.5, s.phase);
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        instancedMesh.setMatrixAt(i, _dummy.matrix);
      }
      instancedMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      coreGeo.dispose();
      cageGeo.dispose();
      edgesGeo.dispose();
      ring1Geo.dispose();
      ring2Geo.dispose();
      ring3Geo.dispose();
      satGeo.dispose();
      shardGeo.dispose();

      primaryMat.dispose();
      secondaryMat.dispose();
      ringMatAccent.dispose();
      wireMat.dispose();
      instancedMat.dispose();
      envTex.dispose();

      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackActive) {
    return null;
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 opacity-75 dark:opacity-95"
    />
  );
};
