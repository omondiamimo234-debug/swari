import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createLoopScheduler, createStudioWebGL } from './threeUtils';

const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED_SET = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

function makeRoulettePocketTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, size, size);

  const slice = (Math.PI * 2) / WHEEL_ORDER.length;
  WHEEL_ORDER.forEach((num, idx) => {
    const startA = idx * slice - Math.PI / 2 - slice / 2;
    const endA = startA + slice;
    const fill = num === 0 ? '#059669' : RED_SET.has(num) ? '#DC2626' : '#111827';

    // Outer number ring + inner pocket ring
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, size * 0.48, startA, endA);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    // Brushed gold fret separator
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Crisp radial pocket numeral
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(idx * slice);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), 0, -size * 0.4);
    ctx.restore();
  });

  // Concentric gold trim rings
  [0.48, 0.34, 0.24].forEach((frac) => {
    ctx.beginPath();
    ctx.arc(cx, cy, size * frac, 0, Math.PI * 2);
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 4;
    ctx.stroke();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

interface RouletteWheel3DProps {
  wheelAngle: number; // degrees
  ballAngle: number; // degrees
  ballRadius: number; // ~88..122 (normalized to 3D track radius)
  spinning: boolean;
  isLightning: boolean;
}

export const RouletteWheel3D: React.FC<RouletteWheel3DProps> = ({
  wheelAngle,
  ballAngle,
  ballRadius,
  spinning,
  isLightning,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ wheelAngle, ballAngle, ballRadius, spinning, isLightning });
  stateRef.current = { wheelAngle, ballAngle, ballRadius, spinning, isLightning };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0, 5.4, 4.9);
    camera.lookAt(0, -0.1, 0);

    const studio = createStudioWebGL(container, scene, {
      alpha: true,
      exposure: 1.18,
      accentRimColor: isLightning ? 0xfbbf24 : 0x10b981,
    });
    if (!studio) return;

    const { renderer, isSoftwareGl, dispose } = studio;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const wheelRoot = new THREE.Group();
    scene.add(wheelRoot);

    // 1. Polished Mahogany Bowl Outer Rim
    const mahoganyMat = new THREE.MeshPhysicalMaterial({
      color: 0x451a03,
      metalness: 0.14,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.4,
    });
    const darkBowlMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.45,
      roughness: 0.35,
    });

    const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.26, 20, 64), mahoganyMat);
    outerTorus.rotation.x = Math.PI / 2;
    outerTorus.position.y = 0.22;
    wheelRoot.add(outerTorus);

    const bowlBase = new THREE.Mesh(new THREE.CylinderGeometry(2.48, 2.25, 0.46, 56), mahoganyMat);
    bowlBase.position.y = -0.1;
    wheelRoot.add(bowlBase);

    const innerTrack = new THREE.Mesh(new THREE.CylinderGeometry(2.18, 1.98, 0.3, 56), darkBowlMat);
    innerTrack.position.y = 0.08;
    wheelRoot.add(innerTrack);

    // Brushed gold accent trim ring + 8 brass diamond ball deflectors on the outer bowl
    const goldRing = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.045, 12, 64), goldMat);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.32;
    wheelRoot.add(goldRing);

    const deflectorGeo = new THREE.OctahedronGeometry(0.09, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const def = new THREE.Mesh(deflectorGeo, goldMat);
      def.scale.set(1.6, 0.6, 0.8);
      def.position.set(Math.cos(a) * 2.04, 0.26, Math.sin(a) * 2.04);
      def.rotation.y = -a;
      wheelRoot.add(def);
    }

    // Lightning electric energy ring for Lightning Roulette
    const lightningRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: isLightning ? 0.6 : 0,
    });
    const lightningRing = new THREE.Mesh(new THREE.TorusGeometry(2.64, 0.03, 10, 64), lightningRingMat);
    lightningRing.rotation.x = Math.PI / 2;
    lightningRing.position.y = 0.22;
    wheelRoot.add(lightningRing);

    // 2. Rotating 37-Pocket Numbered Rotor Disc + Central Brass Turret
    const rotorGroup = new THREE.Group();
    rotorGroup.position.y = 0.24;
    wheelRoot.add(rotorGroup);

    const pocketTex = makeRoulettePocketTexture(maxAniso);
    const rotorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.86, 1.86, 0.08, 64),
      [
        goldMat,
        new THREE.MeshStandardMaterial({
          map: pocketTex,
          metalness: 0.22,
          roughness: 0.34,
        }),
        darkBowlMat,
      ]
    );
    rotorGroup.add(rotorDisc);

    // Raised conical brass turret + 4 classic turret cross-handles
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.42, 32), goldMat);
    cone.position.y = 0.22;
    rotorGroup.add(cone);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 16), goldMat);
    finial.position.y = 0.5;
    rotorGroup.add(finial);

    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 10), goldMat);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = (i * Math.PI) / 2;
      arm.position.y = 0.34;
      rotorGroup.add(arm);

      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), goldMat);
      const a = (i * Math.PI) / 2;
      knob.position.set(Math.cos(a) * 0.46, 0.34, Math.sin(a) * 0.46);
      rotorGroup.add(knob);
    }

    // 3. Gleaming 3D Ivory Ball
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.04,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 18), ballMat);
    wheelRoot.add(ballMesh);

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
    let idleDrift = 0;
    const loop = createLoopScheduler(renderer, isSoftwareGl);

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const cur = stateRef.current;
      if (!cur.spinning) {
        idleDrift += dt * 0.14;
      }

      // Sync 3D rotor rotation cleanly with the deterministic SVG/server angle
      const wheelRad = -THREE.MathUtils.degToRad(cur.wheelAngle) + (cur.spinning ? 0 : idleDrift);
      rotorGroup.rotation.y = wheelRad;

      // Map ballRadius (122 outer rim -> 88 inner pocket) to 3D bowl geometry
      const radNorm = THREE.MathUtils.clamp((cur.ballRadius - 88) / 34, 0, 1);
      const worldR = 1.24 + radNorm * 0.72;
      const worldY = 0.34 + radNorm * 0.14;
      const ballRad = -THREE.MathUtils.degToRad(cur.ballAngle - 90) + (cur.spinning ? 0 : idleDrift);
      ballMesh.position.set(Math.cos(ballRad) * worldR, worldY, -Math.sin(ballRad) * worldR);

      if (cur.isLightning) {
        lightningRingMat.opacity = cur.spinning
          ? 0.55 + Math.sin(elapsed * 22) * 0.35
          : 0.32 + Math.sin(elapsed * 4) * 0.14;
      }

      // Subtle cinematic broadcast camera orbit & zoom when spinning
      const targetCamY = cur.spinning ? 4.85 : 5.35;
      const targetCamZ = cur.spinning ? 4.4 : 4.9;
      camera.position.x = Math.sin(elapsed * 0.55) * 0.32;
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 3.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 3.5, dt);
      camera.lookAt(0, 0.05, 0);

      renderer.render(scene, camera);
      loop.schedule(tick);
    };

    loop.schedule(tick);

    return () => {
      loop.cancel();
      ro.disconnect();
      dispose();
    };
  }, [isLightning]);

  return (
    <div
      ref={mountRef}
      className="relative w-full h-64 sm:h-72 rounded-2xl overflow-hidden"
    />
  );
};
