import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let cachedSoftwareGl: boolean | null = null;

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
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: options?.alpha ?? true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = options?.exposure ?? 1.15;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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

  // Studio environment reflections (essential for realistic metals, glass & clearcoat paint)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmrem.dispose();

  // Balanced 3-point studio lighting rig (warm key + cool hemisphere fill + crisp rim)
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
  keyLight.position.set(5, 8, 7);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(options?.accentRimColor ?? 0x60a5fa, 1.35);
  rimLight.position.set(-6, 3, -5);
  scene.add(rimLight);

  const fillLight = new THREE.PointLight(0xffffff, 0.8, 30);
  fillLight.position.set(0, -4, 6);
  scene.add(fillLight);

  const dispose = () => {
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
    envTexture: envTarget.texture,
    dispose,
  };
}

/**
 * Software-WebGL safe frame loop pacer (uses WebGL2 fence sync on software GL, rAF on GPU).
 */
export function createLoopScheduler(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): {
  schedule: (cb: () => void) => void;
  cancel: () => void;
} {
  let rafId = 0;
  let timerId = 0;
  let cancelled = false;

  const cancel = () => {
    cancelled = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
  };

  const schedule = (cb: () => void) => {
    if (cancelled) return;
    if (!isSoftwareGl) {
      rafId = window.requestAnimationFrame(cb);
      return;
    }

    const gl = renderer.getContext() as WebGL2RenderingContext | null;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (cancelled) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(cb, 80);
        }
      };
      timerId = window.setTimeout(poll, 6);
    } else {
      timerId = window.setTimeout(cb, 85);
    }
  };

  return { schedule, cancel };
}
