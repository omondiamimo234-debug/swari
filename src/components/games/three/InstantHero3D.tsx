import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createLoopScheduler, createStudioWebGL } from './threeUtils';

function makeDiceFaceTexture(pips: number, accentHex: string, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(size * 0.35, size * 0.3, 18, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, accentHex);
  grad.addColorStop(1, '#0F172A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, size - 20, size - 20);

  const pos: Record<number, [number, number][]> = {
    1: [[0.5, 0.5]],
    2: [[0.28, 0.28], [0.72, 0.72]],
    3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
    4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
    5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
    6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
  };

  (pos[pips] || pos[1]).forEach(([nx, ny]) => {
    ctx.beginPath();
    ctx.arc(nx * size, ny * size, 23, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

const MEGA_WHEEL_COLORS = [
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '2×', color: '#0284C7', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '4×', color: '#059669', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '2×', color: '#0284C7', text: '#FFFFFF' },
  { val: '8×', color: '#7C3AED', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '2×', color: '#0284C7', text: '#FFFFFF' },
  { val: '4×', color: '#059669', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '12×', color: '#DB2777', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '2×', color: '#0284C7', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '4×', color: '#059669', text: '#FFFFFF' },
  { val: '2×', color: '#0284C7', text: '#FFFFFF' },
  { val: '8×', color: '#7C3AED', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '2×', color: '#0284C7', text: '#FFFFFF' },
  { val: '4×', color: '#059669', text: '#FFFFFF' },
  { val: '1.1×', color: '#334155', text: '#F8FAFC' },
  { val: '20×', color: '#F59E0B', text: '#0F172A' },
  { val: '2×', color: '#0284C7', text: '#FFFFFF' },
];

function makeMegaWheelTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const slice = (Math.PI * 2) / MEGA_WHEEL_COLORS.length;

  MEGA_WHEEL_COLORS.forEach((seg, idx) => {
    const a1 = idx * slice - Math.PI / 2 - slice / 2;
    const a2 = a1 + slice;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, size * 0.48, a1, a2);
    ctx.closePath();
    ctx.fillStyle = seg.color;
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(idx * slice);
    ctx.fillStyle = seg.text;
    ctx.font = '900 36px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(seg.val, 0, -size * 0.35);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

interface InstantHero3DProps {
  mode: 'dice' | 'limbo' | 'wheel' | 'mines';
  active: boolean; // rolling / spinning / live mines
  wheelAngle?: number; // degrees for Mega Wheel
  accentColor?: string;
  heightClass?: string;
}

export const InstantHero3D: React.FC<InstantHero3DProps> = ({
  mode,
  active,
  wheelAngle = 0,
  accentColor = '#0EA5E9',
  heightClass = 'h-48 sm:h-56',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ active, wheelAngle });
  stateRef.current = { active, wheelAngle };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(0, mode === 'wheel' ? 0.5 : 1.1, mode === 'wheel' ? 6.6 : 5.4);
    camera.lookAt(0, 0, 0);

    const studio = createStudioWebGL(container, scene, {
      alpha: true,
      exposure: 1.2,
      accentRimColor: new THREE.Color(accentColor).getHex(),
    });
    if (!studio) return;

    const { renderer, isSoftwareGl, dispose } = studio;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const heroGroup = new THREE.Group();
    scene.add(heroGroup);

    let die1: THREE.Mesh | null = null;
    let die2: THREE.Mesh | null = null;
    let limboCore: THREE.Group | null = null;
    let wheelDiscGroup: THREE.Group | null = null;
    let gemMesh: THREE.Mesh | null = null;
    let mineMesh: THREE.Group | null = null;

    if (mode === 'dice') {
      const geo = new THREE.BoxGeometry(1.38, 1.38, 1.38);
      const mats1 = [1, 6, 2, 5, 3, 4].map(
        (p) =>
          new THREE.MeshPhysicalMaterial({
            map: makeDiceFaceTexture(p, '#0284C7', maxAniso),
            roughness: 0.12,
            metalness: 0.15,
            clearcoat: 1.0,
          })
      );
      const mats2 = [2, 5, 4, 3, 6, 1].map(
        (p) =>
          new THREE.MeshPhysicalMaterial({
            map: makeDiceFaceTexture(p, '#10B981', maxAniso),
            roughness: 0.12,
            metalness: 0.15,
            clearcoat: 1.0,
          })
      );
      die1 = new THREE.Mesh(geo, mats1);
      die1.position.set(-1.12, 0, 0);
      die2 = new THREE.Mesh(geo, mats2);
      die2.position.set(1.12, 0, 0);
      heroGroup.add(die1, die2);
    } else if (mode === 'limbo') {
      limboCore = new THREE.Group();
      const prismMat = new THREE.MeshPhysicalMaterial({
        color: 0xa855f7,
        metalness: 0.5,
        roughness: 0.12,
        clearcoat: 1.0,
        emissive: 0x7e22ce,
        emissiveIntensity: 0.45,
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.05, 0), prismMat);
      crystal.scale.set(0.85, 1.35, 0.85);
      limboCore.add(crystal);

      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.92,
        roughness: 0.16,
      });
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.055, 12, 48), ringMat);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.035, 10, 48), ringMat);
      r2.rotation.x = Math.PI / 2.4;
      limboCore.add(r1, r2);
      heroGroup.add(limboCore);
    } else if (mode === 'wheel') {
      const goldMat = new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        metalness: 0.94,
        roughness: 0.16,
        clearcoat: 0.5,
      });
      wheelDiscGroup = new THREE.Group();
      const tex = makeMegaWheelTexture(maxAniso);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(2.15, 2.15, 0.24, 64),
        [
          goldMat,
          new THREE.MeshStandardMaterial({ map: tex, metalness: 0.15, roughness: 0.32 }),
          goldMat,
        ]
      );
      disc.rotation.x = Math.PI / 2;
      wheelDiscGroup.add(disc);

      // Gold studded rim + 24 pegs
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.11, 16, 64), goldMat);
      wheelDiscGroup.add(rim);

      const pegGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8);
      pegGeo.rotateX(Math.PI / 2);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const peg = new THREE.Mesh(pegGeo, goldMat);
        peg.position.set(Math.cos(a) * 2.08, Math.sin(a) * 2.08, 0.08);
        wheelDiscGroup.add(peg);
      }

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.34, 24), goldMat);
      hub.rotation.x = Math.PI / 2;
      wheelDiscGroup.add(hub);
      heroGroup.add(wheelDiscGroup);

      // Fixed top golden clacker pointer
      const pointer = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.52, 12),
        new THREE.MeshPhysicalMaterial({ color: 0xfef08a, metalness: 0.85, roughness: 0.15 })
      );
      pointer.rotation.z = Math.PI;
      pointer.position.set(0, 2.38, 0.22);
      heroGroup.add(pointer);
    } else if (mode === 'mines') {
      // Faceted glowing emerald gem + spiked metallic naval mine
      const gemMat = new THREE.MeshPhysicalMaterial({
        color: 0x10b981,
        metalness: 0.22,
        roughness: 0.06,
        clearcoat: 1.0,
        emissive: 0x059669,
        emissiveIntensity: 0.4,
      });
      gemMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), gemMat);
      gemMesh.scale.set(0.92, 1.25, 0.92);
      gemMesh.position.set(-1.35, 0, 0);
      heroGroup.add(gemMesh);

      mineMesh = new THREE.Group();
      mineMesh.position.set(1.35, 0, 0);
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x1f2937,
        metalness: 0.86,
        roughness: 0.28,
      });
      const redCoreMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      mineMesh.add(new THREE.Mesh(new THREE.SphereGeometry(0.68, 22, 18), steelMat));
      const spikeGeo = new THREE.ConeGeometry(0.11, 0.38, 10);
      const dirs: [number, number, number][] = [
        [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
        [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
      ];
      dirs.forEach(([dx, dy, dz]) => {
        const sp = new THREE.Mesh(spikeGeo, steelMat);
        sp.position.set(dx * 0.78, dy * 0.78, dz * 0.78);
        sp.lookAt(dx * 2, dy * 2, dz * 2);
        sp.rotateX(Math.PI / 2);
        mineMesh!.add(sp);
      });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), redCoreMat);
      led.position.set(0, 0, 0.62);
      mineMesh.add(led);
      heroGroup.add(mineMesh);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let lastTime = performance.now();
    let elapsed = 0;
    const loop = createLoopScheduler(renderer, isSoftwareGl);

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const cur = stateRef.current;

      if (die1 && die2) {
        const spd = cur.active ? 11.5 : 0.7;
        die1.rotation.x += dt * spd;
        die1.rotation.y += dt * spd * 0.82;
        die2.rotation.x -= dt * spd * 0.9;
        die2.rotation.z += dt * spd * 1.1;
        die1.position.y = Math.sin(elapsed * (cur.active ? 14 : 2.2)) * (cur.active ? 0.35 : 0.14);
        die2.position.y = Math.cos(elapsed * (cur.active ? 14 : 2.2)) * (cur.active ? 0.35 : 0.14);
      }

      if (limboCore) {
        const spd = cur.active ? 8.5 : 1.1;
        limboCore.rotation.y += dt * spd;
        limboCore.rotation.x = Math.sin(elapsed * 1.5) * 0.25;
        limboCore.position.y = cur.active
          ? Math.sin(elapsed * 18) * 0.25 + 0.18
          : Math.sin(elapsed * 2.1) * 0.16;
      }

      if (wheelDiscGroup) {
        wheelDiscGroup.rotation.z = -THREE.MathUtils.degToRad(cur.wheelAngle);
        heroGroup.rotation.y = Math.sin(elapsed * 0.65) * 0.16;
        heroGroup.rotation.x = -0.08 + Math.cos(elapsed * 0.5) * 0.04;
      }

      if (gemMesh && mineMesh) {
        gemMesh.rotation.y += dt * (cur.active ? 2.4 : 0.95);
        gemMesh.position.y = Math.sin(elapsed * 2.4) * 0.15;
        mineMesh.rotation.y -= dt * (cur.active ? 1.8 : 0.7);
        mineMesh.rotation.x += dt * 0.45;
        mineMesh.position.y = Math.cos(elapsed * 2.1) * 0.15;
      }

      renderer.render(scene, camera);
      loop.schedule(tick);
    };

    loop.schedule(tick);

    return () => {
      loop.cancel();
      ro.disconnect();
      dispose();
    };
  }, [mode, accentColor]);

  return <div ref={mountRef} className={`relative w-full ${heightClass} pointer-events-none`} />;
};
