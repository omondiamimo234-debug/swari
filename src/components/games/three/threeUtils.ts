import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let cachedSoftwareGl: boolean | null = null;
let cachedConstrainedDevice: boolean | null = null;

/**
 * Detects mobile / low-core / low-memory devices once so pixel ratio, MSAA,
 * particle count, and frame pacing stay silky smooth without overheating phones.
 */
export function detectConstrainedDevice(): boolean {
  if (cachedConstrainedDevice !== null) return cachedConstrainedDevice;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    cachedConstrainedDevice = false;
    return false;
  }
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ''
  );
  const narrowTouch = (navigator.maxTouchPoints || 0) > 0 && window.innerWidth < 900;
  const lowCores =
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency > 0 &&
    navigator.hardwareConcurrency <= 4;
  const devMem = (navigator as { deviceMemory?: number }).deviceMemory;
  const lowMem = typeof devMem === 'number' && devMem > 0 && devMem <= 3;

  cachedConstrainedDevice = Boolean(uaMobile || narrowTouch || lowCores || lowMem);
  return cachedConstrainedDevice;
}

/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, WARP) once from the GPU string.
 * Used strictly for rendering cost (pixelRatio, antialias, shadows, loop pacing)—never alters scene content.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export interface StudioRendererHandle {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  isConstrained: boolean;
  envTexture: THREE.Texture;
  dispose: () => void;
}

/**
 * Creates a studio PBR Three.js renderer with ACES Filmic tone mapping, sRGB output,
 * procedural RoomEnvironment reflections, and warm/cool 3-point studio lighting.
 */
export function createStudioWebGL(
  container: HTMLElement,
  scene: THREE.Scene,
  options?: { alpha?: boolean; exposure?: number; accentRimColor?: number }
): StudioRendererHandle | null {
  const isSoftwareGl = detectSoftwareWebGL();
  const isConstrained = detectConstrainedDevice();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isConstrained,
      alpha: options?.alpha ?? true,
      powerPreference: isConstrained ? 'default' : 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options?.exposure ?? 1.15;
  renderer.setPixelRatio(
    isSoftwareGl || isConstrained ? 1 : Math.min(window.devicePixelRatio || 1, 1.25)
  );
  renderer.shadowMap.enabled = false;
  if (options?.alpha ?? true) {
    renderer.setClearColor(0x000000, 0);
  }

  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  renderer.setSize(width, height, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

  // Studio environment reflections (essential for realistic metals, glass & clearcoat paint)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmrem.dispose();

  // Balanced 3-point studio lighting rig (warm key + cool hemisphere fill + crisp rim)
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, isConstrained ? 1.1 : 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
  keyLight.position.set(5, 8, 7);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(options?.accentRimColor ?? 0x60a5fa, 1.35);
  rimLight.position.set(-6, 3, -5);
  scene.add(rimLight);

  if (!isConstrained && !isSoftwareGl) {
    const fillLight = new THREE.PointLight(0xffffff, 0.8, 30);
    fillLight.position.set(0, -4, 6);
    scene.add(fillLight);
  }

  const dispose = () => {
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m) return;
          for (const value of Object.values(m)) {
            if (value && typeof value === 'object' && 'isTexture' in value) {
              (value as THREE.Texture).dispose();
            }
          }
          m.dispose();
        });
      }
    });
    envTarget.dispose();
    renderer.dispose();
    if (renderer.domElement.parentElement === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    renderer,
    isSoftwareGl,
    isConstrained,
    envTexture: envTarget.texture,
    dispose,
  };
}

/**
 * Unified vsync rAF loop pacer:
 * - Full 60fps on desktop GPUs
 * - Adaptive ~40fps cadence on mobile phones so UI touches & thermal budget never stutter
 * - Smooth 30fps cadence on software WebGL; skips work completely when tab is hidden
 */
export function createLoopScheduler(
  _renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  isConstrained = false
): {
  schedule: (cb: () => void) => void;
  cancel: () => void;
} {
  let rafId = 0;
  let cancelled = false;
  let lastRunMs = 0;
  const minIntervalMs = isSoftwareGl ? 33 : isConstrained ? 24 : 0;

  const cancel = () => {
    cancelled = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const schedule = (cb: () => void) => {
    if (cancelled) return;
    rafId = window.requestAnimationFrame((nowMs) => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) {
        schedule(cb);
        return;
      }
      if (minIntervalMs > 0 && nowMs - lastRunMs < minIntervalMs) {
        schedule(cb);
        return;
      }
      lastRunMs = nowMs;
      cb();
    });
  };

  return { schedule, cancel };
}
